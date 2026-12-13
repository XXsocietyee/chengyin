-- 圣诞颂歌 16 条路线可开局修复（2026-12-14）
-- 1) published_config_version 0 → 1：开局校验「路线尚未发布」；与在架的 seed_city_routes_20261113 同一写法（config_version 已是 1）。
-- 2) 结果卡配置里的 endings 用了运行时校验不认的 HAS_TAG（「op 选项不支持」，整页加载失败）→ 删掉 endings，保留 card；
--    结局标题 / 简介改由 journey_story_json 的结局给出（那里支持 HAS_TAG，鬼魂选择照常分两个结局）。
-- runner: assert=scalar-true
SELECT COUNT(*) = 16 FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100 AND (id - 9920001) % 100 = 0 AND create_by = 'seed_xmas_tree_hunt_20261207' AND published_config_version = 0 AND config_version = 1 AND JSON_CONTAINS_PATH(theme_runtime_config_json, 'one', '$.endings') AND JSON_CONTAINS_PATH(published_theme_runtime_config_json, 'one', '$.endings');
-- runner: assert=rowcount-positive
UPDATE cms_topic SET published_config_version = 1, theme_runtime_config_json = JSON_REMOVE(theme_runtime_config_json, '$.endings'), published_theme_runtime_config_json = JSON_REMOVE(published_theme_runtime_config_json, '$.endings'), update_by = 'xmas_playable_20261214', update_time = NOW() WHERE id BETWEEN 9920001 AND 9923100 AND (id - 9920001) % 100 = 0 AND create_by = 'seed_xmas_tree_hunt_20261207' AND published_config_version = 0;
-- runner: assert=scalar-true
SELECT COUNT(*) = 16 FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100 AND (id - 9920001) % 100 = 0 AND create_by = 'seed_xmas_tree_hunt_20261207' AND published_config_version = 1 AND NOT JSON_CONTAINS_PATH(theme_runtime_config_json, 'one', '$.endings') AND NOT JSON_CONTAINS_PATH(published_theme_runtime_config_json, 'one', '$.endings') AND JSON_CONTAINS_PATH(theme_runtime_config_json, 'one', '$.card');
