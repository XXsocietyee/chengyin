package com.chengyinhub.business.domain.vo;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;

import java.util.Date;

/**
 * 队伍详情里给成员看的场次摘要白名单:只有场次 id、名称、开始时间与地点名。
 * 完整地址、坐标、价格等场次字段一律不进来。startDate 与 PlayTeamNearbyVO 同名同格式同时区。
 */
@JsonPropertyOrder({"activityId", "name", "startDate", "placeName"})
public class PlayTeamSessionVO {
    private Long activityId;
    private String name;
    @JsonFormat(pattern = "yyyy-MM-dd HH:mm:ss")
    private Date startDate;
    private String placeName;

    public Long getActivityId() { return activityId; }
    public void setActivityId(Long activityId) { this.activityId = activityId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public Date getStartDate() { return startDate; }
    public void setStartDate(Date startDate) { this.startDate = startDate; }
    public String getPlaceName() { return placeName; }
    public void setPlaceName(String placeName) { this.placeName = placeName; }

    /** 场次当地时区(活动列,否则系列,否则已发布路线冻结的值);当地时区(IANA);未声明不下发,端上不猜。时间字段仍是中国时间文本,同一时刻另给 …Utc(只在时区已知时) */
    private String timezone;
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    public String getTimezone() { return timezone; }
    public void setTimezone(String timezone) { this.timezone = timezone; }
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
    public String getStartAtUtc() { return timezone == null ? null : com.chengyinhub.business.service.support.ClubEventZone.isoUtc(startDate); }
}
