-- 2026-12-13 业主批准：圣诞颂歌 上海（主题 9920001）终点由恒隆广场改为兴业太古汇（恒隆 2026 未见圣诞树；兴业太古汇大树 12-08 亮灯，小红书 12-12 实拍）。
-- 只改文字与终点坐标（GCJ-02），每条都按当前旧值守卫，重复执行不生效。
UPDATE cms_topic SET
  subtitle = '上海 · 走路 2.1 公里 · 自己找 3 棵树',
  total_mileage = 2.10,
  description = REPLACE(REPLACE(REPLACE(REPLACE(description,
    '路线：南京西路 · 静安寺到恒隆广场', '路线：南京西路 · 静安寺到兴业太古汇'),
    '→ 终点 恒隆广场', '→ 终点 兴业太古汇'),
    '走路约 1.1 公里、16 分钟', '走路约 2.1 公里、30 分钟'),
    '最后一棵在恒隆广场。', '最后一棵在兴业太古汇（地铁南京西路站 8 号口出来就是）。')
WHERE id = 9920001 AND subtitle = '上海 · 走路 1.1 公里 · 自己找 3 棵树'
  AND description LIKE '%路线：南京西路 · 静安寺到恒隆广场%' AND description LIKE '%→ 终点 恒隆广场%'
  AND description LIKE '%走路约 1.1 公里、16 分钟%' AND description LIKE '%最后一棵在恒隆广场。%';
UPDATE cms_topic_node SET name = '终点 · 兴业太古汇', address = '静安区南京西路789号',
  longitude = 121.462629, latitude = 31.230625,
  description = '终点在兴业太古汇，地铁南京西路站 8 号口出来就是，门口广场有一棵大圣诞树；没找到大树，别的圣诞树也算。'
WHERE id = 9920023 AND topic_id = 9920001 AND name = '终点 · 恒隆广场';
UPDATE cms_topic_node SET address = '静安区南京西路789号', longitude = 121.462629, latitude = 31.230625
WHERE id = 9920024 AND topic_id = 9920001 AND address = '静安区南京西路1266号';
UPDATE cms_member_template SET title = '圣诞寻树 · 9920001 · 03 兴业太古汇',
  description = '终点在兴业太古汇，地铁南京西路站 8 号口出来就是，门口广场有一棵大圣诞树；没找到大树，别的圣诞树也算。'
WHERE id = 9920043 AND title = '圣诞寻树 · 9920001 · 03 恒隆广场';
UPDATE cms_topic_node SET description = CONCAT(description, '静安寺对面芮欧百货门口今年有一棵金色大树。')
WHERE id = 9920021 AND topic_id = 9920001 AND description NOT LIKE '%芮欧%';
UPDATE cms_member_template SET description = CONCAT(description, '静安寺对面芮欧百货门口今年有一棵金色大树。')
WHERE id = 9920041 AND description NOT LIKE '%芮欧%';
