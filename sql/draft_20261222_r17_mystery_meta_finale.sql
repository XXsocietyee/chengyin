-- ⛔ 不要执行(DO NOT RUN):本文件按 12-04 的路线内容写,业主已在 12-19 整体替换了线上内容,两边对不上。
--   守卫保证它在恢复后的内容上 0 行生效;不要为了让它生效去掉或放宽守卫,要用就按线上现行内容重写一份。
-- r17 L11 #12 推理终局草案(只读审阅,勿直接上生产):5 条悬疑线终局站加一道 typein 汇总 meta 谜题
-- 机制:终局站模板(现为 branch + outcomeRules v1)补一个 qa TYPE 主玩法;答对后 outcomeRules.pass.nextStepId 进入原分支起点,
--       原终局分支、结局 counter 与 pass.reply 一字不动(D5:不改任何故事 / 旁白文本)。
-- 答案的每个字都取自本路线前面某一站已上线的完成句(outcomeRules.pass.reply = 玩家端 passText),位置写在提示阶梯里;
-- 只新增谜题 / 提示 / 答错回复数据。来源:sql/applied_20261204_overhaul_part1/part2(按文件最新值核对)。
-- 取字守卫:每条 UPDATE 都核对取字那几站的完成句 MD5。完成句被改过(例如 12-19 生产剧情恢复),「第几个汉字」就对不上,
--   这一条不生效 —— 否则玩家会拿到一道解不开的终局题。0 行 = 需要按线上完成句重新出题,不要去掉守卫硬跑。
-- 幂等:WHERE 带 startStepId 与「尚无 qa 段」守卫;回滚段在文末(恢复原 fail.reply / hintLadder、摘掉 qa 与 nextStepId)。
-- 发布前置:新发布闸 BranchChoiceLint(r17 #13,默认关,见 draft_20261222_r17_branch_choice_lint_on.sql)即便打开,对这 5 条终局分支的要求也已满足 —— 选项 SET counter.*,结局按该 counter 判。

-- 预检(只读):
-- SELECT id, JSON_EXTRACT(advanced_config_json,'$.branch.startStepId') s, JSON_EXTRACT(advanced_config_json,'$.qa') qa FROM cms_member_template WHERE id IN (9913129,9913747,9913952,9914150,9915159);

-- 9913101 《沪上密档 1949》 终局站模板 9913129:答案「灰鹭」= 第1站(模板 9913121)完成句第47个汉字「灰」 + 第3站(模板 9913123)完成句第15个汉字「鹭」
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.qa', CAST('{"enabled": true, "mode": "TYPE", "title": "合上卷宗前最后一核：一路伪造假讯、想把你引去江边的对手，代号是什么？", "lead": "把一路上 2 站完成句里藏着的字按站序拼起来。", "answerText": "灰鹭", "maxTries": 0, "xp": 0}' AS JSON),
    '$.hintLadder', CAST('[{"level": 1, "type": "TEXT", "cost": {"points": 0}, "payload": "提示一：答案不在这一站，在你一路读过的完成句里 —— 每站通关后那段话。"}, {"level": 2, "type": "TEXT", "cost": {"points": 0}, "payload": "提示二：依次取第一站完成句的第 47 个汉字、第三站完成句的第 15 个汉字(只数汉字，不算标点、数字和字母)。"}, {"level": 3, "type": "ANSWER", "cost": {"points": 0}, "payload": "答案：灰鹭"}]' AS JSON),
    '$.outcomeRules.pass.nextStepId', 'check_shadow',
    '$.outcomeRules.fail.reply', '还没拼对。回看一路的完成句，按站序把那几个字拼起来。'), update_time = NOW()
  WHERE id = 9913129 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.startStepId')) = 'check_shadow' AND JSON_EXTRACT(advanced_config_json, '$.qa') IS NULL
    AND 2 = (SELECT src.n FROM (SELECT COUNT(*) AS n FROM cms_member_template
      WHERE (id = 9913121 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = 'cbf007a4cf77ef756b2a3e089b5cd40b')
         OR (id = 9913123 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = 'f95067d51869e496862d23394c653db7')) src);

-- 9913701 《津门异闻录》 终局站模板 9913747:答案「红箭头」= 第1站(模板 9913741)完成句第4个汉字「红」 + 第2站(模板 9913742)完成句第18个汉字「箭」 + 第3站(模板 9913743)完成句第45个汉字「头」
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.qa', CAST('{"enabled": true, "mode": "TYPE", "title": "五桩怪谈拆完：外公一路留给你、指向每一页剪报的记号是什么？", "lead": "把一路上 3 站完成句里藏着的字按站序拼起来。", "answerText": "红箭头", "maxTries": 0, "xp": 0}' AS JSON),
    '$.hintLadder', CAST('[{"level": 1, "type": "TEXT", "cost": {"points": 0}, "payload": "提示一：答案不在这一站，在你一路读过的完成句里 —— 每站通关后那段话。"}, {"level": 2, "type": "TEXT", "cost": {"points": 0}, "payload": "提示二：依次取第一站完成句的第 4 个汉字、第二站完成句的第 18 个汉字、第三站完成句的第 45 个汉字(只数汉字，不算标点、数字和字母)。"}, {"level": 3, "type": "ANSWER", "cost": {"points": 0}, "payload": "答案：红箭头"}]' AS JSON),
    '$.outcomeRules.pass.nextStepId', 'r01_look',
    '$.outcomeRules.fail.reply', '还没拼对。回看一路的完成句，按站序把那几个字拼起来。'), update_time = NOW()
  WHERE id = 9913747 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.startStepId')) = 'r01_look' AND JSON_EXTRACT(advanced_config_json, '$.qa') IS NULL
    AND 3 = (SELECT src.n FROM (SELECT COUNT(*) AS n FROM cms_member_template
      WHERE (id = 9913741 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = 'b168ba81201f88eebbbbb82584aee768')
         OR (id = 9913742 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = 'e53d62d2bafefc18a7bf0d9045940889')
         OR (id = 9913743 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = 'e07315d24a112ce3b7249725fe49473b')) src);

-- 9913901 《金陵旧档》 终局站模板 9913952:答案「林小满」= 第3站(模板 9913943)完成句第5个汉字「林」 + 第7站(模板 9913947)完成句第14个汉字「小」 + 第9站(模板 9913949)完成句第50个汉字「满」
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.qa', CAST('{"enabled": true, "mode": "TYPE", "title": "走上文德桥前：那一夜被闩在仓房门里、拍着门板的人是谁？", "lead": "把一路上 3 站完成句里藏着的字按站序拼起来。", "answerText": "林小满", "maxTries": 0, "xp": 0}' AS JSON),
    '$.hintLadder', CAST('[{"level": 1, "type": "TEXT", "cost": {"points": 0}, "payload": "提示一：答案不在这一站，在你一路读过的完成句里 —— 每站通关后那段话。"}, {"level": 2, "type": "TEXT", "cost": {"points": 0}, "payload": "提示二：依次取第三站完成句的第 5 个汉字、第七站完成句的第 14 个汉字、第九站完成句的第 50 个汉字(只数汉字，不算标点、数字和字母)。"}, {"level": 3, "type": "ANSWER", "cost": {"points": 0}, "payload": "答案：林小满"}]' AS JSON),
    '$.outcomeRules.pass.nextStepId', 'bridge_speak',
    '$.outcomeRules.fail.reply', '还没拼对。回看一路的完成句，按站序把那几个字拼起来。'), update_time = NOW()
  WHERE id = 9913952 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.startStepId')) = 'bridge_speak' AND JSON_EXTRACT(advanced_config_json, '$.qa') IS NULL
    AND 3 = (SELECT src.n FROM (SELECT COUNT(*) AS n FROM cms_member_template
      WHERE (id = 9913943 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = '3b3199e482080c4f25eb69f46d3a5c81')
         OR (id = 9913947 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = 'ba5b8dca0dba8d2d4befa9c3267087cf')
         OR (id = 9913949 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = 'afc48eb5d022c9c35755e3b7094313f7')) src);

-- 9914101 《沪上铅字夜话》 终局站模板 9914150:答案「电闸」= 第2站(模板 9914142)完成句第9个汉字「电」 + 第7站(模板 9914147)完成句第37个汉字「闸」
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.qa', CAST('{"enabled": true, "mode": "TYPE", "title": "在圆印前听他开口之前：昨晚十一点被人拉下、掩护主稿被抽走的是什么？", "lead": "把一路上 2 站完成句里藏着的字按站序拼起来。", "answerText": "电闸", "maxTries": 0, "xp": 0}' AS JSON),
    '$.hintLadder', CAST('[{"level": 1, "type": "TEXT", "cost": {"points": 0}, "payload": "提示一：答案不在这一站，在你一路读过的完成句里 —— 每站通关后那段话。"}, {"level": 2, "type": "TEXT", "cost": {"points": 0}, "payload": "提示二：依次取第二站完成句的第 9 个汉字、第七站完成句的第 37 个汉字(只数汉字，不算标点、数字和字母)。"}, {"level": 3, "type": "ANSWER", "cost": {"points": 0}, "payload": "答案：电闸"}]' AS JSON),
    '$.outcomeRules.pass.nextStepId', 'zhou_talk',
    '$.outcomeRules.fail.reply', '还没拼对。回看一路的完成句，按站序把那几个字拼起来。'), update_time = NOW()
  WHERE id = 9914150 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.startStepId')) = 'zhou_talk' AND JSON_EXTRACT(advanced_config_json, '$.qa') IS NULL
    AND 2 = (SELECT src.n FROM (SELECT COUNT(*) AS n FROM cms_member_template
      WHERE (id = 9914142 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = 'd616e0adea23883650d551345c9ce0a2')
         OR (id = 9914147 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = '7b03d74a1dfdee15315b152295ead6af')) src);

-- 9915101 《静安第七避难所》 终局站模板 9915159:答案「林岚」= 第7站(模板 9915147)完成句第16个汉字「林」 + 第9站(模板 9915149)完成句第24个汉字「岚」
UPDATE cms_member_template SET advanced_config_json = JSON_SET(advanced_config_json,
    '$.qa', CAST('{"enabled": true, "mode": "TYPE", "title": "最终落锤之前：在抽热指令底层代码里埋下 BP-2 旁路豁免口的总工程师是谁？", "lead": "把一路上 2 站完成句里藏着的字按站序拼起来。", "answerText": "林岚", "maxTries": 0, "xp": 0}' AS JSON),
    '$.hintLadder', CAST('[{"level": 1, "type": "TEXT", "cost": {"points": 0}, "payload": "提示一：答案不在这一站，在你一路读过的完成句里 —— 每站通关后那段话。"}, {"level": 2, "type": "TEXT", "cost": {"points": 0}, "payload": "提示二：依次取第七站完成句的第 16 个汉字、第九站完成句的第 24 个汉字(只数汉字，不算标点、数字和字母)。"}, {"level": 3, "type": "ANSWER", "cost": {"points": 0}, "payload": "答案：林岚"}]' AS JSON),
    '$.outcomeRules.pass.nextStepId', 'winter_finale',
    '$.outcomeRules.fail.reply', '还没拼对。回看一路的完成句，按站序把那几个字拼起来。'), update_time = NOW()
  WHERE id = 9915159 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.branch.startStepId')) = 'winter_finale' AND JSON_EXTRACT(advanced_config_json, '$.qa') IS NULL
    AND 2 = (SELECT src.n FROM (SELECT COUNT(*) AS n FROM cms_member_template
      WHERE (id = 9915147 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = 'c2e94821689e011a4f1dd8bcdf478809')
         OR (id = 9915149 AND MD5(JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.outcomeRules.pass.reply'))) = '7b9dd8e7d0052ed1cabd0bf8cc665208')) src);


-- ========== 回滚(恢复草案应用前的值) ==========
-- UPDATE cms_member_template SET advanced_config_json = JSON_SET(JSON_REMOVE(advanced_config_json, '$.qa', '$.outcomeRules.pass.nextStepId'),
--     '$.hintLadder', CAST('[{"level": 1, "type": "TEXT", "cost": {"points": 0}, "payload": "提示一：停半步看一眼报童手里的晚报中缝，会解锁第三条反制灰鹭的战术结局。"}, {"level": 2, "type": "TEXT", "cost": {"points": 0}, "payload": "提示二：无论选择静交、末行补注还是反放空饵，都会顺利结案并解锁对应归档结局。"}, {"level": 3, "type": "ANSWER", "cost": {"points": 0}, "payload": "答案：按你的判断完成交接选择即可结案。"}]' AS JSON), '$.outcomeRules.fail.reply', '请选择你的终局交接方式。'), update_time = NOW()
--   WHERE id = 9913129 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.qa.answerText')) = '灰鹭';
-- UPDATE cms_member_template SET advanced_config_json = JSON_SET(JSON_REMOVE(advanced_config_json, '$.qa', '$.outcomeRules.pass.nextStepId'),
--     '$.hintLadder', CAST('[{"level": 1, "type": "TEXT", "cost": {"points": 0}, "payload": "提示一：水池中央石柱顶上立着威尼斯标志性的雕塑——一头生着翅膀的狮子（圣马可飞狮）。"}, {"level": 2, "type": "TEXT", "cost": {"points": 0}, "payload": "提示二：认出飞狮后，强烈建议先点“抽出扉页后的旧照片”，再选择你的终局落笔。"}, {"level": 3, "type": "ANSWER", "cost": {"points": 0}, "payload": "答案：先选“一头生着翅膀的狮子”，再按心意选择任一结论栏结局即可结案。"}]' AS JSON), '$.outcomeRules.fail.reply', '再抬头看一眼圆池中央的石柱顶端，做出你的判断。'), update_time = NOW()
--   WHERE id = 9913747 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.qa.answerText')) = '红箭头';
-- UPDATE cms_member_template SET advanced_config_json = JSON_SET(JSON_REMOVE(advanced_config_json, '$.qa', '$.outcomeRules.pass.nextStepId'),
--     '$.hintLadder', CAST('[{"cost": {"points": 0}, "type": "TEXT", "level": 1, "payload": "直面真相才能翻过循环，逃避或沉默都会让你回到桥头起点。"}, {"cost": {"points": 0}, "type": "TEXT", "level": 2, "payload": "承认锁门事实后，再从三版结局中任选其一即可通关。"}, {"cost": {"points": 0}, "type": "ANSWER", "level": 3, "payload": "先选“那道门是我叫人锁上的”，再选择心仪结局完成本案。"}]' AS JSON), '$.outcomeRules.fail.reply', '桥头的风还在吹，再听一次自己内心的声音。'), update_time = NOW()
--   WHERE id = 9913952 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.qa.answerText')) = '林小满';
-- UPDATE cms_member_template SET advanced_config_json = JSON_SET(JSON_REMOVE(advanced_config_json, '$.qa', '$.outcomeRules.pass.nextStepId'),
--     '$.hintLadder', CAST('[{"cost": {"points": 0}, "type": "TEXT", "level": 1, "payload": "可以先翻开周砚的交接簿了解隐情，也可以直接做出裁决。"}, {"cost": {"points": 0}, "type": "TEXT", "level": 2, "payload": "三个选项对应三版独立结局，没有对错之分。"}, {"cost": {"points": 0}, "type": "ANSWER", "level": 3, "payload": "选择任意一种处置方式即可完成《抢稿》终局。"}]' AS JSON), '$.outcomeRules.fail.reply', '天快亮了，在圆印前替这期周刊做个决定吧。'), update_time = NOW()
--   WHERE id = 9914150 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.qa.answerText')) = '电闸';
-- UPDATE cms_member_template SET advanced_config_json = JSON_SET(JSON_REMOVE(advanced_config_json, '$.qa', '$.outcomeRules.pass.nextStepId'),
--     '$.hintLadder', CAST('[{"cost": {"points": 0}, "type": "TEXT", "level": 1, "payload": "四条终局路线都已通过前序核验，按你的价值观落锤即可。"}, {"cost": {"points": 0}, "type": "TEXT", "level": 2, "payload": "不同选择对应不同终章结局，不存在错误选项。"}, {"cost": {"points": 0}, "type": "ANSWER", "level": 3, "payload": "点击任意一枚终局确认键即可完成《末日寒冬》。"}]' AS JSON), '$.outcomeRules.fail.reply', '倒计时仍在跳动，请在四项终局方案中选择其一。'), update_time = NOW()
--   WHERE id = 9915159 AND JSON_UNQUOTE(JSON_EXTRACT(advanced_config_json, '$.qa.answerText')) = '林岚';
