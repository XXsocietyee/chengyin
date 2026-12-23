package com.chengyinhub.business.service.impl;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImDmRequest;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImSendClearance;
import com.chengyinhub.business.mapper.ImBlockMapper;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImConversationMemberMapper;
import com.chengyinhub.business.mapper.ImDmRequestMapper;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.service.IImSendPolicyService;
import com.chengyinhub.business.service.IMinorProtectionService;
import com.chengyinhub.business.service.minor.AgeBand;
import com.chengyinhub.business.service.support.ImGroupAdminPolicy;
import com.chengyinhub.common.exception.ServiceException;

/**
 * IM 发送权限闸实现（业主 12-19 决定 #46 / #47）。
 *
 * <p>单聊判定顺序（拉黑已由 ImServiceImpl 先判）：
 * <ol>
 *   <li>未成年收件人：发送方必须是同俱乐部成员，否则拒绝（任何会话状态都不例外）；</li>
 *   <li>会话已有请求行：ACCEPTED 放行；双方此后成了互关/同俱乐部/同队伍则自动接受；否则
 *       请求方等待（IM_DM_REQUEST_NOT_ACCEPTED，不区分待处理与已拒绝），收件方须先接受；</li>
 *   <li>没有请求行：已有会员消息的历史会话放行；互关/同俱乐部/同队伍放行；</li>
 *   <li>其余为陌生人第一条消息：只能是纯文本、不含链接、长度受限、24 小时内请求数受限，
 *       落库后登记 PENDING 请求行，此后在接受前不能再发。</li>
 * </ol>
 * 所有判定都在 send 已持有的会话行锁内执行，第一条请求的判定与落行不会被并发绕过。
 *
 * <p>私信规则（含未成年只收同俱乐部）整体挂在 {@link ImMessageRequestFeatureGate} 后面，默认关：
 * 关闭时 /start、/send 与 master 一致，不写请求行，已有的 PENDING 请求也不挡任何人。
 * 慢速模式属于群聊扩展，不受开关影响。
 *
 * <p>未成年人保护的拒绝对外与拉黑逐字段相同（同一 msg、code、无 errorCode；预检同为 BLOCKED/IM_BLOCKED），
 * 陌生人不能借此探出谁是未成年人。真实原因不写进任何用户可见的字段。
 */
@Service
public class ImSendPolicyServiceImpl implements IImSendPolicyService
{
    /** 每个会员 24 小时内最多发起的消息请求数。 */
    static final int MAX_REQUESTS_PER_WINDOW = 10;
    static final int REQUEST_WINDOW_HOURS = 24;
    /** 消息请求那一条文本的长度上限。 */
    static final int MAX_REQUEST_LENGTH = 500;
    static final int INBOX_LIMIT = 100;

    /** 链接/网址/IP：协议头、www.、常见顶级域名、点分 IPv4。 */
    static final Pattern LINK = Pattern.compile("(?i)(?:[a-z][a-z0-9+.-]*://|www\\.|"
            + "[a-z0-9][a-z0-9-]*[.。](?:com|cn|net|org|io|me|top|xyz|cc|co|app|link|ly|info|biz|vip|site|shop|club|tv|ai)\\b|"
            + "\\b\\d{1,3}(?:\\.\\d{1,3}){3}\\b)");

    @Autowired
    private ImDmRequestMapper requestMapper;
    @Autowired
    private ImGroupExtrasMapper extrasMapper;
    @Autowired
    private ImMessageMapper messageMapper;
    @Autowired
    private ImConversationMapper conversationMapper;
    @Autowired
    private ImConversationMemberMapper memberMapper;
    @Autowired
    private ImBlockMapper blockMapper;
    @Autowired
    private IMinorProtectionService minorProtectionService;
    @Autowired
    private ImGroupAdminPolicy groupAdminPolicy;
    @Autowired
    private ImMessageRequestFeatureGate messageRequestGate;
    /** 群聊扩展总开关:关着时不判慢速模式(开着时存下的间隔也不生效)。未装配按关。 */
    @Autowired(required = false)
    private ImGroupExtrasFeatureGate groupExtrasGate;

    @Override
    public void checkStartSingle(Long senderId, Long targetMemberId)
    {
        if (senderId == null || targetMemberId == null || senderId <= 0 || targetMemberId <= 0) return;
        if (!requestsOn()) return;
        if (minorDenied(senderId, targetMemberId)) throw sameAsBlocked();
    }

    @Override
    public ImSendClearance checkSend(ImConversation conversation, Long senderId, Long receiverId,
                                     int msgType, String content)
    {
        if (conversation == null || senderId == null) return ImSendClearance.FREE;
        if (Integer.valueOf(ImConversation.TYPE_GROUP).equals(conversation.getType()))
        {
            checkSlowMode(conversation, senderId);
            return ImSendClearance.GROUP;
        }
        if (!Integer.valueOf(ImConversation.TYPE_SINGLE).equals(conversation.getType())
                || receiverId == null || receiverId <= 0)
        {
            return ImSendClearance.FREE;
        }
        // 开关关闭 = master 行为：不判请求、不判未成年，已有的 PENDING 请求行也不挡发送。
        if (!requestsOn()) return ImSendClearance.FREE;
        if (minorDenied(senderId, receiverId)) throw sameAsBlocked();

        ImDmRequest request = requestMapper.selectByConversationForUpdate(conversation.getId());
        if (request != null)
        {
            if (ImDmRequest.STATUS_ACCEPTED.equals(request.getStatus())) return ImSendClearance.FREE;
            if (!relationReasons(senderId, receiverId).isEmpty())
            {
                // 请求之后双方成了互关/同俱乐部/同队伍：按关系自动放行，留下决定来源。
                requestMapper.transition(request.getId(),
                        Arrays.asList(ImDmRequest.STATUS_PENDING, ImDmRequest.STATUS_DECLINED),
                        ImDmRequest.STATUS_ACCEPTED, 0L, ImDmRequest.SOURCE_RELATION);
                return ImSendClearance.FREE;
            }
            if (senderId.equals(request.getRequesterId()))
            {
                throw error("对方接受你的消息请求后才能继续发送", 409, ERR_REQUEST_NOT_ACCEPTED);
            }
            throw error("请先接受对方的消息请求", 409, ERR_REQUEST_NEEDS_ACCEPT);
        }
        if (messageMapper.countUserMessages(conversation.getId()) > 0) return ImSendClearance.FREE;
        if (!relationReasons(senderId, receiverId).isEmpty()) return ImSendClearance.FREE;

        if (msgType != ImMessage.MSG_TEXT)
        {
            throw error("对方接受消息请求前只能发送文字", 403, ERR_REQUEST_TEXT_ONLY);
        }
        if (content != null && content.length() > MAX_REQUEST_LENGTH)
        {
            throw error("消息请求不能超过 " + MAX_REQUEST_LENGTH + " 字", 400, ERR_REQUEST_TOO_LONG);
        }
        if (containsLink(content))
        {
            throw error("对方接受消息请求前不能发送链接", 403, ERR_REQUEST_NO_LINKS);
        }
        if (requestMapper.countRecentByRequester(senderId, REQUEST_WINDOW_HOURS) >= MAX_REQUESTS_PER_WINDOW)
        {
            throw error("今天发出的消息请求太多了，请明天再试", 429, ERR_REQUEST_RATE_LIMITED);
        }
        return ImSendClearance.MESSAGE_REQUEST;
    }

    @Override
    public void afterSend(ImSendClearance clearance, ImMessage message)
    {
        if (clearance != ImSendClearance.MESSAGE_REQUEST || message == null || message.getId() == null) return;
        ImDmRequest request = new ImDmRequest();
        request.setConversationId(message.getConversationId());
        request.setRequesterId(message.getSenderId());
        request.setRecipientId(message.getReceiverId());
        request.setStatus(ImDmRequest.STATUS_PENDING);
        request.setFirstMessageId(message.getId());
        if (requestMapper.insertRequest(request) != 1)
        {
            throw new IllegalStateException("消息请求登记失败");
        }
    }

    @Override
    public Map<String, Object> permission(Long viewerId, Long targetMemberId)
    {
        if (viewerId == null || viewerId <= 0) throw error("请先登录", 401, "IM_LOGIN_REQUIRED");
        if (targetMemberId == null || targetMemberId <= 0 || viewerId.equals(targetMemberId))
        {
            throw error("对象不存在", 400, "IM_BAD_REQUEST");
        }
        Map<String, Object> out = new HashMap<>();
        out.put("targetMemberId", targetMemberId);
        out.put("reasons", Collections.emptyList());
        if (blockMapper.existsBetween(viewerId, targetMemberId) > 0)
        {
            return mode(out, "BLOCKED", false, ERR_BLOCKED);
        }
        // 开关关闭：与 master 一样谁都能发（拉黑除外），不给请求额度、不暴露请求行。
        if (!requestsOn()) return mode(out, "FREE", true, null);
        // 未成年人保护：与拉黑同一回答（同样的键、同样的值），不暴露对方年龄。
        if (minorDenied(viewerId, targetMemberId))
        {
            return mode(out, "BLOCKED", false, ERR_BLOCKED);
        }
        List<String> reasons = relationReasons(viewerId, targetMemberId);
        long lo = Math.min(viewerId, targetMemberId), hi = Math.max(viewerId, targetMemberId);
        ImConversation conversation = conversationMapper.selectByTypeAndBizKey(ImConversation.TYPE_SINGLE, lo + "_" + hi);
        if (conversation != null)
        {
            out.put("conversationId", conversation.getId());
            ImDmRequest request = requestMapper.selectByConversation(conversation.getId());
            if (request != null && !ImDmRequest.STATUS_ACCEPTED.equals(request.getStatus()) && reasons.isEmpty())
            {
                out.put("request", project(request, viewerId));
                return viewerId.equals(request.getRequesterId())
                        ? mode(out, "REQUEST_PENDING", false, ERR_REQUEST_NOT_ACCEPTED)
                        : mode(out, "NEEDS_ACCEPT", false, ERR_REQUEST_NEEDS_ACCEPT);
            }
            if ((request != null && ImDmRequest.STATUS_ACCEPTED.equals(request.getStatus()))
                    || (request == null && messageMapper.countUserMessages(conversation.getId()) > 0))
            {
                reasons.add(REASON_EXISTING_CONVERSATION);
            }
        }
        out.put("reasons", reasons);
        if (!reasons.isEmpty()) return mode(out, "FREE", true, null);
        int used = requestMapper.countRecentByRequester(viewerId, REQUEST_WINDOW_HOURS);
        Map<String, Object> limits = new HashMap<>();
        limits.put("textOnly", true);
        limits.put("linksAllowed", false);
        limits.put("maxLength", MAX_REQUEST_LENGTH);
        limits.put("remainingInWindow", Math.max(0, MAX_REQUESTS_PER_WINDOW - used));
        limits.put("windowHours", REQUEST_WINDOW_HOURS);
        out.put("requestLimits", limits);
        return used >= MAX_REQUESTS_PER_WINDOW ? mode(out, "REQUEST", false, ERR_REQUEST_RATE_LIMITED)
                : mode(out, "REQUEST", true, null);
    }

    @Override
    public Map<String, Object> describeConversation(Long viewerId, Long conversationId)
    {
        if (viewerId == null || conversationId == null || !requestsOn()) return null;
        return project(requestMapper.selectByConversation(conversationId), viewerId);
    }

    @Override
    public Map<Long, Map<String, Object>> describeConversations(Long viewerId, List<Long> conversationIds)
    {
        Map<Long, Map<String, Object>> out = new HashMap<>();
        if (viewerId == null || conversationIds == null || conversationIds.isEmpty() || !requestsOn()) return out;
        List<ImDmRequest> rows = requestMapper.selectForViewer(viewerId, conversationIds);
        if (rows == null) return out;
        for (ImDmRequest row : rows)
        {
            Map<String, Object> projected = project(row, viewerId);
            if (projected != null) out.put(row.getConversationId(), projected);
        }
        return out;
    }

    @Override
    public List<Map<String, Object>> listRequests(Long viewerId, String box)
    {
        if (viewerId == null || viewerId <= 0) throw error("请先登录", 401, "IM_LOGIN_REQUIRED");
        boolean incoming = box == null || box.isEmpty() || "incoming".equals(box);
        if (!incoming && !"outgoing".equals(box)) throw error("box 只能是 incoming 或 outgoing", 400, "IM_BAD_REQUEST");
        if (!requestsOn()) return new ArrayList<>();
        List<Map<String, Object>> rows = requestMapper.selectInbox(viewerId, incoming, INBOX_LIMIT);
        List<Map<String, Object>> out = new ArrayList<>();
        if (rows == null) return out;
        for (Map<String, Object> row : rows)
        {
            Map<String, Object> copy = new HashMap<>(row);
            copy.put("role", incoming ? "RECIPIENT" : "REQUESTER");
            // 请求方看不到「已拒绝」，与发送时的统一回答一致。
            if (!incoming) copy.put("status", ImDmRequest.STATUS_PENDING);
            out.add(copy);
        }
        return out;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void accept(Long viewerId, Long conversationId)
    {
        ImDmRequest request = lockOwnIncoming(viewerId, conversationId);
        if (ImDmRequest.STATUS_ACCEPTED.equals(request.getStatus())) return;
        if (requestMapper.transition(request.getId(),
                Arrays.asList(ImDmRequest.STATUS_PENDING, ImDmRequest.STATUS_DECLINED),
                ImDmRequest.STATUS_ACCEPTED, viewerId, ImDmRequest.SOURCE_RECIPIENT) != 1)
        {
            throw error("消息请求状态已变化，请刷新后重试", 409, ERR_REQUEST_FORBIDDEN);
        }
        // 拒绝时隐藏过会话：接受后恢复到收件人的会话列表（addUnread 的 SET 会置 deleted=0）。
        memberMapper.addUnread(conversationId, viewerId, 0);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void decline(Long viewerId, Long conversationId)
    {
        ImDmRequest request = lockOwnIncoming(viewerId, conversationId);
        if (ImDmRequest.STATUS_DECLINED.equals(request.getStatus())) return;
        if (ImDmRequest.STATUS_ACCEPTED.equals(request.getStatus()))
        {
            throw error("已接受的会话不能再拒绝，可以拉黑或删除会话", 409, ERR_REQUEST_FORBIDDEN);
        }
        if (requestMapper.transition(request.getId(), Collections.singletonList(ImDmRequest.STATUS_PENDING),
                ImDmRequest.STATUS_DECLINED, viewerId, ImDmRequest.SOURCE_RECIPIENT) != 1)
        {
            throw error("消息请求状态已变化，请刷新后重试", 409, ERR_REQUEST_FORBIDDEN);
        }
        memberMapper.markDeleted(conversationId, viewerId);
    }

    /** 锁序与 send 一致：会话行 → 请求行 → 成员行。只有收件人能处理；其他人一律 404，不确认请求存在。 */
    private ImDmRequest lockOwnIncoming(Long viewerId, Long conversationId)
    {
        if (viewerId == null || viewerId <= 0) throw error("请先登录", 401, "IM_LOGIN_REQUIRED");
        if (conversationId == null || conversationId <= 0) throw error("会话不存在", 400, "IM_BAD_REQUEST");
        // 开关关闭时请求不生效、列表为空：接受/拒绝与「没有请求」同一回答，零写入（不隐藏、不恢复会话）。
        if (!requestsOn()) throw error("消息请求不存在", 404, ERR_REQUEST_NOT_FOUND);
        conversationMapper.selectImConversationByIdForUpdate(conversationId);
        ImDmRequest request = requestMapper.selectByConversationForUpdate(conversationId);
        // 发起人已注销而收尾的请求：与「没有请求」同一回答，不能再被接受
        if (request == null || !viewerId.equals(request.getRecipientId())
                || ImDmRequest.SOURCE_ACCOUNT_DELETED.equals(request.getDecisionSource()))
        {
            throw error("消息请求不存在", 404, ERR_REQUEST_NOT_FOUND);
        }
        return request;
    }

    private void checkSlowMode(ImConversation conversation, Long senderId)
    {
        if (groupExtrasGate == null || !groupExtrasGate.isEnabled()) return;
        Integer seconds = extrasMapper.selectSlowModeSeconds(conversation.getId());
        if (seconds == null || seconds <= 0 || groupAdminPolicy.isAdmin(conversation, senderId)) return;
        Long wait = messageMapper.selectSlowModeRetryAfter(conversation.getId(), senderId, seconds);
        if (wait != null && wait > 0)
        {
            Map<String, Object> data = new HashMap<>();
            data.put("retryAfterSeconds", wait);
            data.put("slowModeSeconds", seconds);
            throw error("慢速模式已开启，请 " + wait + " 秒后再发", 429, ERR_SLOW_MODE).setData(data);
        }
    }

    private Map<String, Object> project(ImDmRequest request, Long viewerId)
    {
        if (request == null || ImDmRequest.STATUS_ACCEPTED.equals(request.getStatus())) return null;
        boolean requester = viewerId.equals(request.getRequesterId());
        if (!requester && !viewerId.equals(request.getRecipientId())) return null;
        Map<String, Object> out = new HashMap<>();
        out.put("requestId", request.getId());
        out.put("conversationId", request.getConversationId());
        out.put("role", requester ? "REQUESTER" : "RECIPIENT");
        out.put("status", requester ? ImDmRequest.STATUS_PENDING : request.getStatus());
        out.put("createTime", request.getCreateTime());
        return out;
    }

    private List<String> relationReasons(Long a, Long b)
    {
        List<String> reasons = new ArrayList<>();
        if (requestMapper.countMutualFollow(a, b) > 0) reasons.add(REASON_MUTUAL_FOLLOW);
        if (sameClub(a, b)) reasons.add(REASON_SAME_CLUB);
        if (requestMapper.countSharedTeam(a, b) > 0) reasons.add(REASON_SAME_TEAM);
        return reasons;
    }

    private boolean sameClub(Long a, Long b)
    {
        return requestMapper.countSharedClub(a, b) > 0;
    }

    @Override
    public boolean appearsBlocked(Long viewerId, Long targetMemberId)
    {
        if (viewerId == null || targetMemberId == null || viewerId <= 0 || targetMemberId <= 0) return false;
        return requestsOn() && minorDenied(viewerId, targetMemberId);
    }

    /** 开关缺失（未注入）、配置缺行或读失败都按关。 */
    private boolean requestsOn()
    {
        return messageRequestGate != null && messageRequestGate.isEnabled();
    }

    /** 收件人是未成年人且发送方不是同俱乐部成员。 */
    private boolean minorDenied(Long senderId, Long recipientId)
    {
        return isMinor(recipientId) && !sameClub(senderId, recipientId);
    }

    /** 未成年只按账号自填出生日期判定；未填（UNKNOWN）不按未成年处理。 */
    private boolean isMinor(Long memberId)
    {
        AgeBand band = minorProtectionService.ageBand(memberId);
        return band != null && band.isMinor();
    }

    static boolean containsLink(String content)
    {
        return content != null && LINK.matcher(content).find();
    }

    private static Map<String, Object> mode(Map<String, Object> out, String mode, boolean canSend, String errorCode)
    {
        out.put("mode", mode);
        out.put("canSend", canSend);
        out.put("errorCode", errorCode);
        return out;
    }

    /**
     * 未成年人保护的拒绝：与 ImServiceImpl 的拉黑拒绝逐字段相同（同一文案、不设 code、不带 errorCode），
     * 不能被区分出来。不要在这里加任何能区分原因的字段或日志文案给用户。
     */
    static ServiceException sameAsBlocked()
    {
        return new ServiceException(BLOCKED_MESSAGE);
    }

    static ServiceException error(String message, int code, String errorCode)
    {
        return new ServiceException(message, code).setDetailMessage(errorCode);
    }
}
