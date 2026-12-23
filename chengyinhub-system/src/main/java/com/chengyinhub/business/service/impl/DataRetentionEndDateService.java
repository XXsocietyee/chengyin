package com.chengyinhub.business.service.impl;

import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.chengyinhub.business.mapper.ConsentRecordMapper;
import com.chengyinhub.business.mapper.MemberCashWithdrawMapper;
import com.chengyinhub.business.service.ICmsSupportTicketService;

/**
 * 留存到期清理(dataRetentionEndDateTask)的四步:玩家付款 openid、向个人出款的 openid、同意记录 IP、客服工单联系方式。
 *
 * <p>与 {@link DataRetentionServiceImpl} 同法:方法不开事务,每批一条语句各自提交,中途失败已提交的批不回滚,
 * 重跑无害(条件里都带「还没清」)。两台机器同时跑时,同一行只会被其中一条语句改到,另一条改 0 行。
 * countOnly=true 时只读不写。日志与报告只有计数,不含任何被清的值。
 */
@Service
public class DataRetentionEndDateService {

    /** 退款 / 投诉 / 举报类工单单独计数,供客服查看。 */
    static final List<String> SENSITIVE_TICKET_TYPES =
            Collections.unmodifiableList(Arrays.asList("refund", "complaint", "report"));

    @Autowired
    private MemberCashWithdrawMapper memberCashWithdrawMapper;

    @Autowired
    private ConsentRecordMapper consentRecordMapper;

    @Autowired
    private ICmsSupportTicketService supportTicketService;

    /**
     * 玩家付款:wx_pay_order_intent.payer_openid 是 request_hash 的一部分,重放时会复核,
     * 并被抄进 wx_verified_payment_fact 的哈希;按规则不绕过,本步不读不写任何表,只报告留着不清的原因。
     * 本步永远不碰出款行。
     */
    public StepReport clearPlayerPaymentOpenids(Date cutoff, boolean countOnly, int batchSize, int maxBatches) {
        StepReport report = new StepReport("player_payment_openid");
        if (!validArguments(report, cutoff, batchSize, maxBatches)) return report;
        report.skip("wx_pay_order_intent_left_out_request_hash_checked_again", 1);
        return report;
    }

    /** 向个人出款(提现单):终态、无未了事项、最后事件早于 cutoff 的,只清收款 openid。本步永远不碰玩家付款行。 */
    public StepReport clearPayoutOpenids(Date cutoff, boolean countOnly, int batchSize, int maxBatches) {
        StepReport report = new StepReport("payout_openid");
        if (!validArguments(report, cutoff, batchSize, maxBatches)) return report;
        if (memberCashWithdrawMapper.fundFactTableExists() == 0) {
            // 缺资金事实表就证明不了「没有未决结果」:整步不做。
            report.skip("fund_fact_table_missing", 1);
            return report;
        }
        int cap = cap(batchSize, maxBatches);
        report.candidates = memberCashWithdrawMapper.countOpenidRetentionCandidates(cutoff, cap);
        report.skip("not_finished_or_open_items", memberCashWithdrawMapper.countOpenidRetentionNotFinished(cutoff, cap));
        if (countOnly) {
            report.skip("count_only", report.candidates);
            return report;
        }
        boolean limitHit = true;
        for (int i = 0; i < maxBatches; i++) {
            int affected = memberCashWithdrawMapper.clearFinishedOpenid(cutoff, batchSize);
            report.changed += affected;
            if (affected < batchSize) { limitHit = false; break; }
        }
        if (limitHit) {
            report.skip("batch_limit_next_run", memberCashWithdrawMapper.countOpenidRetentionCandidates(cutoff, cap));
        }
        return report;
    }

    /**
     * 同意记录:撤回满期的同意行与撤回行、注销满期会员的全部记录,只清 ip_address;
     * 注销满期会员的 usage_data 行整行删除。仍有效的同意(之后没有撤回)不在任何候选里。
     */
    public StepReport clearConsentIps(Date cutoff, boolean countOnly, int batchSize, int maxBatches) {
        StepReport report = new StepReport("consent_ip");
        if (!validArguments(report, cutoff, batchSize, maxBatches)) return report;
        int usageData = pages(report, "usage_data_rows", countOnly, batchSize, maxBatches,
                (after, limit) -> consentRecordMapper.selectDeletedAccountUsageDataIds(cutoff, after, limit),
                consentRecordMapper::deleteUsageDataByIds);
        int withdrawn = pages(report, "withdrawn_ip", countOnly, batchSize, maxBatches,
                (after, limit) -> consentRecordMapper.selectWithdrawnIpCandidateIds(cutoff, after, limit),
                consentRecordMapper::clearIpByIds);
        int deleted = pages(report, "deleted_account_ip", countOnly, batchSize, maxBatches,
                (after, limit) -> consentRecordMapper.selectDeletedAccountIpCandidateIds(cutoff, after, limit),
                consentRecordMapper::clearIpByIds);
        report.candidates = usageData + withdrawn + deleted;
        if (countOnly) report.skip("count_only", report.candidates);
        return report;
    }

    /**
     * 客服工单:完结满期的清联系方式与来源 IP。作业从不关单:表里看不出最后是谁回复的,
     * 未完结且久无动静的单只计数(其中退款 / 投诉 / 举报另计)。
     */
    public StepReport clearSupportTicketContacts(Date now, Date closedCutoff, Date inactiveCutoff, boolean countOnly,
                                                 int batchSize, int maxBatches) {
        StepReport report = new StepReport("support_ticket");
        if (!validArguments(report, closedCutoff, batchSize, maxBatches) || now == null || inactiveCutoff == null) {
            if (report.skipped.isEmpty()) report.skip("invalid_arguments", 1);
            return report;
        }
        int cap = cap(batchSize, maxBatches);
        report.skip("open_inactive_not_closed_by_job", supportTicketService.countOpenInactive(inactiveCutoff, null, cap));
        report.detail.put("open_inactive_refund_complaint_report",
                supportTicketService.countOpenInactive(inactiveCutoff, SENSITIVE_TICKET_TYPES, cap));
        int withoutClosingTime = supportTicketService.countClosedWithoutTime(cap);
        report.candidates = supportTicketService.countClosedContactCandidates(closedCutoff, cap);
        if (countOnly) {
            report.skip("closed_without_closing_time", withoutClosingTime);
            report.skip("count_only", report.candidates);
            return report;
        }
        int stamped = 0;
        for (int i = 0; i < maxBatches; i++) {
            int affected = supportTicketService.stampRetentionClosedTime(now, batchSize);
            stamped += affected;
            if (affected < batchSize) break;
        }
        report.detail.put("closing_time_recorded", stamped);
        boolean limitHit = true;
        for (int i = 0; i < maxBatches; i++) {
            int affected = supportTicketService.clearClosedContact(closedCutoff, batchSize);
            report.changed += affected;
            if (affected < batchSize) { limitHit = false; break; }
        }
        if (limitHit) {
            report.skip("batch_limit_next_run", supportTicketService.countClosedContactCandidates(closedCutoff, cap));
        }
        return report;
    }

    /** 按 id 升序翻页;countOnly 只数。返回候选数,changed 累加到 report。 */
    private int pages(StepReport report, String part, boolean countOnly, int batchSize, int maxBatches,
                      IdPage page, IdWriter writer) {
        int candidates = 0;
        int changed = 0;
        long after = 0;
        boolean limitHit = true;
        for (int i = 0; i < maxBatches; i++) {
            List<Long> ids = page.next(after, batchSize);
            if (ids == null || ids.isEmpty()) { limitHit = false; break; }
            candidates += ids.size();
            after = ids.get(ids.size() - 1);
            if (!countOnly) {
                int affected = writer.write(ids);
                changed += affected;
                if (affected < ids.size()) report.skip("changed_by_another_run", ids.size() - affected);
            }
            if (ids.size() < batchSize) { limitHit = false; break; }
        }
        if (limitHit) report.skip("batch_limit_next_run", 1);
        report.changed += changed;
        report.detail.put(part, candidates);
        return candidates;
    }

    private static boolean validArguments(StepReport report, Date cutoff, int batchSize, int maxBatches) {
        if (cutoff == null || batchSize <= 0 || maxBatches <= 0) {
            report.skip("invalid_arguments", 1);
            return false;
        }
        return true;
    }

    private static int cap(int batchSize, int maxBatches) {
        long cap = (long) batchSize * maxBatches;
        return cap > Integer.MAX_VALUE ? Integer.MAX_VALUE : (int) cap;
    }

    @FunctionalInterface
    private interface IdPage {
        List<Long> next(long afterId, int limit);
    }

    @FunctionalInterface
    private interface IdWriter {
        int write(List<Long> ids);
    }

    /** 一步的结果:只有计数。 */
    public static final class StepReport {
        public final String step;
        public int candidates;
        public int changed;
        public final Map<String, Integer> skipped = new LinkedHashMap<>();
        public final Map<String, Integer> detail = new LinkedHashMap<>();

        public StepReport(String step) {
            this.step = step;
        }

        public StepReport skip(String reason, int rows) {
            if (rows > 0) skipped.merge(reason, rows, Integer::sum);
            return this;
        }
    }
}
