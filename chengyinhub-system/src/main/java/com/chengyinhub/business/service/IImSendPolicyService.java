package com.chengyinhub.business.service;

import java.util.List;
import java.util.Map;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImSendClearance;

/**
 * IM 发送权限闸（业主 12-19 决定 #46 私信规则；#47 慢速模式的服务端强制）。
 *
 * <p>私信：互关、同俱乐部、同队伍、已有会话可自由发送；其余人只能发一条纯文本（不含媒体与链接）的
 * 消息请求，收件人接受或拒绝。未成年收件人（按账号出生日期）只收同俱乐部成员的消息。拉黑永远优先
 * （由 {@link IImService} 在调用本闸之前判定）。
 *
 * <p>私信规则与未成年规则挂在 sys_config {@code feature.flag.imMessageRequests} 后面，默认关；关闭时与 master 一致。
 */
public interface IImSendPolicyService
{
    String ERR_REQUEST_NOT_ACCEPTED = "IM_DM_REQUEST_NOT_ACCEPTED";
    String ERR_REQUEST_NEEDS_ACCEPT = "IM_DM_REQUEST_NEEDS_ACCEPT";
    String ERR_REQUEST_TEXT_ONLY = "IM_DM_REQUEST_TEXT_ONLY";
    String ERR_REQUEST_NO_LINKS = "IM_DM_REQUEST_NO_LINKS";
    String ERR_REQUEST_TOO_LONG = "IM_DM_REQUEST_TOO_LONG";
    String ERR_REQUEST_RATE_LIMITED = "IM_DM_REQUEST_RATE_LIMITED";
    /** 预检的拉黑结果码；未成年人保护的拒绝对外也用它，与拉黑不可区分。 */
    String ERR_BLOCKED = "IM_BLOCKED";
    /** 拉黑（以及与之不可区分的未成年人保护）拒绝 /start、/send 时的原文案，与 ImServiceImpl 一致。 */
    String BLOCKED_MESSAGE = "对方暂不可联系";
    String ERR_REQUEST_NOT_FOUND = "IM_DM_REQUEST_NOT_FOUND";
    String ERR_REQUEST_FORBIDDEN = "IM_DM_REQUEST_FORBIDDEN";
    String ERR_SLOW_MODE = "IM_SLOW_MODE";

    /** 自由关系的原因码（permission 接口回给客户端）。 */
    String REASON_MUTUAL_FOLLOW = "MUTUAL_FOLLOW";
    String REASON_SAME_CLUB = "SAME_CLUB";
    String REASON_SAME_TEAM = "SAME_TEAM";
    String REASON_EXISTING_CONVERSATION = "EXISTING_CONVERSATION";

    /** startSingle 之前（调用方已判拉黑）：未成年收件人只能由同俱乐部成员开启单聊。 */
    void checkStartSingle(Long senderId, Long targetMemberId);

    /**
     * send 在持有会话行锁、已过成员/拉黑/幂等回读之后调用；不允许时抛 ServiceException（带 errorCode）。
     * 群消息检查慢速模式；单聊执行私信规则。
     */
    ImSendClearance checkSend(ImConversation conversation, Long senderId, Long receiverId, int msgType, String content);

    /** 消息已落库后调用：本条是消息请求时登记 PENDING 请求行。 */
    void afterSend(ImSendClearance clearance, ImMessage message);

    /** 发消息前预检：当前 viewer 能否给 target 发消息、以什么方式。 */
    Map<String, Object> permission(Long viewerId, Long targetMemberId);

    /** 单个会话的请求投影（会话消息页用）；没有请求或已接受返回 null。 */
    Map<String, Object> describeConversation(Long viewerId, Long conversationId);

    /** 会话列表批量投影：conversationId → 请求投影；没有的不出现在结果里。 */
    Map<Long, Map<String, Object>> describeConversations(Long viewerId, List<Long> conversationIds);

    /** box=incoming（收到的待处理请求，默认）或 outgoing（我发出的）。 */
    List<Map<String, Object>> listRequests(Long viewerId, String box);

    void accept(Long viewerId, Long conversationId);

    /**
     * 会话页的 blocked 显示：开关打开且对方是不同俱乐部的未成年人时，对 viewer 显示为与「被对方拉黑」相同，
     * 与 /send 的拒绝保持一致，也不暴露对方年龄。
     */
    boolean appearsBlocked(Long viewerId, Long targetMemberId);

    void decline(Long viewerId, Long conversationId);
}
