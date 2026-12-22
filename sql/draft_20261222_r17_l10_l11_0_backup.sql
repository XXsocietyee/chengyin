-- r17 L10/L11 备份:A / B / C 会动的 9 行(6 个模板、3 条路线)。只新建两张备份表,不改业务数据。
-- 执行:chengyin-db-migrate,不带 --transaction(含建表)。只备份内容与 12-19 恢复后、加上之后已执行补丁完全一致的行;对不上的不备份,A / B / C 的守卫随后会拦住。
-- 可重复执行:已有备份不会被覆盖(改完以后再跑也不会把新内容当成旧内容存进去)。确认不再需要回滚后,这两张表由业主决定何时删。

CREATE TABLE IF NOT EXISTS bak_r17_l10l11_template (
  id BIGINT NOT NULL PRIMARY KEY,
  advanced_config_json JSON NOT NULL,
  update_by VARCHAR(64) NULL,
  update_time DATETIME NULL,
  backup_time DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bak_r17_l10l11_topic (
  id BIGINT NOT NULL PRIMARY KEY,
  journey_story_json JSON NOT NULL,
  update_by VARCHAR(64) NULL,
  update_time DATETIME NULL,
  backup_time DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO bak_r17_l10l11_template (id, advanced_config_json, update_by, update_time, backup_time)
SELECT m.id, m.advanced_config_json, m.update_by, m.update_time, NOW() FROM cms_member_template m
WHERE NOT EXISTS (SELECT 1 FROM bak_r17_l10l11_template b WHERE b.id = m.id)
  AND ((m.id = 9913129 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = 'e16f53c3d3773eda08331c662ce1b569')
    OR (m.id = 9913747 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = '610655f06ebd9b5720f3e236f43b23fe')
    OR (m.id = 9913951 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = '8d882d04c12ad102f99b3c89ad26c0e0')
    OR (m.id = 9914149 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = 'ac69be79530c0a468c7b0627ad0aa136')
    OR (m.id = 9915159 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = 'a9ccc72e7a51ec0d45bdaae746f80465')
    OR (m.id = 9920043 AND JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = '终点 · 恒隆广场'));

INSERT INTO bak_r17_l10l11_topic (id, journey_story_json, update_by, update_time, backup_time)
SELECT m.id, m.journey_story_json, m.update_by, m.update_time, NOW() FROM cms_topic m
WHERE NOT EXISTS (SELECT 1 FROM bak_r17_l10l11_topic b WHERE b.id = m.id)
  AND ((m.id = 9913001 AND MD5(CONVERT(CAST(m.journey_story_json AS CHAR) USING utf8mb4)) = '007fa11a5145629bbc074560c2f62840')
    OR (m.id = 9913101 AND MD5(CONVERT(CAST(m.journey_story_json AS CHAR) USING utf8mb4)) = '97c8442addafaa21da7ac35a36eb86b2')
    OR (m.id = 9920001 AND MD5(CONVERT(CAST(COALESCE(JSON_EXTRACT(m.journey_story_json, '$.corridorBeats'), CAST('[]' AS JSON)) AS CHAR) USING utf8mb4)) = 'd751713988987e9331980363e24189ce'));

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM bak_r17_l10l11_template WHERE id IN (9913129, 9913747, 9913951, 9914149, 9915159, 9920043)) + (SELECT COUNT(*) FROM bak_r17_l10l11_topic WHERE id IN (9913001, 9913101, 9920001)) = 9 AS assertion_ok;
