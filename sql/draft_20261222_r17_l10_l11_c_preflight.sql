-- r17 C(圣诞颂歌 19 个拍照题标题)只读预检:--read-only。执行 C 之前跑;任何一条断言不成立就停下,不要跑后面的文件。
-- 第 1 段 19 行,依次为:主题 id、站点 id、站名、模板 id、现在的标题、state、用这个模板的站点数。
--   state:BEFORE = 仓库 SQL 里的原标题(也与 2026-12-19 的线上回读一致),AFTER = 已是新标题,OTHER = 都不是(别跑)。站点数必须是 1。
--   17 条路线的最后一站按线上站点顺序(章序、站序、id)找,不写死 id;另两行是上海愚园路的 9921621、9921622。
-- 第 2 段 17 行,依次为:主题 id、配置版本、已发布版本、已发布路线图里有没有拍照题、已发布运行时配置里有没有拍照题。后两列必须都是 0:
--   已发布配置若自带一份拍照题,玩家看到的就是那一份,改模板没用。
SELECT n.topic_id, n.id AS node_id, n.name AS node_name, n.template_id, JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) AS current_title,
  CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = CASE WHEN n.id = 9921621 THEN '静安寺 · 久光一带 · 自己找一棵树' WHEN n.id = 9921622 THEN '南京西路 · 嘉里中心一带 · 自己找一棵树'
      WHEN n.topic_id = 9920001 THEN '终点 · 恒隆广场' WHEN n.topic_id = 9920101 THEN '终点 · 皇后像广场' WHEN n.topic_id = 9920201 THEN '终点 · 时代广场' WHEN n.topic_id = 9920301 THEN '终点 · 海港城' WHEN n.topic_id = 9920401 THEN '终点 · K11购物艺术馆' WHEN n.topic_id = 9920501 THEN '终点 · 威尼斯人' WHEN n.topic_id = 9920601 THEN '终点 · 美狮美高梅' WHEN n.topic_id = 9920701 THEN '终点 · 议事亭前地' WHEN n.topic_id = 9920801 THEN '终点 · 三里屯太古里北区' WHEN n.topic_id = 9920901 THEN '终点 · 星河COCO Park' WHEN n.topic_id = 9921001 THEN '终点 · 宝安大仟里' WHEN n.topic_id = 9921101 THEN '终点 · 天环广场' WHEN n.topic_id = 9921201 THEN '终点 · 成都远洋太古里' WHEN n.topic_id = 9921301 THEN '终点 · 青岛万象城' WHEN n.topic_id = 9921401 THEN '终点 · 恒隆广场' WHEN n.topic_id = 9921501 THEN '终点 · 西安SKP' WHEN n.topic_id = 9921601 THEN '终点 · 恒隆广场' END THEN 'BEFORE' WHEN JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = CASE WHEN n.id = 9921621 THEN '愚园路 · 江苏路一带 · 自己找一棵树' WHEN n.id = 9921622 THEN '中山公园一带 · 自己找一棵树' ELSE '最后一棵树' END THEN 'AFTER' ELSE 'OTHER' END AS state,
  (SELECT COUNT(*) FROM cms_topic_node u WHERE u.template_id = n.template_id) AS template_used_by
  FROM cms_topic_node n LEFT JOIN cms_topic_chapter c ON c.id = n.chapter_id LEFT JOIN cms_member_template m ON m.id = n.template_id
  WHERE n.topic_id IN (9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701, 9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501, 9921601) AND n.status = 1
    AND (n.id IN (9921621, 9921622) OR NOT EXISTS (SELECT 1 FROM cms_topic_node n2 LEFT JOIN cms_topic_chapter c2 ON c2.id = n2.chapter_id
      WHERE n2.topic_id = n.topic_id AND n2.status = 1
        AND (COALESCE(c2.sort_id, 0), COALESCE(n2.sort_id, 0), n2.id) > (COALESCE(c.sort_id, 0), COALESCE(n.sort_id, 0), n.id)))
  ORDER BY n.topic_id, n.id;

SELECT t.id, t.config_version, t.published_config_version, COALESCE(t.published_route_graph_json LIKE '%photoCheck%', 0) AS graph_has_photo, COALESCE(t.published_theme_runtime_config_json LIKE '%photoCheck%', 0) AS runtime_has_photo
FROM cms_topic t WHERE t.id IN (9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701, 9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501, 9921601) ORDER BY t.id;

-- 正好 19 行、19 个不同的模板、17 条路线都在,每个模板只给这一站用
-- runner: assert=scalar-true
SELECT COALESCE(COUNT(*) = 19 AND COUNT(DISTINCT x.template_id) = 19 AND COUNT(DISTINCT x.topic_id) = 17 AND SUM(x.used_by = 1) = 19, 0) AS assertion_ok FROM (
  SELECT n.topic_id, m.id AS template_id, (SELECT COUNT(*) FROM cms_topic_node u WHERE u.template_id = n.template_id) AS used_by
  FROM cms_topic_node n LEFT JOIN cms_topic_chapter c ON c.id = n.chapter_id LEFT JOIN cms_member_template m ON m.id = n.template_id
  WHERE n.topic_id IN (9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701, 9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501, 9921601) AND n.status = 1
    AND (n.id IN (9921621, 9921622) OR NOT EXISTS (SELECT 1 FROM cms_topic_node n2 LEFT JOIN cms_topic_chapter c2 ON c2.id = n2.chapter_id
      WHERE n2.topic_id = n.topic_id AND n2.status = 1
        AND (COALESCE(c2.sort_id, 0), COALESCE(n2.sort_id, 0), n2.id) > (COALESCE(c.sort_id, 0), COALESCE(n.sort_id, 0), n.id)))) x;

-- 19 个标题都是原标题或新标题
-- runner: assert=scalar-true
SELECT COALESCE(SUM(x.state IN ('BEFORE', 'AFTER')) = 19, 0) AS assertion_ok FROM (
  SELECT CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = CASE WHEN n.id = 9921621 THEN '静安寺 · 久光一带 · 自己找一棵树' WHEN n.id = 9921622 THEN '南京西路 · 嘉里中心一带 · 自己找一棵树'
      WHEN n.topic_id = 9920001 THEN '终点 · 恒隆广场' WHEN n.topic_id = 9920101 THEN '终点 · 皇后像广场' WHEN n.topic_id = 9920201 THEN '终点 · 时代广场' WHEN n.topic_id = 9920301 THEN '终点 · 海港城' WHEN n.topic_id = 9920401 THEN '终点 · K11购物艺术馆' WHEN n.topic_id = 9920501 THEN '终点 · 威尼斯人' WHEN n.topic_id = 9920601 THEN '终点 · 美狮美高梅' WHEN n.topic_id = 9920701 THEN '终点 · 议事亭前地' WHEN n.topic_id = 9920801 THEN '终点 · 三里屯太古里北区' WHEN n.topic_id = 9920901 THEN '终点 · 星河COCO Park' WHEN n.topic_id = 9921001 THEN '终点 · 宝安大仟里' WHEN n.topic_id = 9921101 THEN '终点 · 天环广场' WHEN n.topic_id = 9921201 THEN '终点 · 成都远洋太古里' WHEN n.topic_id = 9921301 THEN '终点 · 青岛万象城' WHEN n.topic_id = 9921401 THEN '终点 · 恒隆广场' WHEN n.topic_id = 9921501 THEN '终点 · 西安SKP' WHEN n.topic_id = 9921601 THEN '终点 · 恒隆广场' END THEN 'BEFORE' WHEN JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = CASE WHEN n.id = 9921621 THEN '愚园路 · 江苏路一带 · 自己找一棵树' WHEN n.id = 9921622 THEN '中山公园一带 · 自己找一棵树' ELSE '最后一棵树' END THEN 'AFTER' ELSE 'OTHER' END AS state
  FROM cms_topic_node n LEFT JOIN cms_topic_chapter c ON c.id = n.chapter_id LEFT JOIN cms_member_template m ON m.id = n.template_id
  WHERE n.topic_id IN (9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701, 9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501, 9921601) AND n.status = 1
    AND (n.id IN (9921621, 9921622) OR NOT EXISTS (SELECT 1 FROM cms_topic_node n2 LEFT JOIN cms_topic_chapter c2 ON c2.id = n2.chapter_id
      WHERE n2.topic_id = n.topic_id AND n2.status = 1
        AND (COALESCE(c2.sort_id, 0), COALESCE(n2.sort_id, 0), n2.id) > (COALESCE(c.sort_id, 0), COALESCE(n.sort_id, 0), n.id)))) x;

-- 17 条路线的已发布配置都没有自带拍照题
-- runner: assert=scalar-true
SELECT COALESCE(COUNT(*) = 17 AND SUM(COALESCE(t.published_route_graph_json LIKE '%photoCheck%', 0) OR COALESCE(t.published_theme_runtime_config_json LIKE '%photoCheck%', 0)) = 0, 0) AS assertion_ok FROM cms_topic t WHERE t.id IN (9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701, 9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501, 9921601);
