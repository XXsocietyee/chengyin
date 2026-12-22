-- r17-L10 #11 沿途语音内容槽 · 草稿(draft):3 条线 × 每站 2 条,文字待业主审(见 docs/delivery/r17/L10-corridor-beats-draft.json)。
-- 只写 cms_topic.journey_story_json.corridorBeats(零 DDL);不改任何现有剧情 / 旁白 / 题目文字(D5)。
-- 守卫:该主题还没有 corridorBeats 才写;坐标按节点表实时取(GCJ-02,与到站判定同源);重复执行不生效。
-- 未经业主确认不得在生产执行。音频为空:审定后在编辑器里生成配音或上传录音。

-- 9920001 圣诞颂歌 · 上海
UPDATE cms_topic t
JOIN (
  SELECT JSON_ARRAYAGG(JSON_OBJECT('id', b.bid, 'triggerType', 'LANDMARK', 'nodeId', b.nid, 'phase', b.phase,
           'lat', CAST(n.latitude AS DECIMAL(10,6)), 'lng', CAST(n.longitude AS DECIMAL(10,6)),
           'radiusM', b.radius, 'minAccuracyM', 60, 'text', b.txt)) AS beats, COUNT(*) AS cnt
  FROM (
    SELECT 0 AS ord, 'r17l10-9920021-e' AS bid, 9920021 AS nid, 'enroute' AS phase, 120 AS radius, '雾快散了。前面灯最亮的那片街角，就是马利的鬼魂要你等的地方。慢一点走，别错过任何一棵树。' AS txt
    UNION ALL
    SELECT 1 AS ord, 'r17l10-9920021-a' AS bid, 9920021 AS nid, 'after' AS phase, 80 AS radius, '第一棵树记下了。顺着南京西路走下去，下一个幽灵已经在灯底下等你。' AS txt
    UNION ALL
    SELECT 2 AS ord, 'r17l10-9920022-e' AS bid, 9920022 AS nid, 'enroute' AS phase, 120 AS radius, '现在之灵喜欢热闹。听，人声越来越近了，它就在人群里看着你。' AS txt
    UNION ALL
    SELECT 3 AS ord, 'r17l10-9920022-a' AS bid, 9920022 AS nid, 'after' AS phase, 80 AS radius, '这一棵也找到了。把刚才看见的那一家人记在心里，最后一段路，会有一个不说话的身影陪你。' AS txt
    UNION ALL
    SELECT 4 AS ord, 'r17l10-9920023-e' AS bid, 9920023 AS nid, 'enroute' AS phase, 120 AS radius, '最后一段了。未来之灵不说话，只抬起一只手，指向前面那片更亮的光。' AS txt
    UNION ALL
    SELECT 5 AS ord, 'r17l10-9920023-a' AS bid, 9920023 AS nid, 'after' AS phase, 80 AS radius, '三棵树都找齐了。今晚的故事还没讲完，找个暖和的地方坐下，听它说完吧。' AS txt
  ) b JOIN cms_topic_node n ON n.id = b.nid AND n.topic_id = 9920001 AND n.latitude <> '' AND n.longitude <> ''
) x ON x.cnt = 6
SET t.journey_story_json = JSON_SET(COALESCE(NULLIF(t.journey_story_json, ''), '{"schemaVersion":1}'), '$.corridorBeats', x.beats)
WHERE t.id = 9920001 AND JSON_EXTRACT(COALESCE(NULLIF(t.journey_story_json, ''), '{}'), '$.corridorBeats') IS NULL;

-- 9913001 大鹏所城海防悬案播客
UPDATE cms_topic t
JOIN (
  SELECT JSON_ARRAYAGG(JSON_OBJECT('id', b.bid, 'triggerType', 'LANDMARK', 'nodeId', b.nid, 'phase', b.phase,
           'lat', CAST(n.latitude AS DECIMAL(10,6)), 'lng', CAST(n.longitude AS DECIMAL(10,6)),
           'radiusM', b.radius, 'minAccuracyM', 60, 'text', b.txt)) AS beats, COUNT(*) AS cnt
  FROM (
    SELECT 0 AS ord, 'r17l10-9913021-e' AS bid, 9913021 AS nid, 'enroute' AS phase, 120 AS radius, '城门的影子已经能看见了。抄本上的第一处破绽，就藏在你待会儿抬头看到的地方。' AS txt
    UNION ALL
    SELECT 1 AS ord, 'r17l10-9913021-a' AS bid, 9913021 AS nid, 'after' AS phase, 80 AS radius, '第一令破了。把笔记收好，下一处在赖府门前，三张夹页在等人认领。' AS txt
    UNION ALL
    SELECT 2 AS ord, 'r17l10-9913022-e' AS bid, 9913022 AS nid, 'enroute' AS phase, 120 AS radius, '前面就是赖府。三张夹页，三个嫌疑人，先别下结论，看清门口守着的是什么。' AS txt
    UNION ALL
    SELECT 3 AS ord, 'r17l10-9913022-a' AS bid, 9913022 AS nid, 'after' AS phase, 80 AS radius, '夹页配上了主人。别走远，门上那块旧匾，有一个字被人刮掉了。' AS txt
    UNION ALL
    SELECT 4 AS ord, 'r17l10-9913023-e' AS bid, 9913023 AS nid, 'enroute' AS phase, 120 AS radius, '还在赖府门口。这一次不看门，看门上头的老匾，记得从右往左读。' AS txt
    UNION ALL
    SELECT 5 AS ord, 'r17l10-9913023-a' AS bid, 9913023 AS nid, 'after' AS phase, 80 AS radius, '府号补上了。接下来去东门，六条夜巡记录，真假参半。' AS txt
    UNION ALL
    SELECT 6 AS ord, 'r17l10-9913024-e' AS bid, 9913024 AS nid, 'enroute' AS phase, 120 AS radius, '东门快到了。站正了再看，石墙会替你分辨哪条夜巡记录是编的。' AS txt
    UNION ALL
    SELECT 7 AS ord, 'r17l10-9913024-a' AS bid, 9913024 AS nid, 'after' AS phase, 80 AS radius, '多出来的那个年份，你已经知道它是怎么来的了。下一处在正街，记得带上罗盘。' AS txt
    UNION ALL
    SELECT 8 AS ord, 'r17l10-9913025-e' AS bid, 9913025 AS nid, 'enroute' AS phase, 120 AS radius, '正街到了。先找那块红底的横匾，再把罗盘拿出来。' AS txt
    UNION ALL
    SELECT 9 AS ord, 'r17l10-9913025-a' AS bid, 9913025 AS nid, 'after' AS phase, 80 AS radius, '暗线指向了旧粮仓。顺着它走，那扇红门就是匿名者留下的接头凭证。' AS txt
    UNION ALL
    SELECT 10 AS ord, 'r17l10-9913026-e' AS bid, 9913026 AS nid, 'enroute' AS phase, 120 AS radius, '红门就在前面。这一站不用解，只要把门和门匾一起收进镜头。' AS txt
    UNION ALL
    SELECT 11 AS ord, 'r17l10-9913026-a' AS bid, 9913026 AS nid, 'after' AS phase, 80 AS radius, '凭证存好了。还剩两站，一处在庙门台阶下，一处在西北村巷。' AS txt
    UNION ALL
    SELECT 12 AS ord, 'r17l10-9913027-e' AS bid, 9913027 AS nid, 'enroute' AS phase, 120 AS radius, '听得见海风了吗？庙门的台阶下，是出海人世代抬头的地方。' AS txt
    UNION ALL
    SELECT 13 AS ord, 'r17l10-9913027-a' AS bid, 9913027 AS nid, 'after' AS phase, 80 AS radius, '庙名确认了。最后一程去西北村巷，梅姑的家书在那里。' AS txt
    UNION ALL
    SELECT 14 AS ord, 'r17l10-9913028-e' AS bid, 9913028 AS nid, 'enroute' AS phase, 120 AS radius, '巷子窄了，灯也暗了。名单和家书都在这里，把四件旧事按先后排好。' AS txt
    UNION ALL
    SELECT 15 AS ord, 'r17l10-9913028-a' AS bid, 9913028 AS nid, 'after' AS phase, 80 AS radius, '夜巡册的真相揭开了。三更的城墙记得一切，谢谢你陪它把这一夜走完。' AS txt
  ) b JOIN cms_topic_node n ON n.id = b.nid AND n.topic_id = 9913001 AND n.latitude <> '' AND n.longitude <> ''
) x ON x.cnt = 16
SET t.journey_story_json = JSON_SET(COALESCE(NULLIF(t.journey_story_json, ''), '{"schemaVersion":1}'), '$.corridorBeats', x.beats)
WHERE t.id = 9913001 AND JSON_EXTRACT(COALESCE(NULLIF(t.journey_story_json, ''), '{}'), '$.corridorBeats') IS NULL;

-- 9913101 1949 外滩背街谍战播客
UPDATE cms_topic t
JOIN (
  SELECT JSON_ARRAYAGG(JSON_OBJECT('id', b.bid, 'triggerType', 'LANDMARK', 'nodeId', b.nid, 'phase', b.phase,
           'lat', CAST(n.latitude AS DECIMAL(10,6)), 'lng', CAST(n.longitude AS DECIMAL(10,6)),
           'radiusM', b.radius, 'minAccuracyM', 60, 'text', b.txt)) AS beats, COUNT(*) AS cnt
  FROM (
    SELECT 0 AS ord, 'r17l10-9913131-e' AS bid, 9913131 AS nid, 'enroute' AS phase, 120 AS radius, '离开江边了，灰鹭还跟着你。前面路口四个角，有一对楼像照镜子一样站着。' AS txt
    UNION ALL
    SELECT 1 AS ord, 'r17l10-9913131-a' AS bid, 9913131 AS nid, 'after' AS phase, 80 AS radius, '方向定下来了。别停，去工部局街区，那里有一边被人涂掉了。' AS txt
    UNION ALL
    SELECT 2 AS ord, 'r17l10-9913132-e' AS bid, 9913132 AS nid, 'enroute' AS phase, 120 AS radius, '工部局街区到了。留意哪一边干净得不自然，那就是被涂掉的地方。' AS txt
    UNION ALL
    SELECT 3 AS ord, 'r17l10-9913132-a' AS bid, 9913132 AS nid, 'after' AS phase, 80 AS radius, '涂掉的一边找回来了。下一处是红礼拜堂，号外是假的，窗户不会说谎。' AS txt
    UNION ALL
    SELECT 4 AS ord, 'r17l10-9913133-e' AS bid, 9913133 AS nid, 'enroute' AS phase, 120 AS radius, '红砖礼拜堂就在前面。先看窗，再看手里的号外，哪里对不上，一眼就知道。' AS txt
    UNION ALL
    SELECT 5 AS ord, 'r17l10-9913133-a' AS bid, 9913133 AS nid, 'after' AS phase, 80 AS radius, '假号外拆穿了。接下来三条马路，从南往北数，密电就排在路名里。' AS txt
    UNION ALL
    SELECT 6 AS ord, 'r17l10-9913134-e' AS bid, 9913134 AS nid, 'enroute' AS phase, 120 AS radius, '这一段要数路。三条马路，从南往北，一条都不能漏。' AS txt
    UNION ALL
    SELECT 7 AS ord, 'r17l10-9913134-a' AS bid, 9913134 AS nid, 'after' AS phase, 80 AS radius, '密电排好了。有些路后来换了名字，下一站把新旧名对上。' AS txt
    UNION ALL
    SELECT 8 AS ord, 'r17l10-9913135-e' AS bid, 9913135 AS nid, 'enroute' AS phase, 120 AS radius, '眼前这条路，以前不叫这个名字。对照表上缺的那一格，在等你填。' AS txt
    UNION ALL
    SELECT 9 AS ord, 'r17l10-9913135-a' AS bid, 9913135 AS nid, 'after' AS phase, 80 AS radius, '对照表补齐了。虎丘路二十号快到了，博物院的旧名在那里等你。' AS txt
    UNION ALL
    SELECT 10 AS ord, 'r17l10-9913136-e' AS bid, 9913136 AS nid, 'enroute' AS phase, 120 AS radius, '虎丘路二十号。抬头看看，这栋楼最早叫什么，它自己会告诉你。' AS txt
    UNION ALL
    SELECT 11 AS ord, 'r17l10-9913136-a' AS bid, 9913136 AS nid, 'after' AS phase, 80 AS radius, '旧名记下了。下一站要用眼睛对账：两扇窗，一条边界。' AS txt
    UNION ALL
    SELECT 12 AS ord, 'r17l10-9913137-e' AS bid, 9913137 AS nid, 'enroute' AS phase, 120 AS radius, '停一下，比一比这两扇窗。边界就在它们中间，凭眼睛，不凭记忆。' AS txt
    UNION ALL
    SELECT 13 AS ord, 'r17l10-9913137-a' AS bid, 9913137 AS nid, 'after' AS phase, 80 AS radius, '账对平了。圆明园路上，第十六号密页还没人取走。' AS txt
    UNION ALL
    SELECT 14 AS ord, 'r17l10-9913138-e' AS bid, 9913138 AS nid, 'enroute' AS phase, 120 AS radius, '圆明园路到了。这条路不长，第十六号密页就在这一段。' AS txt
    UNION ALL
    SELECT 15 AS ord, 'r17l10-9913138-a' AS bid, 9913138 AS nid, 'after' AS phase, 80 AS radius, '密页到手。最后一站是滇池路窄街，进去之前，回头看三秒。' AS txt
    UNION ALL
    SELECT 16 AS ord, 'r17l10-9913139-e' AS bid, 9913139 AS nid, 'enroute' AS phase, 120 AS radius, '窄街到了。灰鹭跟了你一路，现在，回头三秒。' AS txt
    UNION ALL
    SELECT 17 AS ord, 'r17l10-9913139-a' AS bid, 9913139 AS nid, 'after' AS phase, 80 AS radius, '甩掉了。九处石墙铁证都在你手里，一九四九年的这一夜，你走完了。' AS txt
  ) b JOIN cms_topic_node n ON n.id = b.nid AND n.topic_id = 9913101 AND n.latitude <> '' AND n.longitude <> ''
) x ON x.cnt = 18
SET t.journey_story_json = JSON_SET(COALESCE(NULLIF(t.journey_story_json, ''), '{"schemaVersion":1}'), '$.corridorBeats', x.beats)
WHERE t.id = 9913101 AND JSON_EXTRACT(COALESCE(NULLIF(t.journey_story_json, ''), '{}'), '$.corridorBeats') IS NULL;

-- 读回核对(只读):
-- SELECT id, JSON_LENGTH(journey_story_json, '$.corridorBeats') FROM cms_topic WHERE id IN (9920001, 9913001, 9913101);
