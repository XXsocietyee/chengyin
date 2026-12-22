package com.chengyinhub.business.task;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.chengyinhub.business.domain.monitor.PlayStuckHotspot;
import com.chengyinhub.business.mapper.PlayStuckMonitorMapper;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.common.core.redis.RedisCache;

/**
 * r17-L04「让卡住看得见」:玩家卡住巡检(照 {@link AuditBacklogMonitorTask} 的写法)。
 *
 * <p>RuoYi「定时任务管理」(sys_job):invokeTarget = playStuckMonitorTask.run(),每 10 分钟
 * (见 sql/migration_20261222_play_stuck_monitor_job.sql)。纯只读聚合 + 超阈值告警(AlarmService → 钉钉/企微 webhook;
 * 生产未配 alarm.webhook 时只写 error 日志)。规则与初值来自 cloud-6 反馈闭环评审,阈值全部可在 application.yml 调:
 * <ul>
 *   <li>R1 节点停滞:同一 (topic, current_node) 上进行中局 update_time 在 20–240 分钟前 ≥3 局;
 *       或关注主题(watch-topic-ids)上 ≥1 局停滞 ≥45 分钟。同一节点静默 2 小时。</li>
 *   <li>R2 章末哑点 / 死胡同:10 分钟内同一章 tap_dead 或被挡住的 chapter_continue_tap 来自 ≥2 个玩家;
 *       flow_dead_end 出现 1 次即告警(不变量,正常恒为 0)。同一章静默 1 小时。</li>
 *   <li>R3 动作失败循环:30 分钟内同一节点 MISTAKE / GAMEPLAY_FAIL 同一局 ≥5 次,或 ≥3 个不同局。同一节点静默 1 小时。</li>
 *   <li>R4 判定卡住:photo_check_intent 处于 IN_FLIGHT / UNKNOWN 超过 2 分钟,或 game_runtime_session 进行中已过 deadline
 *       (都只看最近 24 小时),≥2 条告警。静默 30 分钟。</li>
 *   <li>R5 管道失明:晚高峰(18–23 点)30 分钟内有 ≥3 个活跃局却没有任何 stage_enter。静默 1 小时。</li>
 * </ul>
 * 告警只带 topic / node / chapter id 与计数,不带会员身份。
 */
@Component("playStuckMonitorTask")
public class PlayStuckMonitorTask {

    private static final Logger log = LoggerFactory.getLogger(PlayStuckMonitorTask.class);
    private static final long MINUTE = 60_000L;
    private static final int MAX_ITEMS = 20;

    @Value("${chengyin.monitor.play-stuck.stall-min-minutes:20}")
    private int stallMinMinutes = 20;
    @Value("${chengyin.monitor.play-stuck.stall-max-minutes:240}")
    private int stallMaxMinutes = 240;
    @Value("${chengyin.monitor.play-stuck.stall-min-sessions:3}")
    private int stallMinSessions = 3;
    /** 逗号分隔的关注主题 id(如在售季节线);这些主题 1 局停滞超过 watch-min-minutes 就告警。默认空。 */
    @Value("${chengyin.monitor.play-stuck.watch-topic-ids:}")
    private String watchTopicIds = "";
    @Value("${chengyin.monitor.play-stuck.watch-min-minutes:45}")
    private int watchMinMinutes = 45;
    @Value("${chengyin.monitor.play-stuck.fail-window-minutes:30}")
    private int failWindowMinutes = 30;
    @Value("${chengyin.monitor.play-stuck.fail-per-run:5}")
    private int failPerRun = 5;
    @Value("${chengyin.monitor.play-stuck.fail-runs:3}")
    private int failRuns = 3;
    @Value("${chengyin.monitor.play-stuck.dead-window-minutes:10}")
    private int deadWindowMinutes = 10;
    @Value("${chengyin.monitor.play-stuck.dead-min-members:2}")
    private int deadMinMembers = 2;
    @Value("${chengyin.monitor.play-stuck.verdict-stale-minutes:2}")
    private int verdictStaleMinutes = 2;
    @Value("${chengyin.monitor.play-stuck.verdict-min:2}")
    private int verdictMin = 2;
    @Value("${chengyin.monitor.play-stuck.horizon-hours:24}")
    private int horizonHours = 24;
    @Value("${chengyin.monitor.play-stuck.blind-enabled:true}")
    private boolean blindEnabled = true;
    @Value("${chengyin.monitor.play-stuck.blind-start-hour:18}")
    private int blindStartHour = 18;
    @Value("${chengyin.monitor.play-stuck.blind-end-hour:23}")
    private int blindEndHour = 23;
    @Value("${chengyin.monitor.play-stuck.blind-window-minutes:30}")
    private int blindWindowMinutes = 30;
    @Value("${chengyin.monitor.play-stuck.blind-min-active:3}")
    private int blindMinActive = 3;

    @Autowired
    private PlayStuckMonitorMapper mapper;

    @Autowired
    private AlarmService alarmService;

    @Autowired(required = false)
    private RedisCache redisCache;

    /** 一条命中:规则、静默键、静默分钟、给人看的一行。 */
    public static final class Finding {
        private final String rule;
        private final String key;
        private final int silenceMinutes;
        private final String line;

        Finding(String rule, String key, int silenceMinutes, String line) {
            this.rule = rule; this.key = key; this.silenceMinutes = silenceMinutes; this.line = line;
        }

        public String getRule() { return rule; }
        public String getKey() { return key; }
        public int getSilenceMinutes() { return silenceMinutes; }
        public String getLine() { return line; }
    }

    private static final Map<String, String> TITLES = new LinkedHashMap<>();
    static {
        TITLES.put("r1", "玩家卡住·节点停滞");
        TITLES.put("r2", "玩家卡住·章末哑点/死胡同");
        TITLES.put("r3", "玩家卡住·动作失败循环");
        TITLES.put("r4", "玩家卡住·判定卡住");
        TITLES.put("r5", "玩家卡住·埋点管道失明");
    }

    public void run() {
        try {
            List<Finding> findings = evaluate(new Date());
            log.info("卡住巡检:命中 {} 条", findings.size());
            Map<String, List<Finding>> fresh = new LinkedHashMap<>();
            Map<String, Boolean> leaseUnknown = new LinkedHashMap<>();
            for (Finding f : findings) {
                Boolean claimed = claimSilence(f);
                if (Boolean.FALSE.equals(claimed)) continue;
                fresh.computeIfAbsent(f.rule, k -> new ArrayList<>()).add(f);
                if (claimed == null) leaseUnknown.put(f.rule, true);
            }
            for (Map.Entry<String, List<Finding>> e : fresh.entrySet()) {
                String rule = e.getKey();
                String detail = e.getValue().stream().limit(MAX_ITEMS).map(f -> f.line).collect(Collectors.joining("; "))
                        + (e.getValue().size() > MAX_ITEMS ? "; …共 " + e.getValue().size() + " 处" : "");
                log.warn("Play stuck monitor rule={} items={} detail={}", rule, e.getValue().size(), detail);
                if (leaseUnknown.containsKey(rule)) {
                    // 静默租约读不到(Redis 故障):退回 AlarmService 自带的每规则 10 分钟限频,不刷屏。
                    alarmService.alarmThrottled("monitor.play.stuck." + rule, TITLES.get(rule), detail);
                } else {
                    alarmService.alarm(TITLES.get(rule), detail);
                }
            }
        } catch (Exception e) {
            log.error("卡住巡检异常 type={}", e.getClass().getSimpleName());
            throw new IllegalStateException("Play stuck monitor failed", e);
        }
    }

    /** 计算当前所有命中(不告警、不写静默);运营看板也读这里。 */
    public List<Finding> evaluate(Date now) {
        List<Finding> out = new ArrayList<>();
        long t = now.getTime();
        Date horizon = new Date(t - horizonHours * 60 * MINUTE);

        // R1 节点停滞
        Set<Long> watched = parseIds(watchTopicIds);
        for (PlayStuckHotspot h : safe(mapper.selectNodeStalls(now, new Date(t - stallMaxMinutes * MINUTE),
                new Date(t - stallMinMinutes * MINUTE)))) {
            boolean many = h.getCnt() >= stallMinSessions;
            boolean watchedLong = h.getTopicId() != null && watched.contains(h.getTopicId()) && h.getPeak() >= watchMinMinutes;
            if (many || watchedLong) {
                out.add(new Finding("r1", "t" + h.getTopicId() + ":n" + h.getTargetId(), 120,
                        "主题" + h.getTopicId() + " 节点" + h.getTargetId() + " 停滞" + h.getCnt() + "局 最久" + h.getPeak() + "分"));
            }
        }

        // R2 章末哑点 / 死胡同
        for (PlayStuckHotspot h : safe(mapper.selectDeadTaps(new Date(t - deadWindowMinutes * MINUTE)))) {
            boolean deadEnd = "flow_dead_end".equals(h.getKind());
            if (deadEnd || h.getActors() >= deadMinMembers) {
                out.add(new Finding("r2", h.getKind() + ":t" + h.getTopicId() + ":c" + h.getTargetId(), 60,
                        h.getKind() + " 主题" + h.getTopicId() + " 章" + h.getTargetId() + " " + h.getCnt() + "次/" + h.getActors() + "人"));
            }
        }

        // R3 动作失败循环
        for (PlayStuckHotspot h : safe(mapper.selectFailLoops(new Date(t - failWindowMinutes * MINUTE)))) {
            if (h.getPeak() >= failPerRun || h.getActors() >= failRuns) {
                out.add(new Finding("r3", "t" + h.getTopicId() + ":n" + h.getTargetId(), 60,
                        "主题" + h.getTopicId() + " 节点" + h.getTargetId() + " 失败" + h.getCnt() + "次/" + h.getActors()
                                + "局 单局最多" + h.getPeak() + "次"));
            }
        }

        // R4 判定卡住
        Date staleCutoff = new Date(t - verdictStaleMinutes * MINUTE);
        int photos = mapper.countStalePhotoIntents(staleCutoff, horizon);
        if (photos >= verdictMin) {
            List<Long> ids = mapper.sampleStalePhotoIntentIds(staleCutoff, horizon);
            out.add(new Finding("r4", "photo", 30, "照片判定 IN_FLIGHT/UNKNOWN 超" + verdictStaleMinutes + "分钟 " + photos
                    + " 条 intentIds=" + ids(ids)));
        }
        int overdue = mapper.countOverdueRuntimeSessions(now, horizon);
        if (overdue >= verdictMin) {
            out.add(new Finding("r4", "runtime", 30, "高级玩法进行中已过截止 " + overdue + " 局"));
        }

        // R5 管道失明(只在晚高峰看)
        if (blindEnabled && inBlindHours(now)) {
            Date since = new Date(t - blindWindowMinutes * MINUTE);
            int active = mapper.countActiveSessionsSince(since);
            if (active >= blindMinActive && mapper.countEventsSince("stage_enter", since) == 0) {
                out.add(new Finding("r5", "stage_enter", 60, blindWindowMinutes + "分钟内活跃局 " + active + " 个,stage_enter 为 0"));
            }
        }
        return out;
    }

    /** true = 首次(发);false = 静默期内(不发);null = 租约状态未知。 */
    private Boolean claimSilence(Finding f) {
        if (redisCache == null) return null;
        try {
            return redisCache.setIfAbsent("monitor:play-stuck:" + f.rule + ":" + f.key, "1", f.silenceMinutes * 60, TimeUnit.SECONDS);
        } catch (Exception e) {
            log.warn("卡住巡检静默租约失败 rule={} type={}", f.rule, e.getClass().getSimpleName());
            return null;
        }
    }

    private boolean inBlindHours(Date now) {
        Calendar c = Calendar.getInstance();
        c.setTime(now);
        int h = c.get(Calendar.HOUR_OF_DAY);
        return h >= blindStartHour && h < blindEndHour;
    }

    static Set<Long> parseIds(String csv) {
        if (csv == null || csv.isBlank()) return Collections.emptySet();
        return Arrays.stream(csv.split(",")).map(String::trim).filter(s -> s.matches("\\d{1,18}"))
                .map(Long::valueOf).collect(Collectors.toSet());
    }

    private static <T> List<T> safe(List<T> rows) {
        return rows == null ? Collections.emptyList() : rows;
    }

    private static String ids(List<Long> values) {
        return values == null ? "UNKNOWN" : values.stream().limit(20)
                .map(id -> id == null ? "UNKNOWN" : id.toString()).collect(Collectors.joining(",", "[", "]"));
    }
}
