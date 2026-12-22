package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.CmsRegistration;
import com.chengyinhub.business.mapper.CmsRegistrationMapper;
import com.chengyinhub.business.mapper.RegistrationSeatInvitationMapper;
import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.CmsRegistrationServiceImpl;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Date;
import java.util.List;

/**
 * 路线票持有人的两条通知:路线停售、票快到期。走 {@link CommittedOfficialNoticeService} 的持久意图,
 * 同一张票同一件事只发一次;发不出去只告警,不影响停售本身。
 */
@Service
public class RouteTicketNoticeService {
    private static final Logger log = LoggerFactory.getLogger(RouteTicketNoticeService.class);
    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");
    static final int REMIND_DAYS = 7;

    private final CmsRegistrationMapper registrations;
    private final RegistrationSeatInvitationMapper seats;
    private final CommittedOfficialNoticeService notices;
    private final AlarmService alarm;
    private final TransactionTemplate transaction;

    public RouteTicketNoticeService(CmsRegistrationMapper registrations, RegistrationSeatInvitationMapper seats,
                                    CommittedOfficialNoticeService notices, AlarmService alarm,
                                    PlatformTransactionManager transactions) {
        this.registrations = registrations;
        this.seats = seats;
        this.notices = notices;
        this.alarm = alarm;
        this.transaction = new TransactionTemplate(transactions);
    }

    /** 停售提交之后调用。停售只挡新购,已付的票照常可玩(TopicRouteRuntimeServiceImpl#currentScope 不看上架态)。 */
    public void delisted(Long topicId) {
        try {
            for (CmsRegistration ticket : registrations.selectUnexpiredPaidRoutePasses(topicId)) {
                enqueue("route-delisted:" + ticket.getId(), ticket, "你买的路线已停止售卖",
                        "「" + ticket.getActivityTitle() + "」不再对外售卖，你的票在有效期内仍可使用。");
            }
        } catch (RuntimeException failure) {
            failed("路线停售通知未登记", "topicId=" + topicId, failure);
        }
    }

    /** 每小时由出发前提醒任务带着跑,只在上海时间 10–20 点发。返回登记条数(同一张票重复登记不会重发)。 */
    public int remindExpiring(Instant now) {
        ZonedDateTime local = now.atZone(SHANGHAI);
        if (local.getHour() < 10 || local.getHour() >= 20) return 0;
        int submitted = 0;
        List<CmsRegistration> tickets = registrations.selectPaidRoutePassesExpiringBetween(
                Date.from(now), Date.from(now.plusSeconds(REMIND_DAYS * 86400L)), REMIND_DAYS);
        for (CmsRegistration ticket : tickets) {
            try {
                // 开过局的不受到期影响,不提醒
                if (Boolean.TRUE.equals(seats.hasOrderStarted(ticket.getId()))) continue;
                enqueue("route-expiring:" + ticket.getId() + ":" + ticket.getExpiresAt().getTime(), ticket,
                        "路线票快到期了", "「" + ticket.getActivityTitle() + "」可玩至"
                                + CmsRegistrationServiceImpl.selfPlayLastDayText(ticket.getExpiresAt()) + "，你还没开始。");
                submitted++;
            } catch (RuntimeException failure) {
                failed("路线票到期提醒未登记", "registrationId=" + ticket.getId(), failure);
            }
        }
        return submitted;
    }

    private void enqueue(String key, CmsRegistration ticket, String title, String body) {
        transaction.executeWithoutResult(tx -> notices.enqueueOfficial(key, ticket.getMemberId(), title, body));
    }

    private void failed(String title, String detail, RuntimeException failure) {
        log.error("{} {} type={}", title, detail, failure.getClass().getSimpleName(), failure);
        alarm.alarm(title, detail);
    }
}
