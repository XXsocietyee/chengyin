-- r17 C 的备份:19 个圣诞颂歌拍照题模板,单独一张表(A / B 的备份在 0_backup,各跑各的)。只新建备份表,不改业务数据。
-- 执行:chengyin-db-migrate,不带 --transaction(含建表)。先跑 c_preflight。只备份标题还是原标题的行;不足 19 行时断言失败,别往下跑。
-- 可重复执行:已有的备份行不会被覆盖(改完以后再跑也不会把新标题当成原标题存进去)。确认不再需要回滚后,这张表由业主决定何时删。
CREATE TABLE IF NOT EXISTS bak_r17_c_photo_title (
  id BIGINT NOT NULL PRIMARY KEY COMMENT 'cms_member_template.id',
  node_id BIGINT NOT NULL,
  topic_id BIGINT NOT NULL,
  advanced_config_json JSON NOT NULL,
  backup_time DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO bak_r17_c_photo_title (id, node_id, topic_id, advanced_config_json, backup_time)
SELECT m.id, n.id, n.topic_id, m.advanced_config_json, NOW()
  FROM cms_topic_node n LEFT JOIN cms_topic_chapter c ON c.id = n.chapter_id LEFT JOIN cms_member_template m ON m.id = n.template_id
  WHERE n.topic_id IN (9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701, 9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501, 9921601) AND n.status = 1
    AND (n.id IN (9921621, 9921622) OR NOT EXISTS (SELECT 1 FROM cms_topic_node n2 LEFT JOIN cms_topic_chapter c2 ON c2.id = n2.chapter_id
      WHERE n2.topic_id = n.topic_id AND n2.status = 1
        AND (COALESCE(c2.sort_id, 0), COALESCE(n2.sort_id, 0), n2.id) > (COALESCE(c.sort_id, 0), COALESCE(n.sort_id, 0), n.id)))
    AND JSON_UNQUOTE(JSON_EXTRACT(m.advanced_config_json, '$.photoCheck.title')) = CASE WHEN n.id = 9921621 THEN '静安寺 · 久光一带 · 自己找一棵树' WHEN n.id = 9921622 THEN '南京西路 · 嘉里中心一带 · 自己找一棵树'
      WHEN n.topic_id = 9920001 THEN '终点 · 恒隆广场' WHEN n.topic_id = 9920101 THEN '终点 · 皇后像广场' WHEN n.topic_id = 9920201 THEN '终点 · 时代广场' WHEN n.topic_id = 9920301 THEN '终点 · 海港城' WHEN n.topic_id = 9920401 THEN '终点 · K11购物艺术馆' WHEN n.topic_id = 9920501 THEN '终点 · 威尼斯人' WHEN n.topic_id = 9920601 THEN '终点 · 美狮美高梅' WHEN n.topic_id = 9920701 THEN '终点 · 议事亭前地' WHEN n.topic_id = 9920801 THEN '终点 · 三里屯太古里北区' WHEN n.topic_id = 9920901 THEN '终点 · 星河COCO Park' WHEN n.topic_id = 9921001 THEN '终点 · 宝安大仟里' WHEN n.topic_id = 9921101 THEN '终点 · 天环广场' WHEN n.topic_id = 9921201 THEN '终点 · 成都远洋太古里' WHEN n.topic_id = 9921301 THEN '终点 · 青岛万象城' WHEN n.topic_id = 9921401 THEN '终点 · 恒隆广场' WHEN n.topic_id = 9921501 THEN '终点 · 西安SKP' WHEN n.topic_id = 9921601 THEN '终点 · 恒隆广场' END
    AND NOT EXISTS (SELECT 1 FROM bak_r17_c_photo_title b WHERE b.id = m.id);

-- runner: assert=scalar-true
SELECT COALESCE(COUNT(*) = 19 AND SUM(JSON_UNQUOTE(JSON_EXTRACT(b.advanced_config_json, '$.photoCheck.title')) = CASE WHEN n.id = 9921621 THEN '静安寺 · 久光一带 · 自己找一棵树' WHEN n.id = 9921622 THEN '南京西路 · 嘉里中心一带 · 自己找一棵树'
      WHEN n.topic_id = 9920001 THEN '终点 · 恒隆广场' WHEN n.topic_id = 9920101 THEN '终点 · 皇后像广场' WHEN n.topic_id = 9920201 THEN '终点 · 时代广场' WHEN n.topic_id = 9920301 THEN '终点 · 海港城' WHEN n.topic_id = 9920401 THEN '终点 · K11购物艺术馆' WHEN n.topic_id = 9920501 THEN '终点 · 威尼斯人' WHEN n.topic_id = 9920601 THEN '终点 · 美狮美高梅' WHEN n.topic_id = 9920701 THEN '终点 · 议事亭前地' WHEN n.topic_id = 9920801 THEN '终点 · 三里屯太古里北区' WHEN n.topic_id = 9920901 THEN '终点 · 星河COCO Park' WHEN n.topic_id = 9921001 THEN '终点 · 宝安大仟里' WHEN n.topic_id = 9921101 THEN '终点 · 天环广场' WHEN n.topic_id = 9921201 THEN '终点 · 成都远洋太古里' WHEN n.topic_id = 9921301 THEN '终点 · 青岛万象城' WHEN n.topic_id = 9921401 THEN '终点 · 恒隆广场' WHEN n.topic_id = 9921501 THEN '终点 · 西安SKP' WHEN n.topic_id = 9921601 THEN '终点 · 恒隆广场' END) = 19, 0) AS assertion_ok
FROM bak_r17_c_photo_title b JOIN cms_topic_node n ON n.id = b.node_id AND n.topic_id = b.topic_id AND n.template_id = b.id;
