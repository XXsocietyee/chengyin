package com.chengyinhub.business.service.support.reactive;

import com.chengyinhub.business.service.support.TopicRouteEngine;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/**
 * FactQuery:把一次「现在该说什么」的问题整理成事实集合(Valve DRS 的 query)。
 *
 * <p>不新建存储:事实是现有状态的只读视图。实现上就是本局 {@link TopicRouteEngine.State} 的一份副本,
 * 再把现算事实注入 variables(数值)/ tags(布尔)—— 于是条件求值直接复用 {@code conditionsPass},
 * 不写第二套条件语言。原 State 不会被改。
 *
 * <ul>
 *   <li>run.*:本局 state(sys.* / clue.* / relation.* / counter.* / tag.* / 环境键 / 完成节点 / 到访次数)原样;</li>
 *   <li>trust.{castId}:本局角色信任(state.trust);</li>
 *   <li>event.*:本次触发的节点、错几次、提示深度、进度…(调用方从服务端事实传入,客户端不能注入);</li>
 *   <li>member.*:本人在本主题的局数、结局数(跨局,只读);</li>
 *   <li>world.*:服务端时钟(Asia/Shanghai);</li>
 *   <li>memory.*:引擎写回的「说过了」(就在 state.variables 里,无需注入)。</li>
 * </ul>
 */
public final class FactQuery {
    public static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

    private final TopicRouteEngine.State base;
    private Long nodeId;
    private String outcome;
    private final Map<String, Number> event = new LinkedHashMap<String, Number>();
    private int memberRuns;
    private int memberEndings;
    private long nowEpochSec;
    private final Set<String> memberSaid = new LinkedHashSet<String>();

    private FactQuery(TopicRouteEngine.State base) {
        this.base = base == null ? new TopicRouteEngine.State() : base;
    }

    public static FactQuery of(TopicRouteEngine.State runState) { return new FactQuery(runState); }

    public FactQuery node(Long value) { nodeId = value; return this; }
    /** PASS / FAIL;其它值忽略。 */
    public FactQuery outcome(String value) { outcome = value; return this; }
    /** event.* 数值事实;只收 {@link ReactiveVocabulary#EVENT_VARS} 名单内的键。 */
    public FactQuery event(String key, Number value) {
        String full = key.startsWith("event.") ? key : "event." + key;
        if (value != null && ReactiveVocabulary.EVENT_VARS.contains(full)) event.put(full, value);
        return this;
    }
    public FactQuery member(int runs, int endings, Set<String> saidRuleIds) {
        memberRuns = Math.max(0, runs);
        memberEndings = Math.max(0, endings);
        if (saidRuleIds != null) memberSaid.addAll(saidRuleIds);
        return this;
    }
    public FactQuery now(long epochSec) { nowEpochSec = epochSec; return this; }

    public Long nodeId() { return nodeId; }
    public long nowEpochSec() { return nowEpochSec; }
    /** 跨局已说过的规则(once=MEMBER 用)。 */
    public Set<String> memberSaid() { return memberSaid; }
    public TopicRouteEngine.State runState() { return base; }

    /** 组装事实视图(副本)。 */
    public TopicRouteEngine.State build() {
        TopicRouteEngine.State facts = base.copy();
        Map<String, Number> vars = facts.getVariables();
        for (Map.Entry<String, Integer> trust : base.getTrust().entrySet()) {
            if (trust.getValue() != null) vars.put("trust." + trust.getKey(), trust.getValue());
        }
        if (nodeId != null) {
            vars.put("event.nodeId", nodeId);
            Number mistakes = base.getVariables().get("sys.mistakes." + nodeId);
            vars.put("event.mistakes", mistakes == null ? 0 : mistakes);
        }
        vars.putAll(event);
        Set<String> tags = facts.getTags();
        if ("PASS".equals(outcome)) tags.add("event.pass");
        if ("FAIL".equals(outcome)) tags.add("event.fail");
        vars.put("member.runs", memberRuns);
        vars.put("member.endings", memberEndings);
        if (memberRuns > 1) tags.add("member.returning");
        if (memberRuns <= 1) tags.add("member.first");
        if (nowEpochSec > 0) {
            ZonedDateTime at = java.time.Instant.ofEpochSecond(nowEpochSec).atZone(ZONE);
            vars.put("world.hour", at.getHour());
            vars.put("world.minuteOfDay", at.getHour() * 60 + at.getMinute());
            vars.put("world.weekday", at.getDayOfWeek().getValue());
            vars.put("world.month", at.getMonthValue());
            vars.put("world.day", at.getDayOfMonth());
        }
        return facts;
    }
}
