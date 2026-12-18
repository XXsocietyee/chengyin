-- 2026-12-18 业主:每座城一张票,开局再选在哪一带找树(随时可换);千元抽奖不限上海,每条路线集齐 5 棵 + 走完全程即可参加。
-- 多区域的城(上海 / 香港 / 澳门 / 深圳)只卖主主题:9920001 / 9920101 / 9920501 / 9920901,页面文字列出全部区域;
-- 其余圣诞主题的介绍把旧的「上海 5 棵神秘树 · 千元礼品」换成统一的千元抽奖一句。只改文字,不动价格、上架状态与结构。

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501,9921601)) = 17 AS assertion_ok;

UPDATE cms_topic SET subtitle = '上海 · 静安寺 / 愚园路 · 开局选一带',
  address_name = '南京西路 · 静安寺一带 / 愚园路 · 江苏路到中山公园一带',
  description = '区域（开局选一带，随时可换）：南京西路 · 静安寺一带；愚园路 · 江苏路到中山公园一带\n不规定路线：在这一带自己找圣诞树，商场、橱窗、弄堂、街边的都算，拍下来就接着读故事。\n在这一带拍 5 棵圣诞树、走完全程，即可参加千元抽奖（1 月 3 日后抽出 1 位，每人一次）。',
  update_by = 'xmas_city_ticket_20261218', update_time = NOW()
  WHERE id = 9920001;

UPDATE cms_topic SET subtitle = '香港 · 四个区域 · 开局选一带',
  address_name = '中环 / 湾仔 · 铜锣湾 / 西九 · 尖沙咀海旁 / 尖沙咀 · 尖东',
  description = '区域（开局选一带，随时可换）：中环一带；湾仔 · 铜锣湾一带；西九 · 尖沙咀海旁一带；尖沙咀 · 尖东一带\n不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。\n在这一带拍 5 棵圣诞树、走完全程，即可参加千元抽奖（1 月 3 日后抽出 1 位，每人一次）。',
  update_by = 'xmas_city_ticket_20261218', update_time = NOW()
  WHERE id = 9920101;

UPDATE cms_topic SET subtitle = '澳门 · 三个区域 · 开局选一带',
  address_name = '路氹西 / 路氹东 / 新口岸到议事亭前地',
  description = '区域（开局选一带，随时可换）：路氹西 · 银河到威尼斯人一带；路氹东 · 新濠天地到美狮美高梅一带；新口岸到议事亭前地一带\n不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。\n在这一带拍 5 棵圣诞树、走完全程，即可参加千元抽奖（1 月 3 日后抽出 1 位，每人一次）。',
  update_by = 'xmas_city_ticket_20261218', update_time = NOW()
  WHERE id = 9920501;

UPDATE cms_topic SET subtitle = '深圳 · 福田 / 宝安 · 开局选一带',
  address_name = '福田 · 卓悦中心到 COCO Park / 宝安 · 前海壹方城到大仟里',
  description = '区域（开局选一带，随时可换）：福田 · 卓悦中心到 COCO Park 一带；宝安 · 前海壹方城到大仟里一带\n不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。\n在这一带拍 5 棵圣诞树、走完全程，即可参加千元抽奖（1 月 3 日后抽出 1 位，每人一次）。',
  update_by = 'xmas_city_ticket_20261218', update_time = NOW()
  WHERE id = 9920901;

UPDATE cms_topic SET description = CONCAT(description, '\n在这一带拍 5 棵圣诞树、走完全程，即可参加千元抽奖（1 月 3 日后抽出 1 位，每人一次）。'),
  update_by = 'xmas_city_ticket_20261218', update_time = NOW()
  WHERE id IN (9920201,9920301,9920401,9920601,9920701,9920801,9921001,9921101,9921201,9921301,9921401,9921501,9921601)
  AND description NOT LIKE '%千元抽奖%';

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501,9921601) AND description LIKE '%千元抽奖%') = 17
  AND (SELECT COUNT(*) FROM cms_topic WHERE id BETWEEN 9920001 AND 9921601 AND description LIKE '%神秘圣诞树%') = 0 AS assertion_ok;
