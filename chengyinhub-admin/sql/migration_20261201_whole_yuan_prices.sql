-- 整元票价（owner 2026-11-30）：小程序 iOS 虚拟支付只收整元道具。
--   单人自玩 29.90 → 29.00；双人票 / 四人小队票按新整元规则重算（¥29 单价 → 49.00 / 89.00）；月卡 ¥39 不变。
-- 接在 migration_20261124_seat_products_backfill.sql 与 migration_20261124b_seat_products_open_ended.sql 之后执行；
--   不改那两份已合并的文件。那两份仍按当时的「.90」规则写库；若之后被重跑（会把本文件处理过的价格改回
--   48.90 / 87.90 之类），再跑本文件即恢复整元。
-- 价格与 Java 唯一实现一致：com.chengyinhub.business.service.support.SeatTicketPricing（全程整数分）：
--   list = 单人自玩价(分) × 人数；target = ceil(list × 折扣百分数 / 100)（2 人 83，4 人 75）；
--   y = ceil(target / 100)（整元）；售价 = min((y 向上取到个位为 9 的整元) × 100, list)。
--   例：48.14 → 49.00，87.00 → 89.00，49.00 不变。SeatProductBackfillMySqlIT 在真 MySQL 上对照 Java 逐条核对。
-- 范围：只处理官方自玩主题 id 9913000–9914999 与 9915101（未删除、self_play=1）。
-- 只写：cms_topic.self_play_price（恰为 29.90 的行）；以及这些主题形状吻合的 SEAT2-T<id> / SEAT4-T<id>
--   （单主题自玩路线、只绑定该主题一行）的 cash_price，且只在价格确实变化时改，revision + 1、update_time = NOW()
--   （报价签名带 revision，旧报价随之失效）。marketing_product_item 只存主题名与内容修订、不存价格，无需改。
-- 幂等：重跑零变化。不删任何行；owner 手工停售（status=2）的行只跟随改价，状态不动。
-- 生产执行须走 chengyin-db-migrate 只读预检并由 owner 决定落库时点。

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
          AND table_name IN ('cms_topic', 'marketing_product', 'marketing_product_item')) = 3
   AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
          AND table_name = 'cms_topic'
          AND column_name IN ('self_play', 'self_play_price', 'del_flag')) = 3
   AND (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
          AND table_name = 'marketing_product'
          AND column_name IN ('product_code', 'product_kind', 'fulfillment_route', 'ticket_id', 'parent_product_id',
                              'seat_count', 'cash_price', 'status', 'revision', 'update_time')) = 10
   AS whole_yuan_preflight;

-- 1) 单人自玩价 29.90 → 29.00。
UPDATE cms_topic
   SET self_play_price = 29.00
 WHERE self_play_price = 29.90
   AND self_play = 1
   AND (del_flag IS NULL OR del_flag <> 2)
   AND (id BETWEEN 9913000 AND 9914999 OR id = 9915101);

-- 2) 这些主题的多人票按整元规则重算，只改价格确实变化的行。
UPDATE marketing_product p
  JOIN (SELECT product_id, COUNT(*) AS item_count, MIN(topic_id) AS topic_id
         FROM marketing_product_item GROUP BY product_id) one ON one.product_id = p.id
  JOIN (SELECT b.topic_id, b.seats,
               LEAST((b.yuan + MOD(19 - MOD(b.yuan, 10), 10)) * 100, b.list_cents) / 100 AS new_price
          FROM (SELECT a.topic_id, a.seats, a.list_cents,
                       CEIL(CEIL(a.list_cents * a.rate / 100) / 100) AS yuan
                  FROM (SELECT t.id AS topic_id, s.seats, s.rate,
                               CAST(ROUND(t.self_play_price * 100) AS SIGNED) * s.seats AS list_cents
                          FROM cms_topic t
                          CROSS JOIN (SELECT 2 AS seats, 83 AS rate UNION ALL SELECT 4, 75) s
                         WHERE (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101)
                           AND (t.del_flag IS NULL OR t.del_flag <> 2)
                           AND t.self_play = 1
                           AND t.self_play_price > 0) a) b) np
    ON np.topic_id = one.topic_id AND np.seats = p.seat_count
   SET p.cash_price = np.new_price,
       p.revision = p.revision + 1,
       p.update_time = NOW()
 WHERE p.product_code = CONCAT('SEAT', np.seats, '-T', np.topic_id)
   AND p.product_kind = 1 AND p.fulfillment_route = 1 AND p.ticket_id IS NULL
   AND p.parent_product_id IS NULL AND one.item_count = 1
   AND (p.cash_price IS NULL OR p.cash_price <> np.new_price);

-- 回读：范围内在售的单主题多人票全部是整元。
-- runner: assert=scalar-true
SELECT COUNT(*) = 0 AS no_live_seat_product_with_fractional_yuan
  FROM marketing_product p
  JOIN (SELECT product_id, COUNT(*) AS item_count, MIN(topic_id) AS topic_id
         FROM marketing_product_item GROUP BY product_id) one ON one.product_id = p.id
  JOIN cms_topic t ON t.id = one.topic_id
 WHERE p.product_code = CONCAT('SEAT', p.seat_count, '-T', t.id)
   AND p.seat_count IN (2, 4)
   AND p.product_kind = 1 AND p.fulfillment_route = 1 AND p.ticket_id IS NULL
   AND p.parent_product_id IS NULL AND one.item_count = 1
   AND p.status = 1
   AND (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101)
   AND (t.del_flag IS NULL OR t.del_flag <> 2)
   AND t.self_play = 1
   AND (p.cash_price IS NULL OR p.cash_price <> FLOOR(p.cash_price));

-- 回读：范围内未删除的自玩主题不再有 29.90。
-- runner: assert=scalar-true
SELECT COUNT(*) = 0 AS no_live_self_play_price_29_90
  FROM cms_topic
 WHERE self_play_price = 29.90
   AND self_play = 1
   AND (del_flag IS NULL OR del_flag <> 2)
   AND (id BETWEEN 9913000 AND 9914999 OR id = 9915101);

-- runner: assert=scalar-true
SELECT COUNT(*) = 0 AS no_seat_product_above_list
  FROM marketing_product p
  JOIN marketing_product_item i ON i.product_id = p.id
  JOIN cms_topic t ON t.id = i.topic_id
 WHERE p.product_code = CONCAT('SEAT', p.seat_count, '-T', t.id)
   AND p.status = 1
   AND (t.id BETWEEN 9913000 AND 9914999 OR t.id = 9915101)
   AND (t.self_play_price IS NULL OR p.cash_price > t.self_play_price * p.seat_count);
