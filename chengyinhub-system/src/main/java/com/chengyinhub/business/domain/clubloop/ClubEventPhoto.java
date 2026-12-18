package com.chengyinhub.business.domain.clubloop;

import java.util.Date;

/** 俱乐部活动照片墙条目;图片本身是已审核的 app_media_asset。 */
public class ClubEventPhoto {
    public static final String VISIBLE = "VISIBLE";
    public static final String HIDDEN = "HIDDEN";
    public static final String DELETED = "DELETED";

    private Long id;
    private Long activityId;
    private Long clubId;
    private Long memberId;
    private Long mediaAssetId;
    private String state;
    private Long hiddenByMemberId;
    private Date createTime;
    private Date updateTime;
    /** 只读:上传者昵称/头像。 */
    private String nickname;
    private String avatar;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getActivityId() { return activityId; }
    public void setActivityId(Long activityId) { this.activityId = activityId; }
    public Long getClubId() { return clubId; }
    public void setClubId(Long clubId) { this.clubId = clubId; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public Long getMediaAssetId() { return mediaAssetId; }
    public void setMediaAssetId(Long mediaAssetId) { this.mediaAssetId = mediaAssetId; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public Long getHiddenByMemberId() { return hiddenByMemberId; }
    public void setHiddenByMemberId(Long hiddenByMemberId) { this.hiddenByMemberId = hiddenByMemberId; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public String getAvatar() { return avatar; }
    public void setAvatar(String avatar) { this.avatar = avatar; }
}
