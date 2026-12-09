-- share-poster 20261209 草稿(未执行,不得直接对线上库跑;走 chengyin-db-migrate 只读预检 + 业主确认)
-- 业主 12-09:「迟到情书」封面那朵玫瑰太丑。封面换成路线里解放北路老银行楼那一张,即第二章「老银行与慢邮差」(9913312)的配图,
-- 也就是分享海报 B 参考图用的那一张。海报本身按「第一张建筑 / 街景站点照片」选图(poster.js pickPosterPhoto),不依赖这条 SQL;
-- 这条只改主题封面(主题列表、出发前、通关卡都用它)。
-- 前提:draft_20261207_parity_proto_images.sql 已执行(upload/xfer-20261207/proto/chapters/9913312.jpg 已登记在 app_media_asset)。
-- 先备份:SELECT id, img_url FROM cms_topic WHERE id = 9913301;
-- 预检:SELECT id, object_key FROM app_media_asset WHERE object_key = 'upload/xfer-20261207/proto/chapters/9913312.jpg';   -- 必须恰好 1 行
-- 回滚:UPDATE cms_topic SET img_url = '<备份里的原值>', update_time = NOW() WHERE id = 9913301;
START TRANSACTION;
UPDATE cms_topic
   SET img_url = CONCAT('media-asset:', (SELECT id FROM app_media_asset WHERE object_key = 'upload/xfer-20261207/proto/chapters/9913312.jpg' LIMIT 1)),
       update_time = NOW()
 WHERE id = 9913301
   AND EXISTS (SELECT 1 FROM app_media_asset WHERE object_key = 'upload/xfer-20261207/proto/chapters/9913312.jpg');
-- 校验:SELECT t.id, t.img_url, a.object_key FROM cms_topic t JOIN app_media_asset a ON t.img_url = CONCAT('media-asset:', a.id) WHERE t.id = 9913301;
COMMIT;
