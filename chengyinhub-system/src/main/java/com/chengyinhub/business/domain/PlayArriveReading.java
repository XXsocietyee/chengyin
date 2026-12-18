package com.chengyinhub.business.domain;

import java.math.BigDecimal;
import java.util.Date;

/**
 * L05 /api/play/arrive 端上定位读数留痕(play_arrive_reading)。
 *
 * <p>与 {@link PlayArriveGuardLog} 同口径:不落玩家原始坐标,只记精度、定位时间、
 * 是否模拟定位与坐标系,供评估到达误判与虚拟定位。
 */
public class PlayArriveReading
{
    private Long id;
    private Long memberId;
    private Long activityId;
    private Long topicId;
    private Long nodeId;
    /** 端上上报的水平精度(米);未上报或非法为 null */
    private BigDecimal accuracyM;
    /** 端上定位时间;未上报或非法为 null */
    private Date locationAt;
    /** 1 软件模拟定位 0 否;未上报为 null */
    private Integer isSimulated;
    /** WGS84 / GCJ02 / BD09;未上报为 null */
    private String coordSystem;
    private Date createdAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Long getActivityId() { return activityId; }
    public void setActivityId(Long activityId) { this.activityId = activityId; }
    public Long getTopicId() { return topicId; }
    public void setTopicId(Long topicId) { this.topicId = topicId; }
    public Long getNodeId() { return nodeId; }
    public void setNodeId(Long nodeId) { this.nodeId = nodeId; }
    public BigDecimal getAccuracyM() { return accuracyM; }
    public void setAccuracyM(BigDecimal accuracyM) { this.accuracyM = accuracyM; }
    public Date getLocationAt() { return locationAt; }
    public void setLocationAt(Date locationAt) { this.locationAt = locationAt; }
    public Integer getIsSimulated() { return isSimulated; }
    public void setIsSimulated(Integer isSimulated) { this.isSimulated = isSimulated; }
    public String getCoordSystem() { return coordSystem; }
    public void setCoordSystem(String coordSystem) { this.coordSystem = coordSystem; }
    public Date getCreatedAt() { return createdAt; }
    public void setCreatedAt(Date createdAt) { this.createdAt = createdAt; }
}
