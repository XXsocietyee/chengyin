-- 群消息修改记录期限作业 chatRevisionRetentionTask.run() 的 sys_job 登记,由运维按 ops/chat-change-records.md 手工执行。
-- 不是迁移:不在 chengyinhub-admin/sql/,发布工具不会自动执行它。登记为暂停(status='1')、不允许并发(concurrent='1');
-- 作业里各步默认都关、开了也先只计数,启用前先读文档。可重复执行:已有同名 invoke_target 时不再插入。
-- 撤销:DELETE FROM sys_job WHERE invoke_target = 'chatRevisionRetentionTask.run()';
INSERT INTO sys_job(job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status, create_by, create_time, remark)
SELECT '消息修改记录期限', 'COMPLIANCE', 'chatRevisionRetentionTask.run()', '0 20 4 * * ?',
       '3', '1', '1', 'system', NOW(), '默认暂停;各步默认关且只计数,见 ops/chat-change-records.md'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM sys_job WHERE invoke_target = 'chatRevisionRetentionTask.run()');
