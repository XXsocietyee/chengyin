package com.chengyinhub.business.domain;

/**
 * 发送前权限闸的结论，由 {@code IImSendPolicyService.checkSend} 给出、{@code afterSend} 消费。
 * FREE：单聊自由发送；MESSAGE_REQUEST：本条是陌生人的那一条消息请求；GROUP：群消息（已过慢速模式）。
 */
public enum ImSendClearance
{
    FREE, MESSAGE_REQUEST, GROUP
}
