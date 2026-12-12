-- runner: requires=transaction
-- 12-12 圣诞颂歌路线改版 · 最后:16 个主题整体回读(数量、图片引用、自玩价)

DROP TEMPORARY TABLE IF EXISTS seed_xmas_guard, seed_xmas_one;
CREATE TEMPORARY TABLE seed_xmas_guard (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO seed_xmas_guard (id) VALUES (1);
CREATE TEMPORARY TABLE seed_xmas_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO seed_xmas_one (id) VALUES (1);
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100 AND NOT (create_by <=> 'seed_xmas_tree_hunt_20261207'));
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_topic_chapter WHERE id BETWEEN 9920001 AND 9923100 AND NOT (create_by <=> 'seed_xmas_tree_hunt_20261207'));
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_topic_node WHERE id BETWEEN 9920001 AND 9923100 AND NOT (create_by <=> 'seed_xmas_tree_hunt_20261207'));
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_member_template WHERE id BETWEEN 9920001 AND 9923100 AND NOT (create_by <=> 'seed_xmas_tree_hunt_20261207'));
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207' AND (img_url LIKE '%https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/%' OR img_url LIKE '%media-asset:''%' OR img_url LIKE '%media-asset:"%' OR finish_medal_img LIKE '%https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/%' OR finish_medal_img LIKE '%media-asset:''%' OR finish_medal_img LIKE '%media-asset:"%'));
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_topic_chapter WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207' AND (img_arr LIKE '%https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/%' OR img_arr LIKE '%media-asset:''%' OR img_arr LIKE '%media-asset:"%' OR blocks LIKE '%https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/%' OR blocks LIKE '%media-asset:''%' OR blocks LIKE '%media-asset:"%'));
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_topic_node WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207' AND (img_url LIKE '%https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/%' OR img_url LIKE '%media-asset:''%' OR img_url LIKE '%media-asset:"%'));
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_member_template WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207' AND (img_url LIKE '%https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas/%' OR img_url LIKE '%media-asset:''%' OR img_url LIKE '%media-asset:"%'));
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE (SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207') <> 16;
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE (SELECT COUNT(*) FROM cms_topic_chapter WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207') <> 96;
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE (SELECT COUNT(*) FROM cms_topic_node WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207' AND longitude IS NOT NULL AND latitude IS NOT NULL) <> 71;
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE (SELECT COUNT(*) FROM cms_member_template WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207') <> 71;
INSERT INTO seed_xmas_guard (id) SELECT 1 FROM seed_xmas_one WHERE EXISTS (SELECT 1 FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100 AND create_by='seed_xmas_tree_hunt_20261207' AND (self_play<>1 OR self_play_price<>9.90 OR is_template<>0 OR del_flag<>0));
DROP TEMPORARY TABLE IF EXISTS seed_xmas_guard, seed_xmas_one;
