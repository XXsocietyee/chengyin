package com.chengyinhub.business.task;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.chengyinhub.business.service.impl.AlarmService;
import com.chengyinhub.business.service.impl.ChatRevisionRetentionService;
import com.chengyinhub.business.service.impl.ChatRevisionRetentionService.StepReport;

/**
 * 群消息修改记录（im_message_revision）的期限：原文 90 天后清空（撤回图片的文件经 AccountMediaErasureService 删除），
 * 整行 180 天后删除；消息上有未结举报时两步都等。说明与 sys_job 登记见 ops/chat-change-records.md。
 *
 * <p>每步一个开关（默认关）和一个只计数开关（默认开）：打开一步后仍只计数，要再关掉只计数才会改数据。
 * 整行期限配得低于 180 天、或原文期限配得长于整行期限时，该步拒绝执行并在报告里写明，不悄悄改值。
 * 每步写一行汇总：候选数、改动数、跳过数与原因；从不写原文。
 */
@Component("chatRevisionRetentionTask")
public class ChatRevisionRetentionTask {

    private static final Logger log = LoggerFactory.getLogger(ChatRevisionRetentionTask.class);

    private static final long DAY_MILLIS = 24L * 60 * 60 * 1000;
    static final int MIN_ROW_DAYS = 180;

    @Value("${chengyin.retention.chat-revision.batch-size:500}")
    int batchSize = 500;
    @Value("${chengyin.retention.chat-revision.max-batches:200}")
    int maxBatches = 200;

    @Value("${chengyin.retention.chat-revision.text.enabled:false}")
    boolean textEnabled;
    @Value("${chengyin.retention.chat-revision.text.count-only:true}")
    boolean textCountOnly = true;
    @Value("${chengyin.retention.chat-revision.text.days:90}")
    int textDays = 90;

    @Value("${chengyin.retention.chat-revision.row.enabled:false}")
    boolean rowEnabled;
    @Value("${chengyin.retention.chat-revision.row.count-only:true}")
    boolean rowCountOnly = true;
    @Value("${chengyin.retention.chat-revision.row.days:180}")
    int rowDays = MIN_ROW_DAYS;

    /** 只读计数：更早注销的账号还留着的聊天记录。本作业从不为它们写任何一行。 */
    @Value("${chengyin.retention.chat-revision.deleted-account-count.enabled:false}")
    boolean deletedAccountCountEnabled;

    @Autowired
    ChatRevisionRetentionService service;

    @Autowired(required = false)
    AlarmService alarmService;

    /** 各步互相独立，一步失败不挡后面；全部跑完后告警并重抛，sys_job_log 记失败。 */
    public void run() {
        long now = System.currentTimeMillis();
        List<String> failed = new ArrayList<>();
        RuntimeException first = null;
        List<StepReport> reports = new ArrayList<>();

        try {
            reports.add(textStep(now));
        } catch (RuntimeException e) { first = record(failed, "revision_text", e, first); }
        try {
            reports.add(rowStep(now));
        } catch (RuntimeException e) { first = record(failed, "revision_row", e, first); }
        try {
            reports.add(deletedAccountCountEnabled ? service.countDeletedAccountLeftovers()
                    : new StepReport("deleted_accounts_earlier").skip("step_disabled", 1));
        } catch (RuntimeException e) { first = record(failed, "deleted_accounts_earlier", e, first); }

        for (StepReport r : reports) {
            log.info("消息修改记录期限 step={} candidates={} changed={} skipped={} detail={}",
                    r.step, r.candidates, r.changed, r.skipped, r.detail);
        }
        if (first != null) {
            IllegalStateException failure = new IllegalStateException("Chat revision retention job failed steps=" + failed, first);
            try {
                if (alarmService != null) {
                    alarmService.alarmThrottled("job.chat_revision_retention.failed", "消息修改记录期限清理失败",
                            "failedSteps=" + failed + " type=" + first.getClass().getSimpleName());
                }
            } catch (RuntimeException alarmFailure) {
                failure.addSuppressed(alarmFailure);
            }
            throw failure;
        }
    }

    private StepReport textStep(long now) {
        if (!textEnabled) return new StepReport("revision_text").skip("step_disabled", 1);
        if (textDays <= 0) return refuse("revision_text", "invalid_period", textDays);
        if (textDays > rowDays) {
            // 原文不能比整行留得久：配错了就不做，不替运维改值
            return refuse("revision_text", "text_period_longer_than_row_period", textDays);
        }
        return run("revision_text", textCountOnly, textDays,
                () -> service.clearText(new Date(now), cutoff(now, textDays), textCountOnly, batchSize, maxBatches));
    }

    private StepReport rowStep(long now) {
        if (!rowEnabled) return new StepReport("revision_row").skip("step_disabled", 1);
        if (rowDays < MIN_ROW_DAYS) return refuse("revision_row", "period_below_minimum", rowDays);
        return run("revision_row", rowCountOnly, rowDays,
                () -> service.deleteRows(new Date(now), cutoff(now, rowDays), rowCountOnly, batchSize, maxBatches));
    }

    private StepReport run(String name, boolean countOnly, int days, Supplier<StepReport> body) {
        if (batchSize <= 0 || maxBatches <= 0) return new StepReport(name).skip("invalid_arguments", 1);
        StepReport report = body.get();
        report.detail.put("count_only", countOnly ? 1 : 0);
        report.detail.put("period_days", days);
        return report;
    }

    private static StepReport refuse(String name, String reason, int days) {
        log.warn("消息修改记录期限 step={} 期限配置不合规,整步不执行 reason={} days={}", name, reason, days);
        StepReport report = new StepReport(name).skip(reason, 1);
        report.detail.put("period_days", days);
        return report;
    }

    private static Date cutoff(long now, int days) {
        return new Date(now - (long) days * DAY_MILLIS);
    }

    private static RuntimeException record(List<String> failed, String step, RuntimeException e, RuntimeException first) {
        log.error("消息修改记录期限步骤失败 step={}", step, e);
        failed.add(step);
        if (first == null) return e;
        first.addSuppressed(e);
        return first;
    }
}
