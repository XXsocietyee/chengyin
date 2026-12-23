package com.chengyinhub.business.service.impl;

import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.chengyinhub.business.mapper.ImGroupExtrasMapper;

/**
 * 群消息修改记录（im_message_revision）的期限：原文到期清空、整行到期删除；另有客服查看一条消息的全部记录。
 * 作业见 {@link com.chengyinhub.business.task.ChatRevisionRetentionTask}，说明见 ops/chat-change-records.md。
 *
 * <p>原文归消息发送者（im_message.sender_id），不是 actor_member_id：管理员可以撤回别人的消息。
 * 撤回的图片文件只经 {@link AccountMediaErasureService} 删除：先排队（提交），再清原文；清之前文件仍「在使用」，
 * 删除服务只会保留、到点再查，所以中途失败不会丢地址也不会误删。
 *
 * <p>与 DataRetentionEndDateService 同法：方法不开事务，每批一条语句各自提交，重跑无害（条件里都带「还没清」并重查举报）。
 * 两台机器同时跑时同一行只会被其中一条语句改到。countOnly=true 只读不写。报告只有计数，不含原文。
 */
@Service
public class ChatRevisionRetentionService {

    /** 结案后裁决还能撤回的时间（AuditTaskServiceImpl.REVERT_WINDOW_MINUTES）；这段时间里举报仍挡住清理。 */
    static final long REPORT_REVERT_MILLIS = AuditTaskServiceImpl.REVERT_WINDOW_MINUTES * 60_000L;
    private static final long DAY_MILLIS = 24L * 60 * 60 * 1000;

    @Autowired
    private ImGroupExtrasMapper extrasMapper;

    @Autowired
    private AccountMediaErasureService mediaErasure;

    /** 只给客服查看显示用；作业自己的期限在 ChatRevisionRetentionTask 里，读同一个配置键。 */
    @Value("${chengyin.retention.chat-revision.text.days:90}")
    int textDays = 90;
    @Value("${chengyin.retention.chat-revision.row.days:180}")
    int rowDays = 180;

    /** 原文一步：create_time 早于 cutoff、没有未结举报的行，先把文件排队，再清三列原文。 */
    public StepReport clearText(Date now, Date cutoff, boolean countOnly, int batchSize, int maxBatches) {
        StepReport report = new StepReport("revision_text");
        if (!ready(report, now, cutoff, batchSize, maxBatches)) return report;
        Date reviewedSince = reviewedSince(now);
        int cap = cap(batchSize, maxBatches);
        report.skip("open_report", extrasMapper.countTextHeldByReport(reviewedSince, cutoff, cap));
        long after = 0;
        boolean limitHit = true;
        for (int i = 0; i < maxBatches; i++) {
            List<Map<String, Object>> rows = extrasMapper.selectTextCandidates(reviewedSince, cutoff, after, batchSize);
            if (rows == null || rows.isEmpty()) { limitHit = false; break; }
            report.candidates += rows.size();
            List<Long> ids = ids(rows);
            after = ids.get(ids.size() - 1);
            if (!countOnly) {
                if (!mediaErasure.collectChatRevisionMedia(rows)) {
                    // 没有删除队列表：清了原文文件地址就永久丢了，整步停下
                    report.skip("file_queue_missing", rows.size());
                    return report;
                }
                int affected = extrasMapper.clearTextByIds(reviewedSince, ids, cutoff);
                report.changed += affected;
                report.skip("changed_by_another_run_or_reported", ids.size() - affected);
            }
            if (rows.size() < batchSize) { limitHit = false; break; }
        }
        if (limitHit) report.skip("batch_limit_next_run", 1);
        if (countOnly) report.skip("count_only", report.candidates);
        return report;
    }

    /** 整行一步：create_time 早于 cutoff、原文已清、没有未结举报的行整行删除。原文还在的行不删，先等原文一步。 */
    public StepReport deleteRows(Date now, Date cutoff, boolean countOnly, int batchSize, int maxBatches) {
        StepReport report = new StepReport("revision_row");
        if (!ready(report, now, cutoff, batchSize, maxBatches)) return report;
        Date reviewedSince = reviewedSince(now);
        int cap = cap(batchSize, maxBatches);
        report.skip("open_report", extrasMapper.countRowsHeldByReport(reviewedSince, cutoff, cap));
        report.skip("text_not_cleared_yet", extrasMapper.countRowsWithText(cutoff, cap));
        long after = 0;
        boolean limitHit = true;
        for (int i = 0; i < maxBatches; i++) {
            List<Long> ids = extrasMapper.selectRowCandidateIds(reviewedSince, cutoff, after, batchSize);
            if (ids == null || ids.isEmpty()) { limitHit = false; break; }
            report.candidates += ids.size();
            after = ids.get(ids.size() - 1);
            if (!countOnly) {
                int affected = extrasMapper.deleteRowsByIds(reviewedSince, ids, cutoff);
                report.changed += affected;
                report.skip("changed_by_another_run_or_reported", ids.size() - affected);
            }
            if (ids.size() < batchSize) { limitHit = false; break; }
        }
        if (limitHit) report.skip("batch_limit_next_run", 1);
        if (countOnly) report.skip("count_only", report.candidates);
        return report;
    }

    /** 只读：早于本次改动就已注销的账号还留着的聊天记录行数。不写任何一行。 */
    public StepReport countDeletedAccountLeftovers() {
        StepReport report = new StepReport("deleted_accounts_earlier");
        Map<String, Object> counts = extrasMapper.countDeletedAccountLeftovers();
        if (counts != null) {
            counts.forEach((key, value) -> report.detail.put(key.toLowerCase(java.util.Locale.ROOT),
                    value instanceof Number ? ((Number) value).intValue() : 0));
        }
        report.skip("count_only", 1);
        return report;
    }

    /**
     * 客服查看：一条消息的全部修改记录（原文、新文、动作、谁、何时、到期日）。记录里的操作人是会员号，
     * 发送者注销后为 0。没有记录时返回空列表。
     */
    public Map<String, Object> listForSupport(Long messageId, Date now) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("messageId", messageId);
        List<Map<String, Object>> rows = messageId == null || messageId <= 0
                ? new ArrayList<>() : extrasMapper.selectRevisionsForSupport(messageId);
        if (rows == null) rows = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Object created = row.get("createTime");
            // 驱动按 DATETIME 回 LocalDateTime 或 Timestamp，两种都认
            if (created instanceof java.time.LocalDateTime) {
                java.time.LocalDateTime at = (java.time.LocalDateTime) created;
                row.put("textUntil", at.plusDays(textDays));
                row.put("rowUntil", at.plusDays(rowDays));
            } else if (created instanceof Date) {
                long at = ((Date) created).getTime();
                row.put("textUntil", new Date(at + textDays * DAY_MILLIS));
                row.put("rowUntil", new Date(at + rowDays * DAY_MILLIS));
            }
        }
        out.put("textDays", textDays);
        out.put("rowDays", rowDays);
        out.put("openReport", rows.isEmpty() ? false
                : extrasMapper.countOpenReports(reviewedSince(now), messageId) > 0);
        out.put("revisions", rows);
        return out;
    }

    private boolean ready(StepReport report, Date now, Date cutoff, int batchSize, int maxBatches) {
        if (now == null || cutoff == null || batchSize <= 0 || maxBatches <= 0) {
            report.skip("invalid_arguments", 1);
            return false;
        }
        if (extrasMapper.retentionTablesExist() < 3) {
            // 缺举报表就证明不了「没有未结举报」；缺消息表就不知道原文归谁
            report.skip("tables_missing", 1);
            return false;
        }
        return true;
    }

    static Date reviewedSince(Date now) {
        return new Date(now.getTime() - REPORT_REVERT_MILLIS);
    }

    private static List<Long> ids(List<Map<String, Object>> rows) {
        List<Long> ids = new ArrayList<>(rows.size());
        for (Map<String, Object> row : rows) ids.add(((Number) row.get("id")).longValue());
        return ids;
    }

    private static int cap(int batchSize, int maxBatches) {
        long cap = (long) batchSize * maxBatches;
        return cap > Integer.MAX_VALUE ? Integer.MAX_VALUE : (int) cap;
    }

    /** 一步的结果：只有计数。 */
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
