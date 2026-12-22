-- 2026-12-22 通行证 Apple 消息收件表:同名旧表让位(契约 docs/api/apple-pass.md)。未执行。
-- 为什么:一个没有合入本仓库的旧版本也建过 platform_pass_apple_notification,列不同(payload_hash 必填,没有 outcome)。
--   在这种库上 migration_20261222_apple_pass.sql 的 CREATE TABLE IF NOT EXISTS 会直接跳过,Apple 的每条消息随后都写不进去。
--   TEST 库上见过;生产是否有同名旧表,执行前先只读核对。
-- 执行方式:走 chengyin-db-migrate,只读预检后确认;紧跟 migration_20261222_apple_pass.sql,先于新 jar。
-- 做什么:没有 outcome 列 = 旧表 → 改名保留为 platform_pass_apple_notification_r6a(不删任何行),再按新结构建表。
--   已经是新结构 → 什么都不改。可重复执行。
-- 回滚:不需要。旧表的内容仍在 platform_pass_apple_notification_r6a。

SET @pan_old := (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
    AND table_name = 'platform_pass_apple_notification')
  - (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
    AND table_name = 'platform_pass_apple_notification' AND column_name = 'outcome');
SET @pan_sql := IF(@pan_old = 1,
    'RENAME TABLE platform_pass_apple_notification TO platform_pass_apple_notification_r6a', 'SELECT 1');
PREPARE pan_stmt FROM @pan_sql;
EXECUTE pan_stmt;
DEALLOCATE PREPARE pan_stmt;

-- 与 migration_20261222_apple_pass.sql 的建表语句相同
CREATE TABLE IF NOT EXISTS platform_pass_apple_notification (
  notification_uuid char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  notification_type varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  transaction_id varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  environment varchar(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  outcome varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '' COMMENT 'GRANTED / REVOKED / RESTORED / RECORDED / UNMATCHED / SANDBOX_REFUSED',
  create_time datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (notification_uuid),
  KEY idx_platform_pass_apple_notification_tx (transaction_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='通行证：Apple 消息收件（每条一次；不存签名原文与账号码）';

-- 结构读回:恰好是新结构的六列
-- runner: assert=scalar-true
SELECT (SELECT GROUP_CONCAT(column_name ORDER BY ordinal_position SEPARATOR ',') FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'platform_pass_apple_notification')
  = 'notification_uuid,notification_type,transaction_id,environment,outcome,create_time' AS assertion_ok;
