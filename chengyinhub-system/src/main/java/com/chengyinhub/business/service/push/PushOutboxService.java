package com.chengyinhub.business.service.push;

import com.chengyinhub.business.domain.AppPushOutbox;
import com.chengyinhub.business.mapper.AppDevicePushTokenMapper;
import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import com.chengyinhub.system.service.ISysConfigService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 业务侧唯一入口:在业务自己的事务里往 app_push_outbox 写一行,绝不调用苹果,绝不让业务事务失败。
 *
 * <p>写入包在 NESTED(保存点)里:发件箱写失败只回滚到保存点,外层退款/报名/发消息照常提交;异常在这里吞掉并留日志
 * (只记事件类型与异常类名,不记文案)。外层事务回滚时,这一行随之消失,所以回滚的业务不会有推送。
 *
 * <p>开关 feature.flag.apnsPush 关时一行都不写。会员自己的类型开关在发送时判断(见 {@link ApnsPushSender})。
 */
@Service
public class PushOutboxService
{
    private static final Logger log = LoggerFactory.getLogger(PushOutboxService.class);

    public static final String FLAG_KEY = "feature.flag.apnsPush";

    public static final String TYPE_EVENT = "EVENT";
    public static final String TYPE_ORDER = "ORDER";
    public static final String TYPE_CHAT = "CHAT";

    public static final String KIND_BEFORE_START = "BEFORE_START";
    public static final String KIND_WAITLIST_OFFER = "WAITLIST_OFFER";
    public static final String KIND_SIGNUP_SUCCESS = "SIGNUP_SUCCESS";
    public static final String KIND_REFUND = "REFUND";
    public static final String KIND_IM_MESSAGE = "IM_MESSAGE";

    /** 与微信订阅消息同一落地页(WxSubscribeMsgServiceImpl.ORDER_PAGE)。 */
    public static final String ORDER_PAGE = "subpackageMember/order/order";
    public static final String CHAT_PAGE = "subpackageB/pages/im/chat/index";
    public static final String SIGNUP_PAGE = "pages/activity/baoming/baoming";

    public static final long ORDER_TTL_SECONDS = 24L * 3600;
    public static final long CHAT_TTL_SECONDS = 3600;
    public static final int CHAT_QUIET_SECONDS = 30;

    static final Set<String> PREFERENCE_KEYS = Set.of("eventReminders", "orders", "chat");

    @Autowired
    private AppPushOutboxMapper mapper;

    @Autowired
    private AppDevicePushTokenMapper tokenMapper;

    @Autowired
    private ISysConfigService configService;

    private TransactionTemplate nested;

    @Autowired(required = false)
    void setTransactionManager(PlatformTransactionManager transactionManager)
    {
        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_NESTED);
        this.nested = template;
    }

    public boolean enabled()
    {
        try
        {
            String v = configService.selectConfigByKey(FLAG_KEY);
            return "true".equalsIgnoreCase(v) || "1".equals(v);
        }
        catch (Throwable failure)
        {
            log.warn("[推送] 读取开关失败,本次不写发件箱 reason={}", failure.getClass().getSimpleName());
            return false;
        }
    }

    // ---- 业务事件(只写行) ----

    /**
     * 出发前提醒:同一 24 小时窗口;开始时间一过就作废。
     * 锁屏正文「今天/明天 HH:mm 开始 · 集合点」在发送时按活动时区现算(见 {@link BeforeStartText}),这里只存原料。
     *
     * <p>标题取报名单自己的活动名;为空时取活动(owner_type=2)或主题(owner_type=1)的名称;再为空才用票名。
     * 活动 id 只在活动票(owner_type=2)上有,主题票不带。
     */
    public void enqueueBeforeStart(Long ticketId, Long ownerType, Long ownerId, Long memberId, String signupTitle,
                                   String ticketName, java.util.Date startsAt, String meetingPoint)
    {
        long ttl = secondsUntil(startsAt);
        if (ticketId == null || ttl <= 0 || memberId == null || memberId <= 0) return;
        guarded(KIND_BEFORE_START, () -> {
            AppPushOutbox row = new AppPushOutbox();
            row.setEventKey("before-start:" + ticketId + ":" + memberId);
            row.setMemberId(memberId);
            row.setPushType(TYPE_EVENT);
            row.setKind(KIND_BEFORE_START);
            row.setTitle(BeforeStartText.title(startReminderTitle(signupTitle, ownerType, ownerId, ticketName)));
            row.setBody("");
            row.setPage(ORDER_PAGE);
            row.setActivityId(Long.valueOf(2L).equals(ownerType) ? ownerId : null);
            row.setTicketId(ticketId);
            row.setStartsAtMs(startsAt.getTime());
            row.setPlaceName(BeforeStartText.place(meetingPoint));
            mapper.insertIgnore(row, ttl);
        });
    }

    /** 报名单活动名 → 活动/主题名称 → 票名。票名(如「早鸟票」)只是最后的兜底。 */
    String startReminderTitle(String signupTitle, Long ownerType, Long ownerId, String ticketName)
    {
        if (signupTitle != null && !signupTitle.isBlank()) return signupTitle;
        if (ownerId != null && (Long.valueOf(1L).equals(ownerType) || Long.valueOf(2L).equals(ownerType)))
        {
            String event = mapper.selectEventTitle(ownerType, ownerId);
            if (event != null && !event.isBlank()) return event;
        }
        return ticketName;
    }

    /** 候补/主持预约给到名额:截止时间一过就作废。title/content 与站内通知同一句;键 = 候补行 + 截止时刻。 */
    public void enqueueWaitlistOffer(Long entryId, Long memberId, Long activityId, Long ticketId,
                                     String title, String content, java.util.Date deadline)
    {
        long ttl = secondsUntil(deadline);
        if (entryId == null || activityId == null || ticketId == null || ttl <= 0) return;
        enqueue(TYPE_EVENT, KIND_WAITLIST_OFFER, "waitlist-offer:" + entryId + ":" + deadline.getTime() / 1000,
                memberId, title, content, SIGNUP_PAGE + "?activityId=" + activityId + "&ticketId=" + ticketId, ttl);
    }

    /** 报名成功(付款成功后),键与站内信原意图同一报名单。 */
    public void enqueueSignupSuccess(Long registrationId, Long memberId, String activityTitle)
    {
        if (registrationId == null) return;
        enqueue(TYPE_ORDER, KIND_SIGNUP_SUCCESS, "signup:" + registrationId, memberId,
                "报名成功", clip(activityTitle, 60) + " 报名成功", ORDER_PAGE, ORDER_TTL_SECONDS);
    }

    /** 退款到账终态,与站内信同一句。 */
    public void enqueueRefund(Long refundId, Long memberId, String amount)
    {
        if (refundId == null) return;
        String body = amount != null && !amount.isEmpty()
                ? "退款 ¥" + amount + " 已退回，到账时间以支付渠道通知为准。"
                : "你的订单退款已处理，到账时间以支付渠道通知为准。";
        enqueue(TYPE_ORDER, KIND_REFUND, "refund:" + refundId, memberId, "退款已处理", body, ORDER_PAGE, ORDER_TTL_SECONDS);
    }

    /**
     * 新聊天消息:收件人按 {@link ChatPushPlanner} 的规则选;每个会员每个会话 30 秒内最多一行。锁屏只有
     * 「昵称/群名 + 发来一条消息」,消息正文不进发件箱。
     */
    public void enqueueChat(ChatPushPlanner.Plan plan)
    {
        if (plan == null || plan.recipients().isEmpty()) return;
        guarded(KIND_IM_MESSAGE, () -> {
            for (Long recipient : plan.recipients())
            {
                AppPushOutbox row = new AppPushOutbox();
                row.setEventKey("im:" + plan.messageId() + ":" + recipient);
                row.setMemberId(recipient);
                row.setPushType(TYPE_CHAT);
                row.setKind(KIND_IM_MESSAGE);
                row.setTitle("");
                row.setBody(plan.lockScreenText());
                row.setPage(plan.page());
                row.setConversationId(plan.conversationId());
                row.setMessageId(plan.messageId());
                row.setCollapseId("im-" + plan.conversationId());
                mapper.insertChatIfQuiet(row, CHAT_TTL_SECONDS, CHAT_QUIET_SECONDS);
            }
        });
    }

    private void enqueue(String type, String kind, String eventKey, Long memberId, String title, String body,
                         String page, long ttlSeconds)
    {
        if (memberId == null || memberId <= 0) return;
        guarded(kind, () -> {
            AppPushOutbox row = new AppPushOutbox();
            row.setEventKey(eventKey);
            row.setMemberId(memberId);
            row.setPushType(type);
            row.setKind(kind);
            row.setTitle(clip(title, 64));
            row.setBody(clip(body, 200));
            row.setPage(page);
            mapper.insertIgnore(row, ttlSeconds);
        });
    }

    /** 开关判断 + 保存点 + 吞异常。任何失败都不能让外层业务事务失败。 */
    private void guarded(String kind, Runnable write)
    {
        try
        {
            if (!enabled()) return;
            if (nested == null)
            {
                write.run();
            }
            else
            {
                nested.executeWithoutResult(status -> write.run());
            }
        }
        catch (Throwable failure)
        {
            log.warn("[推送] 发件箱写入失败,业务照常继续 kind={} reason={}", kind, failure.getClass().getSimpleName());
        }
    }

    // ---- 会员开关 ----

    /** 无行 = 全开。 */
    public Map<String, Boolean> preferences(Long memberId)
    {
        Map<String, Object> row = mapper.selectPreference(memberId);
        Map<String, Boolean> out = new LinkedHashMap<>();
        out.put("eventReminders", flag(row, "eventEnabled"));
        out.put("orders", flag(row, "orderEnabled"));
        out.put("chat", flag(row, "chatEnabled"));
        return out;
    }

    /** 部分更新:只收 eventReminders / orders / chat 三个布尔键,至少一个。 */
    public Map<String, Boolean> updatePreferences(Long memberId, Map<String, Object> body)
    {
        if (body == null || body.isEmpty() || !PREFERENCE_KEYS.containsAll(body.keySet())
                || body.values().stream().anyMatch(v -> !(v instanceof Boolean)))
        {
            throw new DevicePushTokenService.Rejected(400, "INVALID_BODY", "请求字段不合法");
        }
        Map<String, Boolean> merged = preferences(memberId);
        body.forEach((k, v) -> merged.put(k, (Boolean) v));
        mapper.upsertPreference(memberId, merged.get("eventReminders"), merged.get("orders"), merged.get("chat"));
        return preferences(memberId);
    }

    public boolean allows(Long memberId, String pushType)
    {
        Map<String, Boolean> prefs = preferences(memberId);
        switch (pushType)
        {
            case TYPE_EVENT: return prefs.get("eventReminders");
            case TYPE_ORDER: return prefs.get("orders");
            case TYPE_CHAT: return prefs.get("chat");
            default: return false;
        }
    }

    /** 账号注销:删令牌、发件箱(含未发出的)与开关。在注销事务里执行,失败即让注销失败重试。 */
    public void eraseMember(Long memberId)
    {
        tokenMapper.deleteByMember(memberId);
        mapper.deleteByMember(memberId);
        mapper.deletePreference(memberId);
    }

    private static boolean flag(Map<String, Object> row, String key)
    {
        if (row == null || row.get(key) == null) return true;
        Object v = row.get(key);
        if (v instanceof Boolean) return (Boolean) v;
        if (v instanceof Number) return ((Number) v).intValue() != 0;
        return !"0".equals(String.valueOf(v));
    }

    /** 距该时刻的整秒数;时刻缺失或已过返回 0(不写)。 */
    static long secondsUntil(java.util.Date when)
    {
        return when == null ? 0 : Math.max(0, (when.getTime() - System.currentTimeMillis()) / 1000);
    }

    static String clip(String text, int max)
    {
        if (text == null) return "";
        String trimmed = text.trim();
        if (trimmed.codePointCount(0, trimmed.length()) <= max) return trimmed;
        return trimmed.substring(0, trimmed.offsetByCodePoints(0, max));
    }

    static List<String> kinds()
    {
        return List.of(KIND_BEFORE_START, KIND_WAITLIST_OFFER, KIND_SIGNUP_SUCCESS, KIND_REFUND, KIND_IM_MESSAGE);
    }
}
