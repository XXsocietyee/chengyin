-- 2026-12-22 业主决定:年龄政策按市场(CN/US)、按年龄段与功能配置。一期两个市场都只面向 18+(teen access 关)。
-- ums_member 加 age_band(年龄段,AgeBand 名称)与 adult_from(满 18 周岁当天)。
-- 只存年龄段 + 满 18 当天,不存完整出生日期。纯新增、可空、无默认值:存量账号保持 NULL(一期按成年处理,行为不变)。
-- 幂等:列已存在时跳过。
-- 回滚(先回退依赖这两列的 jar,再执行;会丢弃已写入的年龄段):
--   ALTER TABLE ums_member DROP COLUMN adult_from;
--   ALTER TABLE ums_member DROP COLUMN age_band;
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ums_member' AND COLUMN_NAME = 'age_band');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE ums_member ADD COLUMN age_band varchar(16) NULL DEFAULT NULL COMMENT ''年龄段 AgeBand: UNKNOWN/UNDER_MINIMUM/TEEN_EARLY/TEEN_LATE/ADULT'' AFTER hero_bg',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ums_member' AND COLUMN_NAME = 'adult_from');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE ums_member ADD COLUMN adult_from date NULL DEFAULT NULL COMMENT ''满18周岁当天(UTC 日期)'' AFTER age_band',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
