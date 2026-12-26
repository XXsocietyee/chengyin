-- =====================================================================================
-- release-migration-precheck.sql —— read-only release check (release-closeout-20261222)
-- =====================================================================================
-- Run it twice: once before the release (after the backup), once after the new code is up.
-- Production baseline: master fa8a9d00. The state of every script after fa8a9d00 is UNKNOWN until this file says otherwise.
--
-- Read-only by construction:
--   * Every statement between START TRANSACTION READ ONLY and ROLLBACK is a SELECT (ci/release_migration_rehearsal.py
--     refuses the file otherwise). MySQL rejects any write inside a READ ONLY transaction (error 1792).
--   * Queries that read large tables carry /*+ MAX_EXECUTION_TIME(ms) */. If one stops with error 3024, the answer to
--     that question is "unknown, check at a quieter time"; the other answers stay valid.
--     Run with `mysql --force` so one timeout does not hide the rest. (The mysql client keeps /*+ */ hints.)
--   * Output is counts, dates, states, switch values, job bean names and schema names only: never member names,
--     phone numbers, free text, photo addresses or ids of members.
--   * The transaction holds shared metadata locks on what it read until the final ROLLBACK, so do not run it while a
--     script is running, and let it finish.
-- Connection: this file contains no host, port or account. Use your own read-only access.
--
-- Part (a) statuses, one row per script after fa8a9d00 (same words as the 10-29 and 12-01 packages):
--   APPLIED         the target state is already there (for a step in a chain: this step or a later one is there).
--   NEEDED          not run yet; run it in its phase.
--   PARTIAL         partly there; the file completes it.
--   CONFLICT        something with the same name but another shape, or text changed by hand: do NOT run; a person decides.
--   BLOCKED_PREREQ  what the file expects is missing or not unique; it would stop at its own check: do NOT run.
--   DO_NOT_RUN      content_i18n_20261209 only: never run it; content_i18n_preset_tables_20261222 replaces it.
-- Rule for the release: run only the scripts marked NEEDED or PARTIAL, in the order of RELEASE-STEPS.md.
-- =====================================================================================

START TRANSACTION READ ONLY;

-- [0] server identity (the session must be in the read-only transaction opened above)
SELECT VERSION() AS mysql_version, @@version_comment AS version_comment, DATABASE() AS current_schema,
       @@transaction_isolation AS isolation, NOW() AS checked_at;

-- [a] state of every script; exec_order = position in the full ledger order at the source commit
SELECT /*+ MAX_EXECUTION_TIME(60000) */ exec_order, migration_id, status, detail FROM (
SELECT 113 AS exec_order, '20261202_promo_code' AS migration_id,
  CASE WHEN tbl = 0 AND menu = 0 THEN 'NEEDED'
       WHEN tbl = 1 AND (cols <> 13 OR uk <> 'code') THEN 'CONFLICT'
       WHEN menu > 1 OR (menu = 1 AND buttons <> 3) THEN 'CONFLICT'
       WHEN tbl = 1 AND menu = 1 THEN 'APPLIED'
       WHEN tbl = 0 THEN 'CONFLICT'
       ELSE 'PARTIAL' END AS status,
  CONCAT('cms_promo_code table=', tbl, ' columns=', cols, '/13 uk=', IFNULL(uk, '-'), ' menu=', menu, ' buttons=', buttons, '/3') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code'
      AND column_name IN ('id','code','fixed_price','status','remark','used_member_id','used_registration_id','used_registration_no',
                          'used_time','create_by','create_time','update_time')) + 1 AS cols,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics
      WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code' AND index_name = 'uk_cms_promo_code_code' AND non_unique = 0) AS uk,
    (SELECT COUNT(*) FROM sys_menu WHERE perms = 'business:promoCode:list') AS menu,
    (SELECT COUNT(*) FROM sys_menu WHERE perms IN ('business:promoCode:query','business:promoCode:add','business:promoCode:edit')) AS buttons) x1
UNION ALL
SELECT 114 AS exec_order, '20261203_support_ticket' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED' WHEN cols = 11 AND uk = 'ticket_no' THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('cms_support_ticket table=', tbl, ' columns=', cols, '/11 uk=', IFNULL(uk, '-')) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'cms_support_ticket') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_support_ticket'
      AND column_name IN ('id','ticket_no','member_id','ticket_type','contact','order_no','content','status','source_ip',
                          'create_time','update_time')) AS cols,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics
      WHERE table_schema = DATABASE() AND table_name = 'cms_support_ticket' AND index_name = 'uk_ticket_no' AND non_unique = 0) AS uk) x2
UNION ALL
SELECT 115 AS exec_order, '20261213_newcomer_promo_code' AS migration_id,
  CASE WHEN col = 0 AND idx IS NULL THEN 'NEEDED'
       WHEN col = 1 AND shaped = 0 THEN 'CONFLICT'
       WHEN idx IS NOT NULL AND idx <> 'assigned_member_id:0' THEN 'CONFLICT'
       WHEN col = 1 AND idx IS NOT NULL THEN 'APPLIED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('cms_promo_code.assigned_member_id column=', col, ' shape=', shaped, ' uk=', IFNULL(idx, '-'),
         ' (table is created by 20261202_promo_code earlier in this order)') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code' AND column_name = 'assigned_member_id') AS col,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code' AND column_name = 'assigned_member_id'
      AND data_type = 'bigint' AND is_nullable = 'YES') AS shaped,
    (SELECT CONCAT(GROUP_CONCAT(column_name ORDER BY seq_in_index), ':', MIN(non_unique)) FROM information_schema.statistics
      WHERE table_schema = DATABASE() AND table_name = 'cms_promo_code' AND index_name = 'uk_cms_promo_code_assigned') AS idx) x3
UNION ALL
SELECT 116 AS exec_order, '20261216_xmas_shanghai_route' AS migration_id,
  CASE WHEN topic = 0 OR nodes <> 4 THEN 'BLOCKED_PREREQ'
       WHEN topic_rank < 0 OR node_other > 0 THEN 'CONFLICT'
       WHEN topic_rank >= 1 AND node_seed = 0 THEN 'APPLIED'
       WHEN topic_rank = 0 AND node_seed = 4 THEN 'NEEDED'
       WHEN topic_rank <= 1 THEN 'PARTIAL'
       ELSE 'CONFLICT' END AS status,
  CONCAT('Shanghai chain: topic step=', topic_rank, ' stops=', nodes, '/4 untouched stops=', node_seed, ' stops changed by hand=', node_other) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic WHERE id = 9920001) AS topic,
    (SELECT CASE WHEN update_by IS NULL THEN 0 WHEN update_by = 'xmas_sh_route_20261216' THEN 1
                 WHEN update_by = 'xmas_sh_area_20261218' THEN 2 WHEN update_by = 'xmas_city_ticket_20261218' THEN 3
                 WHEN update_by = 'xmas_short_subtitle_20261218' THEN 4 WHEN update_by = 'xmas_draw_xhs_20261218' THEN 5
                 ELSE -1 END FROM cms_topic WHERE id = 9920001) AS topic_rank,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001 AND id IN (9920021, 9920022, 9920023, 9920024)) AS nodes,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001 AND id IN (9920021, 9920022, 9920023, 9920024) AND update_by IS NULL) AS node_seed,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001 AND id IN (9920021, 9920022, 9920023, 9920024) AND update_by IS NOT NULL
      AND update_by NOT IN ('xmas_sh_route_20261216', 'xmas_sh_ch1_nocoord_20261217', 'xmas_sh_area_20261218')) AS node_other) x4
UNION ALL
SELECT 117 AS exec_order, '20261217_member_hero_bg' AS migration_id,
  CASE WHEN col = 0 THEN 'NEEDED' WHEN shaped = 1 THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('ums_member.hero_bg column=', col, ' shape varchar(512) NULL=', shaped) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND column_name = 'hero_bg') AS col,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND column_name = 'hero_bg'
      AND column_type = 'varchar(512)' AND is_nullable = 'YES') AS shaped) x5
UNION ALL
SELECT 118 AS exec_order, '20261217_xmas_sh_ch1_nocoord' AS migration_id,
  CASE WHEN node = 0 THEN 'BLOCKED_PREREQ'
       WHEN node_rank < 0 THEN 'CONFLICT'
       WHEN node_rank >= 2 THEN 'APPLIED'
       WHEN node_rank = 0 THEN 'NEEDED'
       WHEN coords = 1 THEN 'NEEDED'
       ELSE 'BLOCKED_PREREQ' END AS status,
  CONCAT('Shanghai first stop: step=', node_rank, ' expected start coordinates present=', coords,
         ' (header says it was run by hand on 12-17; unknown, check)') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic_node WHERE id = 9920021 AND topic_id = 9920001) AS node,
    (SELECT CASE WHEN update_by IS NULL THEN 0 WHEN update_by = 'xmas_sh_route_20261216' THEN 1
                 WHEN update_by = 'xmas_sh_ch1_nocoord_20261217' THEN 2 WHEN update_by = 'xmas_sh_area_20261218' THEN 3
                 ELSE -1 END FROM cms_topic_node WHERE id = 9920021 AND topic_id = 9920001) AS node_rank,
    (SELECT COUNT(*) FROM cms_topic_node WHERE id = 9920021 AND topic_id = 9920001 AND longitude = '121.450320' AND latitude = '31.223860') AS coords) x6
UNION ALL
SELECT 119 AS exec_order, '20261218_xmas_carol_replay' AS migration_id,
  CASE WHEN targets = 0 THEN 'APPLIED' WHEN invalid > 0 THEN 'CONFLICT' WHEN done = targets THEN 'APPLIED'
       WHEN done = 0 THEN 'NEEDED' ELSE 'PARTIAL' END AS status,
  CONCAT('Christmas topics=', targets, '/16 replay on (published and draft)=', done, ' invalid JSON=', invalid) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)) AS targets,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
      AND NOT (JSON_VALID(published_theme_runtime_config_json) AND JSON_VALID(theme_runtime_config_json))) AS invalid,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
      AND CASE WHEN JSON_VALID(published_theme_runtime_config_json) AND JSON_VALID(theme_runtime_config_json)
               THEN JSON_EXTRACT(published_theme_runtime_config_json, '$.replayEnabled') = TRUE
                AND JSON_EXTRACT(theme_runtime_config_json, '$.replayEnabled') = TRUE ELSE FALSE END) AS done) x7
UNION ALL
SELECT 120 AS exec_order, '20261218_xmas_final_stop_feedback' AS migration_id,
  CASE WHEN old_text = 0 THEN 'APPLIED' WHEN new_text = 0 THEN 'NEEDED' ELSE 'PARTIAL' END AS status,
  CONCAT('16 final-stop templates: old line=', old_text, ' new line=', new_text) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_member_template WHERE id IN (9920043,9920143,9920244,9920343,9920444,9920545,9920643,9920743,9920843,9920942,9921042,9921142,9921242,9921345,9921447,9921544)
      AND feedback_text IN ('好，往下一站走吧。路上冷，把围巾围好。', '收好啦。下一站在前面，故事也在前面。', '拍好了？真好看。我们接着走，故事接着讲。')) AS old_text,
    (SELECT COUNT(*) FROM cms_member_template WHERE id IN (9920043,9920143,9920244,9920343,9920444,9920545,9920643,9920743,9920843,9920942,9921042,9921142,9921242,9921345,9921447,9921544)
      AND feedback_text = '拍好了。这是今晚最后一棵树，故事只剩最后一页。') AS new_text) x8
UNION ALL
SELECT 121 AS exec_order, '20261218_xmas_next_tree_text' AS migration_id,
  CASE WHEN old_text = 0 THEN 'APPLIED' WHEN new_text = 0 THEN 'NEEDED' ELSE 'PARTIAL' END AS status,
  CONCAT('Christmas stop templates: old "next stop" line=', old_text, ' new "next tree" line=', new_text) AS detail
FROM (SELECT
    (SELECT COUNT(DISTINCT m.id) FROM cms_member_template m JOIN cms_topic_node n ON n.template_id = m.id
      WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
        AND m.feedback_text IN ('收好啦。下一站在前面，故事也在前面。', '好，往下一站走吧。路上冷，把围巾围好。')) AS old_text,
    (SELECT COUNT(DISTINCT m.id) FROM cms_member_template m JOIN cms_topic_node n ON n.template_id = m.id
      WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
        AND m.feedback_text IN ('收好啦。下一棵树在前面，故事也在前面。', '好，去找下一棵树吧。路上冷，把围巾围好。')) AS new_text) x9
UNION ALL
SELECT 122 AS exec_order, '20261218_xmas_sh_area' AS migration_id,
  CASE WHEN nodes <> 4 THEN 'BLOCKED_PREREQ'
       WHEN topic_rank < 0 OR node_other > 0 THEN 'CONFLICT'
       WHEN topic_rank >= 2 AND node_area = 4 THEN 'APPLIED'
       WHEN topic_rank <= 1 AND node_area = 0 THEN 'NEEDED'
       WHEN topic_rank <= 2 THEN 'PARTIAL'
       ELSE 'CONFLICT' END AS status,
  CONCAT('Shanghai chain: topic step=', topic_rank, ' stops in "area" form=', node_area, '/4 stops changed by hand=', node_other) AS detail
FROM (SELECT
    (SELECT CASE WHEN update_by IS NULL THEN 0 WHEN update_by = 'xmas_sh_route_20261216' THEN 1
                 WHEN update_by = 'xmas_sh_area_20261218' THEN 2 WHEN update_by = 'xmas_city_ticket_20261218' THEN 3
                 WHEN update_by = 'xmas_short_subtitle_20261218' THEN 4 WHEN update_by = 'xmas_draw_xhs_20261218' THEN 5
                 ELSE -1 END FROM cms_topic WHERE id = 9920001) AS topic_rank,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001 AND id IN (9920021, 9920022, 9920023, 9920024)) AS nodes,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001 AND id IN (9920021, 9920022, 9920023, 9920024)
      AND update_by = 'xmas_sh_area_20261218') AS node_area,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001 AND id IN (9920021, 9920022, 9920023, 9920024) AND update_by IS NOT NULL
      AND update_by NOT IN ('xmas_sh_route_20261216', 'xmas_sh_ch1_nocoord_20261217', 'xmas_sh_area_20261218')) AS node_other) x10
UNION ALL
SELECT 123 AS exec_order, '20261218_xmas_areas' AS migration_id,
  CASE WHEN nodes <> 67 THEN 'BLOCKED_PREREQ'
       WHEN topic_other > 0 OR node_other > 0 THEN 'CONFLICT'
       WHEN topic_done = 15 AND node_area = 67 THEN 'APPLIED'
       WHEN topic_done = 0 AND node_area = 0 THEN 'NEEDED'
       WHEN topic_later = 0 THEN 'PARTIAL'
       ELSE 'CONFLICT' END AS status,
  CONCAT('15 other Christmas routes: stops=', nodes, '/67 stops in "area" form=', node_area, ' topics done=', topic_done,
         '/15 topics at a later step=', topic_later, ' changed by hand: topics=', topic_other, ' stops=', node_other) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id IN (9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)) AS nodes,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id IN (9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
      AND update_by = 'xmas_area_20261218') AS node_area,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id IN (9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
      AND update_by IS NOT NULL AND update_by <> 'xmas_area_20261218') AS node_other,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
      AND update_by IN ('xmas_area_20261218', 'xmas_city_ticket_20261218', 'xmas_short_subtitle_20261218', 'xmas_draw_xhs_20261218')) AS topic_done,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
      AND update_by IN ('xmas_city_ticket_20261218', 'xmas_short_subtitle_20261218', 'xmas_draw_xhs_20261218')) AS topic_later,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
      AND update_by IS NOT NULL AND update_by NOT IN ('xmas_area_20261218', 'xmas_city_ticket_20261218', 'xmas_short_subtitle_20261218', 'xmas_draw_xhs_20261218')) AS topic_other) x11
UNION ALL
SELECT 124 AS exec_order, '20261218_xmas_station_photo_ai' AS migration_id,
  CASE WHEN total = 0 THEN 'APPLIED' WHEN record_mode = 0 THEN 'APPLIED' WHEN record_mode = total THEN 'NEEDED' ELSE 'PARTIAL' END AS status,
  CONCAT('Christmas photo templates=', total, ' still "record only"=', record_mode) AS detail
FROM (SELECT COUNT(*) AS total,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.mode')) <=> 'RECORD') AS record_mode
  FROM (SELECT DISTINCT t.id, CASE WHEN JSON_VALID(t.advanced_config_json) THEN t.advanced_config_json END AS cfg
          FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id
         WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)) p
 WHERE JSON_EXTRACT(cfg, '$.photoCheck') IS NOT NULL) x12
UNION ALL
SELECT 125 AS exec_order, '20261218_xmas_photo_requirement_short' AS migration_id,
  CASE WHEN total = 0 THEN 'APPLIED' WHEN long_req = 0 AND record_mode = 0 THEN 'APPLIED'
       WHEN short_req = 0 THEN 'NEEDED' ELSE 'PARTIAL' END AS status,
  CONCAT('Christmas photo templates=', total, ' 67-char requirement=', long_req, ' 47-char requirement=', short_req,
         ' waiting for 20261218_xmas_station_photo_ai=', record_mode) AS detail
FROM (SELECT COUNT(*) AS total,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.mode')) <=> 'RECORD') AS record_mode,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.requirement')) <=> '照片里必须拍到一棵圣诞树(真树或商场、街边装饰的圣诞树都算),须是现场实拍;只有彩灯、橱窗而没有圣诞树,或屏幕翻拍、截图、网图,都不算') AS long_req,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.requirement')) <=> '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算') AS short_req
  FROM (SELECT DISTINCT t.id, CASE WHEN JSON_VALID(t.advanced_config_json) THEN t.advanced_config_json END AS cfg
          FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id
         WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)) p
 WHERE JSON_EXTRACT(cfg, '$.photoCheck') IS NOT NULL) x13
UNION ALL
SELECT 126 AS exec_order, '20261218_xmas_photo_plain_ai' AS migration_id,
  CASE WHEN total = 0 THEN 'APPLIED' WHEN record_mode = 0 AND long_req = 0 AND card_short = 0 THEN 'APPLIED'
       WHEN plain_short = 0 THEN 'NEEDED' ELSE 'PARTIAL' END AS status,
  CONCAT('Christmas photo templates=', total, ' "card" mode with 47-char requirement=', card_short,
         ' plain AI check=', plain_short, ' waiting for earlier steps=', record_mode + long_req) AS detail
FROM (SELECT COUNT(*) AS total,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.mode')) <=> 'RECORD') AS record_mode,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.requirement')) <=> '照片里必须拍到一棵圣诞树(真树或商场、街边装饰的圣诞树都算),须是现场实拍;只有彩灯、橱窗而没有圣诞树,或屏幕翻拍、截图、网图,都不算') AS long_req,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.mode')) <=> 'CARD'
        AND JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.requirement')) <=> '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算') AS card_short,
    SUM(JSON_EXTRACT(cfg, '$.photoCheck.mode') IS NULL
        AND JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.requirement')) <=> '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算') AS plain_short
  FROM (SELECT DISTINCT t.id, CASE WHEN JSON_VALID(t.advanced_config_json) THEN t.advanced_config_json END AS cfg
          FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id
         WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)) p
 WHERE JSON_EXTRACT(cfg, '$.photoCheck') IS NOT NULL) x14
UNION ALL
SELECT 127 AS exec_order, '20261218_xmas_photo_fallback_pass' AS migration_id,
  CASE WHEN total = 0 THEN 'APPLIED' WHEN record_mode = 0 AND long_req = 0 AND retake_short = 0 THEN 'APPLIED'
       WHEN pass_short = 0 THEN 'NEEDED' ELSE 'PARTIAL' END AS status,
  CONCAT('Christmas photo templates=', total, ' "retake forever"=', retake_short, ' "pass after 5 tries"=', pass_short,
         ' waiting for earlier steps=', record_mode + long_req) AS detail
FROM (SELECT COUNT(*) AS total,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.mode')) <=> 'RECORD') AS record_mode,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.requirement')) <=> '照片里必须拍到一棵圣诞树(真树或商场、街边装饰的圣诞树都算),须是现场实拍;只有彩灯、橱窗而没有圣诞树,或屏幕翻拍、截图、网图,都不算') AS long_req,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.fallback')) <=> 'retake'
        AND JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.requirement')) <=> '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算') AS retake_short,
    SUM(JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.fallback')) <=> 'pass'
        AND JSON_UNQUOTE(JSON_EXTRACT(cfg, '$.photoCheck.requirement')) <=> '照片里要有一棵圣诞树(真树、装饰树都算),须现场实拍;只拍到灯、橱窗,或翻拍、截图、网图都不算') AS pass_short
  FROM (SELECT DISTINCT t.id, CASE WHEN JSON_VALID(t.advanced_config_json) THEN t.advanced_config_json END AS cfg
          FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id
         WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)) p
 WHERE JSON_EXTRACT(cfg, '$.photoCheck') IS NOT NULL) x15
UNION ALL
SELECT 128 AS exec_order, '20261218_xmas_sh_yuyuan' AS migration_id,
  CASE WHEN copy_topic = 0 AND copy_rows = 0 AND src_nodes = 4 AND src_chapters = 6 THEN 'NEEDED'
       WHEN copy_topic = 0 AND copy_rows = 0 THEN 'BLOCKED_PREREQ'
       WHEN copy_topic = 1 AND copy_nodes = 4 AND copy_chapters = 6 AND copy_templates = 4 THEN 'APPLIED'
       ELSE 'CONFLICT' END AS status,
  CONCAT('second Shanghai area 9921601: topic=', copy_topic, ' made by=', copy_maker, ' stops=', copy_nodes, '/4 chapters=', copy_chapters,
         '/6 templates=', copy_templates, '/4 rows in its id range=', copy_rows, ' source stops=', src_nodes, '/4 source chapters=', src_chapters, '/6') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic WHERE id = 9921601) AS copy_topic,
    (SELECT IFNULL(MAX(CASE WHEN create_by = 'xmas_yuyuan_20261218' THEN 'this-script' WHEN create_by = 'seed_xmas_tree_hunt_20261207' THEN 'seed'
                            ELSE 'other' END), '-') FROM cms_topic WHERE id = 9921601) AS copy_maker,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9921601) AS copy_nodes,
    (SELECT COUNT(*) FROM cms_topic_chapter WHERE topic_id = 9921601) AS copy_chapters,
    (SELECT COUNT(*) FROM cms_member_template WHERE id BETWEEN 9921641 AND 9921644) AS copy_templates,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9921601) + (SELECT COUNT(*) FROM cms_topic_chapter WHERE topic_id = 9921601)
      + (SELECT COUNT(*) FROM cms_member_template WHERE id BETWEEN 9921601 AND 9921699) AS copy_rows,
    (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001) AS src_nodes,
    (SELECT COUNT(*) FROM cms_topic_chapter WHERE topic_id = 9920001) AS src_chapters) x16
UNION ALL
SELECT 129 AS exec_order, '20261218_xmas_city_ticket' AS migration_id,
  CASE WHEN draw_done = 17 OR (lottery = 17 AND mystery = 0) THEN 'APPLIED'
       WHEN topics < 16 THEN 'BLOCKED_PREREQ'
       WHEN lottery = 0 AND main_rank <= 2 THEN 'NEEDED'
       WHEN main_rank < 0 THEN 'CONFLICT'
       ELSE 'PARTIAL' END AS status,
  CONCAT('Christmas topics=', topics, '/17 (9921601 comes from 20261218_xmas_sh_yuyuan) with lottery line=', lottery,
         ' old "mystery trees" line=', mystery, ' Shanghai topic step=', main_rank) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501,9921601)) AS topics,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501,9921601)
      AND description LIKE '%千元抽奖%') AS lottery,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501,9921601)
      AND description LIKE '%小红书私信「城瘾」参加千元抽奖%') AS draw_done,
    (SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9921601 AND description LIKE '%神秘圣诞树%') AS mystery,
    (SELECT CASE WHEN update_by IS NULL THEN 0 WHEN update_by = 'xmas_sh_route_20261216' THEN 1
                 WHEN update_by = 'xmas_sh_area_20261218' THEN 2 WHEN update_by = 'xmas_city_ticket_20261218' THEN 3
                 WHEN update_by = 'xmas_short_subtitle_20261218' THEN 4 WHEN update_by = 'xmas_draw_xhs_20261218' THEN 5
                 ELSE -1 END FROM cms_topic WHERE id = 9920001) AS main_rank) x17
UNION ALL
SELECT 130 AS exec_order, '20261218_xmas_short_subtitle' AS migration_id,
  CASE WHEN short_done = 4 THEN 'APPLIED'
       WHEN later = 4 THEN 'CONFLICT'
       ELSE 'NEEDED' END AS status,
  CONCAT('4 multi-area cities: short subtitle=', short_done, '/4 marked by 20261218_xmas_city_ticket=', city_marked,
         '/4 already at a later step with long subtitle=', later) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic WHERE (id, subtitle) IN ((9920001, '上海 · 静安寺 / 愚园路'), (9920101, '香港 · 四个区域任选'),
                                                             (9920501, '澳门 · 三个区域任选'), (9920901, '深圳 · 福田 / 宝安'))) AS short_done,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920501,9920901) AND update_by = 'xmas_city_ticket_20261218') AS city_marked,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920501,9920901) AND update_by = 'xmas_draw_xhs_20261218'
      AND subtitle LIKE '%开局%') AS later) x18
UNION ALL
SELECT 131 AS exec_order, '20261218_xmas_draw_xhs' AS migration_id,
  CASE WHEN done = 17 AND old_line = 0 AND long_subtitles = 0 THEN 'APPLIED'
       WHEN done = 0 THEN 'NEEDED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('17 Christmas topics: new lottery line=', done, ' old lottery line=', old_line, ' single-area subtitles still "find N trees"=', long_subtitles) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501,9921601)
      AND description LIKE '%小红书私信「城瘾」参加千元抽奖%') AS done,
    (SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9921601 AND description LIKE '%即可参加千元抽奖%') AS old_line,
    (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920801,9921101,9921201,9921301,9921401,9921501) AND subtitle LIKE '%自己找%棵树%') AS long_subtitles) x19
UNION ALL
SELECT 132 AS exec_order, '20261218_xmas_station_photo_text' AS migration_id,
  CASE WHEN old_rule = 0 AND old_desc = 0 THEN 'APPLIED' WHEN new_rule = 0 AND new_desc = 0 THEN 'NEEDED' ELSE 'PARTIAL' END AS status,
  CONCAT('Christmas photo stops: old rule text=', old_rule, ' new=', new_rule, ' old photo hint=', old_desc, ' new=', new_desc) AS detail
FROM (SELECT
    (SELECT COUNT(DISTINCT t.id) FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id
      WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
        AND t.rule_instructions = '这里没有指定的树，自己找一棵：商场、橱窗、咖啡店、门口的小树都算，假树也算。拍下来就得徽章。拍不了也可以跳过。') AS old_rule,
    (SELECT COUNT(DISTINCT t.id) FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id
      WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
        AND t.rule_instructions = '这里没有指定的树，自己找一棵：商场、橱窗、咖啡店、门口的小树都算，假树也算。对准它现场拍一张，认出是圣诞树就得徽章；没认出来就靠近再拍一张。') AS new_rule,
    (SELECT COUNT(DISTINCT t.id) FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id
      WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
        AND t.photo_require_desc = '画面里有圣诞树，或者圣诞的氛围：灯、装饰、橱窗都算') AS old_desc,
    (SELECT COUNT(DISTINCT t.id) FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id
      WHERE n.topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
        AND t.photo_require_desc = '照片里要拍到一棵圣诞树（真树、装饰树都算），现场实拍') AS new_desc) x20
UNION ALL
SELECT 133 AS exec_order, '20261219_apple_token' AS migration_id,
  CASE WHEN tbl = 0 AND cfg = 0 THEN 'NEEDED'
       WHEN tbl = 1 AND (cols <> 11 OR uk <> 'member_id') THEN 'CONFLICT'
       WHEN cfg > 1 THEN 'CONFLICT'
       WHEN tbl = 1 AND cfg = 1 THEN 'APPLIED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('ums_member_apple_token table=', tbl, ' columns=', cols, '/11 uk=', IFNULL(uk, '-'), ' config apple.login.nonce.mode rows=', cfg) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'ums_member_apple_token') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ums_member_apple_token'
      AND column_name IN ('member_id','apple_sub','refresh_token_enc','source','revoke_status','revoke_attempts','next_revoke_at',
                          'last_revoke_error','created_at','updated_at','revoked_at')) AS cols,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'ums_member_apple_token' AND index_name = 'uk_ums_member_apple_token_member' AND non_unique = 0) AS uk,
    (SELECT COUNT(*) FROM sys_config WHERE config_key = 'apple.login.nonce.mode') AS cfg) x21
UNION ALL
SELECT 134 AS exec_order, '20261219_club_loop_calendar' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED' WHEN uks = 2 THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('club_calendar_feed table=', tbl, ' unique keys=', uks, '/2') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'club_calendar_feed') AS tbl,
    (SELECT COUNT(DISTINCT index_name) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'club_calendar_feed'
      AND index_name IN ('uk_club_calendar_feed_token', 'uk_club_calendar_feed_scope') AND non_unique = 0) AS uks) x22
UNION ALL
SELECT 135 AS exec_order, '20261219_club_loop_rsvp' AS migration_id,
  CASE WHEN tbls = 0 THEN 'NEEDED' WHEN tbls = 3 AND keys_ok = 3 THEN 'APPLIED' WHEN tbls = 3 THEN 'CONFLICT' ELSE 'PARTIAL' END AS status,
  CONCAT('club_event_rsvp/_share_link/_photo tables=', tbls, '/3 key unique indexes=', keys_ok, '/3') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
      AND table_name IN ('club_event_rsvp', 'club_event_share_link', 'club_event_photo')) AS tbls,
    (SELECT COUNT(DISTINCT table_name, index_name) FROM information_schema.statistics WHERE table_schema = DATABASE() AND non_unique = 0
      AND ((table_name = 'club_event_rsvp' AND index_name IN ('uk_club_event_rsvp_member', 'uk_club_event_rsvp_guest'))
        OR (table_name = 'club_event_share_link' AND index_name = 'uk_club_event_share_token'))) AS keys_ok) x23
UNION ALL
SELECT 136 AS exec_order, '20261219_platform_diagnostics' AS migration_id,
  CASE WHEN tbl = 0 AND cfg = 0 THEN 'NEEDED'
       WHEN tbl = 1 AND (cols <> 19 OR uk <> 'payload_sha256') THEN 'CONFLICT'
       WHEN cfg > 1 THEN 'CONFLICT'
       WHEN tbl = 1 AND cfg = 1 THEN 'APPLIED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('app_diagnostic_report table=', tbl, ' columns=', cols, '/19 uk=', IFNULL(uk, '-'), ' switch feature.flag.appDiagnostics rows=', cfg) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'app_diagnostic_report') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'app_diagnostic_report') AS cols,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'app_diagnostic_report' AND index_name = 'uk_app_diagnostic_payload' AND non_unique = 0) AS uk,
    (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.appDiagnostics') AS cfg) x24
UNION ALL
SELECT 137 AS exec_order, '20261219_support_tickets' AS migration_id,
  CASE WHEN cfg = 0 THEN 'NEEDED' WHEN cfg = 1 THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('switch feature.flag.supportTickets rows=', cfg) AS detail
FROM (SELECT (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.supportTickets') AS cfg) x25
UNION ALL
SELECT 138 AS exec_order, '20261222_account_media_erasure' AS migration_id,
  CASE WHEN tbl = 0 AND cfg = 0 THEN 'NEEDED'
       WHEN tbl = 1 AND (cols <> 15 OR uk <> 'object_key,member_id') THEN 'CONFLICT'
       WHEN cfg > 1 THEN 'CONFLICT'
       WHEN tbl = 1 AND cfg = 1 THEN 'APPLIED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('account_media_erasure table=', tbl, ' columns=', cols, '/15 uk=', IFNULL(uk, '-'), ' switch account.media.erasure.enabled rows=', cfg) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'account_media_erasure') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'account_media_erasure') AS cols,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'account_media_erasure' AND index_name = 'uk_account_media_erasure_file' AND non_unique = 0) AS uk,
    (SELECT COUNT(*) FROM sys_config WHERE config_key = 'account.media.erasure.enabled') AS cfg) x26
UNION ALL
SELECT 139 AS exec_order, '20261222_account_media_erasure_job_post_deploy' AS migration_id,
  CASE WHEN job > 1 THEN 'CONFLICT' WHEN job = 1 THEN 'APPLIED' WHEN queue = 0 THEN 'BLOCKED_PREREQ' ELSE 'NEEDED' END AS status,
  CONCAT('AFTER the new code is up only. sys_job accountMediaErasureTask rows=', job, ' queue table=', queue) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM sys_job WHERE invoke_target = 'accountMediaErasureTask.run()') AS job,
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'account_media_erasure') AS queue) x27
UNION ALL
SELECT 140 AS exec_order, '20261222_analytics_opt_out' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED' WHEN cols = 3 AND pk = 'member_id' THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('member_analytics_preference table=', tbl, ' columns=', cols, '/3 primary key=', IFNULL(pk, '-')) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'member_analytics_preference') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'member_analytics_preference'
      AND column_name IN ('member_id', 'enabled', 'changed_at')) AS cols,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'member_analytics_preference' AND index_name = 'PRIMARY') AS pk) x43
UNION ALL
SELECT 141 AS exec_order, '20261222_apple_pass' AS migration_id,
  CASE WHEN orders = 0 THEN 'BLOCKED_PREREQ'
       WHEN tbls = 0 AND cols = 0 AND uk IS NULL AND checks = 0 THEN 'NEEDED'
       WHEN uk IS NOT NULL AND uk <> 'apple_transaction_id' THEN 'CONFLICT'
       WHEN tbls = 3 AND cols = 7 AND uk IS NOT NULL AND checks = 2 THEN 'APPLIED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('platform_pass_order=', orders, ' new tables=', tbls, '/3 new order columns=', cols, '/7 uk=', IFNULL(uk, '-'),
         ' checks allowing APPLE=', checks, '/2') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order') AS orders,
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
      AND table_name IN ('platform_pass_apple_account', 'platform_pass_apple_transaction', 'platform_pass_apple_notification')) AS tbls,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_order'
      AND column_name IN ('apple_transaction_id','apple_product_id','apple_price_milliunits','apple_currency','apple_storefront',
                          'apple_environment','is_test')) AS cols,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'platform_pass_order' AND index_name = 'uk_platform_pass_order_apple_tx' AND non_unique = 0) AS uk,
    (SELECT COUNT(*) FROM information_schema.check_constraints WHERE constraint_schema = DATABASE()
      AND constraint_name IN ('ck_platform_pass_order_channel', 'ck_platform_pass_order_price') AND check_clause LIKE '%APPLE%') AS checks) x28
UNION ALL
SELECT 142 AS exec_order, '20261222_apple_pass_notification_shape' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED'
       WHEN cols = 'notification_uuid,notification_type,transaction_id,environment,outcome,create_time' THEN 'APPLIED'
       WHEN has_outcome = 0 AND kept = 0 THEN 'NEEDED'
       ELSE 'CONFLICT' END AS status,
  CONCAT('run directly after 20261222_apple_pass. platform_pass_apple_notification table=', tbl, ' has outcome column=', has_outcome,
         ' columns=', IFNULL(cols, '-'), ' kept old table _r6a=', kept) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'platform_pass_apple_notification') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'platform_pass_apple_notification'
      AND column_name = 'outcome') AS has_outcome,
    (SELECT GROUP_CONCAT(column_name ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema = DATABASE()
      AND table_name = 'platform_pass_apple_notification') AS cols,
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'platform_pass_apple_notification_r6a') AS kept) x29
UNION ALL
SELECT 143 AS exec_order, '20261222_club_event_timezone' AS migration_id,
  CASE WHEN tbl = 0 THEN 'BLOCKED_PREREQ' WHEN col = 0 THEN 'NEEDED' WHEN shaped = 1 THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('cms_activity.timezone VARCHAR(64) NULL (table=', tbl, ' column=', col, ' shape=', shaped, ')') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'cms_activity') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_activity' AND column_name = 'timezone') AS col,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_activity' AND column_name = 'timezone'
      AND column_type = 'varchar(64)' AND is_nullable = 'YES' AND column_default IS NULL) AS shaped) x45
UNION ALL
SELECT 144 AS exec_order, '20261222_member_age_band' AS migration_id,
  CASE WHEN cols = 0 THEN 'NEEDED' WHEN cols = 2 AND shaped = 2 THEN 'APPLIED' WHEN shaped = cols THEN 'PARTIAL' ELSE 'CONFLICT' END AS status,
  CONCAT('ums_member.age_band/adult_from columns=', cols, '/2 shape=', shaped, '/2 (goes after hero_bg from 20261217_member_hero_bg)') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ums_member'
      AND column_name IN ('age_band', 'adult_from')) AS cols,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND is_nullable = 'YES'
      AND ((column_name = 'age_band' AND column_type = 'varchar(16)') OR (column_name = 'adult_from' AND data_type = 'date'))) AS shaped) x30
UNION ALL
SELECT 145 AS exec_order, '20261222_member_login_password' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED' WHEN shaped = 4 AND pk = 'member_id' THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('member_login_password table=', tbl, ' columns=', shaped, '/4 primary key=', IFNULL(pk, '-')) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'member_login_password') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'member_login_password'
      AND ((column_name = 'member_id' AND data_type = 'bigint')
        OR (column_name = 'password_hash' AND data_type = 'varbinary' AND character_maximum_length >= 60)
        OR (column_name IN ('create_time', 'update_time') AND data_type = 'datetime'))) AS shaped,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'member_login_password' AND index_name = 'PRIMARY') AS pk) x31
UNION ALL
SELECT 146 AS exec_order, '20261222_play_crew' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED' WHEN cfg > 1 THEN 'CONFLICT'
       WHEN cols <> 4 OR allc <> 4 OR IFNULL(uk_create, '') <> 'create_key' OR IFNULL(uk_join, '') <> 'join_code' THEN 'CONFLICT'
       WHEN cfg = 0 THEN 'PARTIAL' ELSE 'APPLIED' END AS status,
  CONCAT('play_crew table=', tbl, ' columns=', cols, '/4 (all=', allc, ') uk_create=', IFNULL(uk_create, '-'), ' uk_join=', IFNULL(uk_join, '-'),
         ' switch feature.flag.playTogether rows=', cfg, ' (the switch row is shared with play_presence_choice)') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'play_crew') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'play_crew'
      AND column_name IN ('team_id','create_key','join_code','created_at')) AS cols,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'play_crew') AS allc,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'play_crew' AND index_name = 'uk_play_crew_create' AND non_unique = 0) AS uk_create,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'play_crew' AND index_name = 'uk_play_crew_join' AND non_unique = 0) AS uk_join,
    (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.playTogether') AS cfg) x47
UNION ALL
SELECT 147 AS exec_order, '20261222_play_open_team' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED'
       WHEN cols = 6 AND allc = 6 AND pk = 'team_id' AND lst = 'scope_kind,scope_id,scope_city,is_open,team_id' THEN 'APPLIED'
       ELSE 'CONFLICT' END AS status,
  CONCAT('play_crew_open table=', tbl, ' columns=', cols, '/6 (all=', allc, ') primary key=', IFNULL(pk, '-'), ' list index=', IFNULL(lst, '-')) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'play_crew_open') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'play_crew_open'
      AND column_name IN ('team_id','scope_kind','scope_id','scope_city','is_open','updated_ms')) AS cols,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'play_crew_open') AS allc,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'play_crew_open' AND index_name = 'PRIMARY') AS pk,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'play_crew_open' AND index_name = 'idx_play_crew_open_list') AS lst) x48
UNION ALL
SELECT 148 AS exec_order, '20261222_play_presence_choice' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED' WHEN cfg > 1 THEN 'CONFLICT'
       WHEN cols <> 6 OR allc <> 6 OR IFNULL(uk, '') <> 'member_id,scope_kind,scope_id' THEN 'CONFLICT'
       WHEN cfg = 0 THEN 'PARTIAL' ELSE 'APPLIED' END AS status,
  CONCAT('play_presence_choice table=', tbl, ' columns=', cols, '/6 (all=', allc, ') uk=', IFNULL(uk, '-'),
         ' switch feature.flag.playTogether rows=', cfg) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'play_presence_choice') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'play_presence_choice'
      AND column_name IN ('id','member_id','scope_kind','scope_id','visible','update_time')) AS cols,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'play_presence_choice') AS allc,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'play_presence_choice' AND index_name = 'uk_play_presence_choice' AND non_unique = 0) AS uk,
    (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.playTogether') AS cfg) x49
UNION ALL
SELECT 149 AS exec_order, '20261222_play_invite' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED'
       WHEN cols = 15 AND allc = 15 AND uk_ref = 'invite_ref' AND uk_req = 'request_key'
            AND recv = 'receiver_member_id,sender_member_id,expires_ms' THEN 'APPLIED'
       ELSE 'CONFLICT' END AS status,
  CONCAT('play_invite table=', tbl, ' columns=', cols, '/15 (all=', allc, ') uk_ref=', IFNULL(uk_ref, '-'), ' uk_request=', IFNULL(uk_req, '-'),
         ' receiver index=', IFNULL(recv, '-')) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'play_invite') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'play_invite'
      AND column_name IN ('id','invite_ref','request_key','sender_member_id','receiver_member_id','scope_kind','scope_id','scope_city','title','state','team_id','created_ms','expires_ms','declined_ms','closed_ms')) AS cols,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'play_invite') AS allc,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'play_invite' AND index_name = 'uk_play_invite_ref' AND non_unique = 0) AS uk_ref,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'play_invite' AND index_name = 'uk_play_invite_request' AND non_unique = 0) AS uk_req,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'play_invite' AND index_name = 'idx_play_invite_receiver') AS recv) x50
UNION ALL
SELECT 150 AS exec_order, '20261222_read_path_indexes' AS migration_id,
  CASE WHEN tbls <> 10 THEN 'BLOCKED_PREREQ' WHEN named > shaped THEN 'CONFLICT' WHEN shaped = 0 THEN 'NEEDED'
       WHEN shaped = 11 THEN 'APPLIED' ELSE 'PARTIAL' END AS status,
  CONCAT('tables=', tbls, '/10 indexes with the expected shape=', shaped, '/11 indexes with these names=', named) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND UPPER(engine) = 'INNODB'
      AND table_name IN ('ums_member','ums_comment','ums_comment_like','cms_registration_scan','cms_registration_merchant',
                         'cms_collaborators','cms_registration','sms_coupon_history','cms_activity_like','oms_order')) AS tbls,
    (SELECT COUNT(*) FROM (SELECT table_name, index_name FROM information_schema.statistics WHERE table_schema = DATABASE()
        AND (table_name, index_name) IN (('ums_member','idx_ums_member_phone'), ('ums_comment','idx_ums_comment_owner'),
          ('ums_comment_like','idx_ums_comment_like_comment'), ('cms_registration_scan','idx_registration_scan_registration'),
          ('cms_registration_scan','idx_registration_scan_member'), ('cms_registration_merchant','idx_registration_merchant_topic'),
          ('cms_collaborators','idx_collaborators_data'), ('cms_registration','idx_registration_ticket'),
          ('sms_coupon_history','idx_coupon_history_member'), ('cms_activity_like','idx_activity_like_member'), ('oms_order','idx_oms_order_sn'))
        GROUP BY table_name, index_name) n) AS named,
    (SELECT COUNT(*) FROM (SELECT table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS index_columns
        FROM information_schema.statistics WHERE table_schema = DATABASE() GROUP BY table_name, index_name
        HAVING MIN(non_unique) = 1 AND MIN(index_type) = 'BTREE' AND MAX(index_type) = 'BTREE'
           AND SUM(sub_part IS NOT NULL) = 0 AND MIN(is_visible) = 'YES') actual
      WHERE (actual.table_name, actual.index_name, actual.index_columns) IN (
        ('ums_member','idx_ums_member_phone','phone'), ('ums_comment','idx_ums_comment_owner','owner_type,owner_id'),
        ('ums_comment_like','idx_ums_comment_like_comment','comment_id'),
        ('cms_registration_scan','idx_registration_scan_registration','registration_id'),
        ('cms_registration_scan','idx_registration_scan_member','member_id'),
        ('cms_registration_merchant','idx_registration_merchant_topic','topic_id,status,del_flag'),
        ('cms_collaborators','idx_collaborators_data','data_type,data_id'), ('cms_registration','idx_registration_ticket','ticket_id'),
        ('sms_coupon_history','idx_coupon_history_member','member_id'), ('cms_activity_like','idx_activity_like_member','member_id'),
        ('oms_order','idx_oms_order_sn','order_sn'))) AS shaped) x32
UNION ALL
SELECT 151 AS exec_order, '20261226_club_badge_request_receipt' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED'
       WHEN cols = 13 AND allc = 13 AND uk = 'actor_member_id,request_id' THEN 'APPLIED'
       ELSE 'CONFLICT' END AS status,
  CONCAT('club_badge_request_receipt table=', tbl, ' columns=', cols, '/13 (all=', allc, ') uk=', IFNULL(uk, '-')) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'club_badge_request_receipt') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'club_badge_request_receipt'
      AND column_name IN ('id','actor_member_id','request_id','club_id','operation','source_sha256','state','badge_id','badge_code','receiver_member_id','applied_at','create_time','update_time')) AS cols,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'club_badge_request_receipt') AS allc,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'club_badge_request_receipt' AND index_name = 'uk_club_badge_request' AND non_unique = 0) AS uk) x51
UNION ALL
SELECT 152 AS exec_order, '20261226_registration_timezone' AS migration_id,
  CASE WHEN tbl = 0 THEN 'BLOCKED_PREREQ' WHEN col = 0 THEN 'NEEDED' WHEN shaped = 1 THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('cms_registration.timezone VARCHAR(64) NULL (table=', tbl, ' column=', col, ' shape=', shaped, ')') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'cms_registration') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_registration' AND column_name = 'timezone') AS col,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'cms_registration' AND column_name = 'timezone'
      AND column_type = 'varchar(64)' AND is_nullable = 'YES' AND column_default IS NULL) AS shaped) x46
UNION ALL
SELECT 204 AS exec_order, '20261126_club_post_hide_lane' AS migration_id,
  CASE WHEN base_table = 0 THEN 'BLOCKED_PREREQ' WHEN col = 0 THEN 'NEEDED' WHEN shaped = 1 THEN 'APPLIED'
       ELSE 'CONFLICT' END AS status,
  CONCAT('club_post.hide_lane VARCHAR(16) NULL', ' (table=', base_table, ' column=', col, ' shape=', shaped, ')') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'club_post') AS base_table,
    (SELECT COUNT(*) FROM information_schema.columns
      WHERE table_schema = DATABASE() AND table_name = 'club_post' AND column_name = 'hide_lane') AS col,
    (SELECT COUNT(*) FROM information_schema.columns
      WHERE table_schema = DATABASE() AND table_name = 'club_post' AND column_name = 'hide_lane'
        AND column_type = 'varchar(16)' AND is_nullable = 'YES' AND column_default IS NULL) AS shaped) x33
UNION ALL
SELECT 221 AS exec_order, '20261219_usage_records' AS migration_id,
  CASE WHEN cfg = 0 THEN 'NEEDED' WHEN cfg = 1 THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('switch feature.flag.usageRecords rows=', cfg) AS detail
FROM (SELECT (SELECT COUNT(*) FROM sys_config WHERE config_key = 'feature.flag.usageRecords') AS cfg) x44
UNION ALL
SELECT 270 AS exec_order, '20261219_im_dm_gate_group_extras' AS migration_id,
  CASE WHEN tbls = 0 AND sender_idx IS NULL THEN 'NEEDED'
       WHEN tbls > shaped THEN 'CONFLICT'
       WHEN sender_idx IS NOT NULL AND sender_idx <> 'conversation_id,sender_id,id' THEN 'CONFLICT'
       WHEN tbls = 4 AND sender_idx IS NOT NULL THEN 'APPLIED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('im tables present=', tbls, '/4 in the new structure=', shaped, ' (see b11 for revision/pin details) im_message index=',
         IFNULL(sender_idx, '-')) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('im_dm_request','im_message_revision','im_message_pin','im_group_setting')) AS tbls,
    (SELECT
      ((SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_schema = DATABASE() AND c.table_name = 'im_dm_request'
          AND c.column_name IN ('id','conversation_id','requester_id','recipient_id','status','first_message_id','decided_by','decision_source','decided_at','create_time','update_time')) = 11
       AND (SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_schema = DATABASE() AND c.table_name = 'im_dm_request'
          AND c.column_name NOT IN ('id','conversation_id','requester_id','recipient_id','status','first_message_id','decided_by','decision_source','decided_at','create_time','update_time') AND c.is_nullable = 'NO' AND c.column_default IS NULL
          AND c.extra NOT LIKE '%auto_increment%') = 0)
      +
      ((SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_schema = DATABASE() AND c.table_name = 'im_message_revision'
          AND c.column_name IN ('id','message_id','conversation_id','actor_member_id','action','actor_role','previous_content','previous_extra_json','new_content','create_time')) = 10
       AND (SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_schema = DATABASE() AND c.table_name = 'im_message_revision'
          AND c.column_name NOT IN ('id','message_id','conversation_id','actor_member_id','action','actor_role','previous_content','previous_extra_json','new_content','create_time') AND c.is_nullable = 'NO' AND c.column_default IS NULL
          AND c.extra NOT LIKE '%auto_increment%') = 0)
      +
      ((SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_schema = DATABASE() AND c.table_name = 'im_message_pin'
          AND c.column_name IN ('id','conversation_id','message_id','pinned_by','create_time')) = 5
       AND (SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_schema = DATABASE() AND c.table_name = 'im_message_pin'
          AND c.column_name NOT IN ('id','conversation_id','message_id','pinned_by','create_time') AND c.is_nullable = 'NO' AND c.column_default IS NULL
          AND c.extra NOT LIKE '%auto_increment%') = 0)
      +
      ((SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_schema = DATABASE() AND c.table_name = 'im_group_setting'
          AND c.column_name IN ('conversation_id','slow_mode_seconds','update_by','create_time','update_time')) = 5
       AND (SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_schema = DATABASE() AND c.table_name = 'im_group_setting'
          AND c.column_name NOT IN ('conversation_id','slow_mode_seconds','update_by','create_time','update_time') AND c.is_nullable = 'NO' AND c.column_default IS NULL
          AND c.extra NOT LIKE '%auto_increment%') = 0)) AS shaped,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'im_message' AND index_name = 'idx_im_message_conv_sender') AS sender_idx) x52
UNION ALL
SELECT 394 AS exec_order, 'content_i18n_20261209' AS migration_id,
  'DO_NOT_RUN' AS status,
  CONCAT('never run; replaced by content_i18n_preset_tables_20261222. i18n on the 5 tables it can reach=', reach,
         '/5 (if >0 it was run before, which is harmless) wrong-name cms_preset_* tables present=', wrong_tables, ' (should be 0)') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND column_name = 'i18n'
      AND table_name IN ('cms_topic', 'cms_topic_chapter', 'cms_topic_node', 'cms_member_template', 'growth_badge')) AS reach,
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
      AND table_name IN ('cms_preset_route', 'cms_preset_route_node', 'cms_preset_theme_style')) AS wrong_tables) x34
UNION ALL
SELECT 452 AS exec_order, 'content_i18n_preset_tables_20261222' AS migration_id,
  CASE WHEN tbls <> 8 THEN 'BLOCKED_PREREQ' WHEN named > shaped THEN 'CONFLICT' WHEN shaped = 0 THEN 'NEEDED'
       WHEN shaped = 8 THEN 'APPLIED' ELSE 'PARTIAL' END AS status,
  CONCAT('tables=', tbls, '/8 i18n JSON NULL=', shaped, '/8 i18n of any type=', named) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
      AND table_name IN ('cms_topic','cms_topic_chapter','cms_topic_node','cms_member_template','growth_badge',
                         'preset_route','preset_route_node','preset_theme_style')) AS tbls,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND column_name = 'i18n'
      AND table_name IN ('cms_topic','cms_topic_chapter','cms_topic_node','cms_member_template','growth_badge',
                         'preset_route','preset_route_node','preset_theme_style')) AS named,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND column_name = 'i18n'
      AND data_type = 'json' AND is_nullable = 'YES'
      AND table_name IN ('cms_topic','cms_topic_chapter','cms_topic_node','cms_member_template','growth_badge',
                         'preset_route','preset_route_node','preset_theme_style')) AS shaped) x35
UNION ALL
SELECT 486 AS exec_order, '20261222_k1_club_directory_roster_indexes' AS migration_id,
  CASE WHEN dir IS NULL AND roster IS NULL THEN 'NEEDED'
       WHEN dir = 'del_flag,status,create_time' AND roster = 'club_id,status,del_flag,join_time' THEN 'APPLIED'
       ELSE 'CONFLICT' END AS status,
  CONCAT('club.idx_club_directory=', IFNULL(dir, '-'), ' club_member.idx_club_member_roster=', IFNULL(roster, '-'),
         ' (the file refuses to run when either index already exists)') AS detail
FROM (SELECT
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'club' AND index_name = 'idx_club_directory') AS dir,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'club_member' AND index_name = 'idx_club_member_roster') AS roster) x36
UNION ALL
SELECT 492 AS exec_order, '20261219_club_loop_checkin' AS migration_id,
  CASE WHEN cols = 0 AND idx = 0 AND badges = 0 THEN 'NEEDED'
       WHEN cols > shaped OR badges > 7 THEN 'CONFLICT'
       WHEN shaped = 4 AND idx = 5 AND badges = 7 THEN 'APPLIED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('new columns=', cols, '/4 shape=', shaped, ' indexes=', idx, '/5 medal rows=', badges, '/7 medal rows switched on=', badges_on) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
      AND ((table_name = 'club_lead_checkin' AND column_name IN ('method', 'distance_m'))
        OR (table_name = 'club_lead_state' AND column_name IN ('checkin_code_hash', 'checkin_code_expires_at')))) AS cols,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND is_nullable = 'YES'
      AND ((table_name = 'club_lead_checkin' AND column_name = 'method' AND column_type = 'varchar(16)')
        OR (table_name = 'club_lead_checkin' AND column_name = 'distance_m' AND data_type = 'int')
        OR (table_name = 'club_lead_state' AND column_name = 'checkin_code_hash' AND column_type = 'char(64)')
        OR (table_name = 'club_lead_state' AND column_name = 'checkin_code_expires_at' AND data_type = 'datetime'))) AS shaped,
    (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND seq_in_index = 1
      AND ((table_name = 'club_lead_checkin' AND index_name = 'idx_club_lead_checkin_member' AND column_name = 'member_id')
        OR (table_name = 'club_lead_state' AND index_name = 'idx_club_lead_state_leader' AND column_name = 'leader_member_id')
        OR (table_name = 'club_role_assignment' AND index_name = 'idx_club_role_assignment_target' AND column_name = 'target_member_id')
        OR (table_name = 'cms_activity' AND index_name = 'idx_cms_activity_club' AND column_name = 'club_id')
        OR (table_name = 'cms_activity' AND index_name = 'idx_cms_activity_member' AND column_name = 'member_id'))) AS idx,
    (SELECT COUNT(*) FROM growth_badge WHERE badge_code IN ('CLUB_INPERSON_BRONZE','CLUB_INPERSON_SILVER','CLUB_INPERSON_GOLD',
      'CLUB_INPERSON_PLATINUM','CLUB_LEADER_BRONZE','CLUB_LEADER_SILVER','CLUB_LEADER_GOLD')) AS badges,
    (SELECT COUNT(*) FROM growth_badge WHERE status = '0' AND badge_code IN ('CLUB_INPERSON_BRONZE','CLUB_INPERSON_SILVER','CLUB_INPERSON_GOLD',
      'CLUB_INPERSON_PLATINUM','CLUB_LEADER_BRONZE','CLUB_LEADER_SILVER','CLUB_LEADER_GOLD')) AS badges_on) x37
UNION ALL
SELECT 605 AS exec_order, '20261210_external_game' AS migration_id,
  CASE WHEN tbls = 0 AND menu = 0 AND parent = 1 THEN 'NEEDED'
       WHEN menu = 0 AND parent <> 1 THEN 'BLOCKED_PREREQ'
       WHEN menu > 1 THEN 'CONFLICT'
       WHEN tbls = 3 AND menu = 1 THEN 'APPLIED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('external game tables=', tbls, '/3 review button=', menu, ' parent menu found=', parent,
         ' roles granted the button=', grants, ' (the file''s own read-back fails if this is >0)') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
      AND table_name IN ('app_external_game_submission', 'app_external_game_package', 'app_external_game_report')) AS tbls,
    (SELECT COUNT(*) FROM sys_menu WHERE perms = 'business:externalGame:review') AS menu,
    (SELECT COUNT(*) FROM sys_menu WHERE menu_type = 'C' AND component = 'business/topic/index' AND route_name = 'OfficialTopic') AS parent,
    (SELECT COUNT(*) FROM sys_role_menu rm JOIN sys_menu m ON m.menu_id = rm.menu_id WHERE m.perms = 'business:externalGame:review') AS grants) x38
UNION ALL
SELECT 680 AS exec_order, '20261222_account_link' AS migration_id,
  CASE WHEN tbl = 0 AND phone_idx IS NULL THEN 'NEEDED'
       WHEN phone_idx IS NOT NULL AND phone_idx <> 'phone:1' THEN 'CONFLICT'
       WHEN tbl = 1 AND (cols <> 5 OR uk <> 'retired_member_id') THEN 'CONFLICT'
       WHEN tbl = 1 AND phone_idx IS NOT NULL THEN 'APPLIED'
       ELSE 'PARTIAL' END AS status,
  CONCAT('account_link_audit table=', tbl, ' columns=', cols, '/5 uk=', IFNULL(uk, '-'), ' ums_member.idx_ums_member_phone=', IFNULL(phone_idx, '-'),
         ' (also added by 20261222_read_path_indexes; first one wins)') AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'account_link_audit') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'account_link_audit'
      AND column_name IN ('survivor_member_id', 'retired_member_id', 'requested_by_member_id', 'moved_identifiers', 'create_time')) AS cols,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'account_link_audit' AND index_name = 'uk_account_link_audit_retired' AND non_unique = 0) AS uk,
    (SELECT CONCAT(GROUP_CONCAT(column_name ORDER BY seq_in_index), ':', MIN(non_unique)) FROM information_schema.statistics
      WHERE table_schema = DATABASE() AND table_name = 'ums_member' AND index_name = 'idx_ums_member_phone') AS phone_idx) x39
UNION ALL
SELECT 705 AS exec_order, '20261127_prefab_life_worldclass' AS migration_id,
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
    ) AS ready) x40
UNION ALL
SELECT 708 AS exec_order, 'xmas_tree_line_20261214' AS migration_id,
  CASE WHEN tbl = 0 THEN 'NEEDED' WHEN cols = 9 AND uk = 'route_session_id,node_id' THEN 'APPLIED' ELSE 'CONFLICT' END AS status,
  CONCAT('xmas_tree_line table=', tbl, ' columns=', cols, '/9 uk=', IFNULL(uk, '-')) AS detail
FROM (SELECT
    (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'xmas_tree_line') AS tbl,
    (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'xmas_tree_line'
      AND column_name IN ('member_id','route_session_id','topic_id','node_id','stop_no','city_code','text','status','create_time')) AS cols,
    (SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema = DATABASE()
      AND table_name = 'xmas_tree_line' AND index_name = 'uk_xmas_tree_line_run_stop' AND non_unique = 0) AS uk) x41
UNION ALL
SELECT 721 AS exec_order, '20261201_whole_yuan_prices' AS migration_id,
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
        AND (p.cash_price IS NULL OR p.cash_price <> np.new_price)) AS stale_seats) x42
) release_classified
ORDER BY exec_order;

-- [b] questions to answer once before and once after the release.
-- b1 job beans: every sys_job row against the bean names of the new build and of the production build (fa8a9d00).
--    A row whose bean is missing in the RUNNING build stops ALL timed jobs. Before the new code is up, in_old_build must be 1
--    for every row; after it is up, in_new_build must be 1 for every row. The lists are generated by
--    `ci/release_migration_rehearsal.py --refresh-pack` from the source commit; do not edit them by hand.
SELECT /*+ MAX_EXECUTION_TIME(10000) */ j.job_id, SUBSTRING_INDEX(j.invoke_target, '.', 1) AS bean, j.status AS job_status_0_on_1_paused,
       IF(nb.bean IS NULL, 0, 1) AS in_new_build, IF(ob.bean IS NULL, 0, 1) AS in_old_build
FROM sys_job j
LEFT JOIN (
-- BEGIN GENERATED NEW BUILD JOB BEANS
SELECT 'accountMediaErasureTask' AS bean
UNION ALL SELECT 'aiQuotaRecoveryTask'
UNION ALL SELECT 'analyticsAggregationTask'
UNION ALL SELECT 'auditBacklogMonitorTask'
UNION ALL SELECT 'beforeStartNotifyTask'
UNION ALL SELECT 'channelRefundConsumptionTask'
UNION ALL SELECT 'clubEventOpsTask'
UNION ALL SELECT 'clubPostMediaReviewTask'
UNION ALL SELECT 'clubSessionReconciliationTask'
UNION ALL SELECT 'committedOfficialNoticeTask'
UNION ALL SELECT 'communityPostMaintenanceTask'
UNION ALL SELECT 'contentSafetyRecheckTask'
UNION ALL SELECT 'contentSearchProjectionTask'
UNION ALL SELECT 'coopInviteExpireTask'
UNION ALL SELECT 'coopSettlementPayoutTask'
UNION ALL SELECT 'dataRetentionCleanupTask'
UNION ALL SELECT 'ecommercePayoutTask'
UNION ALL SELECT 'imNotificationDeliveryTask'
UNION ALL SELECT 'marketingRevenuePostingTask'
UNION ALL SELECT 'merchantAftercareTimeoutTask'
UNION ALL SELECT 'merchantCommerceReconcileTask'
UNION ALL SELECT 'merchantCrmDeliveryRecoveryTask'
UNION ALL SELECT 'metricsProbeTask'
UNION ALL SELECT 'officialEventTask'
UNION ALL SELECT 'orderCloseTask'
UNION ALL SELECT 'piiBackfillTask'
UNION ALL SELECT 'platformPassDeliveryTask'
UNION ALL SELECT 'playTeamExpireTask'
UNION ALL SELECT 'predictVoidExpiredTask'
UNION ALL SELECT 'recommendationScoreDailyTask'
UNION ALL SELECT 'refundReconcileTask'
UNION ALL SELECT 'registrationAutoVerifyTask'
UNION ALL SELECT 'roamHangoutExpireTask'
UNION ALL SELECT 'roamPresenceRevokeAuditTask'
UNION ALL SELECT 'roamRecallTask'
UNION ALL SELECT 'roamRewardDeliveryTask'
UNION ALL SELECT 'ryTask'
UNION ALL SELECT 'sensitiveContentRescanTask'
UNION ALL SELECT 'settlementReconciliationTask'
UNION ALL SELECT 'settlementTask'
UNION ALL SELECT 'storeVerifyGrowthTask'
UNION ALL SELECT 'topicRecruitDeadlineTask'
UNION ALL SELECT 'verificationQrcodeRepairTask'
UNION ALL SELECT 'withdrawReconciliationTask'
UNION ALL SELECT 'withdrawTransferQueryTask'
UNION ALL SELECT 'wxTradeBillDownloadTask'
-- END GENERATED NEW BUILD JOB BEANS
) nb ON nb.bean = SUBSTRING_INDEX(j.invoke_target, '.', 1)
LEFT JOIN (
-- BEGIN GENERATED OLD BUILD JOB BEANS
SELECT 'aiQuotaRecoveryTask' AS bean
UNION ALL SELECT 'analyticsAggregationTask'
UNION ALL SELECT 'auditBacklogMonitorTask'
UNION ALL SELECT 'beforeStartNotifyTask'
UNION ALL SELECT 'channelRefundConsumptionTask'
UNION ALL SELECT 'clubEventOpsTask'
UNION ALL SELECT 'clubPostMediaReviewTask'
UNION ALL SELECT 'clubSessionReconciliationTask'
UNION ALL SELECT 'committedOfficialNoticeTask'
UNION ALL SELECT 'communityPostMaintenanceTask'
UNION ALL SELECT 'contentSafetyRecheckTask'
UNION ALL SELECT 'contentSearchProjectionTask'
UNION ALL SELECT 'coopInviteExpireTask'
UNION ALL SELECT 'coopSettlementPayoutTask'
UNION ALL SELECT 'dataRetentionCleanupTask'
UNION ALL SELECT 'ecommercePayoutTask'
UNION ALL SELECT 'imNotificationDeliveryTask'
UNION ALL SELECT 'marketingRevenuePostingTask'
UNION ALL SELECT 'merchantAftercareTimeoutTask'
UNION ALL SELECT 'merchantCommerceReconcileTask'
UNION ALL SELECT 'merchantCrmDeliveryRecoveryTask'
UNION ALL SELECT 'metricsProbeTask'
UNION ALL SELECT 'officialEventTask'
UNION ALL SELECT 'orderCloseTask'
UNION ALL SELECT 'piiBackfillTask'
UNION ALL SELECT 'platformPassDeliveryTask'
UNION ALL SELECT 'playTeamExpireTask'
UNION ALL SELECT 'predictVoidExpiredTask'
UNION ALL SELECT 'recommendationScoreDailyTask'
UNION ALL SELECT 'refundReconcileTask'
UNION ALL SELECT 'registrationAutoVerifyTask'
UNION ALL SELECT 'roamHangoutExpireTask'
UNION ALL SELECT 'roamPresenceRevokeAuditTask'
UNION ALL SELECT 'roamRecallTask'
UNION ALL SELECT 'roamRewardDeliveryTask'
UNION ALL SELECT 'ryTask'
UNION ALL SELECT 'sensitiveContentRescanTask'
UNION ALL SELECT 'settlementReconciliationTask'
UNION ALL SELECT 'settlementTask'
UNION ALL SELECT 'storeVerifyGrowthTask'
UNION ALL SELECT 'topicRecruitDeadlineTask'
UNION ALL SELECT 'verificationQrcodeRepairTask'
UNION ALL SELECT 'withdrawReconciliationTask'
UNION ALL SELECT 'withdrawTransferQueryTask'
UNION ALL SELECT 'wxTradeBillDownloadTask'
-- END GENERATED OLD BUILD JOB BEANS
) ob ON ob.bean = SUBSTRING_INDEX(j.invoke_target, '.', 1)
ORDER BY in_new_build, in_old_build, j.job_id;

-- b2 communityPostMaintenanceTask: is it on, and does it succeed (last 7 days of sys_job_log)
SELECT /*+ MAX_EXECUTION_TIME(20000) */ 'communityPostMaintenanceTask' AS job,
       (SELECT GROUP_CONCAT(status ORDER BY job_id) FROM sys_job WHERE invoke_target LIKE 'communityPostMaintenanceTask.%') AS job_status_0_on_1_paused,
       (SELECT COUNT(*) FROM sys_job_log WHERE invoke_target LIKE 'communityPostMaintenanceTask.%' AND status = '0' AND create_time >= NOW() - INTERVAL 7 DAY) AS ok_runs_7d,
       (SELECT COUNT(*) FROM sys_job_log WHERE invoke_target LIKE 'communityPostMaintenanceTask.%' AND status <> '0' AND create_time >= NOW() - INTERVAL 7 DAY) AS failed_runs_7d,
       (SELECT MAX(create_time) FROM sys_job_log WHERE invoke_target LIKE 'communityPostMaintenanceTask.%' AND status = '0') AS last_ok,
       (SELECT MAX(create_time) FROM sys_job_log WHERE invoke_target LIKE 'communityPostMaintenanceTask.%' AND status <> '0') AS last_failed;

-- b3 waiting rows by state, with the oldest date
SELECT /*+ MAX_EXECUTION_TIME(20000) */ 'community_post_outbox' AS queue, state, COUNT(*) AS rows_in_state, MIN(create_time) AS oldest_created,
       MIN(next_attempt_at) AS earliest_next_attempt
FROM community_post_outbox GROUP BY state
UNION ALL
SELECT 'community_erasure_job' AS queue, state, COUNT(*), MIN(create_time), MIN(next_attempt_at)
FROM community_erasure_job GROUP BY state
ORDER BY queue, state;

-- b4 penalties still ACTIVE although ends_at has passed
SELECT /*+ MAX_EXECUTION_TIME(20000) */ COUNT(*) AS active_but_ended, MIN(ends_at) AS oldest_end, MAX(ends_at) AS newest_end
FROM community_post_enforcement WHERE status = 'ACTIVE' AND ends_at IS NOT NULL AND ends_at < NOW();

-- b5 dataRetentionCleanupTask: is it on, and how old are the oldest AI chat and AI log rows
--    (when switched on, its first run deletes for good: chats older than 90 days, AI logs older than 180 days)
SELECT /*+ MAX_EXECUTION_TIME(60000) */ 'dataRetentionCleanupTask' AS job,
       (SELECT GROUP_CONCAT(status ORDER BY job_id) FROM sys_job WHERE invoke_target LIKE 'dataRetentionCleanupTask.%') AS job_status_0_on_1_paused,
       (SELECT MAX(create_time) FROM sys_job_log WHERE invoke_target LIKE 'dataRetentionCleanupTask.%') AS last_logged_run,
       (SELECT MIN(create_time) FROM npc_chat_log) AS npc_chat_oldest,
       (SELECT COUNT(*) FROM npc_chat_log WHERE create_time < NOW() - INTERVAL 90 DAY) AS npc_chat_older_than_90d,
       (SELECT MIN(create_time) FROM ai_generation_log) AS ai_log_oldest,
       (SELECT COUNT(*) FROM ai_generation_log WHERE create_time < NOW() - INTERVAL 180 DAY) AS ai_log_older_than_180d;

-- b6 active agreement versions (status 1 = active)
SELECT /*+ MAX_EXECUTION_TIME(10000) */ doc_type, version, status, publish_time
FROM agreement_doc WHERE status = 1 ORDER BY doc_type, version;

-- b7 login / operation locations other than empty, 'XX XX' and '内网IP' (counts and dates only, never the places)
SELECT /*+ MAX_EXECUTION_TIME(60000) */ 'sys_logininfor.login_location' AS field, COUNT(*) AS rows_with_a_place,
       COUNT(DISTINCT login_location) AS distinct_places, MIN(login_time) AS first_seen, MAX(login_time) AS last_seen
FROM sys_logininfor WHERE login_location IS NOT NULL AND login_location NOT IN ('', 'XX XX', '内网IP')
UNION ALL
SELECT 'sys_oper_log.oper_location', COUNT(*), COUNT(DISTINCT oper_location), MIN(oper_time), MAX(oper_time)
FROM sys_oper_log WHERE oper_location IS NOT NULL AND oper_location NOT IN ('', 'XX XX', '内网IP');

-- b8 platform_pass_apple_notification: exists already, with which columns (and the kept old table)
SELECT /*+ MAX_EXECUTION_TIME(10000) */ t.table_name, t.create_time,
       (SELECT GROUP_CONCAT(c.column_name ORDER BY c.ordinal_position) FROM information_schema.columns c
         WHERE c.table_schema = t.table_schema AND c.table_name = t.table_name) AS columns_in_order
FROM information_schema.tables t
WHERE t.table_schema = DATABASE() AND t.table_name IN ('platform_pass_apple_notification', 'platform_pass_apple_notification_r6a')
UNION ALL
SELECT 'platform_pass_apple_notification (missing)', NULL, NULL FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'platform_pass_apple_notification');

-- b9 switches kept in the database: every feature.flag.* row plus the other release switches, and whether it is on
SELECT /*+ MAX_EXECUTION_TIME(10000) */ config_key, config_value,
       CASE WHEN LOWER(config_value) IN ('true', '1', 'on', 'yes', 'enforce') THEN 'ON'
            WHEN LOWER(config_value) IN ('false', '0', 'off', 'no', '') THEN 'OFF' ELSE 'OTHER' END AS on_off,
       IFNULL(update_time, create_time) AS last_changed
FROM sys_config
WHERE config_key LIKE 'feature.flag.%'
   OR config_key IN ('account.media.erasure.enabled', 'apple.login.nonce.mode')
ORDER BY config_key;

-- b10 stops nobody can complete: App sensor challenge (validation_method 7: sensor type still / steps / audio_clip).
--    The server refuses every new sensor result on purpose (SensorChallengeServiceImpl): such a stop can never be completed.
--    Plays are sorted the same way as the publishing rule of #852 (AnswerableStopRule.problems with
--    PureContentExploreService.stopsCompleteByRedemption):
--      IN_STORE_TICKET  free explore (product_type 2, or no product_type and the play's first ticket with a mode has mode 2)
--                       that is NOT pure content: the chapter redemption completes the stop. Listed apart.
--      NEVER            every other public play, INCLUDING pure-content free explore (product_type 2, no complete_rule_json,
--                       every chapter recruit_enabled 0 / not PERK / no offer, no visible stop with a merchant, every required
--                       chapter has a game stop): there every game stop needs status 1, so a sensor stop blocks the play.
--      TEAM_TASK        a stop that a task of a gameplayRuntime.runtimeScope = TEAM play points to (quests[].nodeId):
--                       staff or redemption confirm the arrival and the task finishes the stop. Listed apart.
--    What players get: a public play (status 1, user_status 1, not deleted, not a template, not a draft) whose published head
--    cms_topic.published_route_graph_json has runtimeSnapshotVersion = 1 is frozen at publication: the stop's method is
--    nodeAnswers.<stopId>.templatePresentation.validationMethod (top-level validationMethod in older snapshots), its tasks are
--    themeConfig.gameplayRuntime. Every other public play reads the template live: cms_topic_node (status 1) ->
--    cms_member_template, tasks from published_theme_runtime_config_json.gameplayRuntime. A running game keeps its own frozen
--    copy: topic_route_session.config_snapshot_json (status 0 = running) and game_session.module_config_snapshot_json
--    (PREPARING / READY / RUNNING); running_* count games of NEVER plays with a sensor stop that no TEAM task points to.
--    The photo filter (validation_method 2 with a sensor type) is not counted.
--    Output: ids, counts and fixed words only. Nothing is changed: an affected play goes to the owner before the release.
SELECT /*+ MAX_EXECUTION_TIME(60000) */ 'b10_sensor_stops' AS sensor_check,
       COUNT(DISTINCT IF(s.route_kind = 'ROUTE' AND s.team_task = 0, s.play_id, NULL)) AS public_plays_affected,
       COALESCE(SUM(s.route_kind = 'ROUTE' AND s.team_task = 0), 0) AS affected_stops,
       (SELECT COUNT(DISTINCT r.id)
          FROM topic_route_session r
          JOIN JSON_TABLE(JSON_KEYS(r.config_snapshot_json, '$.nodeAnswers'), '$[*]' COLUMNS (node_key VARCHAR(32) PATH '$')) k
          LEFT JOIN (
-- BEGIN b10 PLAY KIND (the same block is used four times in b10)
SELECT t.id AS play_id,
       IF(COALESCE(t.product_type, (SELECT o.mode FROM oms_ticket o WHERE o.owner_type = 1 AND o.owner_id = t.id
                                        AND o.mode IS NOT NULL ORDER BY o.id LIMIT 1), 1) = 2
          AND NOT (t.product_type <=> 2 AND t.complete_rule_json IS NULL
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id
                                     AND (NOT (c.recruit_enabled <=> 0) OR c.terms_mode <=> 'PERK'
                                          OR EXISTS (SELECT 1 FROM merchant_chapter_offer f WHERE f.chapter_id = c.id)))
                   AND EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1))
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.merchant_member_id > 0)
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1
                                     AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.chapter_id = c.id
                                                       AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.template_id > 0))),
          'IN_STORE', 'ROUTE') AS route_kind
  FROM cms_topic t
-- END b10 PLAY KIND
               ) pk ON pk.play_id = r.topic_id
         WHERE r.status = 0 AND k.node_key REGEXP '^[0-9]+$'
           AND NOT (pk.route_kind <=> 'IN_STORE')
           AND NOT (JSON_UNQUOTE(JSON_EXTRACT(JSON_EXTRACT(r.config_snapshot_json, '$.themeConfig.gameplayRuntime'), '$.runtimeScope')) <=> 'TEAM'
            AND (JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(r.config_snapshot_json, '$.themeConfig.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), CAST(k.node_key AS JSON))
                 OR JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(r.config_snapshot_json, '$.themeConfig.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), JSON_QUOTE(k.node_key))))
           AND CASE WHEN JSON_CONTAINS_PATH(r.config_snapshot_json, 'one', CONCAT('$.nodeAnswers."', k.node_key, '".templatePresentation.validationMethod'))
                    THEN JSON_EXTRACT(r.config_snapshot_json, CONCAT('$.nodeAnswers."', k.node_key, '".templatePresentation.validationMethod'))
                    ELSE JSON_EXTRACT(r.config_snapshot_json, CONCAT('$.nodeAnswers."', k.node_key, '".validationMethod')) END = 7) AS running_personal_runs,
       (SELECT COUNT(DISTINCT g.id)
          FROM game_session g
          JOIN JSON_TABLE(JSON_KEYS(g.module_config_snapshot_json, '$.nodeAnswers'), '$[*]' COLUMNS (node_key VARCHAR(32) PATH '$')) k
          LEFT JOIN (
-- BEGIN b10 PLAY KIND (the same block is used four times in b10)
SELECT t.id AS play_id,
       IF(COALESCE(t.product_type, (SELECT o.mode FROM oms_ticket o WHERE o.owner_type = 1 AND o.owner_id = t.id
                                        AND o.mode IS NOT NULL ORDER BY o.id LIMIT 1), 1) = 2
          AND NOT (t.product_type <=> 2 AND t.complete_rule_json IS NULL
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id
                                     AND (NOT (c.recruit_enabled <=> 0) OR c.terms_mode <=> 'PERK'
                                          OR EXISTS (SELECT 1 FROM merchant_chapter_offer f WHERE f.chapter_id = c.id)))
                   AND EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1))
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.merchant_member_id > 0)
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1
                                     AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.chapter_id = c.id
                                                       AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.template_id > 0))),
          'IN_STORE', 'ROUTE') AS route_kind
  FROM cms_topic t
-- END b10 PLAY KIND
               ) pk ON pk.play_id = g.topic_id
         WHERE g.status IN ('PREPARING', 'READY', 'RUNNING') AND k.node_key REGEXP '^[0-9]+$'
           AND NOT (pk.route_kind <=> 'IN_STORE')
           AND NOT (JSON_UNQUOTE(JSON_EXTRACT(JSON_EXTRACT(g.module_config_snapshot_json, '$.themeConfig.gameplayRuntime'), '$.runtimeScope')) <=> 'TEAM'
            AND (JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(g.module_config_snapshot_json, '$.themeConfig.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), CAST(k.node_key AS JSON))
                 OR JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(g.module_config_snapshot_json, '$.themeConfig.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), JSON_QUOTE(k.node_key))))
           AND CASE WHEN JSON_CONTAINS_PATH(g.module_config_snapshot_json, 'one', CONCAT('$.nodeAnswers."', k.node_key, '".templatePresentation.validationMethod'))
                    THEN JSON_EXTRACT(g.module_config_snapshot_json, CONCAT('$.nodeAnswers."', k.node_key, '".templatePresentation.validationMethod'))
                    ELSE JSON_EXTRACT(g.module_config_snapshot_json, CONCAT('$.nodeAnswers."', k.node_key, '".validationMethod')) END = 7) AS running_team_games,
       (SELECT COUNT(*) FROM cms_member_template WHERE validation_method = 7) AS member_templates_vm7,
       (SELECT COUNT(*) FROM cms_template_library WHERE validation_method = 7) AS library_templates_vm7,
       COUNT(DISTINCT IF(s.route_kind = 'IN_STORE', s.play_id, NULL)) AS in_store_plays,
       COALESCE(SUM(s.route_kind = 'IN_STORE'), 0) AS in_store_stops,
       COALESCE(SUM(s.route_kind = 'ROUTE' AND s.team_task = 1), 0) AS team_task_stops,
       200 AS listed_rows_limit
FROM (
-- BEGIN b10 SENSOR STOPS OF PUBLIC PLAYS (the same block is in the list below)
SELECT p.play_id, pk.route_kind, CAST(k.node_key AS UNSIGNED) AS stop_id, 'SNAPSHOT' AS source,
       JSON_UNQUOTE(JSON_EXTRACT(p.graph, CONCAT('$.nodeAnswers."', k.node_key, '".sensorType'))) AS sensor_type,
       IF((JSON_UNQUOTE(JSON_EXTRACT(JSON_EXTRACT(p.graph, '$.themeConfig.gameplayRuntime'), '$.runtimeScope')) <=> 'TEAM'
            AND (JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(p.graph, '$.themeConfig.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), CAST(k.node_key AS JSON))
                 OR JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(p.graph, '$.themeConfig.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), JSON_QUOTE(k.node_key)))), 1, 0) AS team_task
  FROM (SELECT t.id AS play_id, t.published_route_graph_json AS graph
          FROM cms_topic t
         WHERE t.status = 1 AND t.user_status = 1 AND t.del_flag = 0 AND t.is_template = 0 AND t.is_draft = 0
           AND JSON_EXTRACT(t.published_route_graph_json, '$.runtimeSnapshotVersion') = 1) p
  JOIN (
-- BEGIN b10 PLAY KIND (the same block is used four times in b10)
SELECT t.id AS play_id,
       IF(COALESCE(t.product_type, (SELECT o.mode FROM oms_ticket o WHERE o.owner_type = 1 AND o.owner_id = t.id
                                        AND o.mode IS NOT NULL ORDER BY o.id LIMIT 1), 1) = 2
          AND NOT (t.product_type <=> 2 AND t.complete_rule_json IS NULL
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id
                                     AND (NOT (c.recruit_enabled <=> 0) OR c.terms_mode <=> 'PERK'
                                          OR EXISTS (SELECT 1 FROM merchant_chapter_offer f WHERE f.chapter_id = c.id)))
                   AND EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1))
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.merchant_member_id > 0)
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1
                                     AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.chapter_id = c.id
                                                       AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.template_id > 0))),
          'IN_STORE', 'ROUTE') AS route_kind
  FROM cms_topic t
-- END b10 PLAY KIND
       ) pk ON pk.play_id = p.play_id
  JOIN JSON_TABLE(JSON_KEYS(p.graph, '$.nodeAnswers'), '$[*]' COLUMNS (node_key VARCHAR(32) PATH '$')) k
 WHERE k.node_key REGEXP '^[0-9]+$'
   AND CASE WHEN JSON_CONTAINS_PATH(p.graph, 'one', CONCAT('$.nodeAnswers."', k.node_key, '".templatePresentation.validationMethod'))
                    THEN JSON_EXTRACT(p.graph, CONCAT('$.nodeAnswers."', k.node_key, '".templatePresentation.validationMethod'))
                    ELSE JSON_EXTRACT(p.graph, CONCAT('$.nodeAnswers."', k.node_key, '".validationMethod')) END = 7
UNION ALL
SELECT t.id, pk.route_kind, n.id, 'LIVE_TEMPLATE', m.sensor_type,
       IF((JSON_UNQUOTE(JSON_EXTRACT(JSON_EXTRACT(CASE WHEN JSON_VALID(t.published_theme_runtime_config_json) THEN t.published_theme_runtime_config_json END, '$.gameplayRuntime'), '$.runtimeScope')) <=> 'TEAM'
            AND (JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(CASE WHEN JSON_VALID(t.published_theme_runtime_config_json) THEN t.published_theme_runtime_config_json END, '$.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), CAST(n.id AS JSON))
                 OR JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(CASE WHEN JSON_VALID(t.published_theme_runtime_config_json) THEN t.published_theme_runtime_config_json END, '$.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), JSON_QUOTE(CAST(n.id AS CHAR))))), 1, 0)
  FROM cms_topic t
  JOIN (
-- BEGIN b10 PLAY KIND (the same block is used four times in b10)
SELECT t.id AS play_id,
       IF(COALESCE(t.product_type, (SELECT o.mode FROM oms_ticket o WHERE o.owner_type = 1 AND o.owner_id = t.id
                                        AND o.mode IS NOT NULL ORDER BY o.id LIMIT 1), 1) = 2
          AND NOT (t.product_type <=> 2 AND t.complete_rule_json IS NULL
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id
                                     AND (NOT (c.recruit_enabled <=> 0) OR c.terms_mode <=> 'PERK'
                                          OR EXISTS (SELECT 1 FROM merchant_chapter_offer f WHERE f.chapter_id = c.id)))
                   AND EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1))
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.merchant_member_id > 0)
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1
                                     AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.chapter_id = c.id
                                                       AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.template_id > 0))),
          'IN_STORE', 'ROUTE') AS route_kind
  FROM cms_topic t
-- END b10 PLAY KIND
       ) pk ON pk.play_id = t.id
  JOIN cms_topic_node n ON n.topic_id = t.id AND n.status = 1
  JOIN cms_member_template m ON m.id = n.template_id
 WHERE t.status = 1 AND t.user_status = 1 AND t.del_flag = 0 AND t.is_template = 0 AND t.is_draft = 0
   AND NOT (JSON_EXTRACT(t.published_route_graph_json, '$.runtimeSnapshotVersion') <=> 1)
   AND m.validation_method = 7
-- END b10 SENSOR STOPS OF PUBLIC PLAYS
) s;

-- b10 list: one line per stop, at most 200 per kind; a 201st line per kind says MORE_NOT_LISTED=<how many more>.
--    completes = NEVER (nobody can complete it), TEAM_TASK or IN_STORE_TICKET (completed another way; listed apart).
SELECT /*+ MAX_EXECUTION_TIME(60000) */ l.completes, IF(l.line_no > 200, NULL, l.play_id) AS play_id,
       IF(l.line_no > 200, NULL, l.stop_id) AS stop_id, IF(l.line_no > 200, NULL, l.sensor_type) AS sensor_type,
       IF(l.line_no > 200, CONCAT('MORE_NOT_LISTED=', l.lines_total - 200), l.source) AS source
FROM (
SELECT c.completes, c.play_id, c.stop_id, c.sensor_type, c.source,
       ROW_NUMBER() OVER (PARTITION BY c.completes ORDER BY c.play_id, c.stop_id) AS line_no,
       COUNT(*) OVER (PARTITION BY c.completes) AS lines_total
FROM (
SELECT CASE WHEN s.route_kind = 'IN_STORE' THEN 'IN_STORE_TICKET' WHEN s.team_task = 1 THEN 'TEAM_TASK' ELSE 'NEVER' END AS completes,
       s.play_id, s.stop_id,
       CASE WHEN s.sensor_type IN ('still', 'steps', 'audio_clip') THEN s.sensor_type
            WHEN s.sensor_type IS NULL OR s.sensor_type = '' THEN 'NONE' ELSE 'OTHER' END AS sensor_type, s.source
FROM (
-- BEGIN b10 SENSOR STOPS OF PUBLIC PLAYS (the same block is in the summary above)
SELECT p.play_id, pk.route_kind, CAST(k.node_key AS UNSIGNED) AS stop_id, 'SNAPSHOT' AS source,
       JSON_UNQUOTE(JSON_EXTRACT(p.graph, CONCAT('$.nodeAnswers."', k.node_key, '".sensorType'))) AS sensor_type,
       IF((JSON_UNQUOTE(JSON_EXTRACT(JSON_EXTRACT(p.graph, '$.themeConfig.gameplayRuntime'), '$.runtimeScope')) <=> 'TEAM'
            AND (JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(p.graph, '$.themeConfig.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), CAST(k.node_key AS JSON))
                 OR JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(p.graph, '$.themeConfig.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), JSON_QUOTE(k.node_key)))), 1, 0) AS team_task
  FROM (SELECT t.id AS play_id, t.published_route_graph_json AS graph
          FROM cms_topic t
         WHERE t.status = 1 AND t.user_status = 1 AND t.del_flag = 0 AND t.is_template = 0 AND t.is_draft = 0
           AND JSON_EXTRACT(t.published_route_graph_json, '$.runtimeSnapshotVersion') = 1) p
  JOIN (
-- BEGIN b10 PLAY KIND (the same block is used four times in b10)
SELECT t.id AS play_id,
       IF(COALESCE(t.product_type, (SELECT o.mode FROM oms_ticket o WHERE o.owner_type = 1 AND o.owner_id = t.id
                                        AND o.mode IS NOT NULL ORDER BY o.id LIMIT 1), 1) = 2
          AND NOT (t.product_type <=> 2 AND t.complete_rule_json IS NULL
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id
                                     AND (NOT (c.recruit_enabled <=> 0) OR c.terms_mode <=> 'PERK'
                                          OR EXISTS (SELECT 1 FROM merchant_chapter_offer f WHERE f.chapter_id = c.id)))
                   AND EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1))
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.merchant_member_id > 0)
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1
                                     AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.chapter_id = c.id
                                                       AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.template_id > 0))),
          'IN_STORE', 'ROUTE') AS route_kind
  FROM cms_topic t
-- END b10 PLAY KIND
       ) pk ON pk.play_id = p.play_id
  JOIN JSON_TABLE(JSON_KEYS(p.graph, '$.nodeAnswers'), '$[*]' COLUMNS (node_key VARCHAR(32) PATH '$')) k
 WHERE k.node_key REGEXP '^[0-9]+$'
   AND CASE WHEN JSON_CONTAINS_PATH(p.graph, 'one', CONCAT('$.nodeAnswers."', k.node_key, '".templatePresentation.validationMethod'))
                    THEN JSON_EXTRACT(p.graph, CONCAT('$.nodeAnswers."', k.node_key, '".templatePresentation.validationMethod'))
                    ELSE JSON_EXTRACT(p.graph, CONCAT('$.nodeAnswers."', k.node_key, '".validationMethod')) END = 7
UNION ALL
SELECT t.id, pk.route_kind, n.id, 'LIVE_TEMPLATE', m.sensor_type,
       IF((JSON_UNQUOTE(JSON_EXTRACT(JSON_EXTRACT(CASE WHEN JSON_VALID(t.published_theme_runtime_config_json) THEN t.published_theme_runtime_config_json END, '$.gameplayRuntime'), '$.runtimeScope')) <=> 'TEAM'
            AND (JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(CASE WHEN JSON_VALID(t.published_theme_runtime_config_json) THEN t.published_theme_runtime_config_json END, '$.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), CAST(n.id AS JSON))
                 OR JSON_CONTAINS(COALESCE(JSON_EXTRACT(JSON_EXTRACT(CASE WHEN JSON_VALID(t.published_theme_runtime_config_json) THEN t.published_theme_runtime_config_json END, '$.gameplayRuntime'), '$.quests[*].nodeId'), JSON_ARRAY()), JSON_QUOTE(CAST(n.id AS CHAR))))), 1, 0)
  FROM cms_topic t
  JOIN (
-- BEGIN b10 PLAY KIND (the same block is used four times in b10)
SELECT t.id AS play_id,
       IF(COALESCE(t.product_type, (SELECT o.mode FROM oms_ticket o WHERE o.owner_type = 1 AND o.owner_id = t.id
                                        AND o.mode IS NOT NULL ORDER BY o.id LIMIT 1), 1) = 2
          AND NOT (t.product_type <=> 2 AND t.complete_rule_json IS NULL
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id
                                     AND (NOT (c.recruit_enabled <=> 0) OR c.terms_mode <=> 'PERK'
                                          OR EXISTS (SELECT 1 FROM merchant_chapter_offer f WHERE f.chapter_id = c.id)))
                   AND EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1))
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.merchant_member_id > 0)
                   AND EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1)
                   AND NOT EXISTS (SELECT 1 FROM cms_topic_chapter c WHERE c.topic_id = t.id AND c.required = 1
                                     AND NOT EXISTS (SELECT 1 FROM cms_topic_node n WHERE n.topic_id = t.id AND n.chapter_id = c.id
                                                       AND n.status = 1 AND (n.merchant_member_id IS NULL OR n.node_audit_status = 1) AND n.template_id > 0))),
          'IN_STORE', 'ROUTE') AS route_kind
  FROM cms_topic t
-- END b10 PLAY KIND
       ) pk ON pk.play_id = t.id
  JOIN cms_topic_node n ON n.topic_id = t.id AND n.status = 1
  JOIN cms_member_template m ON m.id = n.template_id
 WHERE t.status = 1 AND t.user_status = 1 AND t.del_flag = 0 AND t.is_template = 0 AND t.is_draft = 0
   AND NOT (JSON_EXTRACT(t.published_route_graph_json, '$.runtimeSnapshotVersion') <=> 1)
   AND m.validation_method = 7
-- END b10 SENSOR STOPS OF PUBLIC PLAYS
) s) c) l
WHERE l.line_no <= 201
ORDER BY FIELD(l.completes, 'NEVER', 'TEAM_TASK', 'IN_STORE_TICKET'), l.line_no;

-- b11 two message tables of chengyinhub-admin/sql/migration_20261219_im_dm_gate_group_extras.sql (in this package since the
--    12-26 refresh; its line in part [a] says CONFLICT in the same case). It creates im_message_revision and im_message_pin with CREATE TABLE IF NOT
--    EXISTS: a table of the same name with another structure is skipped without an error, and editing, recalling and pinning
--    messages fail later. Read from information_schema only, so a missing table gives ABSENT and no error.
--      ABSENT           no such table: the script creates it.
--      NEW_STRUCTURE    every column of the script is there and there is no other NOT NULL column without a default.
--      OTHER_STRUCTURE  a column of the script is missing, or another NOT NULL column without a default would refuse every new
--                       row (the older im_message_pin has sort_no): do NOT run that script; ask the backend lead.
--    table_rows_estimate is the information_schema estimate, not an exact count.
SELECT /*+ MAX_EXECUTION_TIME(10000) */ x.im_table,
       CASE WHEN x.present = 0 THEN 'ABSENT'
            WHEN x.missing_columns IS NULL AND x.extra_required_columns IS NULL THEN 'NEW_STRUCTURE'
            ELSE 'OTHER_STRUCTURE' END AS structure_state,
       IF(x.present = 0, NULL, x.missing_columns) AS missing_columns, x.extra_required_columns,
       IF(x.present = 0, NULL, x.table_rows_estimate) AS table_rows_estimate
FROM (SELECT e.im_table,
             (SELECT COUNT(*) FROM information_schema.tables t WHERE t.table_schema = DATABASE() AND t.table_name = e.im_table) AS present,
             (SELECT MAX(t.table_rows) FROM information_schema.tables t WHERE t.table_schema = DATABASE() AND t.table_name = e.im_table) AS table_rows_estimate,
             GROUP_CONCAT(IF(c.column_name IS NULL, e.column_name, NULL) ORDER BY e.pos) AS missing_columns,
             (SELECT GROUP_CONCAT(o.column_name ORDER BY o.ordinal_position) FROM information_schema.columns o
               WHERE o.table_schema = DATABASE() AND o.table_name = e.im_table AND FIND_IN_SET(o.column_name, e.script_columns) = 0
                 AND o.is_nullable = 'NO' AND o.column_default IS NULL AND o.extra NOT LIKE '%auto_increment%'
                 AND o.generation_expression = '') AS extra_required_columns
        FROM (SELECT 'im_message_revision' AS im_table, 1 AS pos, 'id' AS column_name,
                     'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time' AS script_columns
              UNION ALL SELECT 'im_message_revision', 2, 'message_id', 'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time'
              UNION ALL SELECT 'im_message_revision', 3, 'conversation_id', 'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time'
              UNION ALL SELECT 'im_message_revision', 4, 'actor_member_id', 'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time'
              UNION ALL SELECT 'im_message_revision', 5, 'action', 'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time'
              UNION ALL SELECT 'im_message_revision', 6, 'actor_role', 'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time'
              UNION ALL SELECT 'im_message_revision', 7, 'previous_content', 'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time'
              UNION ALL SELECT 'im_message_revision', 8, 'previous_extra_json', 'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time'
              UNION ALL SELECT 'im_message_revision', 9, 'new_content', 'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time'
              UNION ALL SELECT 'im_message_revision', 10, 'create_time', 'id,message_id,conversation_id,actor_member_id,action,actor_role,previous_content,previous_extra_json,new_content,create_time'
              UNION ALL SELECT 'im_message_pin', 1, 'id', 'id,conversation_id,message_id,pinned_by,create_time'
              UNION ALL SELECT 'im_message_pin', 2, 'conversation_id', 'id,conversation_id,message_id,pinned_by,create_time'
              UNION ALL SELECT 'im_message_pin', 3, 'message_id', 'id,conversation_id,message_id,pinned_by,create_time'
              UNION ALL SELECT 'im_message_pin', 4, 'pinned_by', 'id,conversation_id,message_id,pinned_by,create_time'
              UNION ALL SELECT 'im_message_pin', 5, 'create_time', 'id,conversation_id,message_id,pinned_by,create_time') e
        LEFT JOIN information_schema.columns c
          ON c.table_schema = DATABASE() AND c.table_name = e.im_table AND c.column_name = e.column_name
       GROUP BY e.im_table, e.script_columns) x
ORDER BY x.im_table;

-- b12 event types (活动类型). The event form in the App and in the mini-program needs at least one entry of
--    /api/category/list with type=2 and parentid=0. The list shows top-level rows with status 1. No script in the repository
--    adds a type 2 row, so they exist only where an administrator added them.
--      NONE_CANNOT_PUBLISH  the list is empty: nobody can publish an event from the App or the mini-program.
--      OK                   at least one event type is listed.
SELECT /*+ MAX_EXECUTION_TIME(10000) */ 'b12_event_types' AS event_type_check,
       COUNT(IF(c.parent_id = 0 AND c.status = 1, 1, NULL)) AS event_types_listed,
       COUNT(*) AS event_type_rows,
       IF(COUNT(IF(c.parent_id = 0 AND c.status = 1, 1, NULL)) = 0, 'NONE_CANNOT_PUBLISH', 'OK') AS event_type_state
FROM sys_category c
WHERE c.type = 2;

-- b13 media ownership count (#994 + #1000 + #1007 go live together). Rows that hold a registered App picture
--     (media-asset:<id> in app_media_asset, owner_type APP) whose registered owner is another account than the row's owner:
--     #1000: plays (with their chapters and stops) and templates;
--     #1007: clubs (logo, cover, case_images; owner club.member_id), club badges (growth_badge.icon_url with a club_id; owner
--     club.member_id), club posts (images; author), member profiles (avatar, case_pics; the member), comments (img_arr; author)
--     and shops (logo, cover_image, wechat_qrcode; mms_merchant.member_id).
--     Counts only. It is an upper bound: colleagues the new check accepts (club admins and role holders, shop staff, library
--     albums, source templates) and pictures already stored in the same row (accepted when the row is saved again) are not
--     taken out. ums_member.hero_bg is not read: that column is new in this release, so the check before the release could not
--     run with it. Up to 20 references per field are read.
SELECT /*+ MAX_EXECUTION_TIME(120000) */ 'b13_media_ownership' AS media_ownership_check,
       COUNT(DISTINCT IF(r.kind = 'PLAY', r.row_id, NULL)) AS plays_with_other_owner_picture,
       COUNT(DISTINCT IF(r.kind = 'MEMBER_TEMPLATE', r.row_id, NULL)) AS member_templates_with_other_owner_picture,
       COUNT(DISTINCT IF(r.kind = 'LIBRARY_TEMPLATE', r.row_id, NULL)) AS library_templates_with_other_owner_picture,
       COUNT(DISTINCT IF(r.kind = 'CLUB', r.row_id, NULL)) AS clubs_with_other_owner_picture,
       COUNT(DISTINCT IF(r.kind = 'CLUB_BADGE', r.row_id, NULL)) AS club_badges_with_other_owner_picture,
       COUNT(DISTINCT IF(r.kind = 'CLUB_POST', r.row_id, NULL)) AS club_posts_with_other_owner_picture,
       COUNT(DISTINCT IF(r.kind = 'MEMBER_PROFILE', r.row_id, NULL)) AS member_profiles_with_other_owner_picture,
       COUNT(DISTINCT IF(r.kind = 'COMMENT', r.row_id, NULL)) AS comments_with_other_owner_picture,
       COUNT(DISTINCT IF(r.kind = 'SHOP', r.row_id, NULL)) AS shops_with_other_owner_picture,
       COUNT(DISTINCT r.kind, r.row_id, a.id) AS references_counted
FROM (
  SELECT s.kind, s.row_id, s.owner_id, REGEXP_SUBSTR(s.txt, 'media-asset:[0-9]+', 1, n.n) AS ref
  FROM (
    SELECT 'PLAY' AS kind, t.id AS row_id, t.member_id AS owner_id,
           CONCAT_WS(' ', t.img_url, t.img_arr, t.finish_medal_img, t.game_module_config_json, t.theme_runtime_config_json,
                     t.journey_story_json) AS txt
    FROM cms_topic t WHERE t.del_flag = 0
    UNION ALL
    SELECT 'PLAY', t.id, t.member_id, CONCAT_WS(' ', c.img_arr, c.blocks, c.audio_url, c.video_url, c.video_poster_url)
    FROM cms_topic_chapter c JOIN cms_topic t ON t.id = c.topic_id WHERE t.del_flag = 0
    UNION ALL
    SELECT 'PLAY', t.id, t.member_id, nd.img_url
    FROM cms_topic_node nd JOIN cms_topic t ON t.id = nd.topic_id WHERE t.del_flag = 0
    UNION ALL
    SELECT 'MEMBER_TEMPLATE', m.id, m.member_id,
           CONCAT_WS(' ', m.img_url, m.medal_img, m.story_img, m.audio_url, m.question_img, m.question_audio,
                     m.question_option_media_json, m.advanced_config_json, m.story_json)
    FROM cms_member_template m
    UNION ALL
    SELECT 'LIBRARY_TEMPLATE', l.id, l.member_id,
           CONCAT_WS(' ', l.img_url, l.story_img, l.audio_url, l.question_img, l.question_audio,
                     l.question_option_media_json, l.advanced_config_json, l.story_json)
    FROM cms_template_library l
    UNION ALL
    SELECT 'CLUB', cl.id, cl.member_id, CONCAT_WS(' ', cl.logo, cl.cover, cl.case_images)
    FROM club cl WHERE cl.del_flag = '0'
    UNION ALL
    SELECT 'CLUB_BADGE', gb.id, cl.member_id, gb.icon_url
    FROM growth_badge gb JOIN club cl ON cl.id = gb.club_id WHERE gb.club_id IS NOT NULL
    UNION ALL
    SELECT 'CLUB_POST', cp.id, cp.author_member_id, cp.images
    FROM club_post cp WHERE cp.del_flag = 0
    UNION ALL
    SELECT 'MEMBER_PROFILE', um.id, um.id, CONCAT_WS(' ', um.avatar, um.case_pics)
    FROM ums_member um WHERE um.del_flag = 0
    UNION ALL
    SELECT 'COMMENT', uc.id, uc.member_id, uc.img_arr
    FROM ums_comment uc WHERE uc.del_flag = 0
    UNION ALL
    SELECT 'SHOP', mm.id, mm.member_id, CONCAT_WS(' ', mm.logo, mm.cover_image, mm.wechat_qrcode)
    FROM mms_merchant mm WHERE mm.del_flag = 0
  ) s
  JOIN (SELECT 1 AS n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12 UNION ALL SELECT 13 UNION ALL SELECT 14 UNION ALL SELECT 15 UNION ALL SELECT 16 UNION ALL SELECT 17 UNION ALL SELECT 18 UNION ALL SELECT 19 UNION ALL SELECT 20) n
  WHERE s.txt LIKE '%media-asset:%'
) r
JOIN app_media_asset a ON a.id = CAST(SUBSTRING(r.ref, 13) AS UNSIGNED) AND a.owner_type = 'APP' AND a.member_id <> r.owner_id
WHERE r.ref IS NOT NULL;

-- b14 covers stored under the old package paths. The new App answers show these as an empty picture.
SELECT /*+ MAX_EXECUTION_TIME(30000) */ 'b14_old_cover_paths' AS cover_check,
       (SELECT COUNT(*) FROM cms_topic WHERE del_flag = 0
          AND (img_url LIKE '%/prod-api/profile/covers/topic-templates/%' OR img_url LIKE '%/covers/merchant-games/%')) AS plays,
       (SELECT COUNT(*) FROM cms_member_template
          WHERE img_url LIKE '%/prod-api/profile/covers/topic-templates/%' OR img_url LIKE '%/covers/merchant-games/%') AS member_templates,
       (SELECT COUNT(*) FROM cms_template_library
          WHERE img_url LIKE '%/prod-api/profile/covers/topic-templates/%' OR img_url LIKE '%/covers/merchant-games/%') AS library_templates;

-- b15 manual refund cases in state MANUAL_REFUND_RECORDED whose covered orders also have another approved refund
--     (refund_application status 1 that is not the case's own 'manual-case:<id>:' refund). Staff finish these first.
SELECT /*+ MAX_EXECUTION_TIME(30000) */ 'b15_manual_refund_recorded' AS refund_check,
       COUNT(*) AS recorded_cases, IFNULL(SUM(x.other_refund), 0) AS recorded_with_other_approved_refund
FROM (SELECT c.id,
             EXISTS (SELECT 1 FROM refund_application ra
                     WHERE ra.source_type = 'registration' AND ra.del_flag = 0 AND ra.status = 1
                       AND (ra.idempotency_key IS NULL OR ra.idempotency_key NOT LIKE CONCAT('manual-case:', c.id, ':%'))
                       AND (JSON_CONTAINS(c.verified_registration_ids_json, CAST(ra.source_id AS JSON))
                            OR JSON_CONTAINS(c.unverified_registration_ids_json, CAST(ra.source_id AS JSON)))) AS other_refund
      FROM activity_cancel_manual_refund_case c WHERE c.status = 'MANUAL_REFUND_RECORDED') x;

-- b16 club announcements that are due but not sent (the outbox clubEventOpsTask works through). Its first run sends every
--     one of them, however old. Counts and dates only.
SELECT /*+ MAX_EXECUTION_TIME(30000) */ 'b16_club_notices_due' AS notice_check,
       COUNT(*) AS due_not_sent, COUNT(DISTINCT d.campaign_id) AS campaigns, MIN(o.next_attempt_at) AS oldest_due,
       IFNULL(SUM(o.next_attempt_at < NOW() - INTERVAL 7 DAY), 0) AS due_more_than_7_days_ago
FROM club_event_notification_outbox o JOIN club_event_notification_delivery d ON d.id = o.delivery_id
WHERE o.status = 'PENDING' AND o.next_attempt_at <= NOW() AND d.status IN ('PENDING', 'FAILED') AND d.attempt_count < 5;

-- b17 the three jobs paused by migration_merchant_z_quartz_jobs_pause_repair_20260826.sql (status '1' = paused, '0' = on).
--     Switching each on is its own owner decision; this file only reads them.
SELECT /*+ MAX_EXECUTION_TIME(10000) */ n.target AS paused_job, COUNT(j.job_id) AS job_rows,
       GROUP_CONCAT(j.status ORDER BY j.job_id) AS status_0_on_1_paused, MAX(j.cron_expression) AS cron,
       (SELECT MAX(l.create_time) FROM sys_job_log l WHERE l.invoke_target = n.target) AS last_logged_run
FROM (SELECT 'clubEventOpsTask.run()' AS target UNION ALL SELECT 'clubPostMediaReviewTask.run()'
      UNION ALL SELECT 'merchantCrmDeliveryRecoveryTask.run()') n
LEFT JOIN sys_job j ON j.invoke_target = n.target
GROUP BY n.target ORDER BY n.target;

-- b18 privacy consents by version (counts only). Before v2.2 is published this shows only the current version;
--     after it, App consents show v2.2 and mini-program consents keep v2.1.
SELECT /*+ MAX_EXECUTION_TIME(30000) */ 'b18_privacy_consents' AS consent_check, doc_version, event_type, COUNT(*) AS consent_rows,
       MAX(occurred_at) AS last_seen
FROM consent_record WHERE doc_type = 'privacy_policy'
GROUP BY doc_version, event_type ORDER BY doc_version, event_type;

-- [c] size of the tables the scripts ALTER or index (table_rows is an estimate)
SELECT /*+ MAX_EXECUTION_TIME(10000) */ table_name, table_rows, ROUND(data_length / 1024 / 1024, 1) AS data_mb,
       ROUND(index_length / 1024 / 1024, 1) AS index_mb
FROM information_schema.tables
WHERE table_schema = DATABASE()
  AND table_name IN ('ums_member', 'cms_promo_code', 'platform_pass_order', 'club_lead_checkin', 'club_lead_state', 'club_role_assignment',
                     'cms_activity', 'club', 'club_member', 'club_post', 'growth_badge', 'cms_topic', 'cms_topic_chapter', 'cms_topic_node',
                     'cms_member_template', 'preset_route', 'preset_route_node', 'preset_theme_style', 'ums_comment', 'ums_comment_like',
                     'cms_registration_scan', 'cms_registration_merchant', 'cms_collaborators', 'cms_registration', 'sms_coupon_history',
                     'cms_activity_like', 'oms_order', 'marketing_product', 'marketing_product_item', 'theme_state_key')
ORDER BY table_name;

ROLLBACK;
