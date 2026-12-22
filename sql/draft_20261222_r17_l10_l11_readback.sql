-- r17 L10/L11 回读(只读,--read-only)。执行前后各跑一次:A 5 行 + B 3 行 + C 1 行,state 应由 BEFORE 变 AFTER;出现 OTHER = 线上内容与守卫不符,先别跑。末 4 行是圣诞颂歌·上海的站名与顺序:B 要求 9920021 → 9920024 → 9920022 → 9920023,C 要求 9920023 现名「终点 · 兴业太古汇」。
-- 备份之前也能跑(不查备份表)。9915101 的 version_state 必须是「3/3 published NULL」;9920001 本来就有已发布配置,显示 PUBLISHED NOT NULL 是正常的。
SELECT 'A' AS file, 9913101 AS topic_id, id AS row_id, CASE MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) WHEN 'e16f53c3d3773eda08331c662ce1b569' THEN 'BEFORE' WHEN 'a7a3ba732789f3b4cfbd407279940914' THEN 'AFTER' ELSE 'OTHER' END AS state,
       IF(JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.qa'), 'yes', 'no') AS new_parts, JSON_LENGTH(advanced_config_json, '$.hintLadder') AS n,
       (SELECT CONCAT(config_version, '/', published_config_version, IF(published_theme_runtime_config_json IS NULL, ' published NULL', ' PUBLISHED NOT NULL')) FROM cms_topic WHERE id = 9913101) AS version_state
FROM cms_member_template WHERE id = 9913129
UNION ALL
SELECT 'A' AS file, 9913701 AS topic_id, id AS row_id, CASE MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) WHEN '610655f06ebd9b5720f3e236f43b23fe' THEN 'BEFORE' WHEN '8a48d6d3fa58b0b4f62e1b3ad914ca2d' THEN 'AFTER' ELSE 'OTHER' END AS state,
       IF(JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.qa'), 'yes', 'no') AS new_parts, JSON_LENGTH(advanced_config_json, '$.hintLadder') AS n,
       (SELECT CONCAT(config_version, '/', published_config_version, IF(published_theme_runtime_config_json IS NULL, ' published NULL', ' PUBLISHED NOT NULL')) FROM cms_topic WHERE id = 9913701) AS version_state
FROM cms_member_template WHERE id = 9913747
UNION ALL
SELECT 'A' AS file, 9913901 AS topic_id, id AS row_id, CASE MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) WHEN '8d882d04c12ad102f99b3c89ad26c0e0' THEN 'BEFORE' WHEN 'ede5f6b99665d000430c0e25632ebe65' THEN 'AFTER' ELSE 'OTHER' END AS state,
       IF(JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.accusation.slots'), 'yes', 'no') AS new_parts, JSON_LENGTH(advanced_config_json, '$.hintLadder') AS n,
       (SELECT CONCAT(config_version, '/', published_config_version, IF(published_theme_runtime_config_json IS NULL, ' published NULL', ' PUBLISHED NOT NULL')) FROM cms_topic WHERE id = 9913901) AS version_state
FROM cms_member_template WHERE id = 9913951
UNION ALL
SELECT 'A' AS file, 9914101 AS topic_id, id AS row_id, CASE MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) WHEN 'ac69be79530c0a468c7b0627ad0aa136' THEN 'BEFORE' WHEN '9a26679c999bd097f30acd6e816d4f73' THEN 'AFTER' ELSE 'OTHER' END AS state,
       IF(JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.accusation.slots'), 'yes', 'no') AS new_parts, JSON_LENGTH(advanced_config_json, '$.hintLadder') AS n,
       (SELECT CONCAT(config_version, '/', published_config_version, IF(published_theme_runtime_config_json IS NULL, ' published NULL', ' PUBLISHED NOT NULL')) FROM cms_topic WHERE id = 9914101) AS version_state
FROM cms_member_template WHERE id = 9914149
UNION ALL
SELECT 'A' AS file, 9915101 AS topic_id, id AS row_id, CASE MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) WHEN 'a9ccc72e7a51ec0d45bdaae746f80465' THEN 'BEFORE' WHEN '1c6d04024074f696305d5611b3e95316' THEN 'AFTER' ELSE 'OTHER' END AS state,
       IF(JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.qa'), 'yes', 'no') AS new_parts, JSON_LENGTH(advanced_config_json, '$.hintLadder') AS n,
       (SELECT CONCAT(config_version, '/', published_config_version, IF(published_theme_runtime_config_json IS NULL, ' published NULL', ' PUBLISHED NOT NULL')) FROM cms_topic WHERE id = 9915101) AS version_state
FROM cms_member_template WHERE id = 9915159
UNION ALL
SELECT 'B', 9913001, id, CASE MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) WHEN '007fa11a5145629bbc074560c2f62840' THEN 'BEFORE' WHEN 'b55cdea957cb23c5be94a7c733f6f7de' THEN 'AFTER' ELSE 'OTHER' END, IF(JSON_CONTAINS(COALESCE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), JSON_ARRAY()), JSON_OBJECT('id', 'r17_n1')), 'yes', 'no'), COALESCE(JSON_LENGTH(journey_story_json, '$.corridorBeats'), 0),
       CONCAT(config_version, '/', published_config_version, IF(published_theme_runtime_config_json IS NULL, ' published NULL', ' PUBLISHED NOT NULL'))
FROM cms_topic WHERE id = 9913001
UNION ALL
SELECT 'B', 9913101, id, CASE MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) WHEN '97c8442addafaa21da7ac35a36eb86b2' THEN 'BEFORE' WHEN '6238c8286434cbdae6e9f72ed968ddba' THEN 'AFTER' ELSE 'OTHER' END, IF(JSON_CONTAINS(COALESCE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), JSON_ARRAY()), JSON_OBJECT('id', 'r17_m1')), 'yes', 'no'), COALESCE(JSON_LENGTH(journey_story_json, '$.corridorBeats'), 0),
       CONCAT(config_version, '/', published_config_version, IF(published_theme_runtime_config_json IS NULL, ' published NULL', ' PUBLISHED NOT NULL'))
FROM cms_topic WHERE id = 9913101
UNION ALL
SELECT 'B', 9920001, id, CASE MD5(CONVERT(CAST(COALESCE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), CAST('[]' AS JSON)) AS CHAR) USING utf8mb4)) WHEN 'd751713988987e9331980363e24189ce' THEN 'BEFORE' WHEN 'dbaef8a0ba3ba448b4aa95ad65f5e9d0' THEN 'AFTER' ELSE 'OTHER' END, IF(JSON_CONTAINS(COALESCE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), JSON_ARRAY()), JSON_OBJECT('id', 'r17_x1')), 'yes', 'no'), COALESCE(JSON_LENGTH(journey_story_json, '$.corridorBeats'), 0),
       CONCAT(config_version, '/', published_config_version, IF(published_theme_runtime_config_json IS NULL, ' published NULL', ' PUBLISHED NOT NULL'))
FROM cms_topic WHERE id = 9920001
UNION ALL
SELECT 'C', 9920001, id, CASE JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.title')) WHEN '终点 · 恒隆广场' THEN 'BEFORE' WHEN '终点 · 兴业太古汇' THEN 'AFTER' ELSE 'OTHER' END, JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.photoCheck.title')), 1, '-'
FROM cms_member_template WHERE id = 9920043
UNION ALL
SELECT '站名', 9920001, n.id, n.name, CONCAT('chapter ', COALESCE(c.sort_id, 0)), n.sort_id, '-'
FROM cms_topic_node n LEFT JOIN cms_topic_chapter c ON c.id = n.chapter_id WHERE n.topic_id = 9920001 AND n.status = 1;
