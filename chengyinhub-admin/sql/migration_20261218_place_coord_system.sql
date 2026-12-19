-- Questify 2026 L05 / W01(2026-12-18):地点表标注坐标系。
-- cms_topic_node 与 roam_poi 各加 coord_system。存量行全部来自小程序 wx.getLocation({type:'gcj02'})
-- 与后台高德选点,所以列默认 GCJ02,如实标注现有数据;后续按 W01 以 WGS84 为存储基准时由写入方显式写值。
-- 只加列,不改既有列、不回填坐标、不动任何读写代码(现有读写不引用新列,先于 jar 或晚于 jar 落库都安全)。
-- 可重复执行:列已存在则跳过。
-- ⚠️ 生产执行前必须走 chengyin-db-migrate 的只读预检 + owner 确认,本 PR 不在任何库上执行。
-- 回滚(确认没有代码读写这两列后):
--   ALTER TABLE cms_topic_node DROP COLUMN coord_system;
--   ALTER TABLE roam_poi DROP COLUMN coord_system;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='cms_topic_node' AND column_name='coord_system')=0,
    'ALTER TABLE cms_topic_node ADD COLUMN coord_system VARCHAR(8) NOT NULL DEFAULT ''GCJ02'' COMMENT ''longitude/latitude 的坐标系:WGS84/GCJ02/BD09;存量为 GCJ02''',
    'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF((SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='roam_poi' AND column_name='coord_system')=0,
    'ALTER TABLE roam_poi ADD COLUMN coord_system VARCHAR(8) NOT NULL DEFAULT ''GCJ02'' COMMENT ''lat/lng 的坐标系:WGS84/GCJ02/BD09;存量为 GCJ02''',
    'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- runner: assert=scalar-true
SELECT COUNT(*) = 2 AS assertion_ok FROM information_schema.columns
WHERE table_schema = DATABASE() AND column_name = 'coord_system'
  AND table_name IN ('cms_topic_node', 'roam_poi')
  AND column_type = 'varchar(8)' AND is_nullable = 'NO' AND column_default = 'GCJ02';
