-- draft_20261222_r17_l02_stopgames_reviewed.sql
-- r17 · L02 · 路线图 #14:审过 draft_20261207_stopgames_content.sql 之后的可上版本(取代 12-07 那份,12-07 原文保留不动)。
-- 同样的 14 站、同样的玩法换装(一猫三主 / 迟到情书 / 七封信 / 爷爷的画 / 旧物罢工,qa PICK → hangman/match/sort/classify/qa TYPE),
-- 只做下面这些修正(D5:题面与故事文本不动,只改谜题数据和提示):
--   9914646 / 9913342 / 9913348 / 9913645 / 9914043:L2 原来一次给出全部(或大半)答案,改成只给方法;
--   9914647:L2「30 年代的第一年、整十年份」等于直接给出 1930,改成只指位置;
--   9913642:字池 10 → 16(加入 到/好/京/宁/莫/无 等近似字,c2-P2-3);答错回复原来逐段拆出答案结构,改成中性;
--   9914049:L1 与答错回复把山名因果说反(城隍阁约 2000 年才新建,山名来自供奉周新的城隍庙,c3-E-P0-2)。
-- 守卫加强:除节点 → 模板对应外,再核对 question_name 仍是仓库里已知的线上 PICK 题面(或本草稿的新题面)。
-- 校验:同上(R17WeakRoutesDraftLintTest 对这 14 站逐条跑 AdvancedGameConfigValidator 与单站提示规则)。
--
-- 执行前备份(回滚用):
--   CREATE TABLE bak_20261222_r17_l02_stopgames AS
--     SELECT id, question_name, hint1, hint2, answer_reveal, advanced_config_json FROM cms_member_template WHERE id IN (9913342,9913348,9913349,9913642,9913643,9913645,9914043,9914047,9914049,9914344,9914345,9914642,9914646,9914647);
-- 回滚:同 draft_20261207_stopgames_content.sql 头注(表名换成 bak_20261222_r17_l02_stopgames)。
-- 仅草稿:不要对任何数据库直接执行,由业主审过后改名 applied_ 再上;与 12-07 原稿二选一执行(推荐本份)。
-- 自检复核(D5):4 站(9913342、9913348、9914043、9914345)沿用 12-07 原稿改写过的答对回复,已全部换回线上原文;
--   12-07 原稿 draft_20261207_stopgames_content.sql 仍带这 4 处改写,不要执行原稿。

START TRANSACTION;
-- draft_20261207_stopgames_content.sql
-- 原型 → 正式 · 玩法通道(xfer/games)第 8 项:把原型 web/src/world/stopgames.js 里 5 个主题、14 个站点的「选项问答 → 其它玩法」换装
-- 落到真实模板行 cms_member_template.advanced_config_json(整段替换,沿用 applied_20261204_overhaul_part*.sql 的写法)。
--
-- 做什么:
--   每站把原来的 qa(PICK 选项题)整段换成原型给的那一种玩法段:hangman(逐字猜词,字池模式)/ match(连线)/
--   sort(排序)/ classify(分类)/ qa TYPE(文字问答)。答案(answer / answerOrder / pairs / answer 映射 / answerText)
--   只在这份服务端配置里,公开投影不下发 —— 客户端不带任何答案。
--   同时把 question_name 改成新题面(逐字猜词的题面就读它),hint1 / hint2 / answer_reveal 与新提示阶梯对齐;
--   提示阶梯(TEXT / TEXT / ANSWER,0 积分)与 outcomeRules 的失败回复按新玩法重写(不逐位泄露对错),
--   通过回复能沿用的沿用原句。schemaVersion / mistakeCooldownSec 保持原值(1 / 2)。
--   question_answer 列不动(高级玩法节点不读它)。
--
-- 14 站(主题 · topic · node → template · 站名 · 旧 → 新):
--   一猫三主 topic 9914601 · node 9914622 → template 9914642 · 2 · 永嘉路的老名字 · qa PICK → hangman
--   一猫三主 topic 9914601 · node 9914626 → template 9914646 · 6 · “法国梧桐”其实不姓梧桐？ · qa PICK → match
--   一猫三主 topic 9914601 · node 9914627 → template 9914647 · 7 · 步高里牌楼与 1930 年 · qa PICK → qaText
--   迟到情书 topic 9913301 · node 9913322 → template 9913342 · 2 · 窗间浮雕的小心思 · qa PICK → match
--   迟到情书 topic 9913301 · node 9913328 → template 9913348 · 8 · 渣打为什么曾叫“麦加利” · qa PICK → classify
--   迟到情书 topic 9913301 · node 9913329 → template 9913349 · 9 · 海河封河前的最后一班船 · qa PICK → qaText
--   七封信  topic 9913601 · node 9913622 → template 9913642 · 2 · 外滩七号 · 把世界拉近一条线 · qa PICK → hangman
--   七封信  topic 9913601 · node 9913623 → template 9913643 · 3 · 海关大楼 · 整点响起的江畔大钟 · qa PICK → sort
--   七封信  topic 9913601 · node 9913625 → template 9913645 · 5 · 邮政大楼 · 钟楼顶上的希腊信使 · qa PICK → match
--   爷爷的画 topic 9914001 · node 9914023 → template 9914043 · 3 · 大井巷口的剪刀传奇 · qa PICK → sort
--   爷爷的画 topic 9914001 · node 9914027 → template 9914047 · 7 · 刻在石头上的南宋红头文件 · qa PICK → qaText
--   爷爷的画 topic 9914001 · node 9914029 → template 9914049 · 9 · 为什么老杭州爱叫它“城隍山” · qa PICK → hangman
--   旧物罢工 topic 9914301 · node 9914324 → template 9914344 · 4 · 1984 年的“小飞乐”传奇 · qa PICK → sort
--   旧物罢工 topic 9914301 · node 9914325 → template 9914345 · 5 · 196 号的梧桐与洋房皮肤 · qa PICK → classify
--
-- 幂等:每条都是把固定值 SET 回去,重复执行结果相同;WHERE 同时核对 node → template_id 的对应,
--   模板 id 与节点对不上(换过模板)时该行不更新(0 rows affected),不会误写别的模板。
-- 内容校验:各段已按 AdvancedGameConfigValidator / HangmanGameplay / LetterPoolSupport 的规则逐条核过
--   (题干 ≤200、条目 ≤40 字;排序 2–8 项、连线每侧 2–6 条且一一对应、分类 2–4 类 / 2–10 项且答案全覆盖;
--   逐字猜词 format 槽数 = 答案字数、至少一个空槽、字池 ≤30 且能拼出全部空槽字;问答 TYPE 题干 ≤120、lead ≤60)。
--   上线前仍建议在后台模板编辑页逐条「保存」一次走真校验器。
-- 注意:已开局的会话用的是冻结配置,只有新开的局才会玩到新玩法。
--
-- 执行前备份(回滚用):
--   CREATE TABLE bak_20261207_stopgames_tpl AS
--     SELECT id, question_name, hint1, hint2, answer_reveal, advanced_config_json FROM cms_member_template WHERE id IN (9914642,9914646,9914647,9913342,9913348,9913349,9913642,9913643,9913645,9914043,9914047,9914049,9914344,9914345);
-- 回滚:
--   UPDATE cms_member_template t JOIN bak_20261207_stopgames_tpl b ON b.id = t.id
--     SET t.question_name = b.question_name, t.hint1 = b.hint1, t.hint2 = b.hint2, t.answer_reveal = b.answer_reveal,
--         t.advanced_config_json = b.advanced_config_json, t.update_time = NOW();
--
-- 验证:
--   SELECT n.id AS node_id, t.id AS tpl_id, t.question_name,
--          JSON_KEYS(t.advanced_config_json) AS sections,
--          JSON_EXTRACT(t.advanced_config_json, '$.qa.mode') AS qa_mode
--     FROM cms_topic_node n JOIN cms_member_template t ON t.id = n.template_id
--    WHERE n.id IN (9914622,9914626,9914627,9913322,9913328,9913329,9913622,9913623,9913625,9914023,9914027,9914029,9914324,9914325) ORDER BY n.topic_id, n.sort_id;
--   期望:14 行;JSON_VALID(t.advanced_config_json) = 1;每行 sections 只含一个玩法段
--   (3 行 hangman、3 行 match、3 行 sort、2 行 classify、3 行 qa 且 qa_mode = "TYPE"),外加 schemaVersion / mistakeCooldownSec / hintLadder / outcomeRules。
--   再在小程序里各开一站新局确认玩法与提示阶梯(需设备)。
-- 仅草稿:不要对任何数据库直接执行,由业主审过后改名 applied_ 再上。

START TRANSACTION;

-- 一猫三主（topic 9914601）· node 9914622 · 2 · 永嘉路的老名字 · qa PICK → hangman
UPDATE cms_member_template SET question_name = '补出永嘉路 1943 年以前的老名字', hint1 = '霞飞路是淮海中路，福开森路是武康路，贝当路是衡山路——这三条都不是。', hint2 = '是一串法语人名音译，开头两个字是“西爱”。', answer_reveal = '答案是「西爱咸斯路」。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"hangman":{"enabled":true,"answer":"西爱咸斯路","format":["_","_","_","_","路"],"caseSensitive":false,"inputMode":"pool","pool":["霞","斯","飞","西","当","森","爱","福","咸","贝","开"],"poolShuffle":true},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"霞飞路是淮海中路，福开森路是武康路，贝当路是衡山路——这三条都不是。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"是一串法语人名音译，开头两个字是“西爱”。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"答案是「西爱咸斯路」。"}],"outcomeRules":{"version":1,"pass":{"reply":"记下这个冷知识，下次和朋友走过永嘉路，顺口提一句“西爱咸斯路”，瞬间化身老上海通。前面几分钟就到慎成里弄口了。"},"fail":{"reply":"还差几格。法租界老路名多是法国人名的音译，把霞飞、福开森、贝当这几条先排除掉再拼。"}}}', update_time = NOW()
WHERE id = 9914642 AND question_name IN ('永嘉路建于 1920 年代，1943 年改名之前，它在旧上海法租界里的原名是什么？', '补出永嘉路 1943 年以前的老名字')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9914622 AND template_id = 9914642);
-- 一猫三主（topic 9914601）· node 9914626 · 6 · “法国梧桐”其实不姓梧桐？ · qa PICK → match
UPDATE cms_member_template SET question_name = '抬头看行道树：把树名和它的样子连起来', hint1 = '“法国梧桐”的植物学大名叫悬铃木，名字就藏着它的样子。', hint2 = '先看名字：“悬铃木”就藏着它的样子；剩下三种里，一种是上海市花，一种四季常绿、叶子有香味。', answer_reveal = '悬铃木↔小铃铛球果；银杏↔小扇子叶；香樟↔常绿有清香；白玉兰↔上海市花。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"match":{"enabled":true,"xp":0,"prompt":"抬头看行道树：把树名和它的样子连起来","left":[{"id":"t26_l1","label":"悬铃木"},{"id":"t26_l2","label":"银杏"},{"id":"t26_l3","label":"香樟"},{"id":"t26_l4","label":"白玉兰"}],"right":[{"id":"t26_r3","label":"常绿，叶子小而有清香"},{"id":"t26_r1","label":"枝头垂着小铃铛似的球果"},{"id":"t26_r4","label":"上海市花，春天开大朵白花"},{"id":"t26_r2","label":"叶像小扇子，秋天满树金黄"}],"pairs":[["t26_l1","t26_r1"],["t26_l2","t26_r2"],["t26_l3","t26_r3"],["t26_l4","t26_r4"]]},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"“法国梧桐”的植物学大名叫悬铃木，名字就藏着它的样子。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"先看名字：“悬铃木”就藏着它的样子；剩下三种里，一种是上海市花，一种四季常绿、叶子有香味。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"悬铃木↔小铃铛球果；银杏↔小扇子叶；香樟↔常绿有清香；白玉兰↔上海市花。"}],"outcomeRules":{"version":1,"pass":{"reply":"抬头看看树枝，说不定还能发现几颗晃晃悠悠的小“铃铛”。转到建国西路 170 弄，著名的步高里牌楼就在前面。"},"fail":{"reply":"还有连得不对的。先从最有把握的一条连起：枝头挂着小铃铛的，就是“法国梧桐”。"}}}', update_time = NOW()
WHERE id = 9914646 AND question_name IN ('上海街头随处可见、被大家亲切唤作“法国梧桐”的行道树，它真正的植物学大名是什么？', '抬头看行道树：把树名和它的样子连起来')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9914626 AND template_id = 9914646);
-- 一猫三主（topic 9914601）· node 9914627 · 7 · 步高里牌楼与 1930 年 · qa PICK → qaText
UPDATE cms_member_template SET question_name = '抬头看牌楼：“步高里”旁刻着的建成年份是？', hint1 = '站在牌楼外侧人行道抬头，牌楼正中上方刻着四位阿拉伯数字年份。', hint2 = '数字就刻在“步高里”三个字旁边，四位都是阿拉伯数字；站到牌楼正下方抬头看更清楚。', answer_reveal = '答案是「1930」。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"qa":{"enabled":true,"mode":"TYPE","multi":false,"xp":0,"maxTries":0,"reveal":false,"title":"抬头看牌楼：“步高里”旁刻着的建成年份是？","lead":"填四位数字","answerText":"1930、1930年"},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"站在牌楼外侧人行道抬头，牌楼正中上方刻着四位阿拉伯数字年份。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"数字就刻在“步高里”三个字旁边，四位都是阿拉伯数字；站到牌楼正下方抬头看更清楚。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"答案是「1930」。"}],"outcomeRules":{"version":1,"pass":{"reply":"1930 年的红瓦牌楼至今稳稳立在梧桐树影里，见证了一代又一代街坊的搬来与告别。"},"fail":{"reply":"抬头看步高里牌楼最上方中间位置，那四个数字就在“步高里”三个字旁边。"}}}', update_time = NOW()
WHERE id = 9914647 AND question_name IN ('抬头看牌楼：“步高里”旁刻着的建成年份是？', '抬头看看建国西路 170 弄步高里牌楼正上方，这座经典石库门里弄建成于哪一年？')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9914627 AND template_id = 9914647);
-- 迟到情书（topic 9913301）· node 9913322 · 2 · 窗间浮雕的小心思 · qa PICK → match
UPDATE cms_member_template SET question_name = '核对单：把门牌号和老银行旧址连起来', hint1 = '你现在就站在 80 号对面——这一站的旧址名字写在路牌上。', hint2 = '门牌从南往北越走越大，最北头那一栋是洋行；渣打当年叫麦加利，它的门牌是一个区间。', answer_reveal = '80 号↔横滨正金银行；82 号↔汇丰银行；90 号↔花旗银行；151–153 号↔渣打银行；165 号↔太古洋行。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"match":{"enabled":true,"xp":0,"prompt":"核对单：把门牌号和老银行旧址连起来","left":[{"id":"t22_l1","label":"80 号"},{"id":"t22_l2","label":"82 号"},{"id":"t22_l3","label":"90 号"},{"id":"t22_l4","label":"151–153 号"},{"id":"t22_l5","label":"165 号"}],"right":[{"id":"t22_r4","label":"渣打银行"},{"id":"t22_r2","label":"汇丰银行"},{"id":"t22_r5","label":"太古洋行"},{"id":"t22_r1","label":"横滨正金银行"},{"id":"t22_r3","label":"花旗银行"}],"pairs":[["t22_l1","t22_r1"],["t22_l2","t22_r2"],["t22_l3","t22_r3"],["t22_l4","t22_r4"],["t22_l5","t22_r5"]]},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"你现在就站在 80 号对面——这一站的旧址名字写在路牌上。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"门牌从南往北越走越大，最北头那一栋是洋行；渣打当年叫麦加利，它的门牌是一个区间。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"80 号↔横滨正金银行；82 号↔汇丰银行；90 号↔花旗银行；151–153 号↔渣打银行；165 号↔太古洋行。"}],"outcomeRules":{"version":1,"pass":{"reply":"原来百年老银行的“高冷石头脸”，本质上是当年最高级的品牌广告。怪不得写信的小职员觉得在石柱底下许愿也特别靠谱。"},"fail":{"reply":"还有门牌对错了旧址。先把脚下这一栋（80 号）连上，其余的顺着门牌由小到大往北排。"}}}', update_time = NOW()
WHERE id = 9913342 AND question_name IN ('核对单：把门牌号和老银行旧址连起来', '百年前解放北路的各大银行几乎清一色选用厚重花岗岩与古典柱廊，最主要想向路过的储户传递什么感觉？')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9913322 AND template_id = 9913342);
-- 迟到情书（topic 9913301）· node 9913328 · 8 · 渣打为什么曾叫“麦加利” · qa PICK → classify
UPDATE cms_member_template SET question_name = '这条街上的银行，哪些是“北四行”，哪些是外资？', hint1 = '“北四行”是四家华资银行联营的名号，四个名字都是中文本名。', hint2 = '北四行四家都是华资：名字里有一家带“盐”、一家带“金”；洋行的中文名多是音译或旧时译名。', answer_reveal = '北四行：盐业、金城、中南、大陆银行；外资银行：汇丰、花旗、渣打、横滨正金银行。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"classify":{"enabled":true,"xp":0,"prompt":"这条街上的银行，哪些是“北四行”，哪些是外资？","bins":[{"id":"t28_b1","label":"北四行"},{"id":"t28_b2","label":"外资银行"}],"items":[{"id":"t28_i1","label":"盐业银行"},{"id":"t28_i2","label":"汇丰银行"},{"id":"t28_i3","label":"金城银行"},{"id":"t28_i4","label":"花旗银行"},{"id":"t28_i5","label":"中南银行"},{"id":"t28_i6","label":"渣打银行"},{"id":"t28_i7","label":"大陆银行"},{"id":"t28_i8","label":"横滨正金银行"}],"answer":{"t28_i1":"t28_b1","t28_i2":"t28_b2","t28_i3":"t28_b1","t28_i4":"t28_b2","t28_i5":"t28_b1","t28_i6":"t28_b2","t28_i7":"t28_b1","t28_i8":"t28_b2"}},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"“北四行”是四家华资银行联营的名号，四个名字都是中文本名。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"北四行四家都是华资：名字里有一家带“盐”、一家带“金”；洋行的中文名多是音译或旧时译名。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"北四行：盐业、金城、中南、大陆银行；外资银行：汇丰、花旗、渣打、横滨正金银行。"}],"outcomeRules":{"version":1,"pass":{"reply":"原来老辈人起外号这么接地气——认人不认英文长名，首任经理姓麦加利，银行就叫麦加利。一叫就是一百多年。"},"fail":{"reply":"还有银行放错了阵营。想想哪些名字是中文本名、哪些是洋行的中文译名。"}}}', update_time = NOW()
WHERE id = 9913348 AND question_name IN ('渣打银行在近代中国长期使用“麦加利银行”这一中文名，这个名字的真正由来是？', '这条街上的银行，哪些是“北四行”，哪些是外资？')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9913328 AND template_id = 9913348);
-- 迟到情书（topic 9913301）· node 9913329 · 9 · 海河封河前的最后一班船 · qa PICK → qaText
UPDATE cms_member_template SET question_name = '海河一封河、轮船停航，寄往南方的信只能改走什么路？', hint1 = '水路结冰走不通，自然要换到陆地上走。', hint2 = '不走水路了，邮差改骑马或步行一站站接力。', answer_reveal = '答案是「陆路」。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"qa":{"enabled":true,"mode":"TYPE","multi":false,"xp":0,"maxTries":0,"reveal":false,"title":"海河一封河、轮船停航，寄往南方的信只能改走什么路？","lead":"两个字","answerText":"陆路、走陆路、陆路驿邮"},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"水路结冰走不通，自然要换到陆地上走。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"不走水路了，邮差改骑马或步行一站站接力。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"答案是「陆路」。"}],"outcomeRules":{"version":1,"pass":{"reply":"过去车马慢，海河一结冰，一封信要跟着邮差走上十几天。也许正因为慢，当年人们落笔时才格外认真。"},"fail":{"reply":"轮船停航了，冬天送信只能靠邮差一站站接力——那是哪一种路？两个字。"}}}', update_time = NOW()
WHERE id = 9913349 AND question_name IN ('在铁路尚未全线贯通的近代，每年冬天海河结冰“封河”后，天津发往南方的信件通常怎么送出去？', '海河一封河、轮船停航，寄往南方的信只能改走什么路？')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9913329 AND template_id = 9913349);
-- 七封信（topic 9913601）· node 9913622 · 2 · 外滩七号 · 把世界拉近一条线 · qa PICK → hangman
UPDATE cms_member_template SET question_name = '电报按字算钱：替学徒拍那封六个字的平安电报', hint1 = '拍电报按字计费，六个字要说清：人平安、到了上海、别担心。', hint2 = '开头两个字是“平安”，最后两个字是“勿念”。', answer_reveal = '答案是「平安抵沪勿念」。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"hangman":{"enabled":true,"answer":"平安抵沪勿念","format":["_","_","_","_","_","_"],"caseSensitive":false,"inputMode":"pool","pool":["需","沪","念","挂","平","家","达","勿","安","抵","到","好","京","宁","莫","无"],"poolShuffle":true},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"拍电报按字计费，六个字要说清：人平安、到了上海、别担心。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"开头两个字是“平安”，最后两个字是“勿念”。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"答案是「平安抵沪勿念」。"}],"outcomeRules":{"version":1,"pass":{"reply":"难怪老报务员写明信片都惜字如金——当年拍一封电报按字算钱，“平安抵沪勿念”六个字就够表达满满牵挂了。"},"fail":{"reply":"还没拼对。电报按字算钱，六个字一个都不能多，再核一遍。"}}}', update_time = NOW()
WHERE id = 9913642 AND question_name IN ('1871 年大北电报公司把海底电报线接进上海外滩，当时最轰动的变化是什么？', '电报按字算钱：替学徒拍那封六个字的平安电报')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9913622 AND template_id = 9913642);
-- 七封信（topic 9913601）· node 9913623 · 3 · 海关大楼 · 整点响起的江畔大钟 · qa PICK → sort
UPDATE cms_member_template SET question_name = '替老分拣师傅排一排：近代邮政怎么从海关里长出来', hint1 = '邮政是从海关里“长”出来的，所以管海关的人先上任。', hint2 = '海关试办邮政、印出“大龙”邮票，比光绪帝正式批准开办大清邮政还要早十八年；“客邮”撤销是最后一件。', answer_reveal = '顺序：赫德出任海关总税务司 → 海关试办邮政、印行“大龙”邮票 → 光绪帝批准开办大清邮政 → 在华“客邮”撤销。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"sort":{"enabled":true,"xp":0,"prompt":"替老分拣师傅排一排：近代邮政怎么从海关里长出来（从早到晚，最早放最上）","items":[{"id":"t23_3","label":"光绪帝批准开办大清邮政"},{"id":"t23_1","label":"赫德出任中国海关总税务司"},{"id":"t23_4","label":"在华“客邮”撤销"},{"id":"t23_2","label":"海关试办邮政，印行“大龙”邮票"}],"answerOrder":["t23_1","t23_2","t23_3","t23_4"],"maxAttempts":0},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"邮政是从海关里“长”出来的，所以管海关的人先上任。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"海关试办邮政、印出“大龙”邮票，比光绪帝正式批准开办大清邮政还要早十八年；“客邮”撤销是最后一件。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"顺序：赫德出任海关总税务司 → 海关试办邮政、印行“大龙”邮票 → 光绪帝批准开办大清邮政 → 在华“客邮”撤销。"}],"outcomeRules":{"version":1,"pass":{"reply":"如果恰好赶上整点路过，记得停下来听几秒钟声。沿着外滩继续往北走，很快就能转进更安静的苏州河畔。"},"fail":{"reply":"顺序还有不对的地方。先想谁最早到海关上任，再想“试办”和“正式开办”哪个在前。"}}}', update_time = NOW()
WHERE id = 9913643 AND question_name IN ('上海海关大楼钟楼的大钟，与世界上哪座著名地标大钟出自同一家英国制造商？', '替老分拣师傅排一排：近代邮政怎么从海关里长出来')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9913623 AND template_id = 9913643);
-- 七封信（topic 9913601）· node 9913625 · 5 · 邮政大楼 · 钟楼顶上的希腊信使 · qa PICK → match
UPDATE cms_member_template SET question_name = '抬头看钟楼群像：把神和他的身份连起来', hint1 = '钟楼顶上那位“首席快递员”，手里握着双蛇翼杖。', hint2 = '爱神背着一张小弓；美神身边常画着贝壳或鸽子；手握三叉戟的那位管着大海。', answer_reveal = '赫耳墨斯↔双蛇翼杖信使；厄洛斯↔爱神；阿佛洛狄忒↔美神；波塞冬↔三叉戟管大海。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"match":{"enabled":true,"xp":0,"prompt":"抬头看钟楼群像：把神和他的身份连起来","left":[{"id":"t25_l1","label":"赫耳墨斯"},{"id":"t25_l2","label":"厄洛斯"},{"id":"t25_l3","label":"阿佛洛狄忒"},{"id":"t25_l4","label":"波塞冬"}],"right":[{"id":"t25_r2","label":"爱神"},{"id":"t25_r4","label":"扛着三叉戟管大海"},{"id":"t25_r1","label":"手持双蛇翼杖的信使"},{"id":"t25_r3","label":"美神"}],"pairs":[["t25_l1","t25_r1"],["t25_l2","t25_r2"],["t25_l3","t25_r3"],["t25_l4","t25_r4"]]},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"钟楼顶上那位“首席快递员”，手里握着双蛇翼杖。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"爱神背着一张小弓；美神身边常画着贝壳或鸽子；手握三叉戟的那位管着大海。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"赫耳墨斯↔双蛇翼杖信使；厄洛斯↔爱神；阿佛洛狄忒↔美神；波塞冬↔三叉戟管大海。"}],"outcomeRules":{"version":1,"pass":{"reply":"抬头再看一眼钟楼顶上的赫耳墨斯，旁边还有蒸汽火车与轮船浮雕，把百年前的水陆邮路都刻进了石头里。"},"fail":{"reply":"还有连错的。先连最好认的：手里拿三叉戟的那位管的是大海。"}}}', update_time = NOW()
WHERE id = 9913645 AND question_name IN ('上海邮政大楼钟楼顶上，手持双蛇翼杖、脚踩飞翼凉鞋象征邮递畅通的希腊神话信使是哪一位？', '抬头看钟楼群像：把神和他的身份连起来')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9913625 AND template_id = 9913645);
-- 爷爷的画（topic 9914001）· node 9914023 · 3 · 大井巷口的剪刀传奇 · qa PICK → sort
UPDATE cms_member_template SET question_name = '大井巷一带的老物件，按年代从早到晚排', hint1 = '张小泉当年选址在井边，是为了取井水淬火——所以井一定比剪刀铺早。', hint2 = '剪刀铺创于清初；胡庆余堂是晚清才筹建的；今天看到的鼓楼是后来照原样重建的。', answer_reveal = '顺序：钱塘第一井开凿 → 张小泉剪刀创始 → 胡庆余堂筹建 → 鼓楼照原样重建。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"sort":{"enabled":true,"xp":0,"prompt":"大井巷一带的老物件，按年代从早到晚排（最早放最上）","items":[{"id":"t13_2","label":"张小泉剪刀创始（相传）"},{"id":"t13_4","label":"鼓楼照原样重建"},{"id":"t13_1","label":"钱塘第一井开凿（相传）"},{"id":"t13_3","label":"胡庆余堂筹建"}],"answerOrder":["t13_1","t13_2","t13_3","t13_4"],"maxAttempts":0},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"张小泉当年选址在井边，是为了取井水淬火——所以井一定比剪刀铺早。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"剪刀铺创于清初；胡庆余堂是晚清才筹建的；今天看到的鼓楼是后来照原样重建的。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"顺序：钱塘第一井开凿 → 张小泉剪刀创始 → 胡庆余堂筹建 → 鼓楼照原样重建。"}],"outcomeRules":{"version":1,"pass":{"reply":"原来一把好剪刀背后，藏着半条大井巷的山水机缘。往前再走几步，60 号的老参号墙面也藏着老杭州的做生意哲学。"},"fail":{"reply":"顺序还差一点。先想：剪刀铺为什么要开在井边？井和剪刀谁在前，就清楚了。"}}}', update_time = NOW()
WHERE id = 9914043 AND question_name IN ('大井巷一带的老物件，按年代从早到晚排', '清代老字号“张小泉剪刀”当年选址在大井巷口设铺，除了地段热闹，最看重“钱塘第一井”的什么用处？')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9914023 AND template_id = 9914043);
-- 爷爷的画（topic 9914001）· node 9914027 · 7 · 刻在石头上的南宋红头文件 · qa PICK → qaText
UPDATE cms_member_template SET question_name = '石壁上的纪年“绍兴二十年”，换成公元是哪一年？', hint1 = '“绍兴”是宋高宗的年号，始于 1131 年（绍兴元年）。', hint2 = '绍兴元年是第 1 年，所以第 20 年是 1131 + (20 − 1)。', answer_reveal = '答案是公元「1150」年。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"qa":{"enabled":true,"mode":"TYPE","multi":false,"xp":0,"maxTries":0,"reveal":false,"title":"石壁上的纪年“绍兴二十年”，换成公元是哪一年？","lead":"填四位数字","answerText":"1150、1150年、公元1150年"},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"“绍兴”是宋高宗的年号，始于 1131 年（绍兴元年）。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"绍兴元年是第 1 年，所以第 20 年是 1131 + (20 − 1)。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"答案是公元「1150」年。"}],"outcomeRules":{"version":1,"pass":{"reply":"八百多年前的石头批文至今字迹清晰，古人的“永久云备份”果然够稳。往前走几步，就到了吴山第一峰的林荫道。"},"fail":{"reply":"别直接加 20：绍兴元年（1131 年）已经算第一年了，再往后数十九年。"}}}', update_time = NOW()
WHERE id = 9914047 AND question_name IN ('岩壁上刻着的南宋“尚书省牒”，用今天的话来说，它最接近下面哪一种文件？', '石壁上的纪年“绍兴二十年”，换成公元是哪一年？')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9914027 AND template_id = 9914047);
-- 爷爷的画（topic 9914001）· node 9914029 · 9 · 为什么老杭州爱叫它“城隍山” · qa PICK → hangman
UPDATE cms_member_template SET question_name = '纸鸦上的三个空格：老杭州嘴边的吴山别名', hint1 = '名字来自山上供奉明代清官周新的那座庙——杭州人奉他为守护一城的神。', hint2 = '三个字，第三个字是“山”，前两个字是守城之神的统称。', answer_reveal = '答案是「城隍山」。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"hangman":{"enabled":true,"answer":"城隍山","format":["_","_","_"],"caseSensitive":false,"inputMode":"pool","pool":["桥","隍","御","井","城","断","山","龙","街"],"poolShuffle":true},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"名字来自山上供奉明代清官周新的那座庙——杭州人奉他为守护一城的神。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"三个字，第三个字是“山”，前两个字是守城之神的统称。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"答案是「城隍山」。"}],"outcomeRules":{"version":1,"pass":{"reply":"“游吴山、逛城隍”，老底子杭州人的周末快乐其实很简单：一杯清茶、一阵山风、半天闲话。再往上走一小段石阶，就到终点江湖汇观亭了。"},"fail":{"reply":"还没拼对。山上供着明代清官周新，杭州人奉他为守护一城的神——那种神叫什么？山就跟着叫什么。"}}}', update_time = NOW()
WHERE id = 9914049 AND question_name IN ('纸鸦上的三个空格：老杭州嘴边的吴山别名', '老杭州人口中最常用来称呼吴山的民间俗称是什么？')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9914029 AND template_id = 9914049);
-- 旧物罢工（topic 9914301）· node 9914324 · 4 · 1984 年的“小飞乐”传奇 · qa PICK → sort
UPDATE cms_member_template SET question_name = '把武夷路这四十年的更新年表理顺', hint1 = '股票得先发行，才谈得上拿来送人；厂房得先开始改造，才轮得到敞开。', hint2 = '老厂红火时的两件事在前（1984、1986），城市更新的两件事在后（2021、2024）。', answer_reveal = '顺序：1984 发行“小飞乐” → 1986 赠范尔霖 → 2021 老厂房开始更新 → 2024 向街角敞开。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"sort":{"enabled":true,"xp":0,"prompt":"把武夷路这四十年的更新年表理顺（从早到晚，最早放最上）","items":[{"id":"t24_4","label":"155 号老厂房向街角敞开"},{"id":"t24_2","label":"纽交所董事长范尔霖来沪，获赠一张“小飞乐”"},{"id":"t24_3","label":"155 号老电表厂房开始城市更新"},{"id":"t24_1","label":"飞乐音响向社会公开发行股票“小飞乐”"}],"answerOrder":["t24_1","t24_2","t24_3","t24_4"],"maxAttempts":0},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"股票得先发行，才谈得上拿来送人；厂房得先开始改造，才轮得到敞开。"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"老厂红火时的两件事在前（1984、1986），城市更新的两件事在后（2021、2024）。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"顺序：1984 发行“小飞乐” → 1986 赠范尔霖 → 2021 老厂房开始更新 → 2024 向街角敞开。"}],"outcomeRules":{"version":1,"pass":{"reply":"逛着时髦的红砖园区，脚下竟然站着中国资本市场起步的地方，这种古今反差感正是上海 Citywalk 最迷人的地方。"},"fail":{"reply":"年表还有一格没理顺。每一对里，总是先有“第一次”和“开工”，再有后来。"}}}', update_time = NOW()
WHERE id = 9914344 AND question_name IN ('1984 年，诞生在武夷路 168 号一带的上海飞乐音响公司创下了哪一项全国第一？', '把武夷路这四十年的更新年表理顺')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9914324 AND template_id = 9914344);
-- 旧物罢工（topic 9914301）· node 9914325 · 5 · 196 号的梧桐与洋房皮肤 · qa PICK → classify
UPDATE cms_member_template SET question_name = '对着小灯的条件，哪份新工作能接？', hint1 = '逐条核三项：有没有超过两小时？有没有写明结束时间？关灯是不是小灯自己说了算？', hint2 = '甲一干就是五个小时；丙没写结束时间，还要等主播说收工。', answer_reveal = '能接：乙（90 分钟）、丁（105 分钟）；退回：甲（超过两小时）、丙（没有结束时间）。', advanced_config_json = '{"schemaVersion":1,"mistakeCooldownSec":2,"classify":{"enabled":true,"xp":0,"prompt":"对着小灯的条件，哪份新工作能接？小灯的条件：每次连续工作不超过两小时；开工前写明结束时间；到点自己决定关灯。三条都满足才接。","bins":[{"id":"t325_b1","label":"能接"},{"id":"t325_b2","label":"退回"}],"items":[{"id":"t325_i1","label":"甲 · 应援背景灯 18:00–23:00，到点自己关"},{"id":"t325_i2","label":"乙 · 阅读桌照明 19:00–20:30，到点自己关"},{"id":"t325_i3","label":"丙 · 画画直播灯 20:00 开始，主播说收工才关"},{"id":"t325_i4","label":"丁 · 夜市修补摊照明 21:00–22:45，到点自己关"}],"answer":{"t325_i1":"t325_b2","t325_i2":"t325_b1","t325_i3":"t325_b2","t325_i4":"t325_b1"}},"hintLadder":[{"level":1,"type":"TEXT","cost":{"points":0},"payload":"逐条核三项：有没有超过两小时？有没有写明结束时间？关灯是不是小灯自己说了算？"},{"level":2,"type":"TEXT","cost":{"points":0},"payload":"甲一干就是五个小时；丙没写结束时间，还要等主播说收工。"},{"level":3,"type":"ANSWER","cost":{"points":0},"payload":"能接：乙（90 分钟）、丁（105 分钟）；退回：甲（超过两小时）、丙（没有结束时间）。"}],"outcomeRules":{"version":1,"pass":{"reply":"下次逛上海老马路，一眼认出“拉毛墙”，随口跟同行的朋友科普一句，立马显得很懂行。"},"fail":{"reply":"还有一份放错了。把每份工作对着三条条件逐条核一遍，少一条都得退回。"}}}', update_time = NOW()
WHERE id = 9914345 AND question_name IN ('对着小灯的条件，哪份新工作能接？', '武夷路沿街老洋房外立面最常见的那种带着细腻凹凸颗粒感、耐脏又吸音的传统海派墙面工艺叫什么？')
  AND EXISTS (SELECT 1 FROM cms_topic_node WHERE id = 9914325 AND template_id = 9914345);

COMMIT;
