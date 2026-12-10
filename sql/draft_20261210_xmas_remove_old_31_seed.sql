-- runner: requires=transaction
-- ============================================================================
-- 圣诞寻树：删掉线上 2026-12-07 首版种子（31 个主题，一直未上架、零报名），给 16 个主题的新版
-- （sql/draft_20261207_xmas_tree_hunt_31_topics.sql，同一号段 9920001–9923100、同一 create_by）让位。
-- 新版的 INSERT 以「id 不存在」为守卫，不先删旧行就会留下旧内容。
--
-- 守卫（任一不满足即中止，什么都不删）：
--   · 号段内 cms_topic 恰 31 行，全部 create_by=seed_xmas_tree_hunt_20261207、status=0、user_status=0、lifecycle=0、del_flag=0；
--   · 号段内没有任何报名 / 局 / 进度 / 权益 / 售卖快照 / 收藏品 / 兑换 / 翻译等引用。
-- 只删本种子写的五张表的行；app_media_asset 首版没有登记，不涉及。纯 DML。
-- 2026-12-10 只读预检：cms_topic 31、cms_topic_chapter 186、cms_topic_node 183、cms_member_template 183、product_role 31（CONTENT/PLATFORM）、cms_registration 0。
-- ============================================================================
START TRANSACTION;

-- runner: assert=scalar-true
SELECT COUNT(*) = 31 AND SUM(create_by = 'seed_xmas_tree_hunt_20261207' AND status = 0 AND user_status = 0 AND lifecycle = 0 AND del_flag = 0) = 31 FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100;

-- runner: assert=scalar-true
SELECT ((SELECT COUNT(*) FROM cms_registration WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM player_run_session WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM player_node_progress WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM registration_entitlement WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM topic_sale_snapshot WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM cms_topic_content_revision WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM member_collectible WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM platform_pass_claim WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM game_session WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM topic_route_session WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM cms_topic_alt_station WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM cms_topic_chapter_template_meta WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM cms_topic_template_meta WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM cms_topic_play_setup WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM content_landing_metadata WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM content_landing_translation WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM theme_character WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM marketing_product_item WHERE topic_id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM redemption WHERE topic_id BETWEEN 9920001 AND 9923100)) = 0;

DELETE FROM cms_member_template WHERE id BETWEEN 9920001 AND 9923100 AND create_by = 'seed_xmas_tree_hunt_20261207';
DELETE FROM cms_topic_node WHERE id BETWEEN 9920001 AND 9923100 AND create_by = 'seed_xmas_tree_hunt_20261207';
DELETE FROM cms_topic_chapter WHERE id BETWEEN 9920001 AND 9923100 AND create_by = 'seed_xmas_tree_hunt_20261207';
DELETE FROM product_role WHERE topic_id BETWEEN 9920001 AND 9923100 AND slot = 'CONTENT' AND entity_type = 'PLATFORM';
DELETE FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100 AND create_by = 'seed_xmas_tree_hunt_20261207' AND status = 0 AND user_status = 0;

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM cms_topic_chapter WHERE id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM cms_topic_node WHERE id BETWEEN 9920001 AND 9923100)
     + (SELECT COUNT(*) FROM cms_member_template WHERE id BETWEEN 9920001 AND 9923100) + (SELECT COUNT(*) FROM product_role WHERE topic_id BETWEEN 9920001 AND 9923100) = 0;

COMMIT;
