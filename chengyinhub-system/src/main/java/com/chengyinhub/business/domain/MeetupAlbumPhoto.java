package com.chengyinhub.business.domain;

import java.util.Date;

/** 活动相册照片行(meetup_album_photo)；列表查询额外带拍摄者昵称、站点名和「我是否已请求下架」。 */
public class MeetupAlbumPhoto {
    private Long id;
    private Long activityId;
    private Long photographerMemberId;
    private Long nodeId;
    private String objectKey;
    private String contentType;
    private Integer byteSize;
    private Integer width;
    private Integer height;
    private String state;
    private Date hiddenAt;
    private String reviewStatus;
    private String reviewReason;
    private String reviewedBy;
    private Date reviewedAt;
    private Date createTime;
    // 查询投影
    private String nodeName;
    private String photographerNickname;
    private String photographerAvatar;
    private Boolean askedByViewer;
    private String appealText;
    private Date appealTime;
    private Integer requestCount;
    private String activityTitle;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getActivityId() { return activityId; }
    public void setActivityId(Long activityId) { this.activityId = activityId; }
    public Long getPhotographerMemberId() { return photographerMemberId; }
    public void setPhotographerMemberId(Long photographerMemberId) { this.photographerMemberId = photographerMemberId; }
    public Long getNodeId() { return nodeId; }
    public void setNodeId(Long nodeId) { this.nodeId = nodeId; }
    public String getObjectKey() { return objectKey; }
    public void setObjectKey(String objectKey) { this.objectKey = objectKey; }
    public String getContentType() { return contentType; }
    public void setContentType(String contentType) { this.contentType = contentType; }
    public Integer getByteSize() { return byteSize; }
    public void setByteSize(Integer byteSize) { this.byteSize = byteSize; }
    public Integer getWidth() { return width; }
    public void setWidth(Integer width) { this.width = width; }
    public Integer getHeight() { return height; }
    public void setHeight(Integer height) { this.height = height; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public Date getHiddenAt() { return hiddenAt; }
    public void setHiddenAt(Date hiddenAt) { this.hiddenAt = hiddenAt; }
    public String getReviewStatus() { return reviewStatus; }
    public void setReviewStatus(String reviewStatus) { this.reviewStatus = reviewStatus; }
    public String getReviewReason() { return reviewReason; }
    public void setReviewReason(String reviewReason) { this.reviewReason = reviewReason; }
    public String getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(String reviewedBy) { this.reviewedBy = reviewedBy; }
    public Date getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(Date reviewedAt) { this.reviewedAt = reviewedAt; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public String getNodeName() { return nodeName; }
    public void setNodeName(String nodeName) { this.nodeName = nodeName; }
    public String getPhotographerNickname() { return photographerNickname; }
    public void setPhotographerNickname(String photographerNickname) { this.photographerNickname = photographerNickname; }
    public String getPhotographerAvatar() { return photographerAvatar; }
    public void setPhotographerAvatar(String photographerAvatar) { this.photographerAvatar = photographerAvatar; }
    public Boolean getAskedByViewer() { return askedByViewer; }
    public void setAskedByViewer(Boolean askedByViewer) { this.askedByViewer = askedByViewer; }
    public String getAppealText() { return appealText; }
    public void setAppealText(String appealText) { this.appealText = appealText; }
    public Date getAppealTime() { return appealTime; }
    public void setAppealTime(Date appealTime) { this.appealTime = appealTime; }
    public Integer getRequestCount() { return requestCount; }
    public void setRequestCount(Integer requestCount) { this.requestCount = requestCount; }
    public String getActivityTitle() { return activityTitle; }
    public void setActivityTitle(String activityTitle) { this.activityTitle = activityTitle; }
}
