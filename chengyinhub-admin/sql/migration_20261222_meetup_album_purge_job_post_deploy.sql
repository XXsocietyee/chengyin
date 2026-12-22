-- POST_DEPLOY only(ci/migration_ledger.py POST_DEPLOY_MIGRATIONS):新 jar 已上线、健康、且含 meetupAlbumPurgeTask 后才跑。
-- 不能先于新 jar 跑:调度器会校验全部 sys_job 行的 bean(不论 status),旧 jar 没有这个 bean 会停掉全部定时任务。
--
-- 改什么:sys_job 新增一行 meetupAlbumPurgeTask.run(),每 10 分钟一轮,注册即启用(status='0'),不允许并发(concurrent='1')。
--   每轮:已删除/已取消场次满 30 天的相册照片交给删除队列(最多 50 张),再删队列里到期的对象(最多 50 个)。
--   只碰 meetup_album_* 表与这些表记录的服务端生成对象键;两台服务器同时跑靠逐行领取与行锁复核保证同一对象只删一次。
-- 不改什么:已有的这一行(含运维改过的 cron / 状态);重跑不插第二行。
-- 回滚到旧 jar 前必须先删这一行:DELETE FROM sys_job WHERE invoke_target = 'meetupAlbumPurgeTask.run()';

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.tables
        WHERE table_schema = DATABASE()
          AND table_name IN ('meetup_album_photo', 'meetup_album_file_purge', 'meetup_album_retention')) = 3
  AND (SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'meetupAlbumPurgeTask.run()') <= 1
  AS meetup_album_purge_job_preconditions;

INSERT INTO sys_job
  (job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status,
   create_by, create_time, remark)
SELECT '活动相册文件清理', 'DEFAULT', 'meetupAlbumPurgeTask.run()', '0 7/10 * * * ?',
       '3', '1', '0', 'admin', NOW(),
       '每 10 分钟一轮；已删除/已取消场次满 30 天的照片入删除队列，每轮最多 50 张照片、50 个文件'
WHERE NOT EXISTS (
  SELECT 1 FROM sys_job WHERE invoke_target = 'meetupAlbumPurgeTask.run()'
);

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 FROM sys_job WHERE invoke_target = 'meetupAlbumPurgeTask.run()';
