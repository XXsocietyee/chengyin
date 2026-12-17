-- APPLIED to prod 2026-12-17 ~14:20 CST via chengyin-db-migrate (owner chose option a).
-- 2026-12-17 owner chose (a): Shanghai 圣诞颂歌 first stop starts without a location check (same as the
-- other 15 cities). The address text still tells players to start at JAKC 北二门. Rollback: set
-- longitude='121.450320', latitude='31.223860' on node 9920021.

-- runner: assert=scalar-true
SELECT COUNT(*) = 1 AS assertion_ok FROM cms_topic_node
WHERE id = 9920021 AND topic_id = 9920001 AND longitude = '121.450320' AND latitude = '31.223860';

-- runner: assert=rowcount-positive
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, update_by = 'xmas_sh_ch1_nocoord_20261217', update_time = NOW()
WHERE id = 9920021 AND topic_id = 9920001 AND longitude = '121.450320' AND latitude = '31.223860';
