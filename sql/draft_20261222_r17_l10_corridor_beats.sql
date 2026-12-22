-- ⛔ 不要执行(DO NOT RUN):本文件按 12-04 的路线内容写,业主已在 12-19 整体替换了线上内容,两边对不上。
--   守卫保证它在恢复后的内容上 0 行生效;不要为了让它生效去掉或放宽守卫,要用就按线上现行内容重写一份。
-- r17-L10 #11 沿途语音内容槽 · 草稿(draft):3 条线(9913001 夜巡的台词以 L29 为准),文字待业主审(见 docs/delivery/r17/L10-corridor-beats-draft.json)。
-- 只写 cms_topic.journey_story_json.corridorBeats(零 DDL);不改任何现有剧情 / 旁白 / 题目文字(D5)。
-- 守卫:该主题还没有 corridorBeats、且配台词的每一站故事(story_text)仍是写台词时的原文才写;颂歌那条另外要求夜巡仍是 12-04 内容,所以整份在线上现行内容上 0 行;坐标按节点表实时取(GCJ-02,与到站判定同源);重复执行不生效。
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
WHERE t.id = 9920001 AND JSON_EXTRACT(COALESCE(NULLIF(t.journey_story_json, ''), '{}'), '$.corridorBeats') IS NULL
  AND 3 = (SELECT COUNT(*) FROM cms_topic_node n JOIN cms_member_template m ON m.id = n.template_id
    WHERE (n.id = 9920021 AND MD5(COALESCE(m.story_text, '')) = 'a232269dcc242637f5256f893567754f')
       OR (n.id = 9920022 AND MD5(COALESCE(m.story_text, '')) = 'a232269dcc242637f5256f893567754f')
       OR (n.id = 9920023 AND MD5(COALESCE(m.story_text, '')) = 'a232269dcc242637f5256f893567754f'))
  AND EXISTS (SELECT 1 FROM cms_topic_node n JOIN cms_member_template m ON m.id = n.template_id
    WHERE n.id = 9913021 AND MD5(COALESCE(m.story_text, '')) = '37cdc700555447781469053e115d5a34');

-- 9913001 夜巡(台词照抄 L29:docs/delivery/r17/L29-corridor-beats.json,30 条;id / castId / speaker / phase / triggerType 与 L29 一致)
-- castId 是 L29 的提议值(本线还没有人物表),客户端找不到 Cast 时显示 speaker。radiusM / progressMin 只在有值时写键。
UPDATE cms_topic t
JOIN (
  SELECT JSON_ARRAYAGG(JSON_MERGE_PATCH(
           JSON_OBJECT('id', b.bid, 'triggerType', b.trig, 'nodeId', b.nid, 'chapterId', b.cid, 'phase', b.phase,
             'castId', b.cast_id, 'speaker', b.spk, 'lat', CAST(n.latitude AS DECIMAL(10,6)), 'lng', CAST(n.longitude AS DECIMAL(10,6)),
             'cooldownSec', b.cd, 'minAccuracyM', b.acc, 'text', b.txt),
           IF(b.radius IS NULL, JSON_OBJECT(), JSON_OBJECT('radiusM', b.radius)),
           IF(b.pm IS NULL, JSON_OBJECT(), JSON_OBJECT('progressMin', b.pm)))) AS beats, COUNT(*) AS cnt
  FROM (
    SELECT 0 AS ord, 'l29-9913021-approach' AS bid, 9913021 AS nid, 9913011 AS cid, 'approach' AS phase, 'host' AS cast_id, '主播' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '录音开了。前方就是南门城楼，慢慢走过去。' AS txt
    UNION ALL
    SELECT 1 AS ord, 'l29-9913021-arrival' AS bid, 9913021 AS nid, 9913011 AS cid, 'arrival' AS phase, 'zhongbo' AS cast_id, '钟伯' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '到了就停脚。先看墙，再翻册，这是梅姑的规矩。' AS txt
    UNION ALL
    SELECT 2 AS ord, 'l29-9913022-enroute1' AS bid, 9913022 AS nid, 9913011 AS cid, 'enroute' AS phase, 'zhongbo' AS cast_id, '钟伯' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.5 AS pm, '穿城洞靠边走，石板滑，别让夜巡册沾了水。' AS txt
    UNION ALL
    SELECT 3 AS ord, 'l29-9913022-approach' AS bid, 9913022 AS nid, 9913011 AS cid, 'approach' AS phase, 'host' AS cast_id, '主播' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '赖府巷到了。老府门就在前头，脚步放轻。' AS txt
    UNION ALL
    SELECT 4 AS ord, 'l29-9913022-arrival' AS bid, 9913022 AS nid, 9913011 AS cid, 'arrival' AS phase, 'meigu' AS cast_id, '梅姑' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '梅姑字条：门前蹲着什么，你亲眼看了才算数。' AS txt
    UNION ALL
    SELECT 5 AS ord, 'l29-9913023-approach' AS bid, 9913023 AS nid, 9913011 AS cid, 'approach' AS phase, 'zhongbo' AS cast_id, '钟伯' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '别挪步，下一令还在这扇门上。' AS txt
    UNION ALL
    SELECT 6 AS ord, 'l29-9913023-arrival' AS bid, 9913023 AS nid, 9913011 AS cid, 'arrival' AS phase, 'meigu' AS cast_id, '梅姑' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '梅姑字条：抬头。被刮掉的，墙上一个字也不少。' AS txt
    UNION ALL
    SELECT 7 AS ord, 'l29-9913024-enroute1' AS bid, 9913024 AS nid, 9913011 AS cid, 'enroute' AS phase, 'host' AS cast_id, '主播' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.3 AS pm, '沿赖府巷往东门去。巷口有车进出，先停一停再过。' AS txt
    UNION ALL
    SELECT 8 AS ord, 'l29-9913024-enroute2' AS bid, 9913024 AS nid, 9913011 AS cid, 'enroute' AS phase, 'zhongbo' AS cast_id, '钟伯' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.7 AS pm, '第四路，你小时候跟你爹巡过。脚底下还认得吗？' AS txt
    UNION ALL
    SELECT 9 AS ord, 'l29-9913024-approach' AS bid, 9913024 AS nid, 9913011 AS cid, 'approach' AS phase, 'host' AS cast_id, '主播' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '东门快到了。出了门洞，找个不挡路的地方回身站。' AS txt
    UNION ALL
    SELECT 10 AS ord, 'l29-9913024-arrival' AS bid, 9913024 AS nid, 9913011 AS cid, 'arrival' AS phase, 'meigu' AS cast_id, '梅姑' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '梅姑字条：漏写算疏忽，多出来的，你要记牢。' AS txt
    UNION ALL
    SELECT 11 AS ord, 'l29-9913025-enroute1' AS bid, 9913025 AS nid, 9913012 AS cid, 'enroute' AS phase, 'zhongbo' AS cast_id, '钟伯' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.3 AS pm, '折回城里走正街。听见梆子声别慌，是我。' AS txt
    UNION ALL
    SELECT 12 AS ord, 'l29-9913025-enroute2' AS bid, 9913025 AS nid, 9913012 AS cid, 'enroute' AS phase, 'host' AS cast_id, '主播' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.7 AS pm, '正街是城里最直的一条路。走慢些，留意两旁门楣。' AS txt
    UNION ALL
    SELECT 13 AS ord, 'l29-9913025-approach' AS bid, 9913025 AS nid, 9913012 AS cid, 'approach' AS phase, 'zhongbo' AS cast_id, '钟伯' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '前头那扇挂红匾的门，就是今夜的口令。' AS txt
    UNION ALL
    SELECT 14 AS ord, 'l29-9913025-arrival' AS bid, 9913025 AS nid, 9913012 AS cid, 'arrival' AS phase, 'zhongbo' AS cast_id, '钟伯' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '有人托我带话，人不肯露脸。先认匾，再找方向。' AS txt
    UNION ALL
    SELECT 15 AS ord, 'l29-9913026-enroute1' AS bid, 9913026 AS nid, 9913012 AS cid, 'enroute' AS phase, 'anon' AS cast_id, '匿名者' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.5 AS pm, '别回头找我。往前三十来步，红门那儿见。' AS txt
    UNION ALL
    SELECT 16 AS ord, 'l29-9913026-approach' AS bid, 9913026 AS nid, 9913012 AS cid, 'approach' AS phase, 'anon' AS cast_id, '匿名者' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '到红门前，站在街面上，别挡着过路的人。' AS txt
    UNION ALL
    SELECT 17 AS ord, 'l29-9913026-arrival' AS bid, 9913026 AS nid, 9913012 AS cid, 'arrival' AS phase, 'anon' AS cast_id, '匿名者' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '看清那块黑底金字的匾。留张照片，我就信是你。' AS txt
    UNION ALL
    SELECT 18 AS ord, 'l29-9913027-enroute1' AS bid, 9913027 AS nid, 9913012 AS cid, 'enroute' AS phase, 'alian' AS cast_id, '阿廉' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.5 AS pm, '是我，阿廉。往西三十步，台阶下等，别上台阶。' AS txt
    UNION ALL
    SELECT 19 AS ord, 'l29-9913027-approach' AS bid, 9913027 AS nid, 9913012 AS cid, 'approach' AS phase, 'alian' AS cast_id, '阿廉' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '台阶就在前面。站在下面看匾就够了。' AS txt
    UNION ALL
    SELECT 20 AS ord, 'l29-9913027-arrival' AS bid, 9913027 AS nid, 9913012 AS cid, 'arrival' AS phase, 'host' AS cast_id, '主播' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '台阶下风小了些。等人的工夫，先把匾读清。' AS txt
    UNION ALL
    SELECT 21 AS ord, 'l29-9913028-enroute1' AS bid, 9913028 AS nid, 9913012 AS cid, 'enroute' AS phase, 'zhongbo' AS cast_id, '钟伯' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.5 AS pm, '西北村巷窄，贴墙走。梅姑那封信，到了再拆。' AS txt
    UNION ALL
    SELECT 22 AS ord, 'l29-9913028-approach' AS bid, 9913028 AS nid, 9913012 AS cid, 'approach' AS phase, 'meigu' AS cast_id, '梅姑' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '梅姑字条：过了那两块门牌往西，就归第四路。' AS txt
    UNION ALL
    SELECT 23 AS ord, 'l29-9913028-arrival' AS bid, 9913028 AS nid, 9913012 AS cid, 'arrival' AS phase, 'host' AS cast_id, '主播' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '两块旧门牌并排钉在灰墙上。信，可以拆了。' AS txt
    UNION ALL
    SELECT 24 AS ord, 'l29-9913030-enroute1' AS bid, 9913030 AS nid, 9913013 AS cid, 'enroute' AS phase, 'pan' AS cast_id, '潘掌柜' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.5 AS pm, '借过借过，桶沉得很，客官往边上让一让。' AS txt
    UNION ALL
    SELECT 25 AS ord, 'l29-9913030-approach' AS bid, 9913030 AS nid, 9913013 AS cid, 'approach' AS phase, 'host' AS cast_id, '主播' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '西门快到了。出门洞后先退到路边，再回身看拱门。' AS txt
    UNION ALL
    SELECT 26 AS ord, 'l29-9913030-arrival' AS bid, 9913030 AS nid, 9913013 AS cid, 'arrival' AS phase, 'meigu' AS cast_id, '梅姑' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '梅姑字条：人会说话，墙不会。只信你看见的。' AS txt
    UNION ALL
    SELECT 27 AS ord, 'l29-9913031-enroute1' AS bid, 9913031 AS nid, 9913013 AS cid, 'enroute' AS phase, 'zhongbo' AS cast_id, '钟伯' AS spk, 'PROGRESS' AS trig, NULL AS radius, 120 AS cd, 60 AS acc, 0.5 AS pm, '门要落锁了。跟着灯走，脚下有门槛。' AS txt
    UNION ALL
    SELECT 28 AS ord, 'l29-9913031-approach' AS bid, 9913031 AS nid, 9913013 AS cid, 'approach' AS phase, 'alian' AS cast_id, '阿廉' AS spk, 'APPROACH' AS trig, 150 AS radius, 90 AS cd, 80 AS acc, NULL AS pm, '往南侧墙根走几步，那儿有灯，能写字。' AS txt
    UNION ALL
    SELECT 29 AS ord, 'l29-9913031-arrival' AS bid, 9913031 AS nid, 9913013 AS cid, 'arrival' AS phase, 'meigu' AS cast_id, '梅姑' AS spk, 'LANDMARK' AS trig, 35 AS radius, 30 AS cd, 40 AS acc, NULL AS pm, '梅姑字条：最后一页留给你。落笔前，回头望望南门。' AS txt
  ) b JOIN cms_topic_node n ON n.id = b.nid AND n.topic_id = 9913001 AND n.latitude <> '' AND n.longitude <> ''
) x ON x.cnt = 30
SET t.journey_story_json = JSON_SET(COALESCE(NULLIF(t.journey_story_json, ''), '{"schemaVersion":1}'), '$.corridorBeats', x.beats)
WHERE t.id = 9913001 AND JSON_EXTRACT(COALESCE(NULLIF(t.journey_story_json, ''), '{}'), '$.corridorBeats') IS NULL
  AND 10 = (SELECT COUNT(*) FROM cms_topic_node n JOIN cms_member_template m ON m.id = n.template_id
    WHERE (n.id = 9913021 AND MD5(COALESCE(m.story_text, '')) = '37cdc700555447781469053e115d5a34')
       OR (n.id = 9913022 AND MD5(COALESCE(m.story_text, '')) = '7f3845a7db1f7f951dda19cb15b8abc7')
       OR (n.id = 9913023 AND MD5(COALESCE(m.story_text, '')) = '7a8965162ccd6112868fcf5ae580d06b')
       OR (n.id = 9913024 AND MD5(COALESCE(m.story_text, '')) = 'de016eb5f1b73f951d24a6d63cb79faf')
       OR (n.id = 9913025 AND MD5(COALESCE(m.story_text, '')) = 'f97416507e8c2ab92a0a5fa3de68838b')
       OR (n.id = 9913026 AND MD5(COALESCE(m.story_text, '')) = 'f8731d6a3d7e69c17e1c882f02985dbd')
       OR (n.id = 9913027 AND MD5(COALESCE(m.story_text, '')) = 'a09e1176912e246b03f866c584d7a7a2')
       OR (n.id = 9913028 AND MD5(COALESCE(m.story_text, '')) = '6698cc6f9cf53cc1f2f20a96b0250044')
       OR (n.id = 9913030 AND MD5(COALESCE(m.story_text, '')) = '91149c64f904156a457b51e0b648b207')
       OR (n.id = 9913031 AND MD5(COALESCE(m.story_text, '')) = 'fb58ccea2225d7e1cb1aa3f02c70fed0'));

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
WHERE t.id = 9913101 AND JSON_EXTRACT(COALESCE(NULLIF(t.journey_story_json, ''), '{}'), '$.corridorBeats') IS NULL
  AND 9 = (SELECT COUNT(*) FROM cms_topic_node n JOIN cms_member_template m ON m.id = n.template_id
    WHERE (n.id = 9913131 AND MD5(COALESCE(m.story_text, '')) = 'a33bb79fbdb12de064fdca64de8c3b4a')
       OR (n.id = 9913132 AND MD5(COALESCE(m.story_text, '')) = '161294b352c622f5b21ce4d60f2bc4a6')
       OR (n.id = 9913133 AND MD5(COALESCE(m.story_text, '')) = 'bd2da3c696a28e265045b67df964f022')
       OR (n.id = 9913134 AND MD5(COALESCE(m.story_text, '')) = 'cd368d02a428886a4e648d11cff24e1b')
       OR (n.id = 9913135 AND MD5(COALESCE(m.story_text, '')) = '011bd0ff064be97e3342e062b3299b37')
       OR (n.id = 9913136 AND MD5(COALESCE(m.story_text, '')) = 'c2dc8e5abcdf6a0f45d7066e0dbce717')
       OR (n.id = 9913137 AND MD5(COALESCE(m.story_text, '')) = '56536a172e39b162490f9977b169a12f')
       OR (n.id = 9913138 AND MD5(COALESCE(m.story_text, '')) = '921859f898ffd522538933b704d989e6')
       OR (n.id = 9913139 AND MD5(COALESCE(m.story_text, '')) = 'df451dc8199f350859955bfa49717600'));

-- 读回核对(只读):
-- SELECT id, JSON_LENGTH(journey_story_json, '$.corridorBeats') FROM cms_topic WHERE id IN (9920001, 9913001, 9913101);
