package com.chengyinhub.business.domain.monitor;

/**
 * r17-L04 卡住巡检的一行聚合结果(只含 id 与计数,不含会员身份或正文)。
 * targetId 视规则而定:R1/R3 = 节点 id,R2 = 章节 id,R4 = 0(整体计数)。
 */
public class PlayStuckHotspot {
    private Long topicId;
    private Long targetId;
    /** 命中条数(局数 / 失败次数 / 事件数) */
    private int cnt;
    /** 不同局数或不同玩家数(规则说明见 mapper) */
    private int actors;
    /** 同一局最多次数 / 最久停滞分钟 */
    private long peak;
    /** R2:事件名(tap_dead / chapter_continue_tap / flow_dead_end) */
    private String kind;

    public Long getTopicId() { return topicId; }
    public void setTopicId(Long topicId) { this.topicId = topicId; }
    public Long getTargetId() { return targetId; }
    public void setTargetId(Long targetId) { this.targetId = targetId; }
    public int getCnt() { return cnt; }
    public void setCnt(int cnt) { this.cnt = cnt; }
    public int getActors() { return actors; }
    public void setActors(int actors) { this.actors = actors; }
    public long getPeak() { return peak; }
    public void setPeak(long peak) { this.peak = peak; }
    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }

    @Override
    public String toString() {
        return (kind == null ? "" : kind + ":") + "t" + topicId + "/" + targetId + " n=" + cnt + " a=" + actors + " p=" + peak;
    }
}
