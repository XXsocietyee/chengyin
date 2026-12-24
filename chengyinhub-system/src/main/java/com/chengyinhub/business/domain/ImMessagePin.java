package com.chengyinhub.business.domain;

import java.util.Date;

/** 群置顶消息 im_message_pin（业主 12-19 决定 #47）。 */
public class ImMessagePin
{
    private Long id;
    private Long conversationId;
    private Long messageId;
    private Long pinnedBy;
    private Date createTime;
    /** 置顶的消息本体（瞬态，列表接口回填）。 */
    private ImMessage message;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getConversationId() { return conversationId; }
    public void setConversationId(Long conversationId) { this.conversationId = conversationId; }
    public Long getMessageId() { return messageId; }
    public void setMessageId(Long messageId) { this.messageId = messageId; }
    public Long getPinnedBy() { return pinnedBy; }
    public void setPinnedBy(Long pinnedBy) { this.pinnedBy = pinnedBy; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public ImMessage getMessage() { return message; }
    public void setMessage(ImMessage message) { this.message = message; }
}
