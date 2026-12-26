package com.chengyinhub.business.service.impl;

import java.text.SimpleDateFormat;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.chengyinhub.business.domain.ImConversation;
import com.chengyinhub.business.domain.ImMessage;
import com.chengyinhub.business.domain.ImMessagePin;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.mapper.ImConversationMapper;
import com.chengyinhub.business.mapper.ImGroupExtrasMapper;
import com.chengyinhub.business.mapper.ImMessageMapper;
import com.chengyinhub.business.service.IImGroupExtrasService;
import com.chengyinhub.business.service.IImService;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.business.service.support.ImGroupAdminPolicy;
import com.chengyinhub.common.exception.ServiceException;

/**
 * 群聊扩展实现（业主 12-19 决定 #47）。
 *
 * <p>所有写操作先锁会话行（与 send / 关群同一把锁），再核实时群成员资格（俱乐部/队伍/局关系为真源），
 * 然后用带条件的单行 UPDATE 落库：窗口、发送者、状态任一不满足都是 0 行，不会误改。
 * 编辑/撤回原文写入 im_message_revision，只给审核用，不回给用户。
 *
 * <p>编辑/撤回/置顶/取消置顶都用 READ COMMITTED：先普通读消息找到会话，再锁会话行，再在锁内重读消息。
 * RR 下第一次普通读就定了快照，锁内重读仍是旧版本（刚撤回的消息还能被置顶、审计记下旧原文）；
 * RC + 绕过一级缓存的重读能看到锁前已提交的变化。不对消息加锁读，保持「会话 → 消息」不与媒体审核的
 * 「消息 → 会话」形成环：唯一会被媒体审核锁住的是待审图片，撤回直接拒绝待审图片（见 recall）。
 */
@Service
public class ImGroupExtrasServiceImpl implements IImGroupExtrasService
{
    @Autowired
    private IImService imService;
    @Autowired
    private ImConversationMapper conversationMapper;
    @Autowired
    private ImMessageMapper messageMapper;
    @Autowired
    private ImGroupExtrasMapper extrasMapper;
    @Autowired
    private ImGroupAdminPolicy groupAdminPolicy;
    @Autowired
    private IUmsMemberService umsMemberService;
    @Autowired
    private IWxContentSecurityService wxContentSecurityService;
    /** 总开关 feature.flag.imGroupExtras;未装配按关。 */
    @Autowired(required = false)
    private ImGroupExtrasFeatureGate featureGate;

    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public ImMessage edit(Long memberId, Long messageId, String content)
    {
        requireOn();
        String text = content == null ? "" : content.trim();
        if (text.isEmpty()) throw error("内容不能为空", 400, ERR_BAD_REQUEST);
        if (text.length() > MAX_EDIT_LENGTH) throw error("内容不能超过 " + MAX_EDIT_LENGTH + " 字", 400, ERR_BAD_REQUEST);
        GroupMessage target = lockGroupMessage(memberId, messageId);
        ImMessage message = target.message;
        if (!memberId.equals(message.getSenderId())) throw error("只能编辑自己发送的消息", 403, ERR_NOT_SENDER);
        if (!Integer.valueOf(ImMessage.MSG_TEXT).equals(message.getMsgType()))
        {
            throw error("只能编辑文字消息", 400, ERR_EDIT_TEXT_ONLY);
        }
        if (!Integer.valueOf(ImMessage.STATUS_NORMAL).equals(message.getStatus()))
        {
            throw error("该消息当前不能编辑", 409, ERR_MESSAGE_STATE);
        }
        String rejected = wxContentSecurityService.checkText(text, openidOf(memberId));
        if (rejected != null) throw error(rejected, 400, ERR_CONTENT_REJECTED);

        JSONObject extra = parseObject(message.getExtraJson());
        extra.put("edited", true);
        extra.put("editedAt", now());
        extra.put("editCount", extra.getIntValue("editCount") + 1);
        if (messageMapper.updateEditedText(messageId, memberId, text, extra.toJSONString(), EDIT_WINDOW_SECONDS) != 1)
        {
            throw error("消息发送超过 " + (EDIT_WINDOW_SECONDS / 60) + " 分钟，不能再编辑", 409, ERR_EDIT_WINDOW);
        }
        extrasMapper.insertRevision(messageId, message.getConversationId(), memberId, "EDIT", "SENDER",
                message.getContent(), message.getExtraJson(), text);
        return withSender(messageMapper.selectImMessageById(messageId), new HashMap<>());
    }

    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public ImMessage recall(Long memberId, Long messageId)
    {
        requireOn();
        GroupMessage target = lockGroupMessage(memberId, messageId);
        ImMessage message = target.message;
        if (message.getSenderId() == null || message.getSenderId() <= 0)
        {
            throw error("系统消息不能撤回", 403, ERR_NOT_SENDER);
        }
        if (Integer.valueOf(ImMessage.STATUS_RECALLED).equals(message.getStatus()))
        {
            return withSender(message, new HashMap<>());   // 重复撤回：返回当前终态，不重复留痕
        }
        if (!Integer.valueOf(ImMessage.STATUS_NORMAL).equals(message.getStatus()))
        {
            throw error("该消息当前不能撤回", 409, ERR_MESSAGE_STATE);
        }
        // 待审图片：审核回调（消息行 → 会话行）稍后还会改这一行并给收件人加未读，撤回在这里与它反向加锁、
        // 撤回后还会被「通过」重新计未读。审核出结果前不允许撤回（别人本来也看不到它）。
        if (Integer.valueOf(ImMessage.MSG_IMAGE).equals(message.getMsgType())
                && !Integer.valueOf(1).equals(message.getCheckStatus()))
        {
            throw error("图片还在审核中，审核完成后才能撤回", 409, ERR_MESSAGE_STATE);
        }
        boolean sender = memberId.equals(message.getSenderId());
        boolean admin = groupAdminPolicy.isAdmin(target.conversation, memberId);
        if (!sender && !admin) throw error("只能撤回自己发送的消息", 403, ERR_NOT_SENDER);
        String role = admin && !sender ? "ADMIN" : "SENDER";
        JSONObject extra = new JSONObject();
        extra.put("recalled", true);
        extra.put("recalledAt", now());
        extra.put("recalledBy", role);
        int rows = admin
                ? messageMapper.recallByAdmin(messageId, message.getConversationId(), extra.toJSONString())
                : messageMapper.recallBySender(messageId, memberId, extra.toJSONString(), RECALL_WINDOW_SECONDS);
        if (rows != 1)
        {
            throw admin ? error("该消息当前不能撤回", 409, ERR_MESSAGE_STATE)
                    : error("消息发送超过 " + (RECALL_WINDOW_SECONDS / 60) + " 分钟，不能再撤回", 409, ERR_RECALL_WINDOW);
        }
        extrasMapper.insertRevision(messageId, message.getConversationId(), memberId, "RECALL", role,
                message.getContent(), message.getExtraJson(), null);
        extrasMapper.deletePin(message.getConversationId(), messageId);
        return withSender(messageMapper.selectImMessageById(messageId), new HashMap<>());
    }

    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public ImMessagePin pin(Long memberId, Long messageId)
    {
        requireOn();
        GroupMessage target = lockGroupMessage(memberId, messageId);
        requireAdmin(target.conversation, memberId);
        ImMessage message = target.message;
        boolean pendingImage = Integer.valueOf(ImMessage.MSG_IMAGE).equals(message.getMsgType())
                && !Integer.valueOf(1).equals(message.getCheckStatus());
        if (!Integer.valueOf(ImMessage.STATUS_NORMAL).equals(message.getStatus()) || pendingImage)
        {
            throw error("该消息当前不能置顶", 409, ERR_MESSAGE_STATE);
        }
        Long conversationId = message.getConversationId();
        ImMessagePin existing = extrasMapper.selectPin(conversationId, messageId);
        if (existing == null)
        {
            if (extrasMapper.countPins(conversationId) >= MAX_PINS)
            {
                throw error("每个群最多置顶 " + MAX_PINS + " 条消息", 409, ERR_PIN_LIMIT);
            }
            ImMessagePin pin = new ImMessagePin();
            pin.setConversationId(conversationId);
            pin.setMessageId(messageId);
            pin.setPinnedBy(memberId);
            try
            {
                extrasMapper.insertPin(pin);
            }
            catch (DuplicateKeyException ignored)
            {
                // 会话行锁下不应出现；兜底按幂等处理。
            }
            existing = extrasMapper.selectPin(conversationId, messageId);
        }
        if (existing != null) existing.setMessage(withSender(message, new HashMap<>()));
        return existing;
    }

    @Override
    @Transactional(isolation = Isolation.READ_COMMITTED, rollbackFor = Exception.class)
    public void unpin(Long memberId, Long messageId)
    {
        requireOn();
        GroupMessage target = lockGroupMessage(memberId, messageId);
        requireAdmin(target.conversation, memberId);
        extrasMapper.deletePin(target.message.getConversationId(), messageId);
    }

    @Override
    public List<ImMessagePin> listPins(Long memberId, Long conversationId)
    {
        requireOn();
        imService.requireActiveGroupMembership(memberId, conversationId);
        List<ImMessagePin> pins = extrasMapper.selectPins(conversationId, MAX_PINS);
        List<ImMessagePin> out = new ArrayList<>();
        if (pins == null) return out;
        Map<Long, UmsMember> senders = new HashMap<>();
        for (ImMessagePin pin : pins)
        {
            ImMessage message = messageMapper.selectImMessageById(pin.getMessageId());
            if (message == null || !conversationId.equals(message.getConversationId())
                    || !Integer.valueOf(ImMessage.STATUS_NORMAL).equals(message.getStatus()))
            {
                continue;
            }
            pin.setMessage(withSender(message, senders));
            out.add(pin);
        }
        return out;
    }

    @Override
    public Map<String, Object> search(Long memberId, Long conversationId, String keyword, Long senderId,
                                      String fromDate, String toDate, Long cursorId, Integer size)
    {
        requireOn();
        imService.requireActiveGroupMembership(memberId, conversationId);
        String kw = keyword == null ? "" : keyword.trim();
        if (kw.length() > MAX_KEYWORD_LENGTH)
        {
            throw error("关键词不能超过 " + MAX_KEYWORD_LENGTH + " 字", 400, ERR_BAD_REQUEST);
        }
        Long sender = senderId != null && senderId > 0 ? senderId : null;
        LocalDate from = parseDate(fromDate);
        LocalDate to = parseDate(toDate);
        if (kw.isEmpty() && sender == null && from == null && to == null)
        {
            throw error("请输入关键词，或选择发送者/日期", 400, ERR_BAD_REQUEST);
        }
        if (from != null && to != null && from.isAfter(to))
        {
            throw error("开始日期不能晚于结束日期", 400, ERR_BAD_REQUEST);
        }
        int pageSize = size == null || size <= 0 ? 20 : Math.min(size, 50);
        List<ImMessage> rows = messageMapper.searchGroupMessages(conversationId, memberId,
                kw.isEmpty() ? null : escapeLike(kw), sender,
                from == null ? null : from + " 00:00:00", to == null ? null : to.plusDays(1) + " 00:00:00",
                cursorId, pageSize + 1);
        boolean hasMore = rows.size() > pageSize;
        List<ImMessage> page = hasMore ? new ArrayList<>(rows.subList(0, pageSize)) : rows;
        Map<Long, UmsMember> senders = new HashMap<>();
        for (ImMessage message : page) withSender(message, senders);
        Map<String, Object> out = new HashMap<>();
        out.put("list", page);
        out.put("hasMore", hasMore);
        out.put("nextCursor", page.isEmpty() ? null : page.get(page.size() - 1).getId());
        return out;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> setSlowMode(Long memberId, Long conversationId, Integer seconds)
    {
        requireOn();
        if (seconds == null || seconds < 0 || seconds > MAX_SLOW_MODE_SECONDS)
        {
            throw error("慢速模式间隔须在 0～" + MAX_SLOW_MODE_SECONDS + " 秒之间", 400, ERR_BAD_REQUEST);
        }
        ImConversation conversation = lockActiveGroup(memberId, conversationId);
        requireAdmin(conversation, memberId);
        extrasMapper.upsertSlowMode(conversationId, seconds, memberId);
        return settings(memberId, conversationId);
    }

    @Override
    public Map<String, Object> settings(Long memberId, Long conversationId)
    {
        requireOn();
        imService.requireActiveGroupMembership(memberId, conversationId);
        ImConversation conversation = conversationMapper.selectImConversationById(conversationId);
        Integer seconds = extrasMapper.selectSlowModeSeconds(conversationId);
        int slowMode = seconds == null ? 0 : seconds;
        boolean admin = groupAdminPolicy.isAdmin(conversation, memberId);
        long retryAfter = 0L;
        if (slowMode > 0 && !admin)
        {
            Long wait = messageMapper.selectSlowModeRetryAfter(conversationId, memberId, slowMode);
            retryAfter = wait == null ? 0L : Math.max(0L, wait);
        }
        Map<String, Object> out = new HashMap<>();
        out.put("conversationId", conversationId);
        out.put("slowModeSeconds", slowMode);
        out.put("viewerIsAdmin", admin);
        out.put("viewerRetryAfterSeconds", retryAfter);
        out.put("editWindowSeconds", EDIT_WINDOW_SECONDS);
        out.put("recallWindowSeconds", RECALL_WINDOW_SECONDS);
        out.put("maxPins", MAX_PINS);
        out.put("maxSlowModeSeconds", MAX_SLOW_MODE_SECONDS);
        return out;
    }

    // ===== 内部 =====

    private static final class GroupMessage
    {
        final ImConversation conversation;
        final ImMessage message;
        GroupMessage(ImConversation conversation, ImMessage message) { this.conversation = conversation; this.message = message; }
    }

    /** 锁会话行 → 核实时群成员 → 在锁内回读消息，保证后续判定看到的是最新状态。 */
    private GroupMessage lockGroupMessage(Long memberId, Long messageId)
    {
        if (memberId == null || memberId <= 0) throw error("请先登录", 401, "IM_LOGIN_REQUIRED");
        if (messageId == null || messageId <= 0) throw error("消息不存在", 404, ERR_NOT_FOUND);
        ImMessage observed = messageMapper.selectImMessageById(messageId);
        if (observed == null) throw error("消息不存在", 404, ERR_NOT_FOUND);
        ImConversation conversation = lockActiveGroup(memberId, observed.getConversationId());
        // 锁内重读：不走一级缓存（锁前同 id 已读过），READ COMMITTED 下看到锁前已提交的撤回/编辑。
        ImMessage current = messageMapper.selectImMessageByIdLatest(messageId);
        if (current == null || !conversation.getId().equals(current.getConversationId()))
        {
            throw error("消息不存在", 404, ERR_NOT_FOUND);
        }
        return new GroupMessage(conversation, current);
    }

    private ImConversation lockActiveGroup(Long memberId, Long conversationId)
    {
        if (conversationId == null || conversationId <= 0) throw error("群聊不存在", 404, ERR_NOT_GROUP);
        ImConversation conversation = conversationMapper.selectImConversationByIdForUpdate(conversationId);
        if (conversation == null || !Integer.valueOf(ImConversation.TYPE_GROUP).equals(conversation.getType()))
        {
            // 不在任何群里：单聊、系统、客服会话都不支持这些操作。外人也拿到同一回答，不确认会话存在。
            throw error("只有群聊消息支持该操作", 400, ERR_NOT_GROUP);
        }
        imService.requireActiveGroupMembership(memberId, conversationId);
        return conversation;
    }

    private void requireAdmin(ImConversation conversation, Long memberId)
    {
        if (!groupAdminPolicy.isAdmin(conversation, memberId))
        {
            throw error("只有群管理员可以执行该操作", 403, ERR_ADMIN_REQUIRED);
        }
    }

    private ImMessage withSender(ImMessage message, Map<Long, UmsMember> cache)
    {
        if (message == null || message.getSenderId() == null || message.getSenderId() <= 0
                || message.isDeletedMessage()) return message; // 注销清空的消息不带名字与头像
        Long sid = message.getSenderId();
        if (!cache.containsKey(sid)) cache.put(sid, umsMemberService.selectUmsMemberById(sid));
        UmsMember u = cache.get(sid);
        if (u != null)
        {
            message.setSenderName(u.getNickname() != null ? u.getNickname() : u.getName());
            message.setSenderAvatar(u.getAvatar());
        }
        return message;
    }

    private String openidOf(Long memberId)
    {
        try
        {
            UmsMember m = umsMemberService.selectUmsMemberById(memberId);
            return m == null ? null : m.getWxOpenId();
        }
        catch (Exception e)
        {
            return null;
        }
    }

    private static JSONObject parseObject(String json)
    {
        if (json == null || json.trim().isEmpty()) return new JSONObject();
        try
        {
            JSONObject parsed = JSON.parseObject(json);
            return parsed == null ? new JSONObject() : parsed;
        }
        catch (RuntimeException e)
        {
            return new JSONObject();
        }
    }

    static LocalDate parseDate(String value)
    {
        if (value == null || value.trim().isEmpty()) return null;
        try
        {
            return LocalDate.parse(value.trim());
        }
        catch (DateTimeParseException e)
        {
            throw error("日期格式应为 yyyy-MM-dd", 400, ERR_BAD_REQUEST);
        }
    }

    /** LIKE 转义：XML 里用 escape '!'。 */
    static String escapeLike(String keyword)
    {
        return keyword.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }

    private static String now()
    {
        return new SimpleDateFormat("yyyy-MM-dd HH:mm:ss").format(new Date());
    }

    /** 每个群聊扩展入口的第一步:开关关着就拒绝,不做内容审核、不锁行、不写库。 */
    private void requireOn()
    {
        if (featureGate == null || !featureGate.isEnabled())
        {
            throw error("群聊扩展功能暂未开放", 404, ERR_GROUP_EXTRAS_OFF);
        }
    }

    private static ServiceException error(String message, int code, String errorCode)
    {
        return new ServiceException(message, code).setDetailMessage(errorCode);
    }
}
