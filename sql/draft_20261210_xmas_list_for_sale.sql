-- runner: requires=transaction
-- ============================================================================
-- 圣诞颂歌 16 个主题上架（业主 2026-12-10：12.15–1.5 开售）。在新版小程序发布后、最晚 12.15 执行。
-- 售卖窗口在种子里：lifecycle=3、selling_started_at 2026-12-15 00:00、sale_end_at / end_date 2027-01-05 23:59:59，
-- 上架只翻 status / user_status。只动本种子写的 16 行。
-- ============================================================================
START TRANSACTION;

-- runner: assert=scalar-true
SELECT COUNT(*) = 16 AND SUM(lifecycle = 3 AND fee_platform_rate = 0 AND selling_started_at = '2026-12-15 00:00:00' AND sale_end_at = '2027-01-05 23:59:59' AND del_flag = 0) = 16
  FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100 AND create_by = 'seed_xmas_tree_hunt_20261207';

UPDATE cms_topic SET status = 1, user_status = 1, update_by = 'seed_xmas_tree_hunt_20261207', update_time = NOW()
 WHERE id BETWEEN 9920001 AND 9923100 AND create_by = 'seed_xmas_tree_hunt_20261207' AND del_flag = 0;

-- runner: assert=scalar-true
SELECT COUNT(*) = 16 FROM cms_topic WHERE id BETWEEN 9920001 AND 9923100 AND create_by = 'seed_xmas_tree_hunt_20261207' AND status = 1 AND user_status = 1;

COMMIT;
