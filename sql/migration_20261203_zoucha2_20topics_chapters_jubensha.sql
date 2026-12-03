-- ============================================================================
-- 走查2：20 套官方城市剧情主题（9913001–9915101）中文剧本杀风章节标题与导读升级
-- 适用表：cms_topic_chapter（仅更新非结局剧情章，共 68 条；结局章一律保持原样）
-- 幂等性：每条 UPDATE 均按精确主键 WHERE id = <id> AND topic_id = <topic_id> 定位，可重复安全执行。
-- 执行约束：须经 chengyin-db-migrate 只读预检与用户明确授权后执行，禁止直接连库操作。
-- ============================================================================

-- 【只读预检 SELECT（执行前核对 20 套主题 68 条非结局章当前值与行数）】
-- SELECT c.id, c.topic_id, t.name AS topic_name, c.name AS chapter_name, c.description
-- FROM cms_topic_chapter c
-- JOIN cms_topic t ON t.id = c.topic_id
-- WHERE c.topic_id IN (9913001, 9913101, 9913201, 9913301, 9913401, 9913501, 9913601, 9913701, 9913801, 9913901, 9914001, 9914101, 9914201, 9914301, 9914401, 9914501, 9914601, 9914701, 9914801, 9915101)
--   AND c.name NOT LIKE '结局%'
--   AND c.id NOT IN (9914715, 9914716, 9914717, 9914718, 9914719)
-- ORDER BY c.topic_id, c.id;

-- 9913001 夜巡（3 章）
UPDATE cms_topic_chapter SET name = '被涂改的夜巡册', description = '入夜归城，你翻开值守夜巡册，却发现墨迹早被人暗中篡改。巷影晃动，三道各有隐情的身影正逼近。' WHERE id = 9913011 AND topic_id = 9913001;
UPDATE cms_topic_chapter SET name = '旧仓灯下的暗令', description = '一句对不上的暗号，将你引向匿名旧仓与幽深庙门。昏黄灯火下，有人塞来一封根本不是军令的密信。' WHERE id = 9913012 AND topic_id = 9913001;
UPDATE cms_topic_chapter SET name = '西门木桶与新令', description = '西门夜雾沉沉，两只去向成谜的重木桶撞上一道来历不明的新令。夜巡册最后一页空白，正等你落笔。' WHERE id = 9913013 AND topic_id = 9913001;

-- 9913101 密信（4 章）
UPDATE cms_topic_chapter SET name = '外滩背后的密令', description = '临时接头指令被人暗中改写——别去江边，立刻拐进外滩背后的第二排石街，有人正盯着你的背影。' WHERE id = 9913111 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '石墙上的无字码', description = '密信这一页只写解法，不留一个数字。你必须沿外滩第二立面疾行，把密码从百年石墙里逐一读出。' WHERE id = 9913112 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '灰鹭改不掉的窗', description = '对手“灰鹭”设下重重假讯，但钉在老墙与旧志里的字迹无法伪造。你抬头望向两扇窗，母本就在眼前。' WHERE id = 9913113 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '报缝里的回头路', description = '晚报启事真假难辨，每一步都可能是诱饵。你压低帽檐折返旧街，此刻能信的，只有亲眼核过的真相。' WHERE id = 9913114 AND topic_id = 9913101;

-- 9913201 消失的她（3 章）
UPDATE cms_topic_chapter SET name = '十点钟楼失约人', description = '上午十点，你在码头钟楼下等不到阿岚。低头一看，她留在通讯录里的名字，正一笔一笔凭空变浅。' WHERE id = 9913211 AND topic_id = 9913201;
UPDATE cms_topic_chapter SET name = '铜狮与坡道回声', description = '断续电波里终于传来阿岚的声音。你穿过皇后像广场、汇丰铜狮与毕打街，去听她原本想当面说的话。' WHERE id = 9913212 AND topic_id = 9913201;
UPDATE cms_topic_chapter SET name = '大馆门前的守时', description = '奥津已经察觉你的到来，守时人戴宁只能送你到大馆检阅广场。那扇看不见的门，就藏在你读准的字里。' WHERE id = 9913213 AND topic_id = 9913201;

-- 9913301 迟到情书（4 章）
UPDATE cms_topic_chapter SET name = '解放北路八十号', description = '你拆开尘封多年的退信，循着第一段线索站在解放北路80号。一排石柱、窗间金饰与黑牌，悄然开口。' WHERE id = 9913311 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '封河前最后班船', description = '从汇丰石柱走到花旗盾徽与拱窗铁花，你拼出那年入冬封河前的仓促告别，一个真名首次浮出纸面。' WHERE id = 9913312 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '第五十四格航客', description = '你仰头拿一排洋楼拱窗当钟，对照海水洗淡的信纸抬头，航客册第五十四格藏着一段尘封岁数。' WHERE id = 9913313 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '太古洋行无字画', description = '信末留着一幅没有题字的小画。你走到165号太古洋行外墙最后一块黑牌前，迟到半生的信终于等来落款。' WHERE id = 9913314 AND topic_id = 9913301;

-- 9913401 震惊体（3 章）
UPDATE cms_topic_chapter SET name = '离谱头版三连击', description = '你接过满纸惊叹号的“震惊体”草稿，十一条红批触目惊心。先核第一页三条，每一条都离谱得让人发笑。' WHERE id = 9913411 AND topic_id = 9913401;
UPDATE cms_topic_chapter SET name = '神秘大师与短语', description = '你翻到第二页，老岔的标题越起越玄乎，齐大爷发来的核实语音却越来越短。这场闹剧背后到底藏着谁？' WHERE id = 9913412 AND topic_id = 9913401;
UPDATE cms_topic_chapter SET name = '常德道六十九号', description = '最后三条线索将你引向常德道69号。这一回，爱博眼球的老岔竟摘掉所有惊叹号，只留礼拜六三点之约。' WHERE id = 9913413 AND topic_id = 9913401;

-- 9913501 铅字（2 章）
UPDATE cms_topic_chapter SET name = '排字房残页旧闻', description = '从1897走到1925，你捧着四页撕乱洇墨、夹满剪报的手记，穿行五个出版街角，打捞尘封铅字往事。' WHERE id = 9913511 AND topic_id = 9913501;
UPDATE cms_topic_chapter SET name = '一九三二纸灰深', description = '1932年的宝山路与宝源路，手记只剩最后两页，笔迹一页比一页急促。你摸向封底，那把锁的答案就在行末。' WHERE id = 9913512 AND topic_id = 9913501;

-- 9913601 七封信（3 章）
UPDATE cms_topic_chapter SET name = '绿漆信筒前三笺', description = '你拆开退役绿漆信筒，小学徒、老报务员与分拣师傅的三张陌生笔迹，竟不约而同指向外滩那一夜。' WHERE id = 9913611 AND topic_id = 9913601;
UPDATE cms_topic_chapter SET name = '河南路桥钟楼夜', description = '你循着指南针穿过外滩源、踏上河南路桥。邮差与守楼人的只言片语，将你一步步引向巴洛克钟楼。' WHERE id = 9913612 AND topic_id = 9913601;
UPDATE cms_topic_chapter SET name = '第七张未寄邮戳', description = '跨过四川路桥回到南苏州路，第七张明信片上的日期骤然揭开旧夜秘密。周时安欠阿宛的话，该由你续写。' WHERE id = 9913613 AND topic_id = 9913601;

-- 9913701 洋楼怪谈（3 章）
UPDATE cms_topic_chapter SET name = '北安桥下长身兽', description = '外公手记里写满怪事：桥下探出长身兽、路口哑口人影与晴天惊雷。你踏上北安桥，逐页揭开真相。' WHERE id = 9913711 AND topic_id = 9913701;
UPDATE cms_topic_chapter SET name = '饮冰室外红箭头', description = '旧地图上密布的红箭头，究竟在替谁指路？你穿行饮冰室旧宅与意风区广场，怪谈背后人影渐清。' WHERE id = 9913712 AND topic_id = 9913701;
UPDATE cms_topic_chapter SET name = '圆水中央守夜人', description = '外公手记只剩最后两页，一页落在海河长水畔，一页指向圆水池中央。风起水动，你即将直面守夜人。' WHERE id = 9913713 AND topic_id = 9913701;

-- 9913801 蓝宝石（3 章）
UPDATE cms_topic_chapter SET name = '航海日志无戳信', description = '父亲走后一年，航海日志滑出一封无邮戳密信。你还没读完第一页，神秘收藏家秦墨的电话已先一步打来。' WHERE id = 9913811 AND topic_id = 9913801;
UPDATE cms_topic_chapter SET name = '弧形转角暗号诗', description = '信里写歪的押韵、最慢的比赛、弧形转角暗藏的楼名……你沿着河岸疾步破译，抢先一步的秦墨就在前方。' WHERE id = 9913812 AND topic_id = 9913801;
UPDATE cms_topic_chapter SET name = '失踪秦墨与蓝盒', description = '密信只剩最后四页，传说中的蓝盒近在咫尺。可一路死咬你的秦墨却忽然人间蒸发，河风透着异样。' WHERE id = 9913813 AND topic_id = 9913801;

-- 9913901 失忆之夜（4 章）
UPDATE cms_topic_chapter SET name = '中华门下无名簿', description = '你在寒意刺骨的中华门洞醒来，手中值夜簿竟无你姓名。守页人低语：散落的记忆正埋在城南旧路。' WHERE id = 9913911 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '未寄家书唤旧名', description = '一封尘封未寄的家书，突然唤出你遗忘已久的名字。你穿巷过桥，在古老门额与旧迹间步步逼近身世。' WHERE id = 9913912 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '秦淮门扉内外影', description = '门里有人拼命推，门外有人死死抵。灯影摇曳在夫子庙、龙门与秦淮河畔，你必须看清自己站在哪一侧。' WHERE id = 9913913 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '秦淮桥畔归名时', description = '夜色将尽，离真相只剩最后三步。站在秦淮桥边，有一句尘封多年的话，此刻只能由你亲口说出。' WHERE id = 9913914 AND topic_id = 9913901;

-- 9914001 爷爷的画（3 章）
UPDATE cms_topic_chapter SET name = '无名画卷躲雨信', description = '你展开爷爷留下的无名画卷，一封从街巷躲雨写起的旧信，带你循着墨迹走进老城烟火里的第一笔。' WHERE id = 9914011 AND topic_id = 9914001;
UPDATE cms_topic_chapter SET name = '吴山石刻读书人', description = '喧闹街市渐渐留在脚下，你拾级登高，画册翻到山石与读书人那一页——爷爷当年究竟在等谁？' WHERE id = 9914012 AND topic_id = 9914001;
UPDATE cms_topic_chapter SET name = '江山烟火最后一页', description = '画册只剩最后一页，指向能把江、湖与十万家灯火尽收眼底的高处。风过山巅，整幅画的留白等你补全。' WHERE id = 9914013 AND topic_id = 9914001;

-- 9914101 抢稿（3 章）
UPDATE cms_topic_chapter SET name = '天亮前神秘纸条', description = '截稿死线逼近，主稿没来，桌上只留下一张字迹潦草的纸条。离印刷所开机只剩数小时，你必须立刻动身。' WHERE id = 9914111 AND topic_id = 9914101;
UPDATE cms_topic_chapter SET name = '砖缝诗与老门月', description = '你在暗巷砖缝摸出两行藏头诗，又翻出一张画着月亮的老门旧照。是谁在暗中截胡，还是在替你引路？' WHERE id = 9914112 AND topic_id = 9914101;
UPDATE cms_topic_chapter SET name = '开机前最后三页', description = '天际微明，滚筒随时开机。手里只差最后三页原稿，与一句戛然而止的未竟之言——你能在拂晓前抢回吗？' WHERE id = 9914113 AND topic_id = 9914101;

-- 9914201 替身（3 章）
UPDATE cms_topic_chapter SET name = '被剪消失的主角', description = '替身、一人剧组、场记——三张通告单写着同一个名字。陶然低声告诉你：这部片子的主角，被人剪没了。' WHERE id = 9914211 AND topic_id = 9914201;
UPDATE cms_topic_chapter SET name = '零点九秒胶片谜', description = '原本约好的试映突然喊停。你拆开两只片盒，盯紧那零点九秒的异常停顿，一道视线正指向新华路深处。' WHERE id = 9914212 AND topic_id = 9914201;
UPDATE cms_topic_chapter SET name = '五月三日终剪刀', description = '五月三日的加密留言终于抖出第一刀的隐情。胶片还在转动，什么能公之于众，最后一个按钮正等你按下。' WHERE id = 9914213 AND topic_id = 9914201;

-- 9914301 旧物罢工（3 章）
UPDATE cms_topic_chapter SET name = '武夷路旧物辞呈', description = '傍晚六点半，一条取件通知把你叫到武夷路155号。推开门，等你的不是包裹，而是一整摞旧物的罢工辞呈。' WHERE id = 9914311 AND topic_id = 9914301;
UPDATE cms_topic_chapter SET name = '老音响厂谈判夜', description = '阿响在老音响厂门口摆出复工条件，小灯吵着要换岗位，旧录音机里还卡着半句没说完的抱怨——你得挨个安抚。' WHERE id = 9914312 AND topic_id = 9914301;
UPDATE cms_topic_chapter SET name = '弄口涂白的落款', description = '走到武夷路320弄口，最后一份被人涂白落款的辞呈浮出水面。这场离奇罢工的主谋是谁，等你当面拍板。' WHERE id = 9914313 AND topic_id = 9914301;

-- 9914401 陌生同学（3 章）
UPDATE cms_topic_chapter SET name = '同学录陌生末行', description = '毕业十年，聚会名单末行突然多出个没人认得的名字。沈川要删，唐麦要留，十一点群发前你必须上街找证。' WHERE id = 9914411 AND topic_id = 9914401;
UPDATE cms_topic_chapter SET name = '十年前的删除键', description = '你重返当年告别的街角，沈川翻出尘封的导入记录——余白的名字究竟被谁删掉？哪怕凶手是自己，也要查清。' WHERE id = 9914412 AND topic_id = 9914401;
UPDATE cms_topic_chapter SET name = '十一点前的邀请', description = '你站在程予当年拐弯的路口，末行名字的来历终于松口。离十一点群发只剩片刻，这封邀请该怎么发？' WHERE id = 9914413 AND topic_id = 9914401;

-- 9914501 冒牌货（4 章）
UPDATE cms_topic_chapter SET name = '从未说过的答应', description = '手机突然弹出一条你从未发出的“答应”。你从武定路口动身，去重走今晚顾舟冒你之名走过的每一步。' WHERE id = 9914511 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '小群四条时间差', description = '陌生小群里躺着四条精确到分的消息。你盯着屏幕反复核对：那句“好”，究竟说在你犹豫之前还是之后？' WHERE id = 9914512 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '五年前的许可纸', description = '一条根本走不通的诡异路线，一张被当成默许的五年前旧纸条。你步步紧逼，沉默一路的顾舟终于开口。' WHERE id = 9914513 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '最后街角的抉择', description = '走到最后一个街角，替身走过的路到此为止。那些被悄悄代劳的决定，此刻只能由你亲自点头。' WHERE id = 9914514 AND topic_id = 9914501;

-- 9914601 一猫三主（3 章）
UPDATE cms_topic_chapter SET name = '三份寻猫同影谜', description = '弄堂口同时贴出三份寻猫启事，三个截然不同的名字，照片里却像是同一只猫。你决定顺藤摸瓜查个明白。' WHERE id = 9914611 AND topic_id = 9914601;
UPDATE cms_topic_chapter SET name = '长廊与封口纸箱', description = '你穿过弄堂口与安静长廊，撞见一只早已封好胶带的搬家纸箱。三个“猫主”谁在说谎，谁又不肯开口？' WHERE id = 9914612 AND topic_id = 9914601;
UPDATE cms_topic_chapter SET name = '雨夜门楼旧年份', description = '三年前那场大雨的旧照里，顽皮的猫尾巴恰好遮住关键年份。你站到门楼底下，一场迟来的重逢正悄然靠近。' WHERE id = 9914613 AND topic_id = 9914601;

-- 9914701 乐队重聚（4 章）
UPDATE cms_topic_chapter SET name = '四份歌单终版谜', description = '排练前夕，你手里竟冒出四份标着“最终版”的歌单。三个昔日队友集体沉默，末行还留着一行没人签的空白。' WHERE id = 9914711 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '红砖水塔旧裂痕', description = '老厂区的红砖水塔依旧矗立。你翻开三年前散伙那晚的错位记忆，那句轻飘飘的“那算了”背后藏着谁的委屈？' WHERE id = 9914712 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '烟囱下的四轨带', description = '高耸旧烟囱下，三年前的园区登记表与一盘四轨录音同时重见天日。你戴上耳机，错过的真相正在声轨里回响。' WHERE id = 9914713 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '歌单末行留给谁', description = '灯光渐暗，演出倒计时响起。穿行过两座老园区，你终于站在舞台边缘——歌单最后那行空白，究竟留给了谁？' WHERE id = 9914714 AND topic_id = 9914701;

-- 9914801 毕业清仓（3 章）
UPDATE cms_topic_chapter SET name = '老法院神秘买家', description = '石鼓路97号老法院门口，一则偷换概念的毕业清仓广告暗藏猫腻。你迎面撞上的陌生买家，竟手握私人相册。' WHERE id = 9914811 AND topic_id = 9914801;
UPDATE cms_topic_chapter SET name = '十倍疯涨的报价', description = '沿石鼓路骑楼一路往南，旧物报价翻了十倍越涨越离谱。你盯紧交易记录，三个神秘买家竟在同一分钟同时改价。' WHERE id = 9914812 AND topic_id = 9914801;
UPDATE cms_topic_chapter SET name = '龙舟池真假订单', description = '龙舟池北岸海风扑面，编号W03的旧钱包终于指向幕后真身。真假订单水落石出，谁在借清仓向你道别？' WHERE id = 9914813 AND topic_id = 9914801;

-- 9915101 末日寒冬（7 章）
UPDATE cms_topic_chapter SET name = '零下廿八度红警', description = '2043年凌晨3:21，零下28°C暴雪夜。全区广播仍在安抚供热正常，你眼前的7号传感器却疯闪红警。' WHERE id = 9915111 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '雪夜长廊删改录', description = '你迎着风雪穿过静默雕塑群，潜入流动展示长廊。有人刻意倒置了事故档案，你必须亲手拼回真实时间轴。' WHERE id = 9915112 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '冻雨夜负重取舍', description = '冻雨压境、体温急坠。山海关路配给站、石门二路维修站与后勤箱摆在眼前，你背不走全部，只能残酷取舍。' WHERE id = 9915113 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '暴雪中三选一局', description = '暴风雪正面吞没园区，窗口转瞬即逝。西南梅园求救信号、东侧物资拖车、西侧避风固守——你只能选一条路。' WHERE id = 9915114 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '白日计划密档室', description = '你在自然博物馆南侧避风外廊摊开全案卷宗，逐层拆解“白日计划”冰冷决策背后，谁曾暗中留下一线生路。' WHERE id = 9915115 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '第七避难所寒夜', description = '黎明前最刺骨的一小时。你在东廊抢备耗材、穿梭分控箱与南坡标尺之间，全区电网负载正逼近崩溃临界点。' WHERE id = 9915116 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '五点四十终局灯', description = '05:40维护窗口只剩二十分钟，四座终局终端在暴雪雾气中同时亮起。第七避难所的生死，此刻由你落锤。' WHERE id = 9915117 AND topic_id = 9915101;

-- ============================================================================
-- 【执行后只读回读校验 SELECT（新连接回读，确认 68 条非结局章均已生效且结局章未变动）】
-- SELECT c.id, c.topic_id, t.name AS topic_name, c.name AS chapter_name, CHAR_LENGTH(c.name) AS name_len, CHAR_LENGTH(c.description) AS desc_len, c.description
-- FROM cms_topic_chapter c
-- JOIN cms_topic t ON t.id = c.topic_id
-- WHERE c.topic_id IN (9913001, 9913101, 9913201, 9913301, 9913401, 9913501, 9913601, 9913701, 9913801, 9913901, 9914001, 9914101, 9914201, 9914301, 9914401, 9914501, 9914601, 9914701, 9914801, 9915101)
-- ORDER BY c.topic_id, c.id;
-- ============================================================================
