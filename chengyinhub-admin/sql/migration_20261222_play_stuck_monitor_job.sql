-- POST_DEPLOY only(ci/migration_ledger.py POST_DEPLOY_MIGRATIONS):新 jar 已上线、健康、且含 playStuckMonitorTask 这个 bean 后才跑。
-- 不能先于新 jar 跑:SysJobServiceImpl.init 启动时、MySqlSchedulerCoordinator 每 2 秒都会校验全部 sys_job 行的
-- invoke_target bean(不论 status)。旧 jar 没有这个 bean ⇒ 正在跑的旧 jar 会停掉全部定时任务,
-- 旧 jar 也无法在带这一行的库上启动。写法同 migration_20261104_content_safety_jobs_post_deploy.sql。
--
-- 改什么:sys_job 新增一行 playStuckMonitorTask.run()(r17-L04 玩家卡住巡检),注册为暂停(status='1'),
--   新 jar 读回后由业主在后台启用。任务只读聚合 topic_route_session / topic_route_action / biz_event_log /
--   photo_check_intent / game_runtime_session,超阈值走 AlarmService;规则 R1–R5 与阈值见 PlayStuckMonitorTask 注释。
--   启用前先确认生产 alarm.webhook 已配置:没配只写 error 日志、不推送(地址不进公开仓)。
--   cron 每 10 分钟的第 1 分 37 秒,避开整点整秒和现有任务的秒位。
-- 不改什么:已有任何 sys_job 行(含运维已启用 / 改过 cron 的这一行);重跑不插第二行。
--
-- 回滚到旧 jar 前必须先删这一行(否则旧 jar 起不来):
--   DELETE FROM sys_job WHERE invoke_target = 'playStuckMonitorTask.run()';
-- 再次前滚到新 jar 后重跑本文件即可恢复(暂停态,需重新启用)。

-- 前置:巡检按时间列扫描要用的三条索引已在(migration_20261222_play_stuck_monitor_indexes.sql),且这个目标没有重复行。
-- runner: assert=scalar-true
SELECT (SELECT COUNT(DISTINCT table_name, index_name) FROM information_schema.STATISTICS
        WHERE table_schema = DATABASE()
          AND ((table_name = 'topic_route_session' AND index_name = 'idx_topic_route_status_update')
            OR (table_name = 'topic_route_action' AND index_name = 'idx_topic_route_action_time')
            OR (table_name = 'photo_check_intent' AND index_name = 'idx_photo_state_updated'))) = 3
  AND (SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'playStuckMonitorTask.run()') <= 1
  AS play_stuck_job_preconditions;

INSERT INTO sys_job
  (job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status,
   create_by, create_time, remark)
SELECT '玩家卡住巡检', 'DEFAULT', 'playStuckMonitorTask.run()', '37 1/10 * * * ?',
       '3', '1', '1', 'admin', NOW(),
       '每 10 分钟只读巡检节点停滞 / 失败循环 / 照片判定超时等,超阈值告警;启用前确认告警 webhook 已配置'
WHERE NOT EXISTS (
  SELECT 1 FROM sys_job WHERE invoke_target = 'playStuckMonitorTask.run()'
);

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'playStuckMonitorTask.run()') = 1
  AS play_stuck_job_registered;
