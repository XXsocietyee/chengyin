-- r17-L04 让「卡住」看得见:玩家卡住巡检定时任务(sys_job)。只读聚合 topic_route_session / topic_route_action /
-- biz_event_log / photo_check_intent / game_runtime_session,超阈值 → AlarmService(钉钉/企微 webhook)。
-- 规则 R1–R5 与阈值见 PlayStuckMonitorTask 注释,application.yml 用 chengyin.monitor.play-stuck.* 调整。
-- ★前提:生产 alarm.webhook(ALARM_WEBHOOK)是否已配置需业主读回;未配置时只写 error 日志,不推送(地址不进公开仓)。
-- ★执行顺序:同 migration_audit_backlog_monitor_job.sql —— 随 schema 迁移在 jar 部署前执行,部署重启时 Quartz 装载;
--    部署后才 seed 需再重启或在后台对本条「修改→保存」热加载。新增 Quartz 任务属 AGENTS「Ask first」,执行前须业主确认。
-- 幂等:先删同 invoke_target 再插入,可重复执行。concurrent='1' 禁并发;每 10 分钟巡检。
DELETE FROM sys_job WHERE invoke_target = 'playStuckMonitorTask.run()';
INSERT INTO sys_job (job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status, create_time)
VALUES ('玩家卡住巡检', 'DEFAULT', 'playStuckMonitorTask.run()', '0 0/10 * * * ?', '3', '1', '0', NOW());
