-- Questify 2026 P05(2026-12-18):roam_poi 地点质量字段(勘验、照片、可达性、开放时段、安全提示)。
-- 全部可空、无默认值:NULL = 未勘验,不得被召回当成「已核实安全」。只加列,不回填,不动读写代码。
-- 后台录入表单、过期复验提醒(Quartz)与召回排除是 P05 的后续步骤,不在本迁移内。
-- 可重复执行:每列已存在则跳过。
-- ⚠️ 生产执行前必须走 chengyin-db-migrate 的只读预检 + owner 确认,本 PR 不在任何库上执行。
-- 回滚(确认没有代码读写这些列后):
--   ALTER TABLE roam_poi DROP COLUMN verified_at, DROP COLUMN verified_by, DROP COLUMN photo_asset_ids,
--     DROP COLUMN public_access, DROP COLUMN open_window, DROP COLUMN safety_notes;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='roam_poi' AND column_name='verified_at')=0,
    'ALTER TABLE roam_poi ADD COLUMN verified_at DATETIME NULL COMMENT ''最近一次实地勘验时间;NULL 未勘验''',
    'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='roam_poi' AND column_name='verified_by')=0,
    'ALTER TABLE roam_poi ADD COLUMN verified_by BIGINT NULL COMMENT ''勘验人 sys_user.user_id''',
    'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='roam_poi' AND column_name='photo_asset_ids')=0,
    'ALTER TABLE roam_poi ADD COLUMN photo_asset_ids VARCHAR(1024) NULL COMMENT ''勘验照片:app_media_asset.id 的 JSON 数组串''',
    'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='roam_poi' AND column_name='public_access')=0,
    'ALTER TABLE roam_poi ADD COLUMN public_access TINYINT NULL COMMENT ''1 公共空间可达(无需进入私人场地) 0 否;NULL 未勘验''',
    'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='roam_poi' AND column_name='open_window')=0,
    'ALTER TABLE roam_poi ADD COLUMN open_window VARCHAR(255) NULL COMMENT ''开放时段(如 09:00-21:00;季节/周几限制写明);NULL 未勘验''',
    'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='roam_poi' AND column_name='safety_notes')=0,
    'ALTER TABLE roam_poi ADD COLUMN safety_notes VARCHAR(500) NULL COMMENT ''安全提示(车流、夜间照明、水边等)''',
    'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- runner: assert=scalar-true
SELECT COUNT(*) = 6 AS assertion_ok FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'roam_poi' AND is_nullable = 'YES'
  AND CONCAT(column_name, ':', column_type) IN (
    'verified_at:datetime', 'verified_by:bigint', 'photo_asset_ids:varchar(1024)',
    'public_access:tinyint', 'open_window:varchar(255)', 'safety_notes:varchar(500)');
