-- Owner 2026-12-13: 圣诞颂歌 ticket sales started yesterday (2026-12-12); game still opens 12.15 (app-side gate). Only the 16 positional carol topics.
-- runner: assert=rowcount-positive
UPDATE cms_topic SET selling_started_at = '2026-12-12 00:00:00', update_by = 'owner_xmas_sale_open_20261213', update_time = NOW()
 WHERE id IN (9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701, 9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501)
   AND selling_started_at = '2026-12-15 00:00:00' AND status = 1;
