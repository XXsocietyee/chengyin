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

-- 单区域城副标题去掉「自己找 N 棵树」(与「集齐 5 棵」抽奖口径冲突;成都原副标题折两行)
UPDATE cms_topic SET subtitle = '北京 · 三里屯一带', update_by = 'xmas_draw_xhs_20261218', update_time = NOW() WHERE id = 9920801 AND subtitle = '北京 · 三里屯一带 · 自己找 3 棵树';
UPDATE cms_topic SET subtitle = '广州 · 天河路一带', update_by = 'xmas_draw_xhs_20261218', update_time = NOW() WHERE id = 9921101 AND subtitle = '广州 · 天河路一带 · 自己找 2 棵树';
UPDATE cms_topic SET subtitle = '成都 · 春熙路 · 太古里一带', update_by = 'xmas_draw_xhs_20261218', update_time = NOW() WHERE id = 9921201 AND subtitle = '成都 · 春熙路 · 太古里一带 · 自己找 2 棵树';
UPDATE cms_topic SET subtitle = '青岛 · 香港中路一带', update_by = 'xmas_draw_xhs_20261218', update_time = NOW() WHERE id = 9921301 AND subtitle = '青岛 · 香港中路一带 · 自己找 5 棵树';
UPDATE cms_topic SET subtitle = '天津 · 滨江道 · 金街一带', update_by = 'xmas_draw_xhs_20261218', update_time = NOW() WHERE id = 9921401 AND subtitle = '天津 · 滨江道 · 金街一带 · 自己找 7 棵树';
UPDATE cms_topic SET subtitle = '西安 · 南门 · 南大街一带', update_by = 'xmas_draw_xhs_20261218', update_time = NOW() WHERE id = 9921501 AND subtitle = '西安 · 南门 · 南大街一带 · 自己找 4 棵树';

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920801,9921101,9921201,9921301,9921401,9921501) AND subtitle LIKE '%自己找%棵树%') = 0 AS assertion_ok;
