-- 2026-12-13 业主：圣诞颂歌活动改到 1 月 3 日结束（多数商场树 1.3 撤），16 个主题售卖与活动截止同步提前。
UPDATE cms_topic SET sale_end_at = '2027-01-03 23:59:59', end_date = '2027-01-03 23:59:59'
WHERE id BETWEEN 9920001 AND 9921599 AND MOD(id,100) = 1 AND name = '圣诞颂歌'
  AND sale_end_at = '2027-01-05 23:59:59' AND end_date = '2027-01-05 23:59:59';
