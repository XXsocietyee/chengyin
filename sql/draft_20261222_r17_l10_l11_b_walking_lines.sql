-- r17 L10:沿途台词 15 条(夜巡 6、密信 6、圣诞颂歌·上海 3)。文字逐字取自审阅页 data.js(版本 1797952136-8ddf),业主 2026-12-22 批准。
-- 未执行。POST_DEPLOY:等 r17 的 jar、小程序和 App 都上线。旧 jar 会把 phase / nodeId / dwellSec / once 剥掉,旧客户端也不看它们:
-- 不会报错,但 r17_n2(到站停 60 秒才说)会一到站就说,r17_m6 会在上一站附近提前说。理由和证据见 sql/r17/README.md 第 5 节。
-- 圣诞颂歌三句的位置按批准的「第 1 / 2 / 3 站之后」落在线上现行顺序上:9920021 → 9920024(选幽灵)→ 9920022 → 9920023。
-- 只在 journey_story_json.corridorBeats 末尾加新台词,原有台词和剧情一字不动;没有配音,只有字幕。
-- 执行:chengyin-db-migrate,必须带 --transaction(整份一个事务)。任何一条守卫不成立 → 1062 报错、错误里写明是哪一条 → 整份回滚,0 行生效。
-- 不要为了让它生效去放宽守卫。重复执行:已是改后内容则改 0 行、守卫照样通过。
-- 不点「发布」、不改版本号;这些路线都是线性路线、没有已发布的路线图,玩家开到这一站时直接读模板。
-- runner: requires=transaction

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
CREATE TEMPORARY TABLE r17_guard (fail VARCHAR(80) NOT NULL PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TEMPORARY TABLE r17_one (id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO r17_one (id) VALUES (1);
INSERT INTO r17_guard (fail) VALUES ('B 9913001 发布版本或发布内容与预期不符'), ('B 9913001 站点顺序或坐标变了'), ('B 9913001 剧情配置既不是改前也不是改后'), ('B 9913001 没有备份(先跑 0_backup)'), ('B 9913001 改后内容不对'), ('B 9913001 台词之外的内容被动过'), ('B 9913001 改后:发布版本或发布内容变了'), ('B 9913101 发布版本或发布内容与预期不符'), ('B 9913101 站点顺序或坐标变了'), ('B 9913101 剧情配置既不是改前也不是改后'), ('B 9913101 没有备份(先跑 0_backup)'), ('B 9913101 改后内容不对'), ('B 9913101 台词之外的内容被动过'), ('B 9913101 改后:发布版本或发布内容变了'), ('B 9920001 发布版本或发布内容与预期不符'), ('B 9920001 站点顺序或坐标变了'), ('B 9920001 剧情配置既不是改前也不是改后'), ('B 9920001 没有备份(先跑 0_backup)'), ('B 9920001 改后内容不对'), ('B 9920001 台词之外的内容被动过'), ('B 9920001 改后:发布版本或发布内容变了');

-- ===== 9913001 《夜巡》:+6 条,共 10 条 =====

INSERT INTO r17_guard (fail)
SELECT 'B 9913001 发布版本或发布内容与预期不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913001 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913001 站点顺序或坐标变了' FROM r17_one WHERE COALESCE(((SELECT MD5(GROUP_CONCAT(CONCAT_WS('|', n.id, TRIM(n.latitude), TRIM(n.longitude)) ORDER BY c.sort_id, n.sort_id, n.id SEPARATOR ';')) FROM cms_topic_node n LEFT JOIN cms_topic_chapter c ON c.id = n.chapter_id WHERE n.topic_id = 9913001 AND n.status = 1) = 'e109c168ac1f9710e7c7501c1fe4bb72'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913001 剧情配置既不是改前也不是改后' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913001 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) IN ('007fa11a5145629bbc074560c2f62840', 'b55cdea957cb23c5be94a7c733f6f7de')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913001 没有备份(先跑 0_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_topic WHERE id = 9913001 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) = '007fa11a5145629bbc074560c2f62840'), 0) = 0;

UPDATE cms_topic SET journey_story_json = JSON_SET(journey_story_json, '$.corridorBeats', JSON_MERGE_PRESERVE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), CAST('[
{"id":"r17_n1","triggerType":"LANDMARK","nodeId":9913021,"phase":"enroute","speaker":"旁白","text":"今晚的路，就从脚下这片石板走起。一步一步来，墙不会跑。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":22.593962,"lng":114.513578,"radiusM":20},
{"id":"r17_n2","triggerType":"LANDMARK","nodeId":9913024,"phase":"station","speaker":"旁白","text":"不急。墙在这儿站了几百年，多看一会儿，它还在。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":22.595897,"lng":114.514386,"radiusM":25,"dwellSec":60},
{"id":"r17_n3","triggerType":"LANDMARK","nodeId":9913026,"phase":"enroute","speaker":"旁白","text":"照着罗盘那一头走，三十来步就到。脚步放轻些。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":22.595346,"lng":114.51276,"radiusM":18},
{"id":"r17_n4","triggerType":"LANDMARK","nodeId":9913027,"phase":"enroute","speaker":"旁白","text":"册子先合上。庙门台阶在西边，三十来步。他说当面讲，那就当面听。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":22.595236,"lng":114.512619,"radiusM":18},
{"id":"r17_n5","triggerType":"LANDMARK","nodeId":9913028,"phase":"enroute","speaker":"旁白","text":"那封信还没拆。梅姑说过，到了村巷再看。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":22.595149,"lng":114.512398,"radiusM":18},
{"id":"r17_n6","triggerType":"LANDMARK","nodeId":9913031,"phase":"enroute","speaker":"旁白","text":"城门落了锁，剩下的路不长。沿城墙往南走几步，那边有灯。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":22.594369,"lng":114.511389,"radiusM":18}
]' AS JSON))),
  update_by = 'r17_l10_l11_20261222', update_time = NOW()
WHERE id = 9913001 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) = '007fa11a5145629bbc074560c2f62840';

INSERT INTO r17_guard (fail)
SELECT 'B 9913001 改后内容不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913001 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) = 'b55cdea957cb23c5be94a7c733f6f7de'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913001 台词之外的内容被动过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id WHERE m.id = 9913001 AND JSON_REMOVE(m.journey_story_json, '$.corridorBeats') = JSON_REMOVE(b.journey_story_json, '$.corridorBeats')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913001 改后:发布版本或发布内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913001 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- ===== 9913101 《密信》:+6 条,共 11 条 =====

INSERT INTO r17_guard (fail)
SELECT 'B 9913101 发布版本或发布内容与预期不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913101 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913101 站点顺序或坐标变了' FROM r17_one WHERE COALESCE(((SELECT MD5(GROUP_CONCAT(CONCAT_WS('|', n.id, TRIM(n.latitude), TRIM(n.longitude)) ORDER BY c.sort_id, n.sort_id, n.id SEPARATOR ';')) FROM cms_topic_node n LEFT JOIN cms_topic_chapter c ON c.id = n.chapter_id WHERE n.topic_id = 9913101 AND n.status = 1) = 'd30ea47a255d82c08bc6ca6f127bed55'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913101 剧情配置既不是改前也不是改后' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913101 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) IN ('97c8442addafaa21da7ac35a36eb86b2', '6238c8286434cbdae6e9f72ed968ddba')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913101 没有备份(先跑 0_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_topic WHERE id = 9913101 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) = '97c8442addafaa21da7ac35a36eb86b2'), 0) = 0;

UPDATE cms_topic SET journey_story_json = JSON_SET(journey_story_json, '$.corridorBeats', JSON_MERGE_PRESERVE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), CAST('[
{"id":"r17_m1","triggerType":"LANDMARK","nodeId":9913131,"phase":"enroute","speaker":"1949暗线旁白","text":"晚报收好了。先不看字，先看路口站着的几栋楼。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":31.23496,"lng":121.48724,"radiusM":25},
{"id":"r17_m2","triggerType":"LANDMARK","nodeId":9913133,"phase":"enroute","speaker":"1949暗线旁白","text":"再过一个路口。他教过你：别人说的先放一边，先看。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":31.23659,"lng":121.48686,"radiusM":30},
{"id":"r17_m3","triggerType":"LANDMARK","nodeId":9913135,"phase":"enroute","speaker":"1949暗线旁白","text":"信上说，到北京东路口再停。走得稳一点，路还长。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":31.23982,"lng":121.48757,"radiusM":35},
{"id":"r17_m4","triggerType":"LANDMARK","nodeId":9913137,"phase":"enroute","speaker":"1949暗线旁白","text":"往北走几步，再转过身来，整面墙就都看得见了。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":31.24168,"lng":121.48742,"radiusM":18},
{"id":"r17_m5","triggerType":"LANDMARK","nodeId":9913138,"phase":"enroute","speaker":"1949暗线旁白","text":"楼看完了。前面那条街很安静，找面红砖墙，把那一页摊开。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":31.2416,"lng":121.4879,"radiusM":40},
{"id":"r17_m6","triggerType":"LANDMARK","nodeId":9913139,"phase":"enroute","speaker":"1949暗线旁白","text":"绕了半个圈，又走回这一带。脚步别乱，快到了。","cooldownSec":90,"minAccuracyM":50,"once":true,"lat":31.2399,"lng":121.48785,"radiusM":30}
]' AS JSON))),
  update_by = 'r17_l10_l11_20261222', update_time = NOW()
WHERE id = 9913101 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) = '97c8442addafaa21da7ac35a36eb86b2';

INSERT INTO r17_guard (fail)
SELECT 'B 9913101 改后内容不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913101 AND MD5(CONVERT(CAST(journey_story_json AS CHAR) USING utf8mb4)) = '6238c8286434cbdae6e9f72ed968ddba'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913101 台词之外的内容被动过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id WHERE m.id = 9913101 AND JSON_REMOVE(m.journey_story_json, '$.corridorBeats') = JSON_REMOVE(b.journey_story_json, '$.corridorBeats')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9913101 改后:发布版本或发布内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9913101 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL AND published_theme_runtime_config_json IS NULL), 0) = 0;

-- ===== 9920001 《圣诞颂歌 · 上海》:+3 条,共 3 条 =====

INSERT INTO r17_guard (fail)
SELECT 'B 9920001 发布版本或发布内容与预期不符' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9920001 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9920001 站点顺序或坐标变了' FROM r17_one WHERE COALESCE(((SELECT GROUP_CONCAT(n.id ORDER BY c.sort_id, n.sort_id, n.id SEPARATOR ',') FROM cms_topic_node n LEFT JOIN cms_topic_chapter c ON c.id = n.chapter_id WHERE n.topic_id = 9920001 AND n.status = 1) = '9920021,9920024,9920022,9920023'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9920001 剧情配置既不是改前也不是改后' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9920001 AND MD5(CONVERT(CAST(COALESCE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), CAST('[]' AS JSON)) AS CHAR) USING utf8mb4)) IN ('d751713988987e9331980363e24189ce', 'dbaef8a0ba3ba448b4aa95ad65f5e9d0')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9920001 没有备份(先跑 0_backup)' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM bak_r17_l10l11_topic WHERE id = 9920001 AND MD5(CONVERT(CAST(COALESCE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), CAST('[]' AS JSON)) AS CHAR) USING utf8mb4)) = 'd751713988987e9331980363e24189ce'), 0) = 0;

UPDATE cms_topic SET journey_story_json = JSON_SET(journey_story_json, '$.corridorBeats', CAST('[
{"id":"r17_x1","triggerType":"PROGRESS","nodeId":9920021,"phase":"after","speaker":"旁白","text":"灯亮着，针叶上有光。万斯那天从树下走过，连头都没有抬。","cooldownSec":90,"minAccuracyM":50,"once":true,"progressMin":0.25},
{"id":"r17_x2","triggerType":"PROGRESS","nodeId":9920024,"phase":"after","speaker":"旁白","text":"手冷的话，找个亮着灯的地方坐下。下一个幽灵还在路上，不急。","cooldownSec":90,"minAccuracyM":50,"once":true,"progressMin":0.5},
{"id":"r17_x3","triggerType":"PROGRESS","nodeId":9920022,"phase":"after","speaker":"旁白","text":"夜快过去了，灯还亮着。屋角里好像有人在等你。","cooldownSec":90,"minAccuracyM":50,"once":true,"progressMin":0.75}
]' AS JSON)),
  update_by = 'r17_l10_l11_20261222', update_time = NOW()
WHERE id = 9920001 AND MD5(CONVERT(CAST(COALESCE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), CAST('[]' AS JSON)) AS CHAR) USING utf8mb4)) = 'd751713988987e9331980363e24189ce';

INSERT INTO r17_guard (fail)
SELECT 'B 9920001 改后内容不对' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9920001 AND MD5(CONVERT(CAST(COALESCE(JSON_EXTRACT(journey_story_json, '$.corridorBeats'), CAST('[]' AS JSON)) AS CHAR) USING utf8mb4)) = 'dbaef8a0ba3ba448b4aa95ad65f5e9d0'), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9920001 台词之外的内容被动过' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic m JOIN bak_r17_l10l11_topic b ON b.id = m.id WHERE m.id = 9920001 AND JSON_REMOVE(m.journey_story_json, '$.corridorBeats') = JSON_REMOVE(b.journey_story_json, '$.corridorBeats')), 0) = 0;

INSERT INTO r17_guard (fail)
SELECT 'B 9920001 改后:发布版本或发布内容变了' FROM r17_one WHERE COALESCE((SELECT COUNT(*) = 1 FROM cms_topic WHERE id = 9920001 AND route_mode = 'LINEAR' AND config_version = 1 AND published_config_version = 1 AND published_route_graph_json IS NULL), 0) = 0;

DROP TEMPORARY TABLE IF EXISTS r17_guard, r17_one;
