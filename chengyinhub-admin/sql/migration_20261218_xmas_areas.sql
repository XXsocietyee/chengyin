-- 2026-12-18 业主:圣诞颂歌不再规定路线 —— 选一个区域,在这一带自己找圣诞树。照上海(migration_20261218_xmas_sh_area.sql)改其余 15 条。
-- 每条:全部节点去掉坐标(不再有到站半屏 / 导航 / 我已到达 / 距离);拍照站改名「第一棵树 … 最后一棵树」,地址写区域;
-- 主题副标题 / 简介 / 集合地点改成区域说法,总里程清零。徽章(hook_text)与玩法不动。只影响新开局;已开局的配置快照不动。
-- 回滚:坐标与旧站名见 draft_20261207_xmas_tree_hunt_31_topics.sql / migration_20261216_xmas_shanghai_route.sql 之前的种子。

-- runner: assert=scalar-true
SELECT COUNT(*) = 67 AS assertion_ok FROM cms_topic_node WHERE topic_id IN (9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501);

-- 9920101 香港 · 中环一带(3 棵)
UPDATE cms_topic SET subtitle = '香港 · 中环一带 · 自己找 3 棵树', description = CONCAT('区域：中环一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '中环一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920101;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '中环一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920121 AND topic_id = 9920101;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '中环一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920122 AND topic_id = 9920101;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '中环一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920123 AND topic_id = 9920101;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '中环一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920124 AND topic_id = 9920101;

-- 9920201 香港 · 湾仔 · 铜锣湾一带(4 棵)
UPDATE cms_topic SET subtitle = '香港 · 湾仔 · 铜锣湾一带 · 自己找 4 棵树', description = CONCAT('区域：湾仔 · 铜锣湾一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '湾仔 · 铜锣湾一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920201;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '湾仔 · 铜锣湾一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920221 AND topic_id = 9920201;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '湾仔 · 铜锣湾一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920222 AND topic_id = 9920201;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第三棵树', address = '湾仔 · 铜锣湾一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920223 AND topic_id = 9920201;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '湾仔 · 铜锣湾一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920224 AND topic_id = 9920201;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '湾仔 · 铜锣湾一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920225 AND topic_id = 9920201;

-- 9920301 香港 · 西九 · 尖沙咀海旁一带(3 棵)
UPDATE cms_topic SET subtitle = '香港 · 西九 · 尖沙咀海旁一带 · 自己找 3 棵树', description = CONCAT('区域：西九 · 尖沙咀海旁一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '西九 · 尖沙咀海旁一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '西九 · 尖沙咀海旁一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920321 AND topic_id = 9920301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '西九 · 尖沙咀海旁一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920322 AND topic_id = 9920301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '西九 · 尖沙咀海旁一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920323 AND topic_id = 9920301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '西九 · 尖沙咀海旁一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920324 AND topic_id = 9920301;

-- 9920401 香港 · 尖沙咀 · 尖东一带(4 棵)
UPDATE cms_topic SET subtitle = '香港 · 尖沙咀 · 尖东一带 · 自己找 4 棵树', description = CONCAT('区域：尖沙咀 · 尖东一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '尖沙咀 · 尖东一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '尖沙咀 · 尖东一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920421 AND topic_id = 9920401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '尖沙咀 · 尖东一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920422 AND topic_id = 9920401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第三棵树', address = '尖沙咀 · 尖东一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920423 AND topic_id = 9920401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '尖沙咀 · 尖东一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920424 AND topic_id = 9920401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '尖沙咀 · 尖东一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920425 AND topic_id = 9920401;

-- 9920501 澳门 · 路氹西 · 银河到威尼斯人一带(5 棵)
UPDATE cms_topic SET subtitle = '澳门 · 路氹西 · 银河到威尼斯人一带 · 自己找 5 棵树', description = CONCAT('区域：路氹西 · 银河到威尼斯人一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '路氹西 · 银河到威尼斯人一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '路氹西 · 银河到威尼斯人一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920521 AND topic_id = 9920501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '路氹西 · 银河到威尼斯人一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920522 AND topic_id = 9920501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第三棵树', address = '路氹西 · 银河到威尼斯人一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920523 AND topic_id = 9920501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第四棵树', address = '路氹西 · 银河到威尼斯人一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920524 AND topic_id = 9920501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '路氹西 · 银河到威尼斯人一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920525 AND topic_id = 9920501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '路氹西 · 银河到威尼斯人一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920526 AND topic_id = 9920501;

-- 9920601 澳门 · 路氹东 · 新濠天地到美狮美高梅一带(3 棵)
UPDATE cms_topic SET subtitle = '澳门 · 路氹东 · 新濠天地到美狮美高梅一带 · 自己找 3 棵树', description = CONCAT('区域：路氹东 · 新濠天地到美狮美高梅一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '路氹东 · 新濠天地到美狮美高梅一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920601;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '路氹东 · 新濠天地到美狮美高梅一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920621 AND topic_id = 9920601;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '路氹东 · 新濠天地到美狮美高梅一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920622 AND topic_id = 9920601;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '路氹东 · 新濠天地到美狮美高梅一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920623 AND topic_id = 9920601;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '路氹东 · 新濠天地到美狮美高梅一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920624 AND topic_id = 9920601;

-- 9920701 澳门 · 新口岸到议事亭前地一带(3 棵)
UPDATE cms_topic SET subtitle = '澳门 · 新口岸到议事亭前地一带 · 自己找 3 棵树', description = CONCAT('区域：新口岸到议事亭前地一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '新口岸到议事亭前地一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920701;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '新口岸到议事亭前地一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920721 AND topic_id = 9920701;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '新口岸到议事亭前地一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920722 AND topic_id = 9920701;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '新口岸到议事亭前地一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920723 AND topic_id = 9920701;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '新口岸到议事亭前地一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920724 AND topic_id = 9920701;

-- 9920801 北京 · 三里屯一带(3 棵)
UPDATE cms_topic SET subtitle = '北京 · 三里屯一带 · 自己找 3 棵树', description = CONCAT('区域：三里屯一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '三里屯一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920801;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '三里屯一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920821 AND topic_id = 9920801;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '三里屯一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920822 AND topic_id = 9920801;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '三里屯一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920823 AND topic_id = 9920801;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '三里屯一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920824 AND topic_id = 9920801;

-- 9920901 深圳 · 福田 · 卓悦中心到 COCO Park 一带(2 棵)
UPDATE cms_topic SET subtitle = '深圳 · 福田 · 卓悦中心到 COCO Park 一带 · 自己找 2 棵树', description = CONCAT('区域：福田 · 卓悦中心到 COCO Park 一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '福田 · 卓悦中心到 COCO Park 一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920901;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '福田 · 卓悦中心到 COCO Park 一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920921 AND topic_id = 9920901;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '福田 · 卓悦中心到 COCO Park 一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920922 AND topic_id = 9920901;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '福田 · 卓悦中心到 COCO Park 一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9920923 AND topic_id = 9920901;

-- 9921001 深圳 · 宝安 · 前海壹方城到大仟里一带(2 棵)
UPDATE cms_topic SET subtitle = '深圳 · 宝安 · 前海壹方城到大仟里一带 · 自己找 2 棵树', description = CONCAT('区域：宝安 · 前海壹方城到大仟里一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '宝安 · 前海壹方城到大仟里一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921001;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '宝安 · 前海壹方城到大仟里一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921021 AND topic_id = 9921001;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '宝安 · 前海壹方城到大仟里一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921022 AND topic_id = 9921001;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '宝安 · 前海壹方城到大仟里一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921023 AND topic_id = 9921001;

-- 9921101 广州 · 天河路一带(2 棵)
UPDATE cms_topic SET subtitle = '广州 · 天河路一带 · 自己找 2 棵树', description = CONCAT('区域：天河路一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '天河路一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921101;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '天河路一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921121 AND topic_id = 9921101;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '天河路一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921122 AND topic_id = 9921101;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '天河路一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921123 AND topic_id = 9921101;

-- 9921201 成都 · 春熙路 · 太古里一带(2 棵)
UPDATE cms_topic SET subtitle = '成都 · 春熙路 · 太古里一带 · 自己找 2 棵树', description = CONCAT('区域：春熙路 · 太古里一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '春熙路 · 太古里一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921201;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '春熙路 · 太古里一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921221 AND topic_id = 9921201;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '春熙路 · 太古里一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921222 AND topic_id = 9921201;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '春熙路 · 太古里一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921223 AND topic_id = 9921201;

-- 9921301 青岛 · 香港中路一带(5 棵)
UPDATE cms_topic SET subtitle = '青岛 · 香港中路一带 · 自己找 5 棵树', description = CONCAT('区域：香港中路一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '香港中路一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '香港中路一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921321 AND topic_id = 9921301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '香港中路一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921322 AND topic_id = 9921301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第三棵树', address = '香港中路一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921323 AND topic_id = 9921301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第四棵树', address = '香港中路一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921324 AND topic_id = 9921301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '香港中路一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921325 AND topic_id = 9921301;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '香港中路一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921326 AND topic_id = 9921301;

-- 9921401 天津 · 滨江道 · 金街一带(7 棵)
UPDATE cms_topic SET subtitle = '天津 · 滨江道 · 金街一带 · 自己找 7 棵树', description = CONCAT('区域：滨江道 · 金街一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '滨江道 · 金街一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '滨江道 · 金街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921421 AND topic_id = 9921401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '滨江道 · 金街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921422 AND topic_id = 9921401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第三棵树', address = '滨江道 · 金街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921423 AND topic_id = 9921401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第四棵树', address = '滨江道 · 金街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921424 AND topic_id = 9921401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第五棵树', address = '滨江道 · 金街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921425 AND topic_id = 9921401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第六棵树', address = '滨江道 · 金街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921426 AND topic_id = 9921401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '滨江道 · 金街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921427 AND topic_id = 9921401;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '滨江道 · 金街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921428 AND topic_id = 9921401;

-- 9921501 西安 · 南门 · 南大街一带(4 棵)
UPDATE cms_topic SET subtitle = '西安 · 南门 · 南大街一带 · 自己找 4 棵树', description = CONCAT('区域：南门 · 南大街一带\n', '不规定路线：在这一带自己找圣诞树，商场、橱窗、街边的都算，拍下来就接着读故事。'), address_name = '南门 · 南大街一带', total_mileage = 0, update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第一棵树', address = '南门 · 南大街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921521 AND topic_id = 9921501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第二棵树', address = '南门 · 南大街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921522 AND topic_id = 9921501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '第三棵树', address = '南门 · 南大街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921523 AND topic_id = 9921501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, name = '最后一棵树', address = '南门 · 南大街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921524 AND topic_id = 9921501;
UPDATE cms_topic_node SET longitude = NULL, latitude = NULL, address = '南门 · 南大街一带', update_by = 'xmas_area_20261218', update_time = NOW() WHERE id = 9921525 AND topic_id = 9921501;
-- 故事里两句「这条路的最后一棵树」(未来之灵 / 过去之灵结尾)改成「今晚最后一棵树」:不再有一条路。16 城(含上海)。
UPDATE cms_topic_chapter
SET blocks = REPLACE(blocks, '这条路的最后一棵树', '今晚最后一棵树'), update_time = NOW()
WHERE topic_id IN (9920001,9920101,9920201,9920301,9920401,9920501,9920601,9920701,9920801,9920901,9921001,9921101,9921201,9921301,9921401,9921501)
  AND blocks LIKE '%这条路的最后一棵树%';
