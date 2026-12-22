package com.chengyinhub.business.service.support.reactive;

import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 反应式内容系统(RCS,路线图 #17,决策 D6=B)的唯一名词表。
 *
 * <p>规则存在主题 JSON {@code journeyStory.reactive{}} 段(零 DDL)。条件语法就是 {@code TopicRouteEngine.conditionsPass}
 * 已有那一套(EQ…LTE / HAS_TAG / NODE_COMPLETED / AND / OR / NOT / ENV_IN …),这里只登记 RCS 自己的
 * 触发点(concept)、出口(channel)、事实命名空间与上限。客户端 {@code reactive-vocabulary.js} 与
 * iOS {@code ReactiveVocabulary.swift} 是这份表的镜像,由漂移测试钉住。
 */
public final class ReactiveVocabulary {
    private ReactiveVocabulary() {}

    public static final int VERSION = 1;

    // ---- 触发点 concept ----
    public static final String ARRIVE = "ARRIVE";
    public static final String NAV_PROGRESS = "NAV_PROGRESS";
    public static final String KIT_PASS = "KIT_PASS";
    public static final String KIT_FAIL = "KIT_FAIL";
    public static final String HINT_REQUEST = "HINT_REQUEST";
    public static final String IDLE = "IDLE";
    public static final String RUN_END = "RUN_END";
    public static final String RETURN_HOME = "RETURN_HOME";
    public static final String SHARE = "SHARE";
    public static final Set<String> CONCEPTS = set(ARRIVE, NAV_PROGRESS, KIT_PASS, KIT_FAIL, HINT_REQUEST, IDLE,
            RUN_END, RETURN_HOME, SHARE);
    /**
     * 客户端可以直接问的触发点:都不是判定结果。KIT_PASS / KIT_FAIL / HINT_REQUEST 只能由服务端
     * 在判定或提示配额结算之后调用(答错回复、提示框架由各自的运行期在同一次 CAS 里取),客户端问不到。
     */
    public static final Set<String> CLIENT_CONCEPTS = set(ARRIVE, NAV_PROGRESS, IDLE, RUN_END, RETURN_HOME, SHARE);
    /**
     * 只有服务端判定 / 结算之后才会触发的触发点:只有它们能带规则效果(写 counter / relation / tag)。
     * 客户端能问的触发点想问几次就问几次,一律只选句、不改本局数值(引擎、保存闸、发布门三处同一名单)。
     */
    public static final Set<String> EFFECT_CONCEPTS = set(KIT_PASS, KIT_FAIL, HINT_REQUEST);
    /** 这些触发点只在全局结算后出现,台词里出现答案不算泄露。 */
    public static final Set<String> POST_RUN_CONCEPTS = set(RUN_END, SHARE);

    // ---- 出口 channel ----
    public static final String CH_NPC = "npc";
    public static final String CH_COMPANION = "companion";
    public static final String CH_HINT = "hint";
    public static final String CH_WRONG_REPLY = "wrongReply";
    public static final String CH_FINALE = "finale";
    public static final String CH_SHARE = "share";
    public static final Set<String> CHANNELS = set(CH_NPC, CH_COMPANION, CH_HINT, CH_WRONG_REPLY, CH_FINALE, CH_SHARE);

    // ---- once ----
    public static final String ONCE_NONE = "NONE";
    public static final String ONCE_RUN = "RUN";
    public static final String ONCE_MEMBER = "MEMBER";
    public static final Set<String> ONCE = set(ONCE_NONE, ONCE_RUN, ONCE_MEMBER);

    // ---- 事实 ----
    /** 比较类条件 var 可读的命名空间。sys/clue/relation/counter 是本局状态;其余由 FactQuery 现算注入。 */
    public static final Pattern FACT_VAR = Pattern.compile(
            "^(sys|clue|relation|counter|trust|event|member|world|memory)\\.[A-Za-z0-9_.{}-]{1,80}$");
    /** FactQuery 现算的数值事实(固定名单;作者写错一个字发布门就报「未知事实」)。 */
    public static final Set<String> EVENT_VARS = set("event.nodeId", "event.mistakes", "event.hintDepth",
            "event.elapsedSec", "event.doneCount", "event.totalCount", "event.progressPct", "event.steps");
    public static final Set<String> MEMBER_VARS = set("member.runs", "member.endings");
    public static final Set<String> WORLD_VARS = set("world.hour", "world.minuteOfDay", "world.weekday",
            "world.month", "world.day");
    /** FactQuery 现算的布尔事实,作为 tag 用 HAS_TAG 读。 */
    public static final Set<String> FACT_TAGS = set("event.pass", "event.fail", "member.returning", "member.first");
    public static final Pattern AUTHOR_TAG = Pattern.compile(
            "^(tag\\.[a-z][a-z0-9_]{0,47}|thought\\.[a-z][a-z0-9_]{0,47}\\.done)$");
    /** memory.* 由引擎写回(本局 state.variables),作者只能读。 */
    public static final String MEMORY_SAID = "memory.said.";
    public static final String MEMORY_AT = "memory.at.";
    public static final String MEMORY_LAST = "memory.last.";
    public static final Pattern MEMORY_VAR = Pattern.compile("^memory\\.(said|at|last)\\.[A-Za-z0-9_-]{1,32}$");
    public static final String NODE_PLACEHOLDER = "{node}";

    // ---- 形状上限(主题剧情配置整体 32 KiB,所以一期按百条量级设限) ----
    public static final Pattern ID = Pattern.compile("^[A-Za-z0-9_-]{1,32}$");
    public static final int MAX_RULES = 120;
    public static final int MAX_RULES_PER_SLOT = 50;
    public static final int MAX_LINES = 8;
    public static final int MAX_LINE_TEXT = 120;
    public static final int MAX_SPEAKER = 16;
    public static final int MAX_VOICE = 32;
    public static final int MAX_EFFECTS = 5;
    public static final int MAX_CRITERIA = 10;
    public static final int MAX_PRIORITY = 9;
    public static final int MAX_WEIGHT = 10;
    public static final int MAX_COOLDOWN_SEC = 7 * 24 * 3600;
    public static final int MAX_NOTE = 60;
    /** 小程序途中气泡只显示前 20 字:companion 出口超过就提示(warn,不拦发布)。 */
    public static final int COMPANION_BUBBLE_CHARS = 20;

    public static final Set<String> RULE_FIELDS = set("id", "concept", "channel", "speaker", "nodeId", "priority",
            "criteria", "once", "cooldownSec", "weight", "lines", "effects", "note");
    public static final Set<String> LINE_FIELDS = set("id", "text", "weight", "voice");

    public static boolean knownComputedVar(String var) {
        if (var.startsWith("event.")) return EVENT_VARS.contains(var);
        if (var.startsWith("member.")) return MEMBER_VARS.contains(var);
        if (var.startsWith("world.")) return WORLD_VARS.contains(var);
        if (var.startsWith("memory.")) return MEMORY_VAR.matcher(var).matches();
        return true;
    }

    private static Set<String> set(String... values) {
        return Collections.unmodifiableSet(new LinkedHashSet<String>(Arrays.asList(values)));
    }
}
