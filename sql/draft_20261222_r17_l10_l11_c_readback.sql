-- r17 C 执行后的只读回读:--read-only。跑过 c_photo_title 之后跑;没跑之前或回滚之后,断言会失败(那时看 c_preflight 的 state)。
-- 第 1 段 19 行,依次为:主题 id、站点 id、站名、模板 id、原标题、现在的标题。
SELECT b.topic_id, b.node_id, n.name AS node_name, b.id AS template_id, JSON_UNQUOTE(JSON_EXTRACT(b.advanced_config_json, '$.photoCheck.title')) AS old_title, JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) AS current_title
FROM bak_r17_c_photo_title b JOIN cms_member_template m ON m.id = b.id LEFT JOIN cms_topic_node n ON n.id = b.node_id ORDER BY b.topic_id, b.node_id;

-- 19 个都是新标题
-- runner: assert=scalar-true
SELECT COALESCE(COUNT(*) = 19 AND SUM(JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = CASE b.node_id WHEN 9921621 THEN '愚园路 · 江苏路一带 · 自己找一棵树' WHEN 9921622 THEN '中山公园一带 · 自己找一棵树' ELSE '最后一棵树' END) = 19, 0) AS assertion_ok FROM bak_r17_c_photo_title b JOIN cms_member_template m ON m.id = b.id;

-- 标题以外与备份逐字节相同
-- runner: assert=scalar-true
SELECT COALESCE(COUNT(*) = 19 AND SUM(CAST(CAST(JSON_SET(m.advanced_config_json, '$.photoCheck.title', '') AS CHAR) AS BINARY) = CAST(CAST(JSON_SET(b.advanced_config_json, '$.photoCheck.title', '') AS CHAR) AS BINARY)) = 19, 0) AS assertion_ok FROM bak_r17_c_photo_title b JOIN cms_member_template m ON m.id = b.id;
