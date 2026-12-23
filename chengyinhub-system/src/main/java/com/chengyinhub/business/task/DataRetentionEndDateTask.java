package com.chengyinhub.business.task;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.DataRetentionEndDateService;
import com.chengyinhub.business.service.impl.DataRetentionEndDateService.StepReport;

/**
 * 留存到期清理:玩家付款 openid、向个人出款的 openid(两步分开)、同意记录 IP、客服工单联系方式。与 dataRetentionCleanupTask 分开,
 * 不进那条可能正在跑的作业。说明与 sys_job 登记方式见 ops/data-retention-end-dates.md。
 *
 * <p>每步一个开关(默认关)和一个只计数开关(默认开):打开一步后仍只计数,要再关掉只计数才会改数据。
 * 每步写一行汇总:候选数、改动数、跳过数与原因;从不写被清的值。
 */
@Component("dataRetentionEndDateTask")
public class DataRetentionEndDateTask {

    private static final Logger log = LoggerFactory.getLogger(DataRetentionEndDateTask.class);

    private static final long DAY_MILLIS = 24L * 60 * 60 * 1000;
    /** 支付标识与同意记录 IP 至少三年;配得更短时整步拒绝执行,而不是悄悄改成三年。 */
    static final int MIN_PAYMENT_DAYS = 1096;
    static final int MIN_CONSENT_DAYS = 1096;
    static final int MIN_TICKET_DAYS = 180;
    static final int MIN_TICKET_INACTIVE_DAYS = 90;

    @Value("${chengyin.retention.end-date.batch-size:500}")
    int batchSize = 500;
    @Value("${chengyin.retention.end-date.max-batches:200}")
    int maxBatches = 200;

    /** 玩家付款(wx_pay_order_intent 及其副本)。本步不碰任何出款行;表都因请求哈希会被复核而留着不清,见文档。 */
    @Value("${chengyin.retention.end-date.player-payment-openid.enabled:false}")
    boolean playerPaymentEnabled;
    @Value("${chengyin.retention.end-date.player-payment-openid.count-only:true}")
    boolean playerPaymentCountOnly = true;
    @Value("${chengyin.retention.end-date.player-payment-openid.days:1096}")
    int playerPaymentDays = MIN_PAYMENT_DAYS;

    /**
     * 向个人出款(member_cash_withdraw 等)。stays off until the rules for payout records are confirmed:
     * 出款记录的规则确认之前保持关闭。本步不碰任何玩家付款行。
     */
    @Value("${chengyin.retention.end-date.payout-openid.enabled:false}")
    boolean payoutEnabled;
    @Value("${chengyin.retention.end-date.payout-openid.count-only:true}")
    boolean payoutCountOnly = true;
    @Value("${chengyin.retention.end-date.payout-openid.days:1096}")
    int payoutDays = MIN_PAYMENT_DAYS;

    @Value("${chengyin.retention.end-date.consent-ip.enabled:false}")
    boolean consentEnabled;
    @Value("${chengyin.retention.end-date.consent-ip.count-only:true}")
    boolean consentCountOnly = true;
    @Value("${chengyin.retention.end-date.consent-ip.days:1096}")
    int consentDays = MIN_CONSENT_DAYS;

    @Value("${chengyin.retention.end-date.support-ticket.enabled:false}")
    boolean ticketEnabled;
    @Value("${chengyin.retention.end-date.support-ticket.count-only:true}")
    boolean ticketCountOnly = true;
    @Value("${chengyin.retention.end-date.support-ticket.days:180}")
    int ticketDays = MIN_TICKET_DAYS;
    @Value("${chengyin.retention.end-date.support-ticket.inactive-days:90}")
    int ticketInactiveDays = MIN_TICKET_INACTIVE_DAYS;

    @Autowired
    DataRetentionEndDateService service;

    @Autowired(required = false)
    AlarmService alarmService;

    /** 四步互相独立,一步失败不挡后面;全部跑完后告警并重抛,sys_job_log 记失败。 */
    public void run() {
        long now = System.currentTimeMillis();
        List<String> failed = new ArrayList<>();
        RuntimeException first = null;
        List<StepReport> reports = new ArrayList<>();

        try {
            reports.add(step("player_payment_openid", playerPaymentEnabled, playerPaymentCountOnly, playerPaymentDays,
                    MIN_PAYMENT_DAYS, () -> service.clearPlayerPaymentOpenids(cutoff(now, playerPaymentDays),
                            playerPaymentCountOnly, batchSize, maxBatches)));
        } catch (RuntimeException e) { first = record(failed, "player_payment_openid", e, first); }
        try {
            reports.add(step("payout_openid", payoutEnabled, payoutCountOnly, payoutDays, MIN_PAYMENT_DAYS,
                    () -> service.clearPayoutOpenids(cutoff(now, payoutDays), payoutCountOnly, batchSize, maxBatches)));
        } catch (RuntimeException e) { first = record(failed, "payout_openid", e, first); }
        try {
            reports.add(step("consent_ip", consentEnabled, consentCountOnly, consentDays, MIN_CONSENT_DAYS,
                    () -> service.clearConsentIps(cutoff(now, consentDays), consentCountOnly, batchSize, maxBatches)));
        } catch (RuntimeException e) { first = record(failed, "consent_ip", e, first); }
        try {
            reports.add(ticketEnabled && ticketInactiveDays < MIN_TICKET_INACTIVE_DAYS
                    ? new StepReport("support_ticket").skip("inactive_period_below_minimum", 1)
                    : step("support_ticket", ticketEnabled, ticketCountOnly, ticketDays, MIN_TICKET_DAYS,
                    () -> service.clearSupportTicketContacts(new Date(now), cutoff(now, ticketDays),
                            cutoff(now, ticketInactiveDays), ticketCountOnly, batchSize, maxBatches)));
        } catch (RuntimeException e) { first = record(failed, "support_ticket", e, first); }

        for (StepReport r : reports) {
            log.info("留存到期清理 step={} candidates={} changed={} skipped={} detail={}",
                    r.step, r.candidates, r.changed, r.skipped, r.detail);
        }
        if (first != null) {
            IllegalStateException failure = new IllegalStateException("Data retention end-date job failed steps=" + failed, first);
            try {
                if (alarmService != null) {
                    alarmService.alarmThrottled("job.data_retention_end_date.failed", "留存到期清理失败",
                            "failedSteps=" + failed + " type=" + first.getClass().getSimpleName());
                }
            } catch (RuntimeException alarmFailure) {
                failure.addSuppressed(alarmFailure);
            }
            throw failure;
        }
    }

    private StepReport step(String name, boolean enabled, boolean countOnly, int days, int minDays,
                            java.util.function.Supplier<StepReport> body) {
        if (!enabled) return new StepReport(name).skip("step_disabled", 1);
        if (days < minDays) {
            log.warn("留存到期清理 step={} 保留天数低于下限,整步不执行 days={} min={}", name, days, minDays);
            return new StepReport(name).skip("period_below_minimum", 1);
        }
        if (batchSize <= 0 || maxBatches <= 0) return new StepReport(name).skip("invalid_arguments", 1);
        StepReport report = body.get();
        report.detail.put("count_only", countOnly ? 1 : 0);
        report.detail.put("period_days", days);
        return report;
    }

    private static Date cutoff(long now, int days) {
        return new Date(now - (long) days * DAY_MILLIS);
    }

    private static RuntimeException record(List<String> failed, String step, RuntimeException e, RuntimeException first) {
        log.error("留存到期清理步骤失败 step={}", step, e);
        failed.add(step);
        if (first == null) return e;
        first.addSuppressed(e);
        return first;
    }
}
