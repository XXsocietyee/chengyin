-- 2026-12-23 选中的伙伴跟账号走:ums_member 加 pet(peng / douya / gudu / mashu / mian;NULL = 没选过,按阿蓬显示)。
-- 先执行本迁移再发新 jar:/api/user/info 会读这一列。旧 jar 不读,先加不影响。
-- 幂等:列已存在时跳过。
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ums_member' AND COLUMN_NAME = 'pet');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE ums_member ADD COLUMN pet varchar(16) NULL DEFAULT NULL COMMENT ''选中的伙伴''',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
