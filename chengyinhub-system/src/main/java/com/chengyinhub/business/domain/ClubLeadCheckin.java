package com.chengyinhub.business.domain;

import java.util.Date;

/**
 * P1 集合签到 club_lead_checkin(uk=activity+member 幂等)。
 *
 * <p>method / distanceM 由俱乐部聚会到场签到写入(SELF_GPS / GROUP_CODE);旧 /arrive 行为 NULL。
 * 成员坐标不落库,distanceM 是服务端算出的整数米数。
 */
public class ClubLeadCheckin {
    private Long id;
    private Long activityId;
    private Long memberId;
    private Date arrivedAt;
    private String method;
    private Integer distanceM;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getActivityId() { return activityId; }
    public void setActivityId(Long activityId) { this.activityId = activityId; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Date getArrivedAt() { return arrivedAt; }
    public void setArrivedAt(Date arrivedAt) { this.arrivedAt = arrivedAt; }
    public String getMethod() { return method; }
    public void setMethod(String method) { this.method = method; }
    public Integer getDistanceM() { return distanceM; }
    public void setDistanceM(Integer distanceM) { this.distanceM = distanceM; }
}
