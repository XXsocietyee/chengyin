-- 回滚 C(19 个圣诞颂歌拍照题标题),从 bak_r17_c_photo_title 原样恢复。之后要重新执行,直接再跑 c_photo_title。
-- 执行:chengyin-db-migrate,必须带 --transaction(整份一个事务)。任何一条守卫不成立 → 1062 报错、错误里写明是哪一条 → 整份回滚,0 行生效。
-- runner: requires=transaction

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
CREATE TEMPORARY TABLE r17_guard (fail VARCHAR(80) NOT NULL PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TEMPORARY TABLE r17_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO r17_one (id) VALUES (1);
INSERT INTO r17_guard (fail) VALUES ('C回滚 备份不是 19 行'), ('C回滚 有标题既不是原标题也不是本次的新标题'), ('C回滚 标题以外的内容已被别人改过'), ('C回滚 没有回到改前');

INSERT INTO r17_guard (fail)
SELECT 'C回滚 备份不是 19 行' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM bak_r17_c_photo_title), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C回滚 有标题既不是原标题也不是本次的新标题' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM bak_r17_c_photo_title b JOIN cms_member_template m ON m.id = b.id WHERE JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) IN (JSON_UNQUOTE(JSON_EXTRACT(b.advanced_config_json, '$.photoCheck.title')), CASE b.node_id WHEN 9921621 THEN '愚园路 · 江苏路一带 · 自己找一棵树' WHEN 9921622 THEN '中山公园一带 · 自己找一棵树' ELSE '最后一棵树' END)), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C回滚 标题以外的内容已被别人改过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM bak_r17_c_photo_title b JOIN cms_member_template m ON m.id = b.id WHERE CAST(CAST(JSON_SET(m.advanced_config_json, '$.photoCheck.title', '') AS CHAR) AS BINARY) = CAST(CAST(JSON_SET(b.advanced_config_json, '$.photoCheck.title', '') AS CHAR) AS BINARY)), 0) = 0;

UPDATE cms_member_template m JOIN bak_r17_c_photo_title b ON b.id = m.id
SET m.advanced_config_json = b.advanced_config_json
WHERE JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = CASE b.node_id WHEN 9921621 THEN '愚园路 · 江苏路一带 · 自己找一棵树' WHEN 9921622 THEN '中山公园一带 · 自己找一棵树' ELSE '最后一棵树' END;

INSERT INTO r17_guard (fail)
SELECT 'C回滚 没有回到改前' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM bak_r17_c_photo_title b JOIN cms_member_template m ON m.id = b.id WHERE CAST(CAST(m.advanced_config_json AS CHAR) AS BINARY) = CAST(CAST(b.advanced_config_json AS CHAR) AS BINARY)), 0) = 0;

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
