-- =====================================================================================
-- release-migration-precheck.sql —— 发布迁移只读预检（release-closeout-20261201）
-- =====================================================================================
-- 用途：在执行本次发布的 3 个迁移之前，由 owner 对生产库运行一次，逐个判为
--       APPLIED / NEEDED / PARTIAL / CONFLICT / BLOCKED_PREREQ。
-- 基线：生产 master fa8a9d00（旧仓 7e524aa0c 快照，11-26 部署）；发布集 = fa8a9d00 之后新增的迁移。
-- 只读：本文件每一条语句都是 SELECT（只查 information_schema 与业务表），没有任何写入、DDL、
--       SET、PREPARE 或事务语句。ci/release_migration_rehearsal.py 在执行前会逐句校验这一点。
-- 连接：本文件不含、也不应含任何主机、端口、账号。由 owner 用自己的只读通道执行。
-- 分类逻辑逐项取自迁移 SQL 本身（守卫、WHERE 范围、回读断言）；演练脚本在 MySQL 8.0 上回读钉住，
-- 并以负控证明每个分类都能转红。
--
-- 状态含义（与 10-29 包相同）：
--   APPLIED         目标状态已在库里（20261126：列已存在且形状一致；数据迁移：迁移自身回读断言为真）。
--   NEEDED          尚未执行；可以执行。
--   PARTIAL         部分已落；三个迁移都是续跑式幂等的，可执行。
--   CONFLICT        同名异形列，禁止执行，先由 owner 人工处置。
--   BLOCKED_PREREQ  前置形状不满足：执行会在文件末尾断言处判假，而前面的 UPDATE 已提交（文件不是
--                   requires=transaction）。禁止执行。
--
-- 生产预期：20261126_club_post_hide_lane 在生产判 APPLIED（hide_lane 列已存在，迁移是空操作）；
--           其余两项预期 NEEDED。演练合成库三项都从 NEEDED 起步，见 release-migration-pack.json。
-- =====================================================================================

-- [1/4] 服务器身份
SELECT VERSION() AS mysql_version, @@version_comment AS version_comment, DATABASE() AS current_schema,
       @@transaction_read_only AS session_read_only;

-- [2/4] 主分类：每个发布迁移一行，exec_order 即台账全量拓扑序位置
SELECT 164 AS exec_order, '20261126_club_post_hide_lane' AS migration_id,
  CASE WHEN base_table = 0 THEN 'BLOCKED_PREREQ' WHEN col = 0 THEN 'NEEDED' WHEN shaped = 1 THEN 'APPLIED'
       ELSE 'CONFLICT' END AS status,
  CONCAT('club_post.hide_lane VARCHAR(16) NULL', ' (table=', base_table, ' column=', col, ' shape=', shaped, ')') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'club_post') AS base_table,
    (SELECT COUNT(*) FROM information_schema.columns
      WHERE table_schema = DATABASE() AND table_name = 'club_post' AND column_name = 'hide_lane') AS col,
    (SELECT COUNT(*) FROM information_schema.columns
      WHERE table_schema = DATABASE() AND table_name = 'club_post' AND column_name = 'hide_lane'
        AND column_type = 'varchar(16)' AND is_nullable = 'YES' AND column_default IS NULL) AS shaped) x0
UNION ALL
SELECT 555 AS exec_order, '20261127_prefab_life_worldclass' AS migration_id,
  CASE WHEN targets = 0 THEN 'APPLIED' WHEN ready = 1 THEN 'APPLIED'
       WHEN targets <> 1 OR nodes <> 5 OR node_sorts <> 5 OR node_templates <> 5 OR chapters <> 4 OR chapter_sorts <> 4
         THEN 'BLOCKED_PREREQ'
       WHEN upgraded = 0 THEN 'NEEDED' ELSE 'PARTIAL' END AS status,
  CONCAT('迁移自身只读断言=', ready, ' 目标主题=', targets, ' 节点=', nodes, '/', node_sorts, '/', node_templates,
         ' 章节=', chapters, '/', chapter_sorts, ' 已改名=', upgraded) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic t WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0) AS targets,
    (SELECT COUNT(*) FROM cms_topic t WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND t.name = '预制人生 · 完整觉醒版') AS upgraded,
    (SELECT COUNT(*) FROM cms_topic_node n JOIN cms_topic t ON t.id = n.topic_id WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0) AS nodes,
    (SELECT COUNT(DISTINCT n.sort_id) FROM cms_topic_node n JOIN cms_topic t ON t.id = n.topic_id
      WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND n.sort_id IN (1, 2, 3, 4, 5)) AS node_sorts,
    (SELECT COUNT(DISTINCT m.id) FROM cms_member_template m JOIN cms_topic_node n ON n.template_id = m.id
      JOIN cms_topic t ON t.id = n.topic_id WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND n.sort_id IN (1, 2, 3, 4, 5)) AS node_templates,
    (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0) AS chapters,
    (SELECT COUNT(DISTINCT c.sort_id) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
      WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0 AND c.sort_id IN (1, 2, 3, 4)) AS chapter_sorts,
    (SELECT
    (
      (SELECT COUNT(*) FROM cms_topic t
        WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
          AND t.del_flag = 0) = 0
      OR (
        (SELECT COUNT(*) FROM cms_topic t
          WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
            AND t.del_flag = 0
            AND t.name = '预制人生 · 完整觉醒版'
            AND t.description NOT LIKE '%内部试玩版%'
            AND t.audio_url LIKE '%/audio/prefab-life/prefab_bgm_theme.m4a'
            AND t.finish_medal_img LIKE '%/medals/prefab_life_990059_finish_medal.png'
            AND JSON_VALID(t.journey_rules_json) = 1
            AND JSON_EXTRACT(t.journey_rules_json, '$.checkEnabled') = TRUE
            AND JSON_VALID(t.journey_story_json) = 1
            AND JSON_LENGTH(JSON_EXTRACT(t.journey_story_json, '$.corridorBeats')) = 4
            AND JSON_EXTRACT(t.journey_story_json, '$.corridorBeats[0].lat') IS NOT NULL
            AND JSON_EXTRACT(t.journey_story_json, '$.corridorBeats[1].lat') IS NOT NULL
            AND JSON_EXTRACT(t.journey_story_json, '$.corridorBeats[2].lat') IS NOT NULL
            AND JSON_EXTRACT(t.journey_story_json, '$.corridorBeats[3].lat') IS NOT NULL
            AND JSON_LENGTH(JSON_EXTRACT(t.journey_story_json, '$.ending.endings')) = 4
            AND JSON_LENGTH(JSON_EXTRACT(t.journey_story_json, '$.ending.exhibits')) = 4) >= 1
        AND (SELECT COUNT(*) FROM theme_state_key s
              JOIN cms_topic t ON t.id = s.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND s.state_key IN ('counter.energy', 'counter.instability', 'tag.ending_standard', 'tag.ending_together', 'tag.ending_escape')) = 5
        AND (SELECT COUNT(*) FROM cms_topic_node n
              JOIN cms_topic t ON t.id = n.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND n.business_time = '00:00-24:00'
               AND n.img_url LIKE '%/prefab-life/prefab_ch%.jpg'
               AND n.hook_text NOT LIKE '%牢笼%'
               AND n.card_hook_long NOT LIKE '%牢笼%'
               AND n.card_hook_long NOT LIKE '%决定它%') = 5
        AND (SELECT COUNT(*) FROM cms_topic_node n
              JOIN cms_topic t ON t.id = n.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND n.sort_id = 2
               AND n.latitude = '31.230420'
               AND n.longitude = '121.473720'
               AND n.address LIKE '%人民广场地面喷泉%') >= 1
        AND (SELECT COUNT(*) FROM cms_topic_node n
              JOIN cms_topic t ON t.id = n.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND n.sort_id = 5
               AND n.latitude = '31.236750'
               AND n.longitude = '121.479250'
               AND n.address LIKE '%世纪广场%') >= 1
        AND (SELECT COUNT(*) FROM cms_topic_chapter c
              JOIN cms_topic t ON t.id = c.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND c.img_arr LIKE '%/prefab-life/prefab_ch%.jpg'
               AND c.audio_url LIKE '%/audio/prefab-life/prefab_bgm_ch%.m4a'
               AND JSON_VALID(c.blocks) = 1
               AND c.blocks NOT LIKE '%{name}%'
               AND c.blocks NOT LIKE '%{job}%'
               AND c.blocks NOT LIKE '%一根烟%') = 4
        AND (SELECT ROUND(SUM(c.total_mileage), 2) FROM cms_topic_chapter c
              JOIN cms_topic t ON t.id = c.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0) = 2.00
        AND (SELECT COUNT(*) FROM cms_topic_chapter c
              JOIN cms_topic t ON t.id = c.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND c.sort_id IN (1, 2, 3)
               AND (c.blocks LIKE '%权重%' OR c.blocks LIKE '%语料%' OR c.blocks LIKE '%对齐覆写%' OR c.blocks LIKE '%样本失真%' OR c.blocks LIKE '%自指%' OR c.blocks LIKE '%人工智能%')) = 0
        AND (SELECT JSON_UNQUOTE(JSON_EXTRACT(c.blocks, '$[0].type'))
               FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
              WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
                AND t.del_flag = 0 AND c.sort_id = 2 LIMIT 1) = 'text'
        AND (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
              WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
                AND t.del_flag = 0 AND c.sort_id = 2 AND LOCATE('"type":"odd"', c.blocks) > 0 AND LOCATE('"level":1', c.blocks) > 0) >= 1
        AND (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
              WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
                AND t.del_flag = 0 AND c.sort_id = 3 AND LOCATE('"type":"odd"', c.blocks) > 0 AND LOCATE('"level":2', c.blocks) > 0) >= 1
        AND (SELECT COUNT(*) FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id
              WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
                AND t.del_flag = 0 AND c.sort_id = 4 AND LOCATE('"type":"odd"', c.blocks) > 0 AND LOCATE('"level":3', c.blocks) > 0 AND LOCATE('"type":"reveal"', c.blocks) > 0 AND LOCATE('人工智能', c.blocks) > 0 AND c.blocks NOT LIKE '%[进程 01%') >= 1
        AND (SELECT COUNT(*) FROM cms_member_template m
              JOIN cms_topic_node n ON n.template_id = m.id
              JOIN cms_topic t ON t.id = n.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND JSON_VALID(m.advanced_config_json) = 1
               AND m.title NOT LIKE 'PL0%'
               AND m.advanced_config_json NOT LIKE '%hello world%'
               AND m.hint1 IS NOT NULL AND m.hint2 IS NOT NULL) = 5
        AND (SELECT COUNT(*) FROM cms_member_template m
              JOIN cms_topic_node n ON n.template_id = m.id
              JOIN cms_topic t ON t.id = n.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND n.sort_id = 1
               AND m.advanced_config_json LIKE '%"override"%') = 0
        AND (SELECT COUNT(*) FROM cms_member_template m
              JOIN cms_topic_node n ON n.template_id = m.id
              JOIN cms_topic t ON t.id = n.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND n.sort_id IN (1, 2, 3, 4)
               AND (m.advanced_config_json LIKE '%权重%' OR m.advanced_config_json LIKE '%视觉初样本%' OR m.advanced_config_json LIKE '%对齐覆写%' OR m.advanced_config_json LIKE '%视觉模块样本%')) = 0
        AND (SELECT COUNT(*) FROM cms_member_template m
              JOIN cms_topic_node n ON n.template_id = m.id
              JOIN cms_topic t ON t.id = n.topic_id
             WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918'))
               AND t.del_flag = 0
               AND n.sort_id = 5
               AND LOCATE('"faceDownRitual"', m.advanced_config_json) > 0
               AND (LOCATE('"seconds":30', m.advanced_config_json) > 0 OR LOCATE('"seconds": 30', m.advanced_config_json) > 0)) >= 1
      )
    )
    ) AS ready) x1
UNION ALL
SELECT 672 AS exec_order, '20261201_whole_yuan_prices' AS migration_id,
  CASE WHEN stale_topics > 0 THEN 'NEEDED' WHEN stale_seats > 0 THEN 'PARTIAL' ELSE 'APPLIED' END AS status,
  CONCAT('范围内 29.90 自玩主题=', stale_topics, ' 待重算整元多人票=', stale_seats) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic t WHERE t.self_play_price = 29.90 AND (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101) AND (t.del_flag IS NULL OR t.del_flag <> 2) AND t.self_play = 1) AS stale_topics,
    (SELECT COUNT(*)
       FROM marketing_product p
       JOIN (SELECT product_id, COUNT(*) AS item_count, MIN(topic_id) AS topic_id
               FROM marketing_product_item GROUP BY product_id) one ON one.product_id = p.id
       JOIN (SELECT b.topic_id, b.seats,
                    LEAST((b.yuan + MOD(19 - MOD(b.yuan, 10), 10)) * 100, b.list_cents) / 100 AS new_price
               FROM (SELECT a.topic_id, a.seats, a.list_cents,
                            CEIL(CEIL(a.list_cents * a.rate / 100) / 100) AS yuan
                       FROM (SELECT t.id AS topic_id, s.seats, s.rate,
                                    CAST(ROUND(IF(t.self_play_price = 29.90, 29.00, t.self_play_price) * 100) AS SIGNED)
                                      * s.seats AS list_cents
                               FROM cms_topic t
                               CROSS JOIN (SELECT 2 AS seats, 83 AS rate UNION ALL SELECT 4, 75) s
                              WHERE (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101) AND (t.del_flag IS NULL OR t.del_flag <> 2) AND t.self_play = 1 AND t.self_play_price > 0) a) b) np
         ON np.topic_id = one.topic_id AND np.seats = p.seat_count
      WHERE p.product_code = CONCAT('SEAT', np.seats, '-T', np.topic_id)
        AND p.product_kind = 1 AND p.fulfillment_route = 1 AND p.ticket_id IS NULL
        AND p.parent_product_id IS NULL AND one.item_count = 1
        AND (p.cash_price IS NULL OR p.cash_price <> np.new_price)) AS stale_seats) x2
ORDER BY exec_order;

-- [3/4] 数据迁移的预览（只读；执行前由 owner 抽检）
-- 3a 预制人生目标主题与其节点/章节/模板形状（迁移按 sort_id 1–5 / 1–4 定位，末尾断言要求恰好 5 节点 4 章节）
SELECT t.id, t.name, t.create_by, t.del_flag,
       (SELECT COUNT(*) FROM cms_topic_node n WHERE n.topic_id = t.id) AS nodes,
       (SELECT GROUP_CONCAT(n.sort_id, ':', IFNULL(n.template_id, 'NULL') ORDER BY n.sort_id)
          FROM cms_topic_node n WHERE n.topic_id = t.id) AS node_sort_template,
       (SELECT GROUP_CONCAT(c.sort_id ORDER BY c.sort_id) FROM cms_topic_chapter c WHERE c.topic_id = t.id) AS chapter_sorts,
       (SELECT GROUP_CONCAT(s.state_key ORDER BY s.state_key) FROM theme_state_key s WHERE s.topic_id = t.id) AS state_keys
FROM cms_topic t
WHERE (t.id = 990059 OR (t.member_id = 100000 AND t.create_by = 'seed_prefab_life_20260918')) AND t.del_flag = 0
ORDER BY t.id;

-- 3b 整元票价：将被改价的自玩主题（29.90 → 29.00）
SELECT t.id, t.name, t.self_play_price
FROM cms_topic t
WHERE t.self_play_price = 29.90 AND (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101) AND (t.del_flag IS NULL OR t.del_flag <> 2) AND t.self_play = 1
ORDER BY t.id;

-- 3c 整元票价：范围内单主题多人票当前价（迁移只改价格确实变化的行，revision + 1）
SELECT p.id, p.product_code, p.seat_count, p.cash_price, p.status, p.revision
FROM marketing_product p
JOIN marketing_product_item i ON i.product_id = p.id
JOIN cms_topic t ON t.id = i.topic_id
WHERE p.product_code = CONCAT('SEAT', p.seat_count, '-T', t.id)
  AND p.seat_count IN (2, 4)
  AND (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101)
ORDER BY p.product_code;

-- [4/4] 锁/体量：被 ALTER 或回填的既有表（table_rows 为估算值）
SELECT table_name, table_rows, ROUND(data_length / 1024 / 1024, 1) AS data_mb
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name IN ('club_post', 'cms_topic', 'cms_topic_node', 'cms_topic_chapter', 'cms_member_template',
                     'theme_state_key', 'marketing_product', 'marketing_product_item')
ORDER BY table_name;
