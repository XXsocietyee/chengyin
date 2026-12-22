-- r17-L04:玩家卡住巡检(PlayStuckMonitorTask)按时间列做范围扫描,三张表目前都没有对应的索引。
-- 改什么:各加一条二级索引,列都来自已有迁移(20260823_topic_route_graph、photo_check_intent_20261023):
--   topic_route_session (status, update_time)        R1 节点停滞
--   topic_route_action  (create_time, outcome_code)  R3 失败循环
--   photo_check_intent  (state, updated_at)          R4a 照片判定超时
-- 幂等:索引存在则跳过;用 prepared-statement 守卫(兼容 run_migration.py 按 ; 切分)。
-- 在线 DDL:InnoDB 二级索引 ALGORITHM=INPLACE, LOCK=NONE,不阻塞读写;仍挑低峰执行。
-- 执行顺序:jar 部署前执行,先于巡检任务那份注册 SQL(它开头的断言会查这三条索引)。
--   不在本仓执行生产 DDL;走 chengyin-db-migrate 只读预检 + 业主确认。
-- 回滚:先停巡检任务,再 ALTER TABLE <表> DROP INDEX <索引>;

SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS
                 WHERE table_schema = DATABASE() AND table_name = 'topic_route_session'
                   AND index_name = 'idx_topic_route_status_update');
SET @sql := IF(@has_idx = 0,
    'ALTER TABLE topic_route_session ADD INDEX idx_topic_route_status_update (status, update_time), ALGORITHM=INPLACE, LOCK=NONE',
    'SELECT ''idx_topic_route_status_update 已存在,跳过''');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
-- runner: assert=scalar-true
SELECT COUNT(*) = 2 AS assertion_ok FROM information_schema.STATISTICS
 WHERE table_schema = DATABASE() AND table_name = 'topic_route_session' AND index_name = 'idx_topic_route_status_update';

SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS
                 WHERE table_schema = DATABASE() AND table_name = 'topic_route_action'
                   AND index_name = 'idx_topic_route_action_time');
SET @sql := IF(@has_idx = 0,
    'ALTER TABLE topic_route_action ADD INDEX idx_topic_route_action_time (create_time, outcome_code), ALGORITHM=INPLACE, LOCK=NONE',
    'SELECT ''idx_topic_route_action_time 已存在,跳过''');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
-- runner: assert=scalar-true
SELECT COUNT(*) = 2 AS assertion_ok FROM information_schema.STATISTICS
 WHERE table_schema = DATABASE() AND table_name = 'topic_route_action' AND index_name = 'idx_topic_route_action_time';

SET @has_idx := (SELECT COUNT(*) FROM information_schema.STATISTICS
                 WHERE table_schema = DATABASE() AND table_name = 'photo_check_intent'
                   AND index_name = 'idx_photo_state_updated');
SET @sql := IF(@has_idx = 0,
    'ALTER TABLE photo_check_intent ADD INDEX idx_photo_state_updated (state, updated_at), ALGORITHM=INPLACE, LOCK=NONE',
    'SELECT ''idx_photo_state_updated 已存在,跳过''');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
-- runner: assert=scalar-true
SELECT COUNT(*) = 2 AS assertion_ok FROM information_schema.STATISTICS
 WHERE table_schema = DATABASE() AND table_name = 'photo_check_intent' AND index_name = 'idx_photo_state_updated';
