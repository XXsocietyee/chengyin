-- r17 L11:五条悬疑线的终局。文字逐字取自审阅页 data.js(版本 1797952136-8ddf),业主 2026-12-22 批准。
-- 未执行。POST_DEPLOY:必须等 r17 的 jar 上线。旧 jar 不认识 slots / closeHint,9913901、9914101 的终局会直接打不开。
-- 旧客户端配 r17 jar 不会卡住(仍按「谁」过关),但看不到陈述槽,所以等小程序和 App 也上线再跑最好。理由和证据见 sql/r17/README.md 第 5 节。
-- 原有结局、分支、旁白一字不动,只加新题 / 陈述槽和对应提示。
-- 执行:chengyin-db-migrate,必须带 --transaction(整份一个事务)。任何一条守卫不成立 → 1062 报错、错误里写明是哪一条 → 整份回滚,0 行生效。
-- 不要为了让它生效去放宽守卫。重复执行:已是改后内容则改 0 行、守卫照样通过。
-- 不点「发布」、不改版本号;这些路线都是线性路线、没有已发布的路线图,玩家开到这一站时直接读模板。
-- runner: requires=transaction

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
CREATE TEMPORARY TABLE r17_guard (fail VARCHAR(80) NOT NULL PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TEMPORARY TABLE r17_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO r17_one (id) VALUES (1);
INSERT INTO r17_guard (fail) VALUES ('A 9913101 发布版本或发布内容与预期不符'), ('A 9913101 模板与站点的对应关系变了'), ('A 9913101 终局配置既不是改前也不是改后'), ('A 9913101 没有备份(先跑 0_backup)'), ('A 9913101 线索文字变了,题目可能解不开'), ('A 9913101 改后内容不对'), ('A 9913101 新增之外的内容被动过'), ('A 9913101 改后:发布版本或发布内容变了'), ('A 9913701 发布版本或发布内容与预期不符'), ('A 9913701 模板与站点的对应关系变了'), ('A 9913701 终局配置既不是改前也不是改后'), ('A 9913701 没有备份(先跑 0_backup)'), ('A 9913701 线索文字变了,题目可能解不开'), ('A 9913701 改后内容不对'), ('A 9913701 新增之外的内容被动过'), ('A 9913701 改后:发布版本或发布内容变了'), ('A 9913901 发布版本或发布内容与预期不符'), ('A 9913901 模板与站点的对应关系变了'), ('A 9913901 终局配置既不是改前也不是改后'), ('A 9913901 没有备份(先跑 0_backup)'), ('A 9913901 线索文字变了,题目可能解不开'), ('A 9913901 改后内容不对'), ('A 9913901 新增之外的内容被动过'), ('A 9913901 改后:发布版本或发布内容变了'), ('A 9914101 发布版本或发布内容与预期不符'), ('A 9914101 模板与站点的对应关系变了'), ('A 9914101 终局配置既不是改前也不是改后'), ('A 9914101 没有备份(先跑 0_backup)'), ('A 9914101 线索文字变了,题目可能解不开'), ('A 9914101 改后内容不对'), ('A 9914101 新增之外的内容被动过'), ('A 9914101 改后:发布版本或发布内容变了'), ('A 9915101 改前:已发布运行时配置不是 NULL'), ('A 9915101 发布版本或发布内容与预期不符'), ('A 9915101 模板与站点的对应关系变了'), ('A 9915101 终局配置既不是改前也不是改后'), ('A 9915101 没有备份(先跑 0_backup)'), ('A 9915101 线索文字变了,题目可能解不开'), ('A 9915101 改后内容不对'), ('A 9915101 新增之外的内容被动过'), ('A 9915101 改后:已发布运行时配置不是 NULL'), ('A 9915101 改后:发布版本或发布内容变了');

-- ===== 9913101 《密信》 模板 9913129(站 9913139):结局选择之前加一道单选题 =====

INSERT INTO r17_guard (fail)
SELECT 'A 9913101 发布版本或发布内容与预期不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913101 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913101 模板与站点的对应关系变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 AND SUM(id = 9913139 AND topic_id = 9913101 AND status = 1) = 1 FROM cms_topic_node WHERE template_id = 9913129), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913101 终局配置既不是改前也不是改后' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913129 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('e16f53c3d3773eda08331c662ce1b569', 'a7a3ba732789f3b4cfbd407279940914')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913101 没有备份(先跑 0_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9913129 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'e16f53c3d3773eda08331c662ce1b569'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913101 线索文字变了,题目可能解不开' FROM r17_one WHERE COALESCE((SELECT (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[2].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9913111) = '6162eb3df2ddc6e2b6c9a578ff02653d'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[3].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9913111) = 'f41c7341d2feda508f882869e10c1f58'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[21].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9913111) = '4f0706047904800c6bb5baf9d6eae05d'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[4].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9913112) = 'b909c307c69a43ac2b4e9188608dbb76'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[9].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9913113) = '362da1536fa497b49dcfff488852c98e'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[4].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9913114) = '454f3c535f494718d7d51fc1b7fd9e87'), 0) = 0;

UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.qa', CAST('{"enabled":true,"mode":"PICK","multi":false,"title":"灰鹭学得像口气，记得老地方，又见过旧投递表。他从前是什么人？","lead":"草帽人走近之前，先把这件事想明白。","maxTries":0,"reveal":false,"xp":0,"answerText":"","options":[{"id":"meta_a","label":"戴草帽的交通员","correct":false,"fb":"上个星期六他还和你擦肩而过。旧投递表只有两个人见过，没有他。"},{"id":"meta_b","label":"三年前有一天没再来的那个人","correct":true,"fb":"你接下的空位，就是他留下的。旧投递表只有两个人见过，抄写员和他。"},{"id":"meta_c","label":"抄写员自己","correct":false,"fb":"他从不在报上说正事。图章离了他的身，说明他落到了别人手里。"},{"id":"meta_d","label":"街上卖号外的报童","correct":false,"fb":"报童只管喊，中缝里的字不是他写的。"}]}' AS JSON),
    '$.hintLadder', JSON_ARRAY(JSON_SET(CAST('{"cost":{"points":0},"type":"TEXT","payload":"想想你三年前接下的是什么：一个空位。再想想旧投递表有几个人见过。"}' AS JSON), '$.level', 1),
        JSON_SET(CAST('{"cost":{"points":0},"type":"ANSWER","payload":"三年前有一天没再来的那个人。他不见了，你才接了他的位置。"}' AS JSON), '$.level', 2),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0]'), '$.level', 3),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[1]'), '$.level', 4),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[2]'), '$.level', 5))),
  update_by = 'r17_l10_l11_20261222', update_time = NOW()
WHERE id = 9913129 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'e16f53c3d3773eda08331c662ce1b569';

INSERT INTO r17_guard (fail)
SELECT 'A 9913101 改后内容不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913129 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'a7a3ba732789f3b4cfbd407279940914'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913101 新增之外的内容被动过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id WHERE m.id = 9913129 AND JSON_REMOVE(m.advanced_config_json, '$.qa', '$.hintLadder') = JSON_REMOVE(b.advanced_config_json, '$.hintLadder')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913101 改后:发布版本或发布内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913101 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- ===== 9913701 《引路人》 模板 9913747(站 9913727):结局选择之前加一道单选题 =====

INSERT INTO r17_guard (fail)
SELECT 'A 9913701 发布版本或发布内容与预期不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913701 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913701 模板与站点的对应关系变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 AND SUM(id = 9913727 AND topic_id = 9913701 AND status = 1) = 1 FROM cms_topic_node WHERE template_id = 9913747), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913701 终局配置既不是改前也不是改后' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913747 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('610655f06ebd9b5720f3e236f43b23fe', '8a48d6d3fa58b0b4f62e1b3ad914ca2d')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913701 没有备份(先跑 0_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9913747 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '610655f06ebd9b5720f3e236f43b23fe'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913701 线索文字变了,题目可能解不开' FROM r17_one WHERE COALESCE((SELECT (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.outcomeRules.pass.reply')) USING utf8mb4)) FROM cms_member_template WHERE id = 9913745) = '22e4fb8c954b74382f6235087235a0c9'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.outcomeRules.pass.reply')) USING utf8mb4)) FROM cms_member_template WHERE id = 9913746) = 'd783075a3908214a7b5f3ce484a800f3'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[5].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9913713) = '4d82d3e9122e6ee3dfc6bfddfbe4d221'), 0) = 0;

UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.qa', CAST('{"enabled":true,"mode":"PICK","multi":false,"title":"六页怪影都有了出处。可外公在第五页写了“我也怕”。他怕的是什么？","lead":"抬头之前，先替外公答这一句。","maxTries":0,"reveal":false,"xp":0,"answerText":"","options":[{"id":"meta_a","label":"洋楼里的东西夜里会醒","correct":false,"fb":"那是老一辈讲的。一路走来，怪影一个个都有了出处。"},{"id":"meta_b","label":"柱顶那个举着剑的人影","correct":false,"fb":"走近抬头才知道，那是一圈橄榄枝，不是剑。"},{"id":"meta_c","label":"有一天，外孙女不记得他了","correct":true,"fb":"第五页：“她们只记得以为的我。”第六页，周伯问完，他没答上来。"},{"id":"meta_d","label":"河里长出来的东西","correct":false,"fb":"周伯早把长河和圆池分清了。画上那东西不在河里。"}]}' AS JSON),
    '$.hintLadder', JSON_ARRAY(JSON_SET(CAST('{"cost":{"points":0},"type":"TEXT","payload":"翻回第五页，看页边那行微抖的字；再看第六页末尾，周伯问了他一句什么。"}' AS JSON), '$.level', 1),
        JSON_SET(CAST('{"cost":{"points":0},"type":"ANSWER","payload":"他怕有一天，外孙女不记得他了。"}' AS JSON), '$.level', 2),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0]'), '$.level', 3),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[1]'), '$.level', 4),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[2]'), '$.level', 5),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[3]'), '$.level', 6))),
  update_by = 'r17_l10_l11_20261222', update_time = NOW()
WHERE id = 9913747 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '610655f06ebd9b5720f3e236f43b23fe';

INSERT INTO r17_guard (fail)
SELECT 'A 9913701 改后内容不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913747 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '8a48d6d3fa58b0b4f62e1b3ad914ca2d'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913701 新增之外的内容被动过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id WHERE m.id = 9913747 AND JSON_REMOVE(m.advanced_config_json, '$.qa', '$.hintLadder') = JSON_REMOVE(b.advanced_config_json, '$.hintLadder')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913701 改后:发布版本或发布内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913701 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- ===== 9913901 《失忆》 模板 9913951(站 9913931):指认真相里加 3 个陈述槽 + 接近提示 =====

INSERT INTO r17_guard (fail)
SELECT 'A 9913901 发布版本或发布内容与预期不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913901 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913901 模板与站点的对应关系变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 AND SUM(id = 9913931 AND topic_id = 9913901 AND status = 1) = 1 FROM cms_topic_node WHERE template_id = 9913951), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913901 终局配置既不是改前也不是改后' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913951 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('8d882d04c12ad102f99b3c89ad26c0e0', 'ede5f6b99665d000430c0e25632ebe65')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913901 没有备份(先跑 0_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9913951 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '8d882d04c12ad102f99b3c89ad26c0e0'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913901 线索文字变了,题目可能解不开' FROM r17_one WHERE COALESCE((SELECT (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.outcomeRules.pass.reply')) USING utf8mb4)) FROM cms_member_template WHERE id = 9913945) = '2e69bf159f2b14cfd65ea27ed05e9ffa'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.outcomeRules.pass.reply')) USING utf8mb4)) FROM cms_member_template WHERE id = 9913949) = 'f6a76831d5300dbfc9f7d4c952e69948'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.sort.items[3].label')) USING utf8mb4)) FROM cms_member_template WHERE id = 9913942) = '9814ad284afbf802b220ffa48ea25a0f'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.outcomeRules.pass.reply')) USING utf8mb4)) FROM cms_member_template WHERE id = 9913943) = 'e2be1a444b9a3b20baa30b4bb796b3be'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.outcomeRules.pass.reply')) USING utf8mb4)) FROM cms_member_template WHERE id = 9913948) = '28b66e027e9d496148e0b183fff429ae'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.sort.items[0].label')) USING utf8mb4)) FROM cms_member_template WHERE id = 9913942) = 'a42167fbc65d6f5f17a903e8d709426e'), 0) = 0;

UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.accusation.slots', CAST('[{"id":"lie","label":"哪一句是假话","options":[{"id":"lie_a","label":"侧门暂锁，先护仓粮","correct":false},{"id":"lie_b","label":"街上乱，没听清","correct":true},{"id":"lie_c","label":"最后一批官米，点了两遍","correct":false}]},{"id":"why","label":"侧门为什么上锁","options":[{"id":"why_a","label":"先护仓里的粮","correct":true},{"id":"why_b","label":"不让小满把信寄出城","correct":false},{"id":"why_c","label":"怕上峰查出少了米","correct":false}]},{"id":"miss","label":"那一晚漏点了什么","options":[{"id":"miss_a","label":"一捆米袋","correct":false},{"id":"miss_b","label":"侧门的钥匙","correct":false},{"id":"miss_c","label":"仓里睡着的人","correct":true}]}]' AS JSON),
    '$.accusation.closeHint', JSON_OBJECT('within', 2),
    '$.hintLadder', JSON_ARRAY(JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0]'), '$.level', 1),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[1]'), '$.level', 2),
        JSON_SET(CAST('{"cost":{"points":0},"type":"TEXT","payload":"簿上那行“没听清”，和小满说的对得上吗？米点过两遍，人呢？"}' AS JSON), '$.level', 3),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[2]'), '$.level', 4),
        JSON_SET(CAST('{"cost":{"points":0},"type":"ANSWER","payload":"假话是“街上乱，没听清”；上锁是为了先护仓里的粮；漏点的是仓里睡着的人。"}' AS JSON), '$.level', 5),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[3]'), '$.level', 6))),
  update_by = 'r17_l10_l11_20261222', update_time = NOW()
WHERE id = 9913951 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '8d882d04c12ad102f99b3c89ad26c0e0';

INSERT INTO r17_guard (fail)
SELECT 'A 9913901 改后内容不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9913951 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'ede5f6b99665d000430c0e25632ebe65'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913901 新增之外的内容被动过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id WHERE m.id = 9913951 AND JSON_REMOVE(m.advanced_config_json, '$.accusation.slots', '$.accusation.closeHint', '$.hintLadder') = JSON_REMOVE(b.advanced_config_json, '$.hintLadder')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9913901 改后:发布版本或发布内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913901 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- ===== 9914101 《铅字》 模板 9914149(站 9914129):指认真相里加 2 个陈述槽 + 接近提示 =====

INSERT INTO r17_guard (fail)
SELECT 'A 9914101 发布版本或发布内容与预期不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9914101 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9914101 模板与站点的对应关系变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 AND SUM(id = 9914129 AND topic_id = 9914101 AND status = 1) = 1 FROM cms_topic_node WHERE template_id = 9914149), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9914101 终局配置既不是改前也不是改后' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9914149 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('ac69be79530c0a468c7b0627ad0aa136', '9a26679c999bd097f30acd6e816d4f73')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9914101 没有备份(先跑 0_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9914149 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'ac69be79530c0a468c7b0627ad0aa136'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9914101 线索文字变了,题目可能解不开' FROM r17_one WHERE COALESCE((SELECT (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[5].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9914111) = '149f1906ba97dc4187ced7b66b40801d'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[7].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9914113) = '624c3afc8920d46dbc4ec3d279a7851b'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[6].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9914111) = 'a31d0ee66fd2f0d36ba82dd4c00ed391'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.outcomeRules.pass.reply')) USING utf8mb4)) FROM cms_member_template WHERE id = 9914145) = 'e52fec71f7cb5c43c166c8c0f0d06658'), 0) = 0;

UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.accusation.slots', CAST('[{"id":"tell","label":"哪样东西和供词对不上","options":[{"id":"tell_a","label":"湿了一截的袖口","correct":false},{"id":"tell_b","label":"糨糊没干的告示","correct":false},{"id":"tell_c","label":"鞋底没有灰的新皮鞋","correct":true}]},{"id":"aim","label":"泄密的人一直在打听什么","options":[{"id":"aim_a","label":"印刷所在哪条路","correct":true},{"id":"aim_b","label":"夕拾住在哪里","correct":false},{"id":"aim_c","label":"九页稿子藏在哪里","correct":false}]}]' AS JSON),
    '$.accusation.closeHint', JSON_OBJECT('within', 1),
    '$.hintLadder', JSON_ARRAY(JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0]'), '$.level', 1),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[1]'), '$.level', 2),
        JSON_SET(CAST('{"cost":{"points":0},"type":"TEXT","payload":"说自己沿街踩过点的人，鞋底该是什么样？再想想谁一晚上都在问同一个地址。"}' AS JSON), '$.level', 3),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[2]'), '$.level', 4),
        JSON_SET(CAST('{"cost":{"points":0},"type":"ANSWER","payload":"对不上的是鞋底没有灰的新皮鞋；他一直在打听印刷所在哪条路。"}' AS JSON), '$.level', 5),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[3]'), '$.level', 6))),
  update_by = 'r17_l10_l11_20261222', update_time = NOW()
WHERE id = 9914149 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'ac69be79530c0a468c7b0627ad0aa136';

INSERT INTO r17_guard (fail)
SELECT 'A 9914101 改后内容不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9914149 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '9a26679c999bd097f30acd6e816d4f73'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9914101 新增之外的内容被动过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id WHERE m.id = 9914149 AND JSON_REMOVE(m.advanced_config_json, '$.accusation.slots', '$.accusation.closeHint', '$.hintLadder') = JSON_REMOVE(b.advanced_config_json, '$.hintLadder')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9914101 改后:发布版本或发布内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9914101 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- ===== 9915101 《末日寒冬》 模板 9915159(站 9915139):结局选择之前加一道单选题 =====

-- 改前断言(lead 要求):9915101 的已发布运行时配置必须是 NULL,否则整份回滚。

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 改前:已发布运行时配置不是 NULL' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9915101 AND published_theme_runtime_config_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 发布版本或发布内容与预期不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9915101 AND route_mode = 'LINEAR' AND config_version = 3 AND published_config_version = 3 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 模板与站点的对应关系变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 AND SUM(id = 9915139 AND topic_id = 9915101 AND status = 1) = 1 FROM cms_topic_node WHERE template_id = 9915159), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 终局配置既不是改前也不是改后' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9915159 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) IN ('a9ccc72e7a51ec0d45bdaae746f80465', '1c6d04024074f696305d5611b3e95316')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 没有备份(先跑 0_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_template WHERE id = 9915159 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'a9ccc72e7a51ec0d45bdaae746f80465'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 线索文字变了,题目可能解不开' FROM r17_one WHERE COALESCE((SELECT (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(blocks,'$[6].content')) USING utf8mb4)) FROM cms_topic_chapter WHERE id = 9915111) = '763b09388b23304955666097a45e7b53'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.outcomeRules.pass.reply')) USING utf8mb4)) FROM cms_member_template WHERE id = 9915142) = '664811e20c8d4f4326cc4e63e49f12f3'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.classify.items[3].label')) USING utf8mb4)) FROM cms_member_template WHERE id = 9915149) = '8baa7dc40cf8e72ed37bafa67373c8f6'
   AND (SELECT MD5(CONVERT(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json,'$.outcomeRules.pass.reply')) USING utf8mb4)) FROM cms_member_template WHERE id = 9915149) = 'b70ee78547352c963545d96a13f9f69d'), 0) = 0;

UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.qa', CAST('{"enabled":true,"mode":"PICK","multi":false,"title":"按下之前，先在案卷封面写一个名字：把外区的人从保障表上删掉，是谁拍的板？","lead":"四盏绿灯都亮着，先把账记清。","maxTries":0,"reveal":false,"xp":0,"answerText":"","options":[{"id":"meta_a","label":"主控室 顾闻舟","correct":true,"fb":"E-17 是他 03:00 亲自签发的，新保障表右下角也是他的章。"},{"id":"meta_b","label":"调度系统 ECHO","correct":false,"fb":"它是按令截阀。命令先到，阀门后关。"},{"id":"meta_c","label":"防卫队长 陈默","correct":false,"fb":"他封隔门，也是奉命。"},{"id":"meta_d","label":"总工 周启明","correct":false,"fb":"BP-2 旁路规程是他藏留下来的，他留的是生路。"}]}' AS JSON),
    '$.hintLadder', JSON_ARRAY(JSON_SET(CAST('{"cost":{"points":0},"type":"TEXT","payload":"签字的、关阀的、封门的，是三件不同的事。看证据板“拍板决策”那一栏。"}' AS JSON), '$.level', 1),
        JSON_SET(CAST('{"cost":{"points":0},"type":"ANSWER","payload":"顾闻舟。他在 03:00 签发了 E-17 优先令。"}' AS JSON), '$.level', 2),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[0]'), '$.level', 3),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[1]'), '$.level', 4),
        JSON_SET(JSON_EXTRACT(advanced_config_json, '$.hintLadder[2]'), '$.level', 5))),
  update_by = 'r17_l10_l11_20261222', update_time = NOW()
WHERE id = 9915159 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = 'a9ccc72e7a51ec0d45bdaae746f80465'
  AND EXISTS (SELECT 1 FROM cms_topic WHERE id = 9915101 AND published_theme_runtime_config_json IS NULL);

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 改后内容不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template WHERE id = 9915159 AND MD5(CONVERT(CAST(advanced_config_json AS CHAR) USING utf8mb4)) = '1c6d04024074f696305d5611b3e95316'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 新增之外的内容被动过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_member_template m JOIN bak_r17_l10l11_template b ON b.id = m.id WHERE m.id = 9915159 AND JSON_REMOVE(m.advanced_config_json, '$.qa', '$.hintLadder') = JSON_REMOVE(b.advanced_config_json, '$.hintLadder')), 0) = 0;

-- 改后断言(lead 要求):仍然是 NULL,否则整份回滚。

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 改后:已发布运行时配置不是 NULL' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9915101 AND published_theme_runtime_config_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'A 9915101 改后:发布版本或发布内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9915101 AND route_mode = 'LINEAR' AND config_version = 3 AND published_config_version = 3 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
