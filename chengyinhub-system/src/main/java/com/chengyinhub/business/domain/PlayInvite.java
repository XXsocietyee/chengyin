package com.chengyinhub.business.domain;

/**
 * play_invite 一行,或「我的未结邀请」查询里的一行(带对方公开昵称 / 头像)。只在服务端内部用:
 * 会员 id 绝不出接口,对外只给 {@code inviteRef} 与对方的公开资料。
 */
public class PlayInvite
{
    public static final String SENT = "SENT";
    public static final String ACCEPTED = "ACCEPTED";
    /** 只落库,不给发起人看:发起人那边到点前一直是 SENT,到点后是 EXPIRED。 */
    public static final String DECLINED = "DECLINED";
    public static final String CANCELLED = "CANCELLED";
    /** 只算不落库:expires_ms 已过且仍是 SENT / DECLINED。 */
    public static final String EXPIRED = "EXPIRED";

    private Long id;
    private String inviteRef;
    private String requestKey;
    private Long senderMemberId;
    private Long receiverMemberId;
    private String scopeKind;
    private String scopeId;
    private String scopeCity;
    private String title;
    private String state;
    private Long teamId;
    private Long createdMs;
    private Long expiresMs;
    private Long declinedMs;
    private Long closedMs;
    /** 查询投影:RECEIVED(我是被邀请人)/ SENT(我是发起人)/ SEAT(EVENT:发起人有空位的活动队,只有 teamId) */
    private String direction;
    private String otherNickname;
    private String otherAvatar;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getInviteRef() { return inviteRef; }
    public void setInviteRef(String inviteRef) { this.inviteRef = inviteRef; }
    public String getRequestKey() { return requestKey; }
    public void setRequestKey(String requestKey) { this.requestKey = requestKey; }
    public Long getSenderMemberId() { return senderMemberId; }
    public void setSenderMemberId(Long senderMemberId) { this.senderMemberId = senderMemberId; }
    public Long getReceiverMemberId() { return receiverMemberId; }
    public void setReceiverMemberId(Long receiverMemberId) { this.receiverMemberId = receiverMemberId; }
    public String getScopeKind() { return scopeKind; }
    public void setScopeKind(String scopeKind) { this.scopeKind = scopeKind; }
    public String getScopeId() { return scopeId; }
    public void setScopeId(String scopeId) { this.scopeId = scopeId; }
    public String getScopeCity() { return scopeCity; }
    public void setScopeCity(String scopeCity) { this.scopeCity = scopeCity; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public Long getTeamId() { return teamId; }
    public void setTeamId(Long teamId) { this.teamId = teamId; }
    public Long getCreatedMs() { return createdMs; }
    public void setCreatedMs(Long createdMs) { this.createdMs = createdMs; }
    public Long getExpiresMs() { return expiresMs; }
    public void setExpiresMs(Long expiresMs) { this.expiresMs = expiresMs; }
    public Long getDeclinedMs() { return declinedMs; }
    public void setDeclinedMs(Long declinedMs) { this.declinedMs = declinedMs; }
    public Long getClosedMs() { return closedMs; }
    public void setClosedMs(Long closedMs) { this.closedMs = closedMs; }
    public String getDirection() { return direction; }
    public void setDirection(String direction) { this.direction = direction; }
    public String getOtherNickname() { return otherNickname; }
    public void setOtherNickname(String otherNickname) { this.otherNickname = otherNickname; }
    public String getOtherAvatar() { return otherAvatar; }
    public void setOtherAvatar(String otherAvatar) { this.otherAvatar = otherAvatar; }
}
