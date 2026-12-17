-- 2026-12-16 上海《圣诞颂歌》(topic_id=9920001) 新路线站点更新
-- 路线：JAKC 静安嘉里中心店北二门 -> Assemble -> 静安寺与久光百货中间步行街 -> 愚园路 -> CP 静安东门
-- 执行前须通过 chengyin-db-migrate 走只读预检并获用户确认；不修改任何音频、章节正文与玩家历史记录。

UPDATE cms_topic
SET
  subtitle = '上海 · 走路 1.1 公里 · 寻齐 5 棵神秘圣诞树',
  description = CONCAT(
    '路线：静安嘉里中心北二门 → Assemble → 静安寺久光步行街 → 愚园路 → CP 静安东门\n',
    '起点：JAKC 静安嘉里中心店北二门出来\n',
    '沿路寻找并拍下 5 棵神秘圣诞树（不透露具体位置），集齐全部 5 棵即可兑换千元礼品。'
  ),
  address_name = 'JAKC 静安嘉里中心店北二门（静安区南京西路1515号）',
  total_mileage = 1.10,
  update_by = 'xmas_sh_route_20261216',
  update_time = NOW()
WHERE id = 9920001;

-- 第 1 站：起点 JAKC 静安嘉里中心店北二门 -> 走向 Assemble
UPDATE cms_topic_node
SET
  name = 'JAKC 静安嘉里中心北二门',
  address = '静安区南京西路1515号静安嘉里中心北二门（出来走向 Assemble）',
  longitude = '121.450320',
  latitude = '31.223860',
  hook_text = '拍下沿路找到的圣诞树，得徽章「街角的枞树」',
  update_by = 'xmas_sh_route_20261216',
  update_time = NOW()
WHERE id = 9920021 AND topic_id = 9920001;

-- 第 2 站（故事选择节点）：保持幽灵选择，坐标随步行街同步
UPDATE cms_topic_node
SET
  address = '静安寺与久光百货中间步行街一带',
  longitude = '121.447200',
  latitude = '31.223450',
  update_by = 'xmas_sh_route_20261216',
  update_time = NOW()
WHERE id = 9920024 AND topic_id = 9920001;

-- 第 3 站：Assemble 右拐进静安寺与久光百货中间步行街 -> 愚园路右拐
UPDATE cms_topic_node
SET
  name = 'Assemble · 静安寺久光步行街',
  address = '从 Assemble 右拐进入静安寺与久光百货中间步行街，走到愚园路右拐',
  longitude = '121.447200',
  latitude = '31.223450',
  hook_text = '拍下沿路找到的圣诞树，得徽章「圣诞早晨的橱窗」',
  update_by = 'xmas_sh_route_20261216',
  update_time = NOW()
WHERE id = 9920022 AND topic_id = 9920001;

-- 第 4 站（终点）：CP 静安东门
UPDATE cms_topic_node
SET
  name = 'CP 静安东门',
  address = '静安区愚园路68号 CP 静安东门',
  longitude = '121.446150',
  latitude = '31.225420',
  hook_text = '拍下最后一棵圣诞树，得徽章「最后一棵树」',
  update_by = 'xmas_sh_route_20261216',
  update_time = NOW()
WHERE id = 9920023 AND topic_id = 9920001;
