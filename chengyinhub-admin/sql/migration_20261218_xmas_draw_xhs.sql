-- 2026-12-18 业主:千元抽奖改为「集齐 5 棵 + 走完全程 → 截图圣诞树合集,小红书私信「城瘾」参加」,1 月 3 日抽出 1 位,每人一次。
-- 只换 17 个圣诞颂歌主题介绍里的那一句抽奖说明,不动价格、上架状态与结构。

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501,9921601) AND description LIKE '%即可参加千元抽奖（1 月 3 日后抽出 1 位，每人一次）%') = 17 AS assertion_ok;

UPDATE cms_topic SET description = REPLACE(description, '在这一带拍 5 棵圣诞树、走完全程，即可参加千元抽奖（1 月 3 日后抽出 1 位，每人一次）。', '在这一带拍 5 棵圣诞树、走完全程，截图圣诞树合集，小红书私信「城瘾」参加千元抽奖（1 月 3 日抽出 1 位，每人一次）。'),
  update_by = 'xmas_draw_xhs_20261218', update_time = NOW()
  WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501,9921601)
  AND description LIKE '%即可参加千元抽奖（1 月 3 日后抽出 1 位，每人一次）%';

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501,9921601) AND description LIKE '%小红书私信「城瘾」参加千元抽奖%') = 17
  AND (SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9921601 AND description LIKE '%即可参加千元抽奖%') = 0 AS assertion_ok;
