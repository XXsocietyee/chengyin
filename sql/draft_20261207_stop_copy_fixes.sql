-- draft_20261207_stop_copy_fixes.sql
-- 原型 → 正式 · 玩法通道第二波(xfer/games2):三站的引导文案还在把玩家引向旧的选项问答,改成引向新玩法。
--
-- 背景:draft_20261207_stopgames_content.sql 已把这三站的玩法从「选项问答」换成 连线 / 排序 / 分类,
--   但站点介绍(description)和进站前那段剧情(story_text)还停在旧题上:
--     9913322 迟到情书 · 窗间浮雕的小心思 —— 旧文案收在「花岗岩配古典柱廊不光是为了好看」(旧题:花岗岩想传递什么感觉),新玩法是「门牌号 ↔ 老银行旧址」连线;
--     9913623 七封信 · 海关大楼            —— 旧文案收在「大钟和世界另一端的名钟出自同一家英国老厂」(旧题:哪家制造商),新玩法是「近代邮政四件事」排序;
--     9914325 旧物罢工 · 196 号的梧桐      —— 旧文案收在「米黄色墙面其实大有讲究」(旧题:墙面工艺叫什么),新玩法是「小灯能接哪份工作」分类。
--   业主 2026-12-07 批复(BRIEF-WAVE2「Copy edits for stops 9914325 / 9913322 / 9913623: yes, as draft SQL」)。
--
-- 做什么:只改文案,不碰玩法配置、答案、提示阶梯。
--   cms_member_template.description / story_text(story_text 列 varchar(500),新文案都在 200 字以内)
--   cms_topic_node.description(站点卡上的一句介绍)
--   新文案只说「要做什么」,不带任何答案(门牌与行名的对应、四件事的先后、哪份工作能接都不出现)。
--   站名 / 模板标题(title / name)保持不变:那是地点名,业主要改再说。
--
-- 幂等:每条都是把固定值 SET 回去,重复执行结果相同;WHERE 同时核对 node → template_id 的对应,
--   换过模板的节点不会被误写(0 rows affected)。
--
-- 执行前备份(回滚用):
--   CREATE TABLE bak_20261207_stopcopy_tpl AS SELECT id, description, story_text FROM cms_member_template WHERE id IN (9913342, 9913643, 9914345);
--   CREATE TABLE bak_20261207_stopcopy_node AS SELECT id, description FROM cms_topic_node WHERE id IN (9913322, 9913623, 9914325);
-- 回滚:
--   UPDATE cms_member_template t JOIN bak_20261207_stopcopy_tpl b ON b.id = t.id SET t.description = b.description, t.story_text = b.story_text, t.update_time = NOW();
--   UPDATE cms_topic_node n JOIN bak_20261207_stopcopy_node b ON b.id = n.id SET n.description = b.description;
--
-- 验证:
--   SELECT n.id AS node_id, t.id AS tpl_id, n.description AS node_desc, t.description AS tpl_desc, CHAR_LENGTH(t.story_text) AS story_len, t.story_text
--     FROM cms_topic_node n JOIN cms_member_template t ON t.id = n.template_id
--    WHERE n.id IN (9913322, 9913623, 9914325) ORDER BY n.topic_id;
--   期望:3 行;story_len ≤ 500;文案里不再出现「花岗岩配古典柱廊」「同一家英国老厂」「大有讲究」。
--   再在小程序里各开一站新局,确认进站剧情与新玩法接得上(需设备)。
-- 仅草稿:不要对任何数据库直接执行,由业主审过后改名 applied_ 再上;建议与 draft_20261207_stopgames_content.sql 同批执行。

START TRANSACTION;

-- 迟到情书(topic 9913301)· node 9913322 → template 9913342 · 窗间浮雕的小心思 · 新玩法:连线(门牌号 ↔ 老银行旧址)
UPDATE cms_member_template
   SET description = '对着老编目员的核对单，把解放北路上的门牌号和当年的老银行旧址一一连起来。',
       story_text = '信纸第二段笑着写道：「我不敢在信封上写大名，怕同事拿我打趣，就照着正金窗间那块方方正正的饰板，画了个小圆圈当落款。」\n\n隔着马路细看 80 号立面，厚实的青灰色花岗岩墙面间嵌着精致的金属饰板，历经百年风雨依然沉稳。核对单背面，老编目员又抄了一串门牌号：「这条街上的银行一栋挨一栋，门牌和行名最容易记岔。你顺着路走一遍，替我把号和行对上。」',
       update_time = NOW()
 WHERE id = 9913342 AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9913322 AND template_id = 9913342);
UPDATE cms_topic_node
   SET description = '对着老编目员的核对单，把解放北路上的门牌号和当年的老银行旧址一一连起来。'
 WHERE id = 9913322 AND template_id = 9913342;

-- 七封信(topic 9913601)· node 9913623 → template 9913643 · 海关大楼 · 新玩法:排序(近代邮政四件事的先后)
UPDATE cms_member_template
   SET description = '走到中山东一路 13 号，在海关大钟底下，替老分拣师傅把近代邮政的四件大事排出先后。',
       story_text = '顺着外滩万国建筑群再往北溜达一小段，远远就能看见海关大楼高耸的钟楼。1928 年元旦零点，这座大钟第一次在上海滩敲响，自此成了几代上海人抬头看时间的坐标。\n\n第三张明信片里，老分拣师傅只写了一句：「中国的邮政，是从这座海关里长出来的。」便笺上抄着四件旧事，却一个年份也没写——先后得你来排。',
       update_time = NOW()
 WHERE id = 9913643 AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9913623 AND template_id = 9913643);
UPDATE cms_topic_node
   SET description = '走到中山东一路 13 号，在海关大钟底下，替老分拣师傅把近代邮政的四件大事排出先后。'
 WHERE id = 9913623 AND template_id = 9913643;

-- 旧物罢工(topic 9914301)· node 9914325 → template 9914345 · 196 号的梧桐与洋房皮肤 · 新玩法:分类(小灯能接哪份工作)
UPDATE cms_member_template
   SET description = '漫步到武夷路 196 号的梧桐树下，照着小台灯的三个条件，替它挑一挑新工作。',
       story_text = '离开热闹的 168 号，往 196 号方向走，街道又悄悄安静下来。小台灯跟着你的影子晃悠，一路指着路边的老洋房院墙唠嗑。\n\n走到 196 号梧桐树下，它忽然不晃了，把四张招工卡片摊在你面前：「罢工归罢工，活儿我还是想干的——只是这回得按我的条件来。你替我看看，哪几份能接，哪几份得退回去。」',
       update_time = NOW()
 WHERE id = 9914345 AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9914325 AND template_id = 9914345);
UPDATE cms_topic_node
   SET description = '漫步到武夷路 196 号的梧桐树下，照着小台灯的三个条件，替它挑一挑新工作。'
 WHERE id = 9914325 AND template_id = 9914345;

COMMIT;
