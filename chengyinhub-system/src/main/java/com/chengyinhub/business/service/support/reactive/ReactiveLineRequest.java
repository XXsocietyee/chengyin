package com.chengyinhub.business.service.support.reactive;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * {@code IReactiveLineService.query} 的入参。所有事实都由服务端取,调用方只说「谁、在哪局、哪个触发点、哪个出口」;
 * event.* 只收服务端已知的数(进度、提示深度、用时),不收客户端自报的判定结果。
 */
public final class ReactiveLineRequest {
    private Long memberId;
    /** 活动局传活动 id;自玩(主题通行证)传 0。 */
    private Long activityId = 0L;
    private Long topicId;
    private Long nodeId;
    private String concept;
    private String channel;
    /** PASS / FAIL;只有服务端判定之后的调用方可以填。 */
    private String outcome;
    private final Map<String, Number> event = new LinkedHashMap<String, Number>();
    /** true = 把「说过了」与效果写回本局(与 once / cooldown 生效的前提)。 */
    private boolean remember = true;

    public static ReactiveLineRequest of(Long memberId, Long activityId, Long topicId, String concept, String channel) {
        ReactiveLineRequest r = new ReactiveLineRequest();
        r.memberId = memberId;
        r.activityId = activityId == null ? 0L : activityId;
        r.topicId = topicId;
        r.concept = concept;
        r.channel = channel;
        return r;
    }

    public ReactiveLineRequest node(Long value) { nodeId = value; return this; }
    public ReactiveLineRequest outcome(String value) { outcome = value; return this; }
    public ReactiveLineRequest event(String key, Number value) { if (value != null) event.put(key, value); return this; }
    public ReactiveLineRequest remember(boolean value) { remember = value; return this; }

    public Long getMemberId() { return memberId; }
    public Long getActivityId() { return activityId; }
    public Long getTopicId() { return topicId; }
    public Long getNodeId() { return nodeId; }
    public String getConcept() { return concept; }
    public String getChannel() { return channel; }
    public String getOutcome() { return outcome; }
    public Map<String, Number> getEvent() { return event; }
    public boolean isRemember() { return remember; }
}
