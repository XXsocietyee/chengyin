-- 圣诞颂歌拍照站补「没通过」反馈 + 卡片标题去掉内部编号（2026-12-14）
-- 1) photoCheck 是判定型主玩法，后端要求 outcomeRules 同时有 pass / fail，缺 fail 时到达 / 开局都报「玩法结果 须配置 fail」，玩家卡在第一站。
-- 2) 站点卡显示模板 title「圣诞寻树 · sh-d · 01 静安寺」（内部路线号）→ 改为「圣诞寻树 · <徽章名>」，与拍照卡标题一致；选择站改为「跟哪个幽灵走？」。
-- runner: assert=scalar-true
SELECT COUNT(*) = 55 FROM cms_member_template WHERE id BETWEEN 9920001 AND 9923199 AND create_by = 'seed_xmas_tree_hunt_20261207' AND JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.photoCheck') AND JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.outcomeRules.pass') AND NOT JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.outcomeRules.fail') AND medal_name IS NOT NULL AND medal_name <> '';
-- runner: assert=rowcount-positive
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json, '$.outcomeRules.fail', JSON_OBJECT('reply', '没拍好也没关系，换个角度再拍一张；实在拍不了就跳过，故事照样往下讲。')), title = CONCAT('圣诞寻树 · ', medal_name), update_by = 'xmas_stops_20261214', update_time = NOW() WHERE id BETWEEN 9920001 AND 9923199 AND create_by = 'seed_xmas_tree_hunt_20261207' AND JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.photoCheck') AND NOT JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.outcomeRules.fail');
-- runner: assert=rowcount-positive
UPDATE cms_member_template SET title = '跟哪个幽灵走？', update_by = 'xmas_stops_20261214', update_time = NOW() WHERE id BETWEEN 9920001 AND 9923199 AND create_by = 'seed_xmas_tree_hunt_20261207' AND JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.branch') AND title LIKE '圣诞寻树 · %选择';
-- runner: assert=scalar-true
SELECT COUNT(*) = 55 FROM cms_member_template WHERE id BETWEEN 9920001 AND 9923199 AND create_by = 'seed_xmas_tree_hunt_20261207' AND JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.outcomeRules.fail') AND title = CONCAT('圣诞寻树 · ', medal_name);
-- runner: assert=scalar-true
SELECT COUNT(*) = 16 FROM cms_member_template WHERE id BETWEEN 9920001 AND 9923199 AND create_by = 'seed_xmas_tree_hunt_20261207' AND JSON_CONTAINS_PATH(advanced_config_json, 'one', '$.branch') AND title = '跟哪个幽灵走？';
