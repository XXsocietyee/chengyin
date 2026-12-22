-- 2026-12-18 Android 走查:主题详情页副标题单行,「上海 · 静安寺 / 愚园路 · 开局选一带」被截成「…开局选…」。
-- 去掉「开局选一带」(详情介绍里已写),四座多区域城的副标题收短到一行放得下。只改文字。

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920501,9920901) AND update_by = 'xmas_city_ticket_20261218') = 4 AS assertion_ok;

UPDATE cms_topic SET subtitle = '上海 · 静安寺 / 愚园路', update_by = 'xmas_short_subtitle_20261218', update_time = NOW() WHERE id = 9920001;
UPDATE cms_topic SET subtitle = '香港 · 四个区域任选', update_by = 'xmas_short_subtitle_20261218', update_time = NOW() WHERE id = 9920101;
UPDATE cms_topic SET subtitle = '澳门 · 三个区域任选', update_by = 'xmas_short_subtitle_20261218', update_time = NOW() WHERE id = 9920501;
UPDATE cms_topic SET subtitle = '深圳 · 福田 / 宝安', update_by = 'xmas_short_subtitle_20261218', update_time = NOW() WHERE id = 9920901;

-- runner: assert=scalar-true
SELECT (SELECT COUNT(*) FROM cms_topic WHERE id IN (9920001,9920101,9920501,9920901) AND update_by = 'xmas_short_subtitle_20261218' AND subtitle NOT LIKE '%开局%') = 4 AS assertion_ok;
