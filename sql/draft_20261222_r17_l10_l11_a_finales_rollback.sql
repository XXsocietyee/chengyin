-- 回滚 A(五条终局),从备份表原样恢复。只在线上仍是 A 的改后内容时才动;别人又改过则整份回滚。
-- 执行:chengyin-db-migrate,必须带 --transaction(整份一个事务)。任何一条守卫不成立 → 1062 报错、错误里写明是哪一条 → 整份回滚,0 行生效。
-- runner: requires=transaction

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
CREATE TEMPORARY TABLE r17_guard (fail VARCHAR(80) NOT NULL PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TEMPORARY TABLE r17_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO r17_one (id) VALUES (1);
INSERT INTO r17_guard (fail) VALUES ('A回滚 9913101 备份不对'), ('A回滚 9913101 线上已不是本次改后的内容'), ('A回滚 9913101 没有回到改前'), ('A回滚 9913101 发布版本或发布内容不符'), ('A回滚 9913701 备份不对'), ('A回滚 9913701 线上已不是本次改后的内容'), ('A回滚 9913701 没有回到改前'), ('A回滚 9913701 发布版本或发布内容不符'), ('A回滚 9913901 备份不对'), ('A回滚 9913901 线上已不是本次改后的内容'), ('A回滚 9913901 没有回到改前'), ('A回滚 9913901 发布版本或发布内容不符'), ('A回滚 9914101 备份不对'), ('A回滚 9914101 线上已不是本次改后的内容'), ('A回滚 9914101 没有回到改前'), ('A回滚 9914101 发布版本或发布内容不符'), ('A回滚 9915101 备份不对'), ('A回滚 9915101 线上已不是本次改后的内容'), ('A回滚 9915101 没有回到改前'), ('A回滚 9915101 发布版本或发布内容不符');

-- 9913101 《密信》

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913101 备份不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9913129 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'e16f53c3d3773eda08331c662ce1b569'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913101 线上已不是本次改后的内容' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913129 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('e16f53c3d3773eda08331c662ce1b569', 'a7a3ba732789f3b4cfbd407279940914')), 0) = 0;

UPDATE cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id
SET m.advanced_config_json = b.advanced_config_json, m.update_by = b.update_by, m.update_time = NOW()
WHERE m.id = 9913129 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = 'a7a3ba732789f3b4cfbd407279940914';

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913101 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913129 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'e16f53c3d3773eda08331c662ce1b569'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913101 发布版本或发布内容不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913101 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- 9913701 《引路人》

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913701 备份不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9913747 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '610655f06ebd9b5720f3e236f43b23fe'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913701 线上已不是本次改后的内容' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913747 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('610655f06ebd9b5720f3e236f43b23fe', '8a48d6d3fa58b0b4f62e1b3ad914ca2d')), 0) = 0;

UPDATE cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id
SET m.advanced_config_json = b.advanced_config_json, m.update_by = b.update_by, m.update_time = NOW()
WHERE m.id = 9913747 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = '8a48d6d3fa58b0b4f62e1b3ad914ca2d';

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913701 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913747 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '610655f06ebd9b5720f3e236f43b23fe'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913701 发布版本或发布内容不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913701 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- 9913901 《失忆》

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913901 备份不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9913951 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '8d882d04c12ad102f99b3c89ad26c0e0'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913901 线上已不是本次改后的内容' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913951 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('8d882d04c12ad102f99b3c89ad26c0e0', 'ede5f6b99665d000430c0e25632ebe65')), 0) = 0;

UPDATE cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id
SET m.advanced_config_json = b.advanced_config_json, m.update_by = b.update_by, m.update_time = NOW()
WHERE m.id = 9913951 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = 'ede5f6b99665d000430c0e25632ebe65';

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913901 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913951 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '8d882d04c12ad102f99b3c89ad26c0e0'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9913901 发布版本或发布内容不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913901 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- 9914101 《铅字》

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9914101 备份不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9914149 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'ac69be79530c0a468c7b0627ad0aa136'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9914101 线上已不是本次改后的内容' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9914149 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('ac69be79530c0a468c7b0627ad0aa136', '9a26679c999bd097f30acd6e816d4f73')), 0) = 0;

UPDATE cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id
SET m.advanced_config_json = b.advanced_config_json, m.update_by = b.update_by, m.update_time = NOW()
WHERE m.id = 9914149 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = '9a26679c999bd097f30acd6e816d4f73';

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9914101 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9914149 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'ac69be79530c0a468c7b0627ad0aa136'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9914101 发布版本或发布内容不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9914101 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- 9915101 《末日寒冬》

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9915101 备份不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9915159 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'a9ccc72e7a51ec0d45bdaae746f80465'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9915101 线上已不是本次改后的内容' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9915159 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('a9ccc72e7a51ec0d45bdaae746f80465', '1c6d04024074f696305d5611b3e95316')), 0) = 0;

UPDATE cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id
SET m.advanced_config_json = b.advanced_config_json, m.update_by = b.update_by, m.update_time = NOW()
WHERE m.id = 9915159 AND MD5(CONVERT(CAST(m.advanced_config_json AS CHAR) USING utf8mb4)) = '1c6d04024074f696305d5611b3e95316';

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9915101 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9915159 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'a9ccc72e7a51ec0d45bdaae746f80465'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A回滚 9915101 发布版本或发布内容不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9915101 AND route_mode = 'LINEAR' AND config_version = 3 AND published_config_version = 3 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
