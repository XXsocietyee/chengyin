package com.chengyinhub.business.domain;

/**
 * APNs 推送发件箱 app_push_outbox。只存锁屏要显示的短文案与跳转页,不存消息正文、设备令牌。时间为 UTC。
 */
public class AppPushOutbox
{
    private Long id;
    private String eventKey;
    private Long memberId;
    private String pushType;
    private String kind;
    private String title;
    private String body;
    private String page;
    private Long conversationId;
    private Long messageId;
    private String collapseId;
    /** 出发前提醒:活动 id(活动票才有)、票 id、开始时刻(epoch 毫秒)、集合点名称。 */
    private Long activityId;
    private Long ticketId;
    private Long startsAtMs;
    private String placeName;
    private String state;
    private Integer attempts;
    private String claimToken;
    private String sentTokenIds;
    /** 距 expires_at 的秒数(读出时由数据库按 UTC 现算),apns-expiration 用。 */
    private Long expiresInSeconds;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getEventKey() { return eventKey; }
    public void setEventKey(String eventKey) { this.eventKey = eventKey; }
    public Long getMemberId() { return memberId; }
    public void setMemberId(Long memberId) { this.memberId = memberId; }
    public String getPushType() { return pushType; }
    public void setPushType(String pushType) { this.pushType = pushType; }
    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getBody() { return body; }
    public void setBody(String body) { this.body = body; }
    public String getPage() { return page; }
    public void setPage(String page) { this.page = page; }
    public Long getConversationId() { return conversationId; }
    public void setConversationId(Long conversationId) { this.conversationId = conversationId; }
    public Long getMessageId() { return messageId; }
    public void setMessageId(Long messageId) { this.messageId = messageId; }
    public String getCollapseId() { return collapseId; }
    public void setCollapseId(String collapseId) { this.collapseId = collapseId; }
    public Long getActivityId() { return activityId; }
    public void setActivityId(Long activityId) { this.activityId = activityId; }
    public Long getTicketId() { return ticketId; }
    public void setTicketId(Long ticketId) { this.ticketId = ticketId; }
    public Long getStartsAtMs() { return startsAtMs; }
    public void setStartsAtMs(Long startsAtMs) { this.startsAtMs = startsAtMs; }
    public String getPlaceName() { return placeName; }
    public void setPlaceName(String placeName) { this.placeName = placeName; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public Integer getAttempts() { return attempts; }
    public void setAttempts(Integer attempts) { this.attempts = attempts; }
    public String getClaimToken() { return claimToken; }
    public void setClaimToken(String claimToken) { this.claimToken = claimToken; }
    public String getSentTokenIds() { return sentTokenIds; }
    public void setSentTokenIds(String sentTokenIds) { this.sentTokenIds = sentTokenIds; }
    public Long getExpiresInSeconds() { return expiresInSeconds; }
    public void setExpiresInSeconds(Long expiresInSeconds) { this.expiresInSeconds = expiresInSeconds; }
}
