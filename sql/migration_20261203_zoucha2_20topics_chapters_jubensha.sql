-- 走查2：20 套官方城市剧情主题（9913001–9915101）68 个非结局章节剧本杀标题与导读重写
-- 2026-12-03 R3：去掉感叹号语气 + 打破章节标题结构雷同，与 topic-story-copy.js 100% 同步
-- 仅更新非结局章节，不触碰结局章（name LIKE '结局%'）

-- 1) 只读预检（执行前确认命中 68 条且无结局章）：
-- SELECT id, topic_id, name, LEFT(description, 40) AS preview FROM cms_topic_chapter WHERE topic_id IN (9913001,9913101,9913201,9913301,9913401,9913501,9913601,9913701,9913801,9913901,9914001,9914101,9914201,9914301,9914401,9914501,9914601,9914701,9914801,9915101) AND name NOT LIKE '结局%' ORDER BY topic_id, id;

START TRANSACTION;

-- Topic 9913001
UPDATE cms_topic_chapter SET name = '被涂改的夜巡册', description = '入夜归城，你翻开值守夜巡册，墨迹竟被人连夜篡改。暗巷影子晃动，三道各怀杀机的身影正朝你逼近。' WHERE id = 9913011 AND topic_id = 9913001;
UPDATE cms_topic_chapter SET name = '非军令', description = '一句对不上的死口令，将你逼向匿名旧仓与阴沉庙门。残灯晃动间，有人塞来一封根本不是军令的密信。' WHERE id = 9913012 AND topic_id = 9913001;
UPDATE cms_topic_chapter SET name = '西门重桶', description = '西门寒雾锁城，两只去向成谜的重木桶撞上一道来历不明的急令。夜巡册最后一页空白，正等你落笔。' WHERE id = 9913013 AND topic_id = 9913001;

-- Topic 9913101
UPDATE cms_topic_chapter SET name = '“别去江边”', description = '临时接头指令遭人篡改，你只能放弃江边，急拐进外滩背后第二排石街。暗处已有盯梢的目光锁死你的背影。' WHERE id = 9913111 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '石墙无字', description = '密信此页只给解法，不留一字明码。你必须沿外滩第二立面疾行，在暴露前把数字从百年石墙里逐一抠出。' WHERE id = 9913112 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '两扇高窗', description = '劲敌“灰鹭”设下连环假讯，但钉在石墙与史志里的铁证无法篡改。你抬头锁死两扇高窗，真母本近在咫尺。' WHERE id = 9913113 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '晚报中缝', description = '晚报启事步步皆饵，走错一步便万劫不复。你压低帽檐折返旧街，此刻唯能信的，只有你亲眼核死的铁证。' WHERE id = 9913114 AND topic_id = 9913101;

-- Topic 9913201
UPDATE cms_topic_chapter SET name = '十点钟楼', description = '上午十点，海风吹过码头钟楼，阿岚没有赴约。你低头翻开通讯录，她的名字正像褪色墨水般一笔一笔变浅。' WHERE id = 9913211 AND topic_id = 9913201;
UPDATE cms_topic_chapter SET name = '毕打街回声', description = '断续声波里终于飘来阿岚的嗓音。你穿过皇后像广场、汇丰铜狮与毕打街坡道，去拾她原本想当面讲的心事。' WHERE id = 9913212 AND topic_id = 9913201;
UPDATE cms_topic_chapter SET name = '检阅广场', description = '奥津已察觉你的脚步，守时人戴宁只能陪你走到大馆检阅广场。那扇看不见的门，就藏在你轻声读准的字句里。' WHERE id = 9913213 AND topic_id = 9913201;

-- Topic 9913301
UPDATE cms_topic_chapter SET name = '解放北路80号', description = '你展开泛黄退信，循着第一段字迹停在解放北路80号。一排石柱、窗间金饰与黑牌，像老电影般缓缓开口。' WHERE id = 9913311 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '封河前最后一班船', description = '从汇丰石柱漫步到花旗盾徽与拱窗铁花，你拼出那年入冬封河前的匆忙道别，一个温柔真名首次浮上纸面。' WHERE id = 9913312 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '第五十四格', description = '你仰头把一排洋楼拱窗当作旧时钟，对照海水洗淡的信纸抬头，航客册第五十四格里折着一段被藏起的岁数。' WHERE id = 9913313 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '太古洋行', description = '信尾画着一幅没有题字的小画。你走到165号太古洋行最后一块黑牌前，这封走了半生的信终于等来落款。' WHERE id = 9913314 AND topic_id = 9913301;

-- Topic 9913401
UPDATE cms_topic_chapter SET name = '十一条红批', description = '你接过老岔写满“震惊体”的草稿，十一条红批看得哭笑不得。先去核对第一页三条，看看他到底多能编。' WHERE id = 9913411 AND topic_id = 9913401;
UPDATE cms_topic_chapter SET name = '语音越听越短', description = '翻到第二页，老岔的标题越吹越神，齐大爷的核实语音却从一分钟缩成三个字。你憋着笑顺着街角继续拆台。' WHERE id = 9913412 AND topic_id = 9913401;
UPDATE cms_topic_chapter SET name = '常德道69号', description = '最后三条全扎在常德道69号。最爱博眼球的老岔居然把夸张词全删了，只约你礼拜六三点——这回有真话？' WHERE id = 9913413 AND topic_id = 9913401;

-- Topic 9913501
UPDATE cms_topic_chapter SET name = '排字房', description = '从1897漫步到1925，你捧着四页洇墨夹报的手记，走过五个出版街角，细细打捞铅字里的光阴。' WHERE id = 9913511 AND topic_id = 9913501;
UPDATE cms_topic_chapter SET name = '1932的纸灰', description = '走到1932年的宝山路与宝源路，手记只剩两页，字迹一页比一页仓促。你抚过封底，锁孔的答案就停在行末。' WHERE id = 9913512 AND topic_id = 9913501;

-- Topic 9913601
UPDATE cms_topic_chapter SET name = '绿漆信筒', description = '你拆开退役绿漆信筒，小学徒、老报务员与分拣师傅三幅笔迹各异，笔尖却温柔地指向外滩的同一个夜晚。' WHERE id = 9913611 AND topic_id = 9913601;
UPDATE cms_topic_chapter SET name = '过两座桥', description = '你顺着指南针穿过外滩源、踏上河南路桥。弄堂邮差与守楼人的零星话语，将你引向河畔那座巴洛克钟楼。' WHERE id = 9913612 AND topic_id = 9913601;
UPDATE cms_topic_chapter SET name = '今日邮戳', description = '跨过四川路桥回到南苏州路，第七张明信片上的日期轻轻揭开旧夜心事。周时安欠阿宛的尾句，由你温柔续完。' WHERE id = 9913613 AND topic_id = 9913601;

-- Topic 9913701
UPDATE cms_topic_chapter SET name = '北安桥下', description = '外公手记字字诡谲：桥下探出长身兽、路口哑口黑影、晴天骤雷。你踏上北安桥，要在夜色里逐页戳破怪谈。' WHERE id = 9913711 AND topic_id = 9913701;
UPDATE cms_topic_chapter SET name = '饮冰室红箭头', description = '旧地图上密布的红箭头究竟引向何处？你穿行饮冰室旧宅与意风区广场，怪谈迷雾背后，真影正悄然逼近。' WHERE id = 9913712 AND topic_id = 9913701;
UPDATE cms_topic_chapter SET name = '圆水守夜人', description = '手记仅剩最后两页，一页压在海河长水畔，一页直指圆水池中央。夜风骤紧，水波震颤，守夜人就在你眼前。' WHERE id = 9913713 AND topic_id = 9913701;

-- Topic 9913801
UPDATE cms_topic_chapter SET name = '无戳信', description = '父亲走后一年，旧航海日志滑出一封无邮戳的信。你刚展平第一页，收藏家秦墨意味深长的电话已先一步响起。' WHERE id = 9913811 AND topic_id = 9913801;
UPDATE cms_topic_chapter SET name = '歪韵诗', description = '一句故意写歪的押韵、一场最慢的赛程、藏在弧形转角的楼名……你迎着河风逐行破译，秦墨的背影就在前头。' WHERE id = 9913812 AND topic_id = 9913801;
UPDATE cms_topic_chapter SET name = '晚风与蓝盒', description = '信纸只剩最后四页，传说里的蓝盒近在眼前。可一路抢先的秦墨忽然失踪，你站在晚风里，琴声透着几分惆怅。' WHERE id = 9913813 AND topic_id = 9913801;

-- Topic 9913901
UPDATE cms_topic_chapter SET name = '中华门洞', description = '你在阴冷刺骨的中华门洞惊醒，掌中值夜簿竟抹去了你的姓名。守页人低声问你：敢不敢去城南旧路寻回散页？' WHERE id = 9913911 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '未寄家书', description = '一封尘封未寄的家书忽然喊出你遗忘的名字。你疾步穿巷过桥，在古老门额与残迹间逼近被掩埋的身世真相。' WHERE id = 9913912 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '门内与门外', description = '门里有人拼死往外推，门外有人死死抵住门闩。灯影摇曳在夫子庙与秦淮河畔，你必须看清自己站在哪一侧。' WHERE id = 9913913 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '天亮归名', description = '夜雾将散，破局只剩最后三步。立在秦淮桥头，有一句封锁百年的真相，此刻唯你能亲口念出、斩断循环。' WHERE id = 9913914 AND topic_id = 9913901;

-- Topic 9914001
UPDATE cms_topic_chapter SET name = '躲雨那封信', description = '你轻轻展开爷爷的无名画卷，一封从街巷躲雨写起的温热旧信，领着你走进杭州老城烟火气里的第一抹淡墨。' WHERE id = 9914011 AND topic_id = 9914001;
UPDATE cms_topic_chapter SET name = '吴山石阶', description = '把热闹街市留在脚下，你迎着树影拾级登高。画册翻到山石与读书人那一页，风里像藏着爷爷当年轻声的笑。' WHERE id = 9914012 AND topic_id = 9914001;
UPDATE cms_topic_chapter SET name = '十万家灯火', description = '画册翻到最后一页，指向能把江湖与十万家烟火一起收进眼底的山巅。你迎风驻足，替爷爷补上最暖的那笔留白。' WHERE id = 9914013 AND topic_id = 9914001;

-- Topic 9914101
UPDATE cms_topic_chapter SET name = '开机前夜', description = '印刷所凌晨开机在即，主稿却凭空消失，桌上只留一张潦草字条。倒计时滴答作响，你抓起外衣立刻冲入夜色。' WHERE id = 9914111 AND topic_id = 9914101;
UPDATE cms_topic_chapter SET name = '砖缝藏头', description = '你在暗巷砖缝摸出两行藏头急诗，又翻出画着月亮的老门旧照。暗中到底是谁在截胡，还是有人冒死替你引路？' WHERE id = 9914112 AND topic_id = 9914101;
UPDATE cms_topic_chapter SET name = '最后三页', description = '天际泛白，滚筒随时启动。手里只差最后三页原稿与一句未竟之言——你能在巡捕封街前抢回全部真相吗？' WHERE id = 9914113 AND topic_id = 9914101;

-- Topic 9914201
UPDATE cms_topic_chapter SET name = '三张通告单', description = '替身、一人剧组、场记——三张旧通告单落着同一个名字。陶然压低声音告诉你：这部片子的主角，被人剪没了。' WHERE id = 9914211 AND topic_id = 9914201;
UPDATE cms_topic_chapter SET name = '0.9秒', description = '原本约好的试映突然熄灯喊停。你拆开两只铁片盒，凝视那零点九秒的停顿，一道取景视线正飘向新华路深处。' WHERE id = 9914212 AND topic_id = 9914201;
UPDATE cms_topic_chapter SET name = '五月三日', description = '五月三日的加密留言揭开了第一刀的隐衷。胶片还在暗室轻转，什么值得被看见，最后一个按钮由你亲手交还。' WHERE id = 9914213 AND topic_id = 9914201;

-- Topic 9914301
UPDATE cms_topic_chapter SET name = '武夷路155号', description = '傍晚六点半，取件通知把你叫到武夷路155号。推开门哪有什么包裹，是一整摞气鼓鼓的旧物联名罢工辞呈。' WHERE id = 9914311 AND topic_id = 9914301;
UPDATE cms_topic_chapter SET name = '罢工清单', description = '阿响在老音响厂门口叉腰谈条件，小灯嚷着要换清闲岗，旧录音机还卡着半句牢骚——你得挨个哄好这群小祖宗。' WHERE id = 9914312 AND topic_id = 9914301;
UPDATE cms_topic_chapter SET name = '被涂白的落款', description = '走到武夷路320弄口，最后一张被涂白落款的辞呈探出头来。这场可爱罢工的“工头”是谁，等你笑眯眯拍板。' WHERE id = 9914313 AND topic_id = 9914301;

-- Topic 9914401
UPDATE cms_topic_chapter SET name = '名单末行', description = '毕业十年聚会名单末行突然多出个陌生名字，群里吵作一团。沈川要删、唐麦要留，十一点前你得上街找实锤。' WHERE id = 9914411 AND topic_id = 9914401;
UPDATE cms_topic_chapter SET name = '导入记录', description = '你拐回当年散伙的街角，沈川翻出陈年导入记录——余白到底被谁删的？嘴硬如他，哪怕怪自己也得查个明白。' WHERE id = 9914412 AND topic_id = 9914401;
UPDATE cms_topic_chapter SET name = '十一点之前', description = '站到程予当年拐弯的路口，末行名字的来历终于瞒不住了。离十一点群发只剩几分钟，这封邀请你打算怎么发？' WHERE id = 9914413 AND topic_id = 9914401;

-- Topic 9914501
UPDATE cms_topic_chapter SET name = '“答应”', description = '手机突然蹦出一条你根本没发过的“答应”，尴尬来得猝不及防。你赶去武定路口，先复盘顾舟今晚干了什么。' WHERE id = 9914511 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '小群里的替身', description = '陌生小群里四条消息精确到分钟，全在替你热心肠。你盯着屏幕直挠头：那句“好”，到底是抢在你前还是后？' WHERE id = 9914512 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '五年前的纸条', description = '路线越走越离谱，还翻出一张五年前被他当成“授权书”的旧纸条。你把顾舟堵在街角，看他还能怎么解释。' WHERE id = 9914513 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '这回我自己说', description = '走到最后一个街角，替身代跑业务到此打烊。那些被顾舟自作主张接下的局，现在轮到你亲自来拍板收场。' WHERE id = 9914514 AND topic_id = 9914501;

-- Topic 9914601
UPDATE cms_topic_chapter SET name = '三张启事', description = '弄堂口同时贴出三张寻猫启事，名字起得花样百出，照片里却都是同一只肥猫。你决定替这位干饭选手查查岗。' WHERE id = 9914611 AND topic_id = 9914601;
UPDATE cms_topic_chapter SET name = '封口纸箱', description = '你穿过晒太阳的弄堂口和安静长廊，遇见一只贴好胶带的搬家纸箱。三位铲屎官各有小九九，谁在偷偷藏心事？' WHERE id = 9914612 AND topic_id = 9914601;
UPDATE cms_topic_chapter SET name = '雨里的猫尾巴', description = '三年前那场雨的旧照里，调皮的猫尾巴刚好挡住年份。你走到门楼底下避雨，一场软乎乎的重逢正蹦跶着靠近。' WHERE id = 9914613 AND topic_id = 9914601;

-- Topic 9914701
UPDATE cms_topic_chapter SET name = '四份“最终版”', description = '排练前夕冒出四份“最终版”歌单，三个嘴硬队友集体装哑巴。末行还空着一格，你拎起吉他决定先去挨个敲门。' WHERE id = 9914711 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '“那算了”', description = '老厂区红砖水塔还在，三年前散伙那晚的气话却卡到现在。你重走排练路，要把那句“那算了”翻个底朝天。' WHERE id = 9914712 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '四轨带', description = '旧烟囱下翻出三年前的登记表和四轨录音带。你戴上耳机，鼓点一响，当年嘴硬没说出口的心事全涌了出来。' WHERE id = 9914713 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '留白的那一行', description = '舞台灯光渐亮，演出倒计时已经敲响。跑完两座老园区，你站上台口——歌单最后那行空白，今晚到底留给谁？' WHERE id = 9914714 AND topic_id = 9914701;

-- Topic 9914801
UPDATE cms_topic_chapter SET name = '相册', description = '石鼓路97号老法院门口，你的清仓广告被人玩起了文字游戏。更离谱的是，面前陌生买家居然掏出了私人相册。' WHERE id = 9914811 AND topic_id = 9914801;
UPDATE cms_topic_chapter SET name = '十倍起拍', description = '沿着石鼓路骑楼往南追，破旧闲置的报价蹭蹭翻了十倍。你一查后台乐了：三个买家竟卡着同一分钟抬价。' WHERE id = 9914812 AND topic_id = 9914801;
UPDATE cms_topic_chapter SET name = '龙舟池收件人', description = '吹着龙舟池北岸的海风，编号W03的旧钱包终于暴露了神秘收件人。真假订单一算清，谁在借清仓跟你耍花枪？' WHERE id = 9914813 AND topic_id = 9914801;

-- Topic 9915101
UPDATE cms_topic_chapter SET name = '红警03:21', description = '2043年03:21，零下28°C暴雪压城。全区广播仍在维稳，你眼前的7号传感器却亮起刺目红警。' WHERE id = 9915111 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '倒置的档案', description = '你顶着暴雪冲过静默雕塑群，潜入展示长廊。有人恶意倒置了事故档案，你必须在失温前抢回真实时间轴。' WHERE id = 9915112 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '负重取舍', description = '冻雨砸落、体温急坠。山海关路配给站、石门二路维修站与后勤箱摆在面前，背不走全部，你只能冷酷取舍。' WHERE id = 9915113 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '暴风雪三岔口', description = '暴风雪正面撕裂园区，生存窗口转瞬即逝。西南梅园求救、东侧物资车、西侧避风固守——你只能赌一条命路。' WHERE id = 9915114 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '白日计划', description = '你在自然博物馆南廊摊开绝密卷宗，逐层剥开“白日计划”冰冷算计——是谁在牺牲名单外暗留了一线活口？' WHERE id = 9915115 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '电网临界', description = '黎明前最致命的一小时。你在东廊抢备耗材、疾奔分控箱与南坡标尺之间，全区电网正滑向彻底崩溃的临界点。' WHERE id = 9915116 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '05:40', description = '05:40维护窗口仅剩二十分钟，四座终局终端在暴雪白雾中同时亮起。第七避难所的存亡，此刻由你落锤。' WHERE id = 9915117 AND topic_id = 9915101;

COMMIT;

-- 2) 回读校验（执行后核对 68 条标题与导读无感叹号）：
-- SELECT COUNT(*) AS updated_cnt FROM cms_topic_chapter WHERE topic_id IN (9913001,9913101,9913201,9913301,9913401,9913501,9913601,9913701,9913801,9913901,9914001,9914101,9914201,9914301,9914401,9914501,9914601,9914701,9914801,9915101) AND name NOT LIKE '结局%';
