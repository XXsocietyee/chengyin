-- ============================================================================
-- 2026-12-07 已有主题数据修复（草稿，未执行）。生成：node scripts/themes/build-theme-fixes-20261207.js
-- 依据：docs/handoff/official-20-topics-snapshot.json（12-04 生产导出）+ 原型差异报告 gap_themes.md §1。
--
-- A. 章节块 when 写成数组的，改成对象形 {"op":"HAS_TAG","value":…}：服务端 ChapterBlockReadSupport.projectForPlayer
--    只认对象形，数组形 = 所有人都看得到（一猫三主 e3-gentle-echo；乐队重聚 5 句带标签台词）。
-- B. 五套原型主题的最后一个分支：每个选项挂 ADD_TAG 结局标签；一猫三主 opt_3（不办聚会、三句祝福）再挂 tag.gentle，
--    对应 e3-gentle-echo「你刚才在步高里牌楼下选了最轻的那种收尾」。
-- C. 五套主题的 journey_story_json.ending：结局 1/2 按标签，结局 3 兜底；只在生产还没配结局时写入。
-- D. 五套主题的 look_json（原型选择）：只在生产为空时写入。
--
-- ⚠️ 未能确认的生产现状（只读核对后再执行）：look_json 现值、journey_story_json 是否已有 ending、路线图是否已有 ADD_TAG 边、
--    模板是否在 12-04 之后又改过。每条语句都带守卫：现状与快照不符就什么都不改（0 rows affected）。
--
-- 执行前只读核对：
--   SELECT id, look_json, JSON_EXTRACT(journey_story_json, '$.ending') IS NOT NULL AS has_ending FROM cms_topic
--    WHERE id IN (9914601,9913301,9913601,9914001,9914301);
-- 执行后回读：
--   SELECT id, JSON_EXTRACT(blocks, '$[1].when') FROM cms_topic_chapter WHERE id=9914616;          -- 期望对象 {"op": "HAS_TAG", …}
--   SELECT id, JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[*].effects') FROM cms_member_template
--    WHERE id IN (9914648,9913351,9913648,9914051,9914348);                                            -- 期望每个选项一组 ADD_TAG
--   SELECT id, JSON_LENGTH(journey_story_json, '$.ending.endings') FROM cms_topic WHERE id IN (9914601,9913301,9913601,9914001,9914301); -- 期望 3
-- 纯 DML，幂等。
-- ============================================================================

START TRANSACTION;

-- ---------- A. 数组形 when → 对象形 ----------
-- 一猫三主（9914601）章 9914616 块 e3-gentle-echo
UPDATE cms_topic_chapter
   SET blocks = JSON_SET(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'e3-gentle-echo', NULL, '$[*].key')), '.key', '.when'), CAST('{"op":"HAS_TAG","value":"tag.gentle"}' AS JSON)), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914616 AND topic_id=9914601 AND JSON_VALID(blocks) AND JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'e3-gentle-echo', NULL, '$[*].key')) IS NOT NULL
   AND JSON_TYPE(JSON_EXTRACT(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'e3-gentle-echo', NULL, '$[*].key')), '.key', '.when'))) = 'ARRAY';
-- 乐队重聚（9914701）章 9914714 块 c4l13
UPDATE cms_topic_chapter
   SET blocks = JSON_SET(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'c4l13', NULL, '$[*].key')), '.key', '.when'), CAST('{"op":"HAS_TAG","value":"tag.future"}' AS JSON)), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914714 AND topic_id=9914701 AND JSON_VALID(blocks) AND JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'c4l13', NULL, '$[*].key')) IS NOT NULL
   AND JSON_TYPE(JSON_EXTRACT(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'c4l13', NULL, '$[*].key')), '.key', '.when'))) = 'ARRAY';
-- 乐队重聚（9914701）章 9914714 块 c4l14
UPDATE cms_topic_chapter
   SET blocks = JSON_SET(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'c4l14', NULL, '$[*].key')), '.key', '.when'), CAST('{"op":"HAS_TAG","value":"tag.close"}' AS JSON)), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914714 AND topic_id=9914701 AND JSON_VALID(blocks) AND JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'c4l14', NULL, '$[*].key')) IS NOT NULL
   AND JSON_TYPE(JSON_EXTRACT(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'c4l14', NULL, '$[*].key')), '.key', '.when'))) = 'ARRAY';
-- 乐队重聚（9914701）章 9914714 块 c4l15
UPDATE cms_topic_chapter
   SET blocks = JSON_SET(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'c4l15', NULL, '$[*].key')), '.key', '.when'), CAST('{"op":"HAS_TAG","value":"tag.talk"}' AS JSON)), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914714 AND topic_id=9914701 AND JSON_VALID(blocks) AND JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'c4l15', NULL, '$[*].key')) IS NOT NULL
   AND JSON_TYPE(JSON_EXTRACT(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'c4l15', NULL, '$[*].key')), '.key', '.when'))) = 'ARRAY';
-- 乐队重聚（9914701）章 9914716 块 e2l01
UPDATE cms_topic_chapter
   SET blocks = JSON_SET(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'e2l01', NULL, '$[*].key')), '.key', '.when'), CAST('{"op":"HAS_TAG","value":"tag.talk"}' AS JSON)), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914716 AND topic_id=9914701 AND JSON_VALID(blocks) AND JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'e2l01', NULL, '$[*].key')) IS NOT NULL
   AND JSON_TYPE(JSON_EXTRACT(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'e2l01', NULL, '$[*].key')), '.key', '.when'))) = 'ARRAY';
-- 乐队重聚（9914701）章 9914716 块 e2l02
UPDATE cms_topic_chapter
   SET blocks = JSON_SET(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'e2l02', NULL, '$[*].key')), '.key', '.when'), CAST('{"op":"HAS_TAG","value":"tag.talk"}' AS JSON)), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914716 AND topic_id=9914701 AND JSON_VALID(blocks) AND JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'e2l02', NULL, '$[*].key')) IS NOT NULL
   AND JSON_TYPE(JSON_EXTRACT(blocks, REPLACE(JSON_UNQUOTE(JSON_SEARCH(blocks, 'one', 'e2l02', NULL, '$[*].key')), '.key', '.when'))) = 'ARRAY';

-- ---------- B. 最后一个分支的选项挂 ADD_TAG ----------
-- 迟到情书 模板 9913351 opt_1 → 结局 · 卷 012 永存（tag.ending_archive_012）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[0].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_archive_012'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913351 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].id')) = 'opt_1'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].nextStepId')) = 'end_archive_012'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].effects') IS NULL;
-- 迟到情书 模板 9913351 opt_2 → 结局 · 明天五点星底下（tag.ending_five_oclock_star）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[1].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_five_oclock_star'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913351 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].id')) = 'opt_2'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].nextStepId')) = 'end_five_star'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].effects') IS NULL;
-- 迟到情书 模板 9913351 opt_3 → 结局 · 迟到的津门邮戳（tag.ending_post_to_haihe）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[2].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_post_to_haihe'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913351 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].id')) = 'opt_3'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].nextStepId')) = 'end_haihe_post'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].effects') IS NULL;
-- 七封信 模板 9913648 opt_1 → 结局 · 交回钟楼里的展柜（tag.ending_museum_archive）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[0].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_museum_archive'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913648 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].id')) = 'opt_1'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].nextStepId')) = 'end_museum'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].effects') IS NULL;
-- 七封信 模板 9913648 opt_2 → 结局 · 借江风寄往南方（tag.ending_south_river）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[1].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_south_river'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913648 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].id')) = 'opt_2'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].nextStepId')) = 'end_south'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].effects') IS NULL;
-- 七封信 模板 9913648 opt_3 → 结局 · 留一格空白给路人（tag.ending_open_postmark）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[2].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_open_postmark'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913648 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].id')) = 'opt_3'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].nextStepId')) = 'end_open'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].effects') IS NULL;
-- 爷爷的画 模板 9914051 opt_1 → 结局 · 留白为她（tag.ending_leave_blank）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[0].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_leave_blank'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914051 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].id')) = 'opt_1'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].nextStepId')) = 'end_blank'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].effects') IS NULL;
-- 爷爷的画 模板 9914051 opt_2 → 结局 · 三代同款（tag.ending_family_seal）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[1].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_family_seal'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914051 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].id')) = 'opt_2'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].nextStepId')) = 'end_family'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].effects') IS NULL;
-- 爷爷的画 模板 9914051 opt_3 → 结局 · 百一纸鸦（tag.ending_paper_crow）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[2].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_paper_crow'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914051 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].id')) = 'opt_3'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].nextStepId')) = 'end_crow'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].effects') IS NULL;
-- 旧物罢工 模板 9914348 opt_1 → 结局 · 先歇一周（tag.ending_rest_week）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[0].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_rest_week'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914348 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].id')) = 'opt_1'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].nextStepId')) = 'end_rest'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].effects') IS NULL;
-- 旧物罢工 模板 9914348 opt_2 → 结局 · 声音留下，班不留（tag.ending_voice_kept）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[1].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_voice_kept'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914348 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].id')) = 'opt_2'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].nextStepId')) = 'end_voice'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].effects') IS NULL;
-- 旧物罢工 模板 9914348 opt_3 → 结局 · 轻装开机（tag.ending_light_reboot）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[2].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_light_reboot'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914348 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].id')) = 'opt_3'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].nextStepId')) = 'end_reboot'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].effects') IS NULL;
-- 一猫三主 模板 9914648 opt_1 → 结局 · 今天不用猫主持（tag.ending_sh05_e1_gentle_gather）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[0].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_sh05_e1_gentle_gather'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914648 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].id')) = 'opt_1'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].nextStepId')) = 'end_e1'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[0].effects') IS NULL;
-- 一猫三主 模板 9914648 opt_2 → 结局 · 她自己定了时间（tag.ending_sh05_e2_direct_gather）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[1].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_sh05_e2_direct_gather'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914648 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].id')) = 'opt_2'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].nextStepId')) = 'end_e2'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[1].effects') IS NULL;
-- 一猫三主 模板 9914648 opt_3 → 结局 · 三条不用回的消息（tag.ending_sh05_e3_quiet_notes, tag.gentle）
UPDATE cms_member_template
   SET advanced_config_json = JSON_SET(advanced_config_json, '$.branch.steps[0].options[2].effects', JSON_ARRAY(JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.ending_sh05_e3_quiet_notes'), JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.gentle'))), update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914648 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].id')) = 'opt_3'
   AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].nextStepId')) = 'end_e3'
   AND JSON_EXTRACT(advanced_config_json, '$.branch.steps[0].options[2].effects') IS NULL;

-- ---------- C. 结局配置（只在还没有 ending 时写） ----------
-- 迟到情书（9913301）：结局 · 卷 012 永存 / 结局 · 明天五点星底下 / 结局 · 迟到的津门邮戳（兜底）
UPDATE cms_topic
   SET journey_story_json = JSON_SET(COALESCE(journey_story_json, JSON_OBJECT('schemaVersion', 1)), '$.ending', CAST('{"endings":[{"code":"ARCHIVE_012","title":"结局 · 卷 012 永存","summary":"划去“无法投递”的旧印章，原件安心归入档案馆卷 012，借阅栏只留阿芷一名。","chapterId":9913315,"when":[{"op":"HAS_TAG","value":"tag.ending_archive_012"}]},{"code":"FIVE_OCLOCK_STAR","title":"结局 · 明天五点星底下","summary":"阿芷折好信纸复印件，约好明天傍晚五点重返麦加利门口，在老地方见一面。","chapterId":9913316,"when":[{"op":"HAS_TAG","value":"tag.ending_five_oclock_star"}]},{"code":"POST_TO_HAIHE","title":"结局 · 迟到的津门邮戳","summary":"信封贴上一枚今日解放北路的纪念邮戳，替从未寄出的回信走完最后一程。","chapterId":9913317,"fallback":true}]}' AS JSON)),
       update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913301 AND (journey_story_json IS NULL OR JSON_EXTRACT(journey_story_json, '$.ending') IS NULL);
-- 七封信（9913601）：结局 · 交回钟楼里的展柜 / 结局 · 借江风寄往南方 / 结局 · 留一格空白给路人（兜底）
UPDATE cms_topic
   SET journey_story_json = JSON_SET(COALESCE(journey_story_json, JSON_OBJECT('schemaVersion', 1)), '$.ending', CAST('{"endings":[{"code":"MUSEUM_ARCHIVE","title":"结局 · 交回钟楼里的展柜","summary":"七张明信片安放进邮政大楼展柜，让每一个走过苏州河的人都能读见那一夜的温柔。","chapterId":9913614,"when":[{"op":"HAS_TAG","value":"tag.ending_museum_archive"}]},{"code":"SOUTH_RIVER","title":"结局 · 借江风寄往南方","summary":"六张归档，第七张抄成新明信片盖上今日邮戳寄往南方，替周时安补上未竟的投递。","chapterId":9913615,"when":[{"op":"HAS_TAG","value":"tag.ending_south_river"}]},{"code":"OPEN_POSTMARK","title":"结局 · 留一格空白给路人","summary":"七张真迹入馆，河畔留下一叠空白回信卡，让后来走过苏州河的人接着写下平安。","chapterId":9913616,"fallback":true}]}' AS JSON)),
       update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913601 AND (journey_story_json IS NULL OR JSON_EXTRACT(journey_story_json, '$.ending') IS NULL);
-- 爷爷的画（9914001）：结局 · 留白为她 / 结局 · 三代同款 / 结局 · 百一纸鸦（兜底）
UPDATE cms_topic
   SET journey_story_json = JSON_SET(COALESCE(journey_story_json, JSON_OBJECT('schemaVersion', 1)), '$.ending', CAST('{"endings":[{"code":"LEAVE_BLANK","title":"结局 · 留白为她","summary":"画名落定，右下角永远留白给当年回头看城的她。","chapterId":9914014,"when":[{"op":"HAS_TAG","value":"tag.ending_leave_blank"}]},{"code":"FAMILY_SEAL","title":"结局 · 三代同款","summary":"旧照夹进画背，三代人并排落款，把这趟吴山一起走完。","chapterId":9914015,"when":[{"op":"HAS_TAG","value":"tag.ending_family_seal"}]},{"code":"PAPER_CROW","title":"结局 · 百一纸鸦","summary":"在留白边角轻勾一只反翅膀小纸鸦，补齐两代人的第一百零一次回礼。","chapterId":9914016,"fallback":true}]}' AS JSON)),
       update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914001 AND (journey_story_json IS NULL OR JSON_EXTRACT(journey_story_json, '$.ending') IS NULL);
-- 旧物罢工（9914301）：结局 · 先歇一周 / 结局 · 声音留下，班不留 / 结局 · 轻装开机（兜底）
UPDATE cms_topic
   SET journey_story_json = JSON_SET(COALESCE(journey_story_json, JSON_OBJECT('schemaVersion', 1)), '$.ending', CAST('{"endings":[{"code":"REST_WEEK","title":"结局 · 先歇一周","summary":"维修室门口挂上“全员公休一周”的小木牌，老物件和人一起喘口气。","chapterId":9914314,"when":[{"op":"HAS_TAG","value":"tag.ending_rest_week"}]},{"code":"VOICE_KEPT","title":"结局 · 声音留下，班不留","summary":"退役音响和老台灯卸下全天值班，只在大家想听歌、看书时亮一盏温柔的灯。","chapterId":9914315,"when":[{"op":"HAS_TAG","value":"tag.ending_voice_kept"}]},{"code":"LIGHT_REBOOT","title":"结局 · 轻装开机","summary":"纪念页上只写了两个字“不急”，从明早起，整条武夷路按舒服的节奏慢慢运转。","chapterId":9914316,"fallback":true}]}' AS JSON)),
       update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914301 AND (journey_story_json IS NULL OR JSON_EXTRACT(journey_story_json, '$.ending') IS NULL);
-- 一猫三主（9914601）：结局 · 今天不用猫主持 / 结局 · 她自己定了时间 / 结局 · 三条不用回的消息（兜底）
UPDATE cms_topic
   SET journey_story_json = JSON_SET(COALESCE(journey_story_json, JSON_OBJECT('schemaVersion', 1)), '$.ending', CAST('{"endings":[{"code":"SH05_E1_GENTLE_GATHER","title":"结局 · 今天不用猫主持","summary":"你先私下轻声问了一句。四点二十，门楼底下，她自己把大家请来了。","chapterId":9914614,"when":[{"op":"HAS_TAG","value":"tag.ending_sh05_e1_gentle_gather"}]},{"code":"SH05_E2_DIRECT_GATHER","title":"结局 · 她自己定了时间","summary":"你在群里温和地问了一句。她先把话接住，再自己定下了四点二十的茶约。","chapterId":9914615,"when":[{"op":"HAS_TAG","value":"tag.ending_sh05_e2_direct_gather"}]},{"code":"SH05_E3_QUIET_NOTES","title":"结局 · 三条不用回的消息","summary":"没有大张旗鼓的告别局，三个人的祝福分别送到要搬走的人手里，她一条一条慢慢看完。","chapterId":9914616,"fallback":true}]}' AS JSON)),
       update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914601 AND (journey_story_json IS NULL OR JSON_EXTRACT(journey_story_json, '$.ending') IS NULL);

-- ---------- D. 画面风格（只在为空时写） ----------
UPDATE cms_topic SET look_json='{"style":"PAPER","params":{"paper":"KRAFT"},"transition":"AUTO","storyFont":"SONG","palette":"YELLOW"}', update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913301 AND (look_json IS NULL OR look_json = '');   -- 迟到情书
UPDATE cms_topic SET look_json='{"style":"PAPER","params":{"paper":"XUAN"},"transition":"AUTO","storyFont":"HAND","palette":"BLUE"}', update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9913601 AND (look_json IS NULL OR look_json = '');   -- 七封信
UPDATE cms_topic SET look_json='{"style":"SURVIVAL","params":{"climate":"RAIN"},"transition":"AUTO","storyFont":"KAI","palette":"BLUE","times":["NOON","DUSK","NIGHT"]}', update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914001 AND (look_json IS NULL OR look_json = '');   -- 爷爷的画
UPDATE cms_topic SET look_json='{"style":"CYBER","params":{"neon":"YELLOW_CYAN"},"transition":"AUTO","storyFont":"HEI","palette":"DEFAULT"}', update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914301 AND (look_json IS NULL OR look_json = '');   -- 旧物罢工
UPDATE cms_topic SET look_json='{"style":"STARDUST","params":{"tone":"WARM"},"transition":"AUTO","storyFont":"HAND","palette":"DEFAULT"}', update_by='fix_theme_data_20261207', update_time=NOW()
 WHERE id=9914601 AND (look_json IS NULL OR look_json = '');   -- 一猫三主

COMMIT;
