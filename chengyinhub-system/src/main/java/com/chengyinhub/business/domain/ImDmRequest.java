package com.chengyinhub.business.domain;

import java.util.Date;

/**
 * 私信消息请求 im_dm_request（业主 12-19 决定 #46）。
 * 每个单聊会话最多一行；没有行 = 自由会话（关系放行或历史会话）。
 */
public class ImDmRequest
{
    public static final String STATUS_PENDING = "PENDING";
    public static final String STATUS_ACCEPTED = "ACCEPTED";
    public static final String STATUS_DECLINED = "DECLINED";

    public static final String SOURCE_RECIPIENT = "RECIPIENT";
    public static final String SOURCE_RELATION = "RELATION";
    /** 发起人注销后由注销流程收尾；这样的请求不能再被接受或按关系自动放行。 */
    public static final String SOURCE_ACCOUNT_DELETED = "ACCOUNT_DELETED";

    private Long id;
    private Long conversationId;
    private Long requesterId;
    private Long recipientId;
    private String status;
    private Long firstMessageId;
    private Long decidedBy;
    private String decisionSource;
    private Date decidedAt;
    private Date createTime;
    private Date updateTime;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getConversationId() { return conversationId; }
    public void setConversationId(Long conversationId) { this.conversationId = conversationId; }
    public Long getRequesterId() { return requesterId; }
    public void setRequesterId(Long requesterId) { this.requesterId = requesterId; }
    public Long getRecipientId() { return recipientId; }
    public void setRecipientId(Long recipientId) { this.recipientId = recipientId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Long getFirstMessageId() { return firstMessageId; }
    public void setFirstMessageId(Long firstMessageId) { this.firstMessageId = firstMessageId; }
    public Long getDecidedBy() { return decidedBy; }
    public void setDecidedBy(Long decidedBy) { this.decidedBy = decidedBy; }
    public String getDecisionSource() { return decisionSource; }
    public void setDecisionSource(String decisionSource) { this.decisionSource = decisionSource; }
    public Date getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Date decidedAt) { this.decidedAt = decidedAt; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
}
