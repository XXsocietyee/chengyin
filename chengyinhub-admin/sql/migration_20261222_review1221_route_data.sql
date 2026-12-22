-- 2026-12-22 review-1221 backend #1 / #18:城市路线两处数据(只改数据,不改任何文案)。
-- #1 替身(9914201)两个售卖时间都是空、冒牌货(9914501)售卖截止是空 —— 购买闸 SaleAvailabilityPolicy.assertSellable
--    见空即拒「sellingStartedAt 缺失 / saleEndAt 缺失，拒绝售卖」,通行证目录计数也按同一口径不算它们。
--    补成其余 18 条路线同一套值(开售 2026-11-13 00:00:00 / 截止 2027-12-31 23:59:59);只补空值,已有值不动(冒牌货的开售时间保留)。
-- #18 章节站数(location_count)与真实站点数对不上:蓝宝石 河岸旧事 / 蓝盒 写 3 实为 4;冒牌货 四章写 1 实为 2。
--    客户端只在数不出真实站点时才读这个字段(topic/index/index.js),这里与真实站数对齐。只在仍是旧值时改。
-- 依据:artifacts/restore-1219/prod_after.json(2026-12-19 生产读回)。执行前请按 chengyin-db-migrate 只读预检。

UPDATE cms_topic SET selling_started_at = '2026-11-13 00:00:00', update_by = 'review1221_route_data_20261222', update_time = NOW()
 WHERE id = 9914201 AND selling_started_at IS NULL;
UPDATE cms_topic SET sale_end_at = '2027-12-31 23:59:59', update_by = 'review1221_route_data_20261222', update_time = NOW()
 WHERE id IN (9914201, 9914501) AND sale_end_at IS NULL;

UPDATE cms_topic_chapter SET location_count = 4, update_by = 'review1221_route_data_20261222', update_time = NOW()
 WHERE topic_id = 9913801 AND id IN (9913812, 9913813) AND location_count = 3;
UPDATE cms_topic_chapter SET location_count = 2, update_by = 'review1221_route_data_20261222', update_time = NOW()
 WHERE topic_id = 9914501 AND id IN (9914511, 9914512, 9914513, 9914514) AND location_count = 1;

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id IN (9914201, 9914501)
          AND selling_started_at IS NOT NULL AND sale_end_at IS NOT NULL) = 2 AS assertion_ok;

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic_chapter WHERE (id IN (9913812, 9913813) AND location_count = 4)
          OR (id IN (9914511, 9914512, 9914513, 9914514) AND location_count = 2)) = 6 AS assertion_ok;
