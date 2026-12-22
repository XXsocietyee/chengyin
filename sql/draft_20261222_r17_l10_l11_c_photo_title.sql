-- 圣诞颂歌 17 条路线最后一站的拍照题标题改为「最后一棵树」;上海愚园路 9921621、9921622 换成当地地名。共 19 行,业主 2026-12-22 批准。
-- 未执行。现在的线上 jar 和客户端就能跑,不用等 r17。顺序:c_preflight(只读)→ c_backup → 本文件 → c_readback(只读)。见 sql/r17/README.md 第 5 节。
-- 执行:chengyin-db-migrate,必须带 --transaction(整份一个事务)。任何一条守卫不成立 → 1062 报错、错误里写明是哪一条 → 整份回滚,0 行生效。
-- runner 的事务模式不收 SELECT,所以前后断言写成往 r17_guard 插重复主键;scalar-true 断言在前后的 preflight、backup、readback 里。
-- 只改 cms_member_template.advanced_config_json 里的 $.photoCheck.title,不碰 update_by / update_time,不点「发布」,不改版本号。
-- 不要为了让它生效去放宽守卫。重复执行:已是新标题则改 0 行、守卫照样通过。
-- runner: requires=transaction

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one, r17_old, r17_c;
CREATE TEMPORARY TABLE r17_guard (fail VARCHAR(80) NOT NULL PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TEMPORARY TABLE r17_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO r17_one (id) VALUES (1);
INSERT INTO r17_guard (fail) VALUES ('C 改前:不是正好 17 条路线的最后一站加上海两站'), ('C 改前:有模板不是只给这一站用'), ('C 改前:有标题既不是原标题也不是新标题'), ('C 改前:已发布配置里自带拍照题,改模板没用'), ('C 改前:备份不全(先跑 c_backup)'), ('C 改前:备份之后标题以外的内容变了'), ('C 改后:19 个标题不全是新标题'), ('C 改后:标题以外的内容变了');
CREATE TEMPORARY TABLE r17_old (topic_id BIGINT NOT NULL PRIMARY KEY, old_title VARCHAR(100) COLLATE utf8mb4_bin NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TEMPORARY TABLE r17_c (node_id BIGINT NOT NULL PRIMARY KEY, topic_id BIGINT NOT NULL, template_id BIGINT NULL, old_title VARCHAR(100) COLLATE utf8mb4_bin NOT NULL, new_title VARCHAR(100) COLLATE utf8mb4_bin NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO r17_old (topic_id, old_title) VALUES
  (9920001, '终点 · 恒隆广场'),
  (9920101, '终点 · 皇后像广场'),
  (9920201, '终点 · 时代广场'),
  (9920301, '终点 · 海港城'),
  (9920401, '终点 · K11购物艺术馆'),
  (9920501, '终点 · 威尼斯人'),
  (9920601, '终点 · 美狮美高梅'),
  (9920701, '终点 · 议事亭前地'),
  (9920801, '终点 · 三里屯太古里北区'),
  (9920901, '终点 · 星河COCO Park'),
  (9921001, '终点 · 宝安大仟里'),
  (9921101, '终点 · 天环广场'),
  (9921201, '终点 · 成都远洋太古里'),
  (9921301, '终点 · 青岛万象城'),
  (9921401, '终点 · 恒隆广场'),
  (9921501, '终点 · 西安SKP'),
  (9921601, '终点 · 恒隆广场');

-- 最后一站按线上站点顺序找(章序、站序、id),不写死 id
INSERT INTO r17_c (node_id, topic_id, template_id, old_title, new_title)
SELECT n.id, n.topic_id, n.template_id, o.old_title, '最后一棵树'
FROM cms_topic_node n JOIN r17_old o ON o.topic_id = n.topic_id LEFT JOIN cms_topic_chapter c ON c.id = n.chapter_id
WHERE n.status = 1
  AND NOT EXISTS (SELECT 1 FROM cms_topic_node n2 LEFT JOIN cms_topic_chapter c2 ON c2.id = n2.chapter_id
      WHERE n2.topic_id = n.topic_id AND n2.status = 1
        AND (COALESCE(c2.sort_id, 0), COALESCE(n2.sort_id, 0), n2.id) > (COALESCE(c.sort_id, 0), COALESCE(n.sort_id, 0), n.id));
INSERT INTO r17_c (node_id, topic_id, template_id, old_title, new_title)
SELECT id, topic_id, template_id, '静安寺 · 久光一带 · 自己找一棵树', '愚园路 · 江苏路一带 · 自己找一棵树' FROM cms_topic_node WHERE id = 9921621 AND topic_id = 9921601 AND status = 1;
INSERT INTO r17_c (node_id, topic_id, template_id, old_title, new_title)
SELECT id, topic_id, template_id, '南京西路 · 嘉里中心一带 · 自己找一棵树', '中山公园一带 · 自己找一棵树' FROM cms_topic_node WHERE id = 9921622 AND topic_id = 9921601 AND status = 1;

INSERT INTO r17_guard (fail)
SELECT 'C 改前:不是正好 17 条路线的最后一站加上海两站' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 AND COUNT(DISTINCT p.topic_id) = 17 AND COUNT(DISTINCT m.id) = 19 FROM r17_c p JOIN cms_member_template m ON m.id = p.template_id), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C 改前:有模板不是只给这一站用' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM r17_c p JOIN cms_topic_node u ON u.template_id = p.template_id), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C 改前:有标题既不是原标题也不是新标题' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM r17_c p JOIN cms_member_template m ON m.id = p.template_id WHERE JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) IN (p.old_title, p.new_title)), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C 改前:已发布配置里自带拍照题,改模板没用' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 17 AND SUM(COALESCE(t.published_route_graph_json LIKE '%photoCheck%', 0) OR COALESCE(t.published_theme_runtime_config_json LIKE '%photoCheck%', 0)) = 0 FROM cms_topic t WHERE t.id IN (9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701, 9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501, 9921601)), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C 改前:备份不全(先跑 c_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM r17_c p JOIN bak_r17_c_photo_title b ON b.id = p.template_id WHERE b.node_id = p.node_id AND b.topic_id = p.topic_id AND JSON_UNQUOTE(JSON_EXTRACT(b.advanced_config_json, '$.photoCheck.title')) = p.old_title), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C 改前:备份之后标题以外的内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM r17_c p JOIN cms_member_template m ON m.id = p.template_id JOIN bak_r17_c_photo_title b ON b.id = m.id WHERE CAST(CAST(JSON_SET(m.advanced_config_json, '$.photoCheck.title', '') AS CHAR) AS BINARY) = CAST(CAST(JSON_SET(b.advanced_config_json, '$.photoCheck.title', '') AS CHAR) AS BINARY)), 0) = 0;

UPDATE cms_member_template m JOIN r17_c p ON p.template_id = m.id
SET m.advanced_config_json = JSON_SET(m.advanced_config_json, '$.photoCheck.title', p.new_title)
WHERE JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = p.old_title;

INSERT INTO r17_guard (fail)
SELECT 'C 改后:19 个标题不全是新标题' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM r17_c p JOIN cms_member_template m ON m.id = p.template_id WHERE JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = p.new_title), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'C 改后:标题以外的内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 19 FROM r17_c p JOIN cms_member_template m ON m.id = p.template_id JOIN bak_r17_c_photo_title b ON b.id = m.id WHERE CAST(CAST(JSON_SET(m.advanced_config_json, '$.photoCheck.title', '') AS CHAR) AS BINARY) = CAST(CAST(JSON_SET(b.advanced_config_json, '$.photoCheck.title', '') AS CHAR) AS BINARY)), 0) = 0;

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one, r17_old, r17_c;
