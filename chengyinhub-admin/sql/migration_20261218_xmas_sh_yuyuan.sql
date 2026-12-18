-- 2026-12-18 业主:上海加第二个区域「愚园路 · 江苏路到中山公园一带」(江苏路站 ↔ 中山公园站,沿街圣诞树多),开局时与静安寺一带二选一(各一张票,同香港四个区域)。
-- 做法:整份复制上海 9920001(主题 / 6 章 / 4 站 / 4 个玩法模板 / 内容归属行),id 统一 +1600(99200xx → 99216xx),
-- 文本与 JSON 里引用的本主题 id 同步替换;站点无坐标(不规定路线),3 个拍照站叫第一棵树 / 第二棵树 / 最后一棵树。
-- 与 scripts/xmas/build-xmas-topics.js 的 sh-y(slot 16 → topic 9921601)对应。只新增行,不改上海 9920001。

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id = 9921601) = 0 AND (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9920001) = 4 AND (SELECT COUNT(*) FROM cms_topic_chapter WHERE topic_id = 9920001) = 6 AS assertion_ok;

CREATE TEMPORARY TABLE yy_topic AS SELECT * FROM cms_topic WHERE id = 9920001;
UPDATE yy_topic SET id = 9921601,
  subtitle = '上海 · 愚园路一带 · 自己找 3 棵树',
  description = CONCAT('区域：愚园路 · 江苏路到中山公园一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、弄堂、街边的都算，拍下来就接着读故事。'),
  address_name = '愚园路 · 江苏路到中山公园一带', total_mileage = 0,
  route_graph_json = REPLACE(route_graph_json, '99200', '99216'), published_route_graph_json = REPLACE(published_route_graph_json, '99200', '99216'),
  complete_rule_json = REPLACE(complete_rule_json, '99200', '99216'), game_module_config_json = REPLACE(game_module_config_json, '99200', '99216'),
  journey_rules_json = REPLACE(journey_rules_json, '99200', '99216'), journey_story_json = REPLACE(journey_story_json, '99200', '99216'),
  theme_runtime_config_json = REPLACE(theme_runtime_config_json, '99200', '99216'), published_theme_runtime_config_json = REPLACE(published_theme_runtime_config_json, '99200', '99216'),
  look_json = REPLACE(look_json, '99200', '99216'), content_contract_json = REPLACE(content_contract_json, '99200', '99216'), cast_config = REPLACE(cast_config, '99200', '99216'),
  create_by = 'xmas_yuyuan_20261218', update_by = 'xmas_yuyuan_20261218', create_time = NOW(), update_time = NOW()
  WHERE id = 9920001;
INSERT INTO cms_topic SELECT * FROM yy_topic;

CREATE TEMPORARY TABLE yy_chapter AS SELECT * FROM cms_topic_chapter WHERE topic_id = 9920001;
UPDATE yy_chapter SET id = id + 1600, topic_id = 9921601, blocks = REPLACE(blocks, '99200', '99216'),
  create_by = 'xmas_yuyuan_20261218', update_by = 'xmas_yuyuan_20261218', create_time = NOW(), update_time = NOW()
  WHERE topic_id = 9920001;
INSERT INTO cms_topic_chapter SELECT * FROM yy_chapter;

CREATE TEMPORARY TABLE yy_tpl AS SELECT t.* FROM cms_member_template t JOIN cms_topic_node n ON n.template_id = t.id WHERE n.topic_id = 9920001;
UPDATE yy_tpl SET id = id + 1600, advanced_config_json = REPLACE(advanced_config_json, '99200', '99216'), story_json = REPLACE(story_json, '99200', '99216'),
  create_by = 'xmas_yuyuan_20261218', update_by = 'xmas_yuyuan_20261218', create_time = NOW(), update_time = NOW()
  WHERE id BETWEEN 9920001 AND 9920099;
INSERT INTO cms_member_template SELECT * FROM yy_tpl;

CREATE TEMPORARY TABLE yy_node AS SELECT * FROM cms_topic_node WHERE topic_id = 9920001;
UPDATE yy_node SET id = id + 1600, topic_id = 9921601, chapter_id = chapter_id + 1600, template_id = template_id + 1600,
  unlock_after_node_id = IF(unlock_after_node_id IS NULL, NULL, unlock_after_node_id + 1600),
  checkin_code = MD5(CONCAT('xmas-yuyuan-20261218-', id)), longitude = NULL, latitude = NULL,
  address = '愚园路 · 江苏路到中山公园一带',
  create_by = 'xmas_yuyuan_20261218', update_by = 'xmas_yuyuan_20261218', create_time = NOW(), update_time = NOW()
  WHERE topic_id = 9920001;
INSERT INTO cms_topic_node SELECT * FROM yy_node;

INSERT INTO product_role (id, topic_id, slot, entity_type, entity_id, revenue_share, status, declared_by, created_at)
SELECT 9921691, 9921601, slot, entity_type, entity_id, revenue_share, status, declared_by, NOW() FROM product_role WHERE topic_id = 9920001 AND singleton_key = '9920001-CONTENT'
  AND NOT EXISTS (SELECT 1 FROM (SELECT id FROM product_role WHERE topic_id = 9921601) x);

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id = 9921601) = 1 AND (SELECT COUNT(*) FROM cms_topic_chapter WHERE topic_id = 9921601) = 6 AND (SELECT COUNT(*) FROM cms_topic_node WHERE topic_id = 9921601) = 4 AND (SELECT COUNT(*) FROM cms_member_template WHERE id BETWEEN 9921641 AND 9921644) = 4 AS assertion_ok;
