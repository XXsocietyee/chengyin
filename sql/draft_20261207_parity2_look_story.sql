-- ============================================================================
-- 2026-12-07 parity2(草稿,未执行):出发前页的故事读数 look_json.story(原型 web/src/world/data.js EXTRA / POV)。
--   year  = 「1930 年」读数;guide = 「先听白袜团长说两句」的角色名;open = 该角色的开场白;povs = 「这条线有 3 个视角：周伯 · 林眠 · 小苏」。
--   后端 ThemeLook.normalize 已接受 story 子对象(本 PR);小程序 theme-look.js 同口径读取。
-- 前置:先执行 draft_20261207_theme_fixes.sql 的 D 段(look_json 有值)。每条只在 look_json 是合法 JSON 且还没有 story 时写入。
-- 执行前只读核对:
--   SELECT id, look_json FROM cms_topic WHERE id IN (9914601, 9913301, 9913601, 9914001, 9914301);
-- 执行后核对:
--   SELECT id, JSON_EXTRACT(look_json, '$.story') FROM cms_topic WHERE id IN (9914601, 9913301, 9913601, 9914001, 9914301);
-- 回滚:UPDATE cms_topic SET look_json = JSON_REMOVE(look_json, '$.story') WHERE update_by = 'parity2_look_story_20261207';
-- ============================================================================
UPDATE cms_topic SET look_json = JSON_SET(look_json, '$.story', JSON_OBJECT('year', 1930, 'guide', '白袜团长', 'open', '喵。你也是来找我的？先说好，下午三点我要去永嘉路墙根晒太阳。', 'povs', JSON_ARRAY('周伯', '林眠', '小苏'))),
       update_by = 'parity2_look_story_20261207', update_time = NOW()
 WHERE id = 9914601 AND JSON_VALID(look_json) AND JSON_EXTRACT(look_json, '$.story') IS NULL;   -- 一猫三主
UPDATE cms_topic SET look_json = JSON_SET(look_json, '$.story', JSON_OBJECT('year', 1925, 'guide', '慢邮差老周', 'open', '这封信在我包里压了很久了。你帮我一起把它送到，好不好？')),
       update_by = 'parity2_look_story_20261207', update_time = NOW()
 WHERE id = 9913301 AND JSON_VALID(look_json) AND JSON_EXTRACT(look_json, '$.story') IS NULL;   -- 迟到情书
UPDATE cms_topic SET look_json = JSON_SET(look_json, '$.story', JSON_OBJECT('year', 1937, 'guide', '海关大钟', 'open', '当——。我在外滩数了快一百年的整点。七张明信片，你找到第几张了？')),
       update_by = 'parity2_look_story_20261207', update_time = NOW()
 WHERE id = 9913601 AND JSON_VALID(look_json) AND JSON_EXTRACT(look_json, '$.story') IS NULL;   -- 七封信
UPDATE cms_topic SET look_json = JSON_SET(look_json, '$.story', JSON_OBJECT('year', 1138, 'guide', '爷爷', 'open', '你拿着我的画来啦？那半幅留白，我一直想等人帮我补上。')),
       update_by = 'parity2_look_story_20261207', update_time = NOW()
 WHERE id = 9914001 AND JSON_VALID(look_json) AND JSON_EXTRACT(look_json, '$.story') IS NULL;   -- 爷爷的画
UPDATE cms_topic SET look_json = JSON_SET(look_json, '$.story', JSON_OBJECT('year', 1984, 'guide', '老电表', 'open', '同志你好。本表已正式罢工，诉求清单贴在窗台上，请你过目。')),
       update_by = 'parity2_look_story_20261207', update_time = NOW()
 WHERE id = 9914301 AND JSON_VALID(look_json) AND JSON_EXTRACT(look_json, '$.story') IS NULL;   -- 旧物罢工
