package com.chengyinhub.business.domain.clubloop;

import java.util.Date;

/** 俱乐部活动回复(意向,非报名)。登录回复只有 member_id;来宾回复有 guest_key,活动结束 30 天后来宾资料清空(guest_erased_at)。 */
public class ClubEventRsvp {
    public static final String GOING = "GOING";
    public static final String INTERESTED = "INTERESTED";
    public static final String CANT = "CANT";
    public static final String SOURCE_APP = "APP";
    public static final String SOURCE_LINK = "LINK";

    private Long id;
    private Long activityId;
    private Long clubId;
    private Long memberId;
    private String response;
    private String source;
    private Long shareLinkId;
    private String guestName;
    private String guestContactType;
    /** PiiCryptoService.encrypt 的密文(v1:…),明文不落库。 */
    private String guestContactEnc;
    private String guestKey;
    private Date guestErasedAt;
    private Integer version;
    private Date createTime;
    private Date updateTime;
    /** 只读:联表出的昵称与头像(免登录回复为空)。 */
    private String nickname;
    private String avatar;

    public static boolean validResponse(String response) {
        return GOING.equals(response) || INTERESTED.equals(response) || CANT.equals(response);
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getActivityId() { return activityId; }
    public void setActivityId(Long activityId) { this.activityId = activityId; }
    public Long getClubId() { return clubId; }
    public void setClubId(Long clubId) { this.clubId = clubId; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getResponse() { return response; }
    public void setResponse(String response) { this.response = response; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public Long getShareLinkId() { return shareLinkId; }
    public void setShareLinkId(Long shareLinkId) { this.shareLinkId = shareLinkId; }
    public String getGuestName() { return guestName; }
    public void setGuestName(String guestName) { this.guestName = guestName; }
    public String getGuestContactType() { return guestContactType; }
    public void setGuestContactType(String guestContactType) { this.guestContactType = guestContactType; }
    public String getGuestContactEnc() { return guestContactEnc; }
    public void setGuestContactEnc(String guestContactEnc) { this.guestContactEnc = guestContactEnc; }
    public Date getGuestErasedAt() { return guestErasedAt; }
    public void setGuestErasedAt(Date guestErasedAt) { this.guestErasedAt = guestErasedAt; }
    public String getGuestKey() { return guestKey; }
    public void setGuestKey(String guestKey) { this.guestKey = guestKey; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public String getAvatar() { return avatar; }
    public void setAvatar(String avatar) { this.avatar = avatar; }
}
