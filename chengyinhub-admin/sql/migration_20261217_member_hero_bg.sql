-- 2026-12-17 业主(1 yes):个人主页背景跟账号走 —— 之前只存在本机,换机 / 清缓存后回到旧图。
-- ums_member 加 hero_bg(本人自选主页背景图 URL,走与头像同一套附件归属与内容安全)。
-- 幂等:列已存在时跳过。
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ums_member' AND COLUMN_NAME = 'hero_bg');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE ums_member ADD COLUMN hero_bg varchar(512) NULL DEFAULT NULL COMMENT ''个人主页背景图'' AFTER case_pics',
  'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
