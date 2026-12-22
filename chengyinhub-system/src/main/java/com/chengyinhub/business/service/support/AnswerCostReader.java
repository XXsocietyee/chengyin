package com.chengyinhub.business.service.support;

import com.chengyinhub.business.mapper.PlayAttemptLogMapper;
import com.chengyinhub.business.util.PuzzleScorePolicy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * r17 #9 代价与计分的读侧:从既有答错事实({@code play_attempt_log} attempt_type=1 / result=0)
 * 算出「答对能得几分 / 再错扣几分 / 冷却还剩几秒 / 还剩几次机会」。
 *
 * <p>客户端只显示这里给的数,不自己计次、不自己倒计时起点:冷却以服务端最近一次答错时间为准,
 * 换设备、杀进程重进都一样。没有新表,也不改任何既有写入。
 */
@Component
public class AnswerCostReader {
    private static final Logger log = LoggerFactory.getLogger(AnswerCostReader.class);

    /** 一站的答错事实。{@code lastWrongAt} 为毫秒;没有答错时为 {@code null}。 */
    public record WrongStats(int wrongCount, Long lastWrongAt) {
        public static final WrongStats NONE = new WrongStats(0, null);
    }

    private final PlayAttemptLogMapper attemptLogMapper;
    /** r17 R3A 总开关来源;手工 new 的单测不注入 = 没有这一行 = 开。 */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.chengyinhub.system.service.ISysConfigService sysConfigService;

    public AnswerCostReader(PlayAttemptLogMapper attemptLogMapper) {
        this.attemptLogMapper = attemptLogMapper;
    }

    /**
     * 本局的基础作答收不收代价 —— 判题、节点列表、看答案门槛、提示回执、完成明细**都只问这一处**:
     * 局上盖了计分版本号、不是个人任务局、总开关没关。没有个人局(老路径 / 共享局)= 不收。
     */
    public boolean charges(com.chengyinhub.business.domain.TopicRouteSession session) {
        return RunScoringVersion.chargesBasicAnswers(session) && switchOn();
    }

    /** 「看答案 / 答案级提示」的先试一次门槛:带版本号的冻结快照且总开关没关。 */
    public boolean gatesAnswer(com.fasterxml.jackson.databind.JsonNode frozenRoot) {
        return RunScoringVersion.versioned(frozenRoot) && switchOn();
    }

    /** 总开关;读失败按关(宁可少扣也不误扣、不误锁)。 */
    private boolean switchOn() {
        if (sysConfigService == null) return true;
        try {
            return RunScoringVersion.switchOn(sysConfigService.selectConfigByKey(RunScoringVersion.CONFIG_KEY));
        } catch (RuntimeException unreadable) {
            log.warn("代价总开关读取失败,本次按关处理", unreadable);
            return false;
        }
    }

    /** 本站答错事实({@code since} = 本局开局时间;不知道开局时间就一条都不数,绝不数历史上的答错);读失败按「没有错」处理并记日志 —— 宁可少扣也不误扣、不误锁。 */
    public WrongStats stats(Long memberId, Long topicId, Long nodeId, Long activityId, Date since) {
        if (memberId == null || topicId == null || nodeId == null || since == null) return WrongStats.NONE;
        try {
            return of(attemptLogMapper.selectAnswerWrongStats(memberId, topicId, nodeId, activityId, since));
        } catch (RuntimeException e) {
            log.warn("答错事实读取失败 member={} topic={} node={} activity={}", memberId, topicId, nodeId, activityId, e);
            return WrongStats.NONE;
        }
    }

    /** 整个主题按节点的答错事实(节点列表用),{@code since} 口径同上。读失败返回空表。 */
    public Map<Long, WrongStats> statsByNode(Long memberId, Long topicId, Long activityId, Date since) {
        Map<Long, WrongStats> out = new HashMap<>();
        if (memberId == null || topicId == null || since == null) return out;
        try {
            List<Map<String, Object>> rows = attemptLogMapper.selectAnswerWrongStatsByTopic(memberId, topicId, activityId, since);
            if (rows == null) return out;
            for (Map<String, Object> row : rows) {
                Object node = row == null ? null : row.get("nodeId");
                if (node instanceof Number) out.put(((Number) node).longValue(), of(row));
            }
        } catch (RuntimeException e) {
            log.warn("答错事实读取失败 member={} topic={} activity={}", memberId, topicId, activityId, e);
        }
        return out;
    }

    static WrongStats of(Map<String, Object> row) {
        if (row == null) return WrongStats.NONE;
        Object count = row.get("wrongCount");
        int wrong = count instanceof Number ? (int) Math.min(Integer.MAX_VALUE, ((Number) count).longValue()) : 0;
        return new WrongStats(Math.max(0, wrong), millis(row.get("lastWrongAt")));
    }

    static Long millis(Object raw) {
        if (raw instanceof Date) return ((Date) raw).getTime();
        if (raw instanceof LocalDateTime) return ((LocalDateTime) raw).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        if (raw instanceof Number) return ((Number) raw).longValue();
        return null;
    }

    /**
     * 下发给客户端的代价面(节点列表、答错回包、冷却拒绝共用同一形状):
     * {@code {scoreIfCorrect, nextWrongCost, wrongCount, wrongPenalty, scoreFloor, retryAfterSec, maxTries?, triesLeft?}}。
     *
     * @param baseScore 已按提示降档的答对分({@code PuzzleScorePolicy.solvedScore(hintLevel)})
     * @param maxTries  机会上限;0 = 不限次(不下发 maxTries / triesLeft)
     */
    public static Map<String, Object> view(int baseScore, WrongStats stats, int maxTries, long nowMillis) {
        WrongStats s = stats == null ? WrongStats.NONE : stats;
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("scoreIfCorrect", PuzzleScorePolicy.applyWrongCost(baseScore, s.wrongCount()));
        view.put("nextWrongCost", PuzzleScorePolicy.nextWrongCostFrom(baseScore, s.wrongCount()));
        view.put("wrongCount", s.wrongCount());
        view.put("wrongPenalty", PuzzleScorePolicy.WRONG_PENALTY);
        view.put("scoreFloor", PuzzleScorePolicy.SCORE_FLOOR);
        view.put("retryAfterSec", PuzzleScorePolicy.retryAfterSec(s.wrongCount(), s.lastWrongAt(), nowMillis));
        Integer left = PuzzleScorePolicy.triesLeft(maxTries, s.wrongCount());
        if (left != null) {
            view.put("maxTries", maxTries);
            view.put("triesLeft", left);
        }
        view.put("line", line((Integer) view.get("scoreIfCorrect"), (Integer) view.get("nextWrongCost"), s.wrongCount(), left));
        return view;
    }

    /**
     * 两端逐字显示的一行代价文案(小程序与 iOS 同一句,客户端不拼):
     * 「答对 +100 · 答错 −15」「答对 +85 · 再错 −15 · 还剩 2 次」「答对 +40 · 已到底分」。
     */
    public static String line(int scoreIfCorrect, int nextWrongCost, int wrongCount, Integer triesLeft) {
        StringBuilder out = new StringBuilder("答对 +").append(scoreIfCorrect).append(" · ");
        if (nextWrongCost > 0) out.append(wrongCount > 0 ? "再错 −" : "答错 −").append(nextWrongCost);
        else out.append("已到底分");
        if (triesLeft != null) out.append(" · ").append(triesLeft > 0 ? "还剩 " + triesLeft + " 次" : "机会用完");
        return out.toString();
    }

    /** 选项题(validationMethod=3)A–D 里实际配了几个选项。 */
    public static int optionCount(String... options) {
        int n = 0;
        if (options != null) for (String o : options) if (o != null && !o.trim().isEmpty()) n++;
        return n;
    }
}
