package com.chengyinhub.business.domain;

import java.util.Date;

/** 圣诞颂歌:树下留给下一个陌生人的一句(chengyinhub-admin/sql/migration_xmas_tree_line_20261214.sql)。 */
public class XmasTreeLine {
    public static final int HELD = 0;
    public static final int SHOWN = 1;
    public static final int HIDDEN = 2;

    private Long id;
    private Long memberId;
    private Long routeSessionId;
    private Long topicId;
    private Long nodeId;
    private Integer stopNo;
    private String cityCode;
    private String text;
    private Integer status;
    private Date createTime;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Long getRouteSessionId() { return routeSessionId; }
    public void setRouteSessionId(Long routeSessionId) { this.routeSessionId = routeSessionId; }
    public Long getTopicId() { return topicId; }
    public void setTopicId(Long topicId) { this.topicId = topicId; }
    public Long getNodeId() { return nodeId; }
    public void setNodeId(Long nodeId) { this.nodeId = nodeId; }
    public Integer getStopNo() { return stopNo; }
    public void setStopNo(Integer stopNo) { this.stopNo = stopNo; }
    public String getCityCode() { return cityCode; }
    public void setCityCode(String cityCode) { this.cityCode = cityCode; }
    public String getText() { return text; }
    public void setText(String text) { this.text = text; }
    public Integer getStatus() { return status; }
    public void setStatus(Integer status) { this.status = status; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
}
