-- 2026-12-22 隐私：关闭使用数据时一并清除本人已存的行为事件与浏览记录（chengyin.analytics.erase-events-on-opt-out.enabled，默认关）。
-- 只给 member_analytics_preference 加一列与一个索引，不改其他表：
--   erase_events_before 非空 = 本人此前关掉了使用数据，biz_event_log（create_time）与 tms_browse_record（browse_time）里
--   早于这一时刻的本人行还没删完；删完后由服务端清回 NULL。崩溃后由定时步骤续删；未删完期间报表与浏览数不读这些行。
-- 接口合同：docs/api/analytics-opt-out.md。前置：migration_20261222_analytics_opt_out.sql（建表）。
-- 生产执行必须走 chengyin-db-migrate；可重复执行（按 information_schema 判断是否已加）。
-- 先执行本迁移，再部署 jar；开关默认关，开关关时不读不写这一列。
--
-- 回滚（先把开关关掉并回退 jar，再执行；未删完的清除随列一起放弃，已删的行不能恢复）：
--   ALTER TABLE member_analytics_preference DROP INDEX idx_map_erase_events_before, DROP COLUMN erase_events_before;

SET @map_erase_column_exists := (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE table_schema = DATABASE() AND table_name = 'member_analytics_preference'
      AND column_name = 'erase_events_before'
);
SET @map_erase_column_ddl := IF(
    @map_erase_column_exists = 0,
    'ALTER TABLE member_analytics_preference ADD COLUMN erase_events_before DATETIME(3) NULL COMMENT ''非空：本人早于此刻的行为事件与浏览记录待删'' AFTER changed_at',
    'SELECT ''member_analytics_preference.erase_events_before already exists, skip'''
);
PREPARE map_erase_column_stmt FROM @map_erase_column_ddl;
EXECUTE map_erase_column_stmt;
DEALLOCATE PREPARE map_erase_column_stmt;

SET @map_erase_index_exists := (
    SELECT COUNT(*) FROM information_schema.STATISTICS
    WHERE table_schema = DATABASE() AND table_name = 'member_analytics_preference'
      AND index_name = 'idx_map_erase_events_before'
);
SET @map_erase_index_ddl := IF(
    @map_erase_index_exists = 0,
    'ALTER TABLE member_analytics_preference ADD KEY idx_map_erase_events_before (erase_events_before)',
    'SELECT ''idx_map_erase_events_before already exists, skip'''
);
PREPARE map_erase_index_stmt FROM @map_erase_index_ddl;
EXECUTE map_erase_index_stmt;
DEALLOCATE PREPARE map_erase_index_stmt;

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 AS assertion_ok FROM information_schema.COLUMNS
 WHERE table_schema = DATABASE() AND table_name = 'member_analytics_preference'
   AND column_name = 'erase_events_before' AND is_nullable = 'YES';
