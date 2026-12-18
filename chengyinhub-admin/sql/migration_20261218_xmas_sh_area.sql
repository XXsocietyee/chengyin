-- 2026-12-18 业主:圣诞颂歌不再规定路线 —— 选一个区域,在这一带自己找圣诞树。先做上海(之后照它改其余 15 条)。
-- 上海 9920001 → 区域「南京西路 · 静安寺一带」:四个节点去掉坐标(不再有到站半屏 / 导航 / 我已到达 / 距离),
-- 拍照站改名「第一棵树 / 第二棵树 / 最后一棵树」、地址写区域;主题副标题 / 简介 / 集合地点改成区域说法,总里程清零(详情页不再出「总里程」)。
-- 五棵神秘圣诞树与千元礼品不变(独立 tree-verify)。只影响新开局;已开局的配置快照不动。
-- 回滚坐标:9920022/9920024 → 121.447200,31.223450;9920023 → 121.446150,31.225420。

-- runner: assert=scalar-true
SELECT COUNT(*) = 4 AS assertion_ok FROM cms_topic_node WHERE topic_id = 9920001 AND id IN (9920021, 9920022, 9920023, 9920024);

UPDATE cms_topic
SET subtitle = '上海 · 静安寺一带 · 自己找 3 棵树',
    description = CONCAT(
      '区域：南京西路 · 静安寺一带\n',
      '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。\n',
      '这一带还藏着 5 棵神秘圣诞树（不透露具体位置），集齐 5 棵可兑换千元礼品。'),
    address_name = '南京西路 · 静安寺一带',
    total_mileage = 0,
    update_by = 'xmas_sh_area_20261218',
    update_time = NOW()
WHERE id = 9920001;

UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '南京西路 · 静安寺一带',
  hook_text = '自己找一棵圣诞树拍下来，得徽章「街角的枞树」', update_by = 'xmas_sh_area_20261218', update_time = NOW()
WHERE id = 9920021 AND topic_id = 9920001;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '南京西路 · 静安寺一带',
  update_by = 'xmas_sh_area_20261218', update_time = NOW()
WHERE id = 9920024 AND topic_id = 9920001;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '南京西路 · 静安寺一带',
  hook_text = '自己找一棵圣诞树拍下来，得徽章「圣诞早晨的橱窗」', update_by = 'xmas_sh_area_20261218', update_time = NOW()
WHERE id = 9920022 AND topic_id = 9920001;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '南京西路 · 静安寺一带',
  hook_text = '自己找最后一棵圣诞树拍下来，得徽章「最后一棵树」', update_by = 'xmas_sh_area_20261218', update_time = NOW()
WHERE id = 9920023 AND topic_id = 9920001;
