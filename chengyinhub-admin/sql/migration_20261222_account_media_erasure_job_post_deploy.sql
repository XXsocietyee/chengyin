-- POST_DEPLOY only(ci/migration_ledger.py POST_DEPLOY_MIGRATIONS):新 jar 已上线、健康、且含 accountMediaErasureTask 后才跑。
-- 不能先于新 jar 跑:调度器会校验全部 sys_job 行的 bean(不论 status),旧 jar 没有这个 bean 会停掉全部定时任务。
--
-- 改什么:sys_job 新增一行 accountMediaErasureTask.run(),每小时一轮,注册即启用(status='0')。
--   启用是安全的:真正删文件由 sys_config 的 account.media.erasure.enabled 控制,默认 false,此时任务只在日志里报数。
-- 不改什么:已有的这一行(含运维改过的 cron / 状态);重跑不插第二行。
-- 回滚到旧 jar 前必须先删这一行:DELETE FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()';

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_name = 'account_media_erasure' AND engine = 'InnoDB') = 1
  AND (SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()') <= 1
  AS account_media_erasure_job_preconditions;

INSERT INTO sys_job
  (job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status,
   create_by, create_time, remark)
SELECT '注销账号照片文件删除', 'DEFAULT', 'accountMediaErasureTask.run()', '47 23 * * * ?',
       '3', '1', '0', 'admin', NOW(),
       '每小时一轮，每轮最多 50 个文件；开关 account.media.erasure.enabled 为 false 时只报数'
WHERE NOT EXISTS (
  SELECT 1 FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()'
);

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()';
