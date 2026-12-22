package com.chengyinhub.business.task;

import java.util.Date;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.chengyinhub.business.service.IDataRetentionService;

/**
 * 数据留存清理定时任务(合规《隐私政策》数据留存条款,§6.4)。
 *
 * 在 RuoYi「定时任务管理」(sys_job)新增一条:invokeTarget = dataRetentionCleanupTask.run(),
 * cron 建议每日凌晨低峰(如 0 30 3 * * ?)。分批删除、逐批提交,不锁表。
 *
 * ⚠️ 保留天数默认 browse=180 天(6 个月)、event=365 天(12 个月)、npcChat=90 天(3 个月,
 *    聊天原文含用户输入,取更短期),必须与线上《隐私政策》第四条实际承诺口径一致 —— 通过
 *    application.yml 覆盖:
 *      chengyin.retention.browse-days / event-days / npc-chat-days / npc-chat-request-hours /
 *      ai-generation-days(AIGC 生成日志,默认 180 天) /
 *      ops-log-days(审计 D2:metrics_snapshot 指标快照,默认 30 天,<=0 跳过;sys_job_log 由调度模块按同一键清理) /
 *      diagnostics-days(be-platform L09:app_diagnostic_report 客户端诊断,默认 90 天,<=0 跳过) /
 *      batch-size / max-batches
 * 俱乐部活动来宾回复(club_event_rsvp 免登录行):活动结束 30 天后清空称呼/联系方式/盲索引,固定 30 天、不可配置。
 */
@Component("dataRetentionCleanupTask")
public class DataRetentionCleanupTask {

    private static final Logger log = LoggerFactory.getLogger(DataRetentionCleanupTask.class);

    private static final long DAY_MILLIS = 24L * 60 * 60 * 1000;
    private static final long HOUR_MILLIS = 60L * 60 * 1000;
    /** 来宾联系方式只为本场变动通知而收,活动结束 30 天后清空。 */
    static final int CLUB_GUEST_RETENTION_DAYS = 30;

    @Value("${chengyin.retention.browse-days:180}")
    private int browseDays;

    @Value("${chengyin.retention.event-days:365}")
    private int eventDays;

    @Value("${chengyin.retention.npc-chat-days:90}")
    private int npcChatDays;

    /** AIGC 生成日志(ai_generation_log)留存天数,默认 180 天;<=0 视为参数非法,本步跳过不删。 */
    @Value("${chengyin.retention.ai-generation-days:180}")
    private int aiGenerationDays = 180;

    /** 审计 D2:指标快照 metrics_snapshot 留存天数,默认 30 天;<=0 本步跳过不删。 */
    @Value("${chengyin.retention.ops-log-days:30}")
    private int opsLogDays = 30;

    /** be-platform L09:客户端 MetricKit 诊断 app_diagnostic_report 留存天数,默认 90 天;<=0 本步跳过不删。 */
    @Value("${chengyin.retention.diagnostics-days:90}")
    private int diagnosticsDays = 90;

    /** requestId 重放窗口固定为 48 小时；不复用含原文的 npc_chat_log 留存期。 */
    @Value("${chengyin.retention.npc-chat-request-hours:48}")
    private int npcChatRequestHours;

    @Value("${chengyin.retention.batch-size:1000}")
    private int batchSize;

    @Value("${chengyin.retention.max-batches:500}")
    private int maxBatches;

    @Autowired
    private IDataRetentionService dataRetentionService;

    @Autowired
    private com.chengyinhub.business.service.impl.AlarmService alarmService;

    /**
     * F-L4-12：各留存步骤互相独立，一步失败不能让后面的合规删除整段跳过；全部跑完后告警并重抛，
     * sys_job_log 记失败而不是 SUCCESS。
     */
    public void run() {
        long now = System.currentTimeMillis();
        java.util.List<String> failedSteps = new java.util.ArrayList<>();
        RuntimeException firstFailure = null;

        int browse = -1, event = -1, npcChat = -1, npcChatRequest = -1, roam = -1, aiGeneration = -1, opsLogs = -1, clubGuests = -1;
        try {
            browse = dataRetentionService.cleanBrowseRecords(new Date(now - (long) browseDays * DAY_MILLIS), batchSize, maxBatches);
        } catch (RuntimeException e) { firstFailure = record(failedSteps, "browse", e, firstFailure); }
        try {
            event = dataRetentionService.cleanBizEventLogs(new Date(now - (long) eventDays * DAY_MILLIS), batchSize, maxBatches);
        } catch (RuntimeException e) { firstFailure = record(failedSteps, "event", e, firstFailure); }
        try {
            npcChat = dataRetentionService.cleanNpcChatLogs(new Date(now - (long) npcChatDays * DAY_MILLIS), batchSize, maxBatches);
        } catch (RuntimeException e) { firstFailure = record(failedSteps, "npc_chat", e, firstFailure); }
        try {
            npcChatRequest = dataRetentionService.cleanNpcChatRequests(
                    new Date(now - (long) npcChatRequestHours * HOUR_MILLIS), batchSize, maxBatches);
        } catch (RuntimeException e) { firstFailure = record(failedSteps, "npc_chat_request", e, firstFailure); }
        try {
            roam = dataRetentionService.cleanRoamLocations(
                    new Date(now - com.chengyinhub.business.support.RoamLocationRetention.THIRTY_DAYS_MILLIS), batchSize, maxBatches);
            log.info("漫游详细位置清理完成 sessions/shares={} retentionDays=30", roam);
        } catch (RuntimeException e) { firstFailure = record(failedSteps, "roam_location", e, firstFailure); }

        try {
            aiGeneration = aiGenerationDays <= 0 ? 0 : dataRetentionService.cleanAiGenerationLogs(
                    new Date(now - (long) aiGenerationDays * DAY_MILLIS), batchSize, maxBatches);
            log.info("AI 生成日志清理完成 删 {} 行(保留{}天)", aiGeneration, aiGenerationDays);
        } catch (RuntimeException e) { firstFailure = record(failedSteps, "ai_generation_log", e, firstFailure); }

        try {
            opsLogs = opsLogDays <= 0 ? 0 : dataRetentionService.cleanMetricsSnapshots(
                    new Date(now - (long) opsLogDays * DAY_MILLIS), batchSize, maxBatches);
            log.info("指标快照清理完成 删 {} 行(保留{}天)", opsLogs, opsLogDays);
        } catch (RuntimeException e) { firstFailure = record(failedSteps, "metrics_snapshot", e, firstFailure); }

        try {
            int diagnostics = diagnosticsDays <= 0 ? 0 : dataRetentionService.cleanAppDiagnostics(
                    new Date(now - (long) diagnosticsDays * DAY_MILLIS), batchSize, maxBatches);
            log.info("App 诊断清理完成 删 {} 行(保留{}天)", diagnostics, diagnosticsDays);
        } catch (RuntimeException e) { firstFailure = record(failedSteps, "app_diagnostic_report", e, firstFailure); }
        try {
            clubGuests = dataRetentionService.cleanClubGuestDetails(
                    new Date(now - (long) CLUB_GUEST_RETENTION_DAYS * DAY_MILLIS), batchSize, maxBatches);
            log.info("俱乐部活动来宾资料清理完成 清空 {} 行(活动结束后{}天)", clubGuests, CLUB_GUEST_RETENTION_DAYS);
        } catch (RuntimeException e) { firstFailure = record(failedSteps, "club_guest_details", e, firstFailure); }

        log.info("留存清理任务结束:浏览记录删 {} 行(保留{}天)、行为事件删 {} 行(保留{}天)、NPC追问删 {} 行(保留{}天)、Chat幂等终态删 {} 行(保留{}小时) 失败步骤={}",
                browse, browseDays, event, eventDays, npcChat, npcChatDays,
                npcChatRequest, npcChatRequestHours, failedSteps);
        if (firstFailure != null) {
            IllegalStateException failure = new IllegalStateException(
                    "Data retention cleanup failed steps=" + failedSteps, firstFailure);
            try {
                if (alarmService != null) {
                    alarmService.alarmThrottled("job.data_retention.failed", "合规留存清理失败",
                            "failedSteps=" + failedSteps + " type=" + firstFailure.getClass().getSimpleName());
                }
            } catch (RuntimeException alarmFailure) {
                failure.addSuppressed(alarmFailure);
            }
            throw failure;
        }
    }

    private RuntimeException record(java.util.List<String> failedSteps, String step, RuntimeException e,
                                    RuntimeException firstFailure) {
        log.error("留存清理步骤失败 step={}", step, e);
        failedSteps.add(step);
        if (firstFailure == null) return e;
        firstFailure.addSuppressed(e);
        return firstFailure;
    }
}
