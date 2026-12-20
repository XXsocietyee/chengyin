-- 常客(Local Legend,Bet ③ 俱乐部闭环,2026-12-19)。
-- 目的:近 90 天在某据点(roam_poi)/商家(mms_merchant)到访日最多的玩家;每天最多算一次。
--   ① local_legend_board       夜间快照榜(每地点前 20 名),localLegendTask 整块先删后插重算
--   ② local_legend_perk        商家给常客的福利(商家提供和兑现,平台不结算;不得要求分享)
--   ③ local_legend_preference  玩家本人的常客榜退出/重新加入(没有行 = 参与)
--   ④ roam_shop_visit 加索引 idx_source_time(source_type, source_id, visited_at):按地点 + 时间窗聚合,
--      原表只有 (member_id, visited_at) 与 (session_id, source_type, source_id),按地点查会全表扫描
--   ⑤ sys_job 注册 localLegendTask.run():每天 03:30 / 04:30 / 05:30(后两次只补当天未算完的地点)
-- 前置:migration_roam.sql(roam_poi)、migration_city_merchant_node.sql(roam_poi.merchant_id/type=2)、
--       migration_roam_shop_visit_20260716.sql(roam_shop_visit)、migration_20261012_roam_claim_fingerprints.sql。
-- 功能闸 feature.flag.localLegend 不在本迁移里写:没有这一行 = 关(端点 404、任务空跑)。
-- 幂等:CREATE TABLE IF NOT EXISTS;索引先读 information_schema 再 PREPARE;sys_job 用 INSERT ... WHERE NOT EXISTS。
--       无数据回填、无 UPDATE/DELETE。
-- ⚠️ 本 PR 不在任何库上执行;生产执行前必须走 chengyin-db-migrate 只读预检 + owner 确认。
-- 回滚(先确认 feature.flag.localLegend 不为 true):
--   DELETE FROM sys_job WHERE invoke_target = 'localLegendTask.run()';
--   ALTER TABLE roam_shop_visit DROP INDEX idx_source_time;
--   DROP TABLE IF EXISTS local_legend_preference;
--   DROP TABLE IF EXISTS local_legend_perk;
--   DROP TABLE IF EXISTS local_legend_board;

CREATE TABLE IF NOT EXISTS local_legend_board (
  id                BIGINT      NOT NULL AUTO_INCREMENT,
  place_type        VARCHAR(16) NOT NULL COMMENT 'STATION=roam_poi.id MERCHANT=mms_merchant.id',
  place_id          BIGINT      NOT NULL,
  rank_no           INT         NOT NULL COMMENT '1 = 常客',
  member_id         BIGINT      NOT NULL,
  visit_days        INT         NOT NULL COMMENT '窗口内不同到访日数(每天最多一次)',
  last_visit_day    DATE        NOT NULL COMMENT '最后计入日(Asia/Shanghai),同次数更早者在前',
  computed_for_date DATE        NOT NULL COMMENT '重算日,窗口 = [该日-90, 该日)',
  computed_at       DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_local_legend_board_place_rank (place_type, place_id, rank_no),
  KEY idx_local_legend_board_member (member_id),
  KEY idx_local_legend_board_computed (place_type, computed_for_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='常客快照榜(夜间重算,每地点前 20)';

CREATE TABLE IF NOT EXISTS local_legend_perk (
  id                   BIGINT      NOT NULL AUTO_INCREMENT,
  place_type           VARCHAR(16) NOT NULL COMMENT 'STATION / MERCHANT',
  place_id             BIGINT      NOT NULL,
  merchant_id          BIGINT      NOT NULL COMMENT '写入时校验过归属的 mms_merchant.id',
  perk_text            VARCHAR(80) NOT NULL COMMENT '福利内容(≤40 字,已过内容安全,不得要求分享)',
  monthly_limit        TINYINT     NULL COMMENT '每月可领次数,NULL = 不限',
  status               TINYINT     NOT NULL DEFAULT 1 COMMENT '1 生效 0 已移除',
  updated_by_member_id BIGINT      NOT NULL COMMENT '最后操作的商家主账号或店员',
  create_time          DATETIME    NOT NULL,
  update_time          DATETIME    NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_local_legend_perk_place (place_type, place_id),
  KEY idx_local_legend_perk_merchant (merchant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='常客福利(商家提供,平台不结算)';

CREATE TABLE IF NOT EXISTS local_legend_preference (
  member_id    BIGINT   NOT NULL,
  opted_out    TINYINT  NOT NULL DEFAULT 0 COMMENT '1 = 退出常客榜(不上榜、不计入)',
  counted_from DATETIME NULL COMMENT '重新加入当天 00:00(Asia/Shanghai),此前到访不计入',
  update_time  DATETIME NOT NULL,
  PRIMARY KEY (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='玩家本人的常客榜参与偏好(没有行 = 参与)';

SET @legend_visit_index_exists = (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'roam_shop_visit'
    AND index_name = 'idx_source_time'
);
SET @legend_visit_index_sql = IF(
  @legend_visit_index_exists = 0,
  'ALTER TABLE roam_shop_visit ADD KEY idx_source_time (source_type, source_id, visited_at)',
  'SELECT 1'
);
PREPARE legend_visit_index_stmt FROM @legend_visit_index_sql;
EXECUTE legend_visit_index_stmt;
DEALLOCATE PREPARE legend_visit_index_stmt;

-- 常客榜夜间重算:依赖 localLegendTask bean;闸关时空跑。concurrent='1' 禁止并发,status='0' 注册即启用。
INSERT INTO sys_job
    (job_name, job_group, invoke_target, cron_expression, misfire_policy, concurrent, status,
     create_by, create_time, remark)
SELECT '常客榜夜间重算', 'DEFAULT', 'localLegendTask.run()', '0 30 3,4,5 * * ?',
       '3', '1', '0', 'admin', NOW(),
       '按地点整块重算近90天常客快照榜(先删后插,可重跑),feature.flag.localLegend 关闭时不做任何事'
WHERE NOT EXISTS (
    SELECT 1 FROM sys_job WHERE invoke_target = 'localLegendTask.run()'
);

-- runner: assert=scalar-true
SELECT COUNT(*) = 3 AS migration_assertion
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name IN ('local_legend_board', 'local_legend_perk', 'local_legend_preference');

-- runner: assert=scalar-true
SELECT COUNT(*) = 3 AS migration_assertion
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'local_legend_board'
  AND index_name = 'uk_local_legend_board_place_rank'
  AND non_unique = 0;

-- runner: assert=scalar-true
SELECT COUNT(*) = 2 AS migration_assertion
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'local_legend_perk'
  AND index_name = 'uk_local_legend_perk_place'
  AND non_unique = 0;

-- runner: assert=scalar-true
SELECT COUNT(*) = 3 AS migration_assertion
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'roam_shop_visit'
  AND index_name = 'idx_source_time';

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 AS migration_assertion
FROM sys_job
WHERE invoke_target = 'localLegendTask.run()';
