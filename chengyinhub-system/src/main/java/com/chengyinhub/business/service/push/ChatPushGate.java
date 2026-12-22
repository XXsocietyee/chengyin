package com.chengyinhub.business.service.push;

import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.function.LongSupplier;

/**
 * 聊天推送的会话级排除:这里说「不推」的会话,入箱(ChatPushPlanner,经 ImServiceImpl.send)和发送前复核
 * (ApnsPushSender)都一条不推。两处只调用 {@link #conversationExcluded},规则只写在这里。
 *
 * <p>当前规则:私信消息请求(#445 的 im_dm_request)处于 PENDING 或 DECLINED 的会话不推任何聊天消息——
 * 陌生人的第一条消息只是请求,收件人接受(ACCEPTED)之前不出现在锁屏上;拒绝之后也不推。
 * 不依赖 #445 先合并:库里没有 im_dm_request 表时什么都不排除(此时也不可能有请求);表在时按行判定,
 * 与 feature.flag.imMessageRequests 无关(有未接受的请求行就不推,偏保守)。
 *
 * <p>查询失败一律抛出:入箱路径整体跳过(不推),发送路径按 INTERNAL 退避重试——都不会在判不清时推出去。
 */
@Component
public class ChatPushGate
{
    /** 发送前复核命中排除时 app_push_outbox.last_error 的值。 */
    public static final String SKIP_REASON = "CHAT_CONVERSATION_EXCLUDED";
    /** 表不存在时多久再查一次 information_schema;存在时多久再确认一次。 */
    static final long ABSENT_RECHECK_MILLIS = 60_000L;
    static final long PRESENT_RECHECK_MILLIS = 600_000L;

    @Autowired
    private AppPushOutboxMapper outbox;

    private LongSupplier monotonicMillis = () -> System.nanoTime() / 1_000_000L;
    private volatile Boolean tablePresent;
    private volatile long checkedAt;

    public boolean conversationExcluded(Long conversationId)
    {
        if (conversationId == null) return false;
        if (!dmRequestTablePresent()) return false;
        try
        {
            Integer open = outbox.countDmRequestNotAccepted(conversationId);
            return open != null && open > 0;
        }
        catch (RuntimeException failure)
        {
            tablePresent = null;
            throw failure;
        }
    }

    private boolean dmRequestTablePresent()
    {
        long now = monotonicMillis.getAsLong();
        Boolean known = tablePresent;
        if (known != null && now - checkedAt < (known ? PRESENT_RECHECK_MILLIS : ABSENT_RECHECK_MILLIS)) return known;
        Integer n = outbox.countDmRequestTable();
        boolean present = n != null && n > 0;
        tablePresent = present;
        checkedAt = now;
        return present;
    }
}
