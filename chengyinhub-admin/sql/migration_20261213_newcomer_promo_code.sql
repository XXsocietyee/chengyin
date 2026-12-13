-- 新人 1 元券(业主 2026-12-13):一口价优惠码可以绑定到一个会员,只有他本人能在结算页用;每个会员最多一张绑定码。
-- 执行方式:走 chengyin-db-migrate，只读预检后确认。部署新 jar 前先落库(旧 jar 不读这一列，不受影响)。
-- 可重复执行:加列 / 加唯一键前先查 information_schema。存量码保持 NULL = 任何人可用，行为不变。

SET @promo_assigned_exists := (
    SELECT COUNT(*) FROM information_schema.columns
      WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code' AND column_name = 'assigned_member_id');
SET @promo_assigned_sql := IF(@promo_assigned_exists = 0,
    'ALTER TABLE cms_promo_code ADD COLUMN assigned_member_id BIGINT NULL DEFAULT NULL COMMENT ''只限此会员使用(新人券);NULL=任何人可用'' AFTER remark',
    'SELECT 1');
PREPARE promo_assigned_stmt FROM @promo_assigned_sql;
EXECUTE promo_assigned_stmt;
DEALLOCATE PREPARE promo_assigned_stmt;

SET @promo_assigned_uk_exists := (
    SELECT COUNT(*) FROM information_schema.statistics
      WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code' AND index_name = 'uk_cms_promo_code_assigned');
SET @promo_assigned_uk_sql := IF(@promo_assigned_uk_exists = 0,
    'ALTER TABLE cms_promo_code ADD UNIQUE KEY uk_cms_promo_code_assigned (assigned_member_id)',
    'SELECT 1');
PREPARE promo_assigned_uk_stmt FROM @promo_assigned_uk_sql;
EXECUTE promo_assigned_uk_stmt;
DEALLOCATE PREPARE promo_assigned_uk_stmt;

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.columns
      WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code' AND column_name = 'assigned_member_id') = 1
   AND (SELECT COUNT(*) FROM information_schema.statistics
      WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code' AND index_name = 'uk_cms_promo_code_assigned' AND non_unique = 0) = 1
   AS promo_assigned_ready;

-- 回退:保留列与唯一键。禁止 DROP。
