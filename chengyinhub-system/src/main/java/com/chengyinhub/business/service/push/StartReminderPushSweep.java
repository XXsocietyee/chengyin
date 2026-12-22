package com.chengyinhub.business.service.push;

import com.chengyinhub.business.mapper.AppPushOutboxMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Date;
import java.util.List;
import java.util.Map;

/**
 * 出发前提醒的推送扫描,只写发件箱,不发微信。
 *
 * <p>与微信出发提醒同一个 24 小时窗口、同一个触发任务(beforeStartNotifyTask),但用自己的查询:任何 mode 的票都算
 * (微信那边只扫 mode=1 的经典定向,保持不变);活动票要求活动已发布、未删除、未取消。每张票每人只有一行,由幂等键保证。
 * 票与报名都按 id 升序有界分页;某一行出错只跳过这一行,后面照常。
 */
@Service
public class StartReminderPushSweep
{
    private static final Logger log = LoggerFactory.getLogger(StartReminderPushSweep.class);
    static final long WINDOW_MILLIS = 24L * 3600 * 1000;
    static final int TICKET_PAGE = 200;
    static final int SIGNUP_PAGE = 200;

    @Autowired
    private AppPushOutboxMapper mapper;
    @Autowired
    private PushOutboxService outbox;

    public record Result(int tickets, int signups, int failed) { }

    public Result run(Date now)
    {
        if (!outbox.enabled()) return new Result(0, 0, 0);
        Date to = new Date(now.getTime() + WINDOW_MILLIS);
        int tickets = 0, signups = 0, failed = 0;
        long afterTicket = 0;
        while (true)
        {
            List<Map<String, Object>> page = mapper.selectStartReminderTickets(now, to, afterTicket, TICKET_PAGE);
            if (page == null || page.isEmpty()) break;
            long previous = afterTicket;
            for (Map<String, Object> t : page)
            {
                Long ticketId = asLong(t.get("ticketId"));
                if (ticketId == null || ticketId <= afterTicket) continue;
                afterTicket = ticketId;
                tickets++;
                long afterSignup = 0;
                while (true)
                {
                    List<Map<String, Object>> regs;
                    try
                    {
                        regs = mapper.selectPaidSignupsPage(ticketId, afterSignup, SIGNUP_PAGE);
                    }
                    catch (RuntimeException e)
                    {
                        failed++;
                        log.warn("[推送] 出发前提醒读报名失败,跳过该票 ticketId={} reason={}", ticketId, e.getClass().getSimpleName());
                        break;
                    }
                    if (regs == null || regs.isEmpty()) break;
                    long before = afterSignup;
                    for (Map<String, Object> r : regs)
                    {
                        Long id = asLong(r.get("id"));
                        if (id == null || id <= afterSignup) continue;
                        afterSignup = id;
                        signups++;
                        try
                        {
                            outbox.enqueueBeforeStart(ticketId, asLong(t.get("ownerType")), asLong(t.get("ownerId")),
                                    asLong(r.get("memberId")), (String) r.get("activityTitle"), (String) t.get("ticketName"),
                                    asDate(t.get("startTime")), (String) t.get("meetingPoint"));
                        }
                        catch (RuntimeException e)
                        {
                            failed++;
                            log.warn("[推送] 出发前提醒跳过一行 ticketId={} registrationId={} reason={}",
                                    ticketId, id, e.getClass().getSimpleName());
                        }
                    }
                    if (afterSignup <= before || regs.size() < SIGNUP_PAGE) break;
                }
            }
            if (afterTicket <= previous || page.size() < TICKET_PAGE) break;
        }
        log.info("[推送] 出发前提醒扫描 tickets={} signups={} failed={}", tickets, signups, failed);
        return new Result(tickets, signups, failed);
    }

    private static Long asLong(Object v)
    {
        if (v instanceof Number) return ((Number) v).longValue();
        if (v == null) return null;
        try { return Long.valueOf(v.toString()); } catch (NumberFormatException e) { return null; }
    }

    private static Date asDate(Object v)
    {
        if (v instanceof Date) return (Date) v;
        if (v instanceof java.time.LocalDateTime) return java.sql.Timestamp.valueOf((java.time.LocalDateTime) v);
        return null;
    }
}
