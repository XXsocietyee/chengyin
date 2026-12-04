-- 走查2：20 套官方城市剧情主题（9913001–9915101）68 个非结局章节剧本杀标题与导读重写
-- 2026-12-03 R4：20 套主题各自独立文风人格 + 零感叹号 + 多样化章节标题，与 topic-story-copy.js 100% 同步
-- 仅更新非结局章节，不触碰结局章（name LIKE '结局%'）

-- 1) 只读预检（执行前确认命中 68 条且无结局章）：
-- SELECT id, topic_id, name, LEFT(description, 40) AS preview FROM cms_topic_chapter WHERE topic_id IN (9913001,9913101,9913201,9913301,9913401,9913501,9913601,9913701,9913801,9913901,9914001,9914101,9914201,9914301,9914401,9914501,9914601,9914701,9914801,9915101) AND name NOT LIKE '结局%' ORDER BY topic_id, id;

START TRANSACTION;

-- Topic 9913001
UPDATE cms_topic_chapter SET name = '三更验册', description = '三更归城，你展卷验勘值守夜巡册，墨迹竟遭人连夜涂改。梆声未落，暗巷已有三道疑影悄然逼近。' WHERE id = 9913011 AND topic_id = 9913001;
UPDATE cms_topic_chapter SET name = '错口令与旧仓', description = '一道对不上的死口令，引你直探匿名旧仓与阴沉庙门。残灯明灭间，有人暗递来一封绝非军书的密笺。' WHERE id = 9913012 AND topic_id = 9913001;
UPDATE cms_topic_chapter SET name = '西门重桶', description = '西门寒雾锁城，两只去向成谜的重木桶撞上突发急令。夜巡册末页留白，今夜须由你亲手核定落笔。' WHERE id = 9913013 AND topic_id = 9913001;

-- Topic 9913101
UPDATE cms_topic_chapter SET name = '“弃江走巷”', description = '接头密电遭改，江边已成死局。你立刻折进外滩背后第二排石街，暗处盯梢的视线正死死咬住背影。' WHERE id = 9913111 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '石墙无字', description = '密信此页只给算法，不留一字明码。你沿外滩第二立面疾行，须在暴露前把数字从百年石墙逐一抠出。' WHERE id = 9913112 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '灰鹭假讯', description = '对手“灰鹭”布下连环假讯，却改不动钉在石墙与史志里的铁证。你抬头锁死两扇高窗，母本近在咫尺。' WHERE id = 9913113 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '晚报中缝', description = '晚报中缝启事步步皆饵，错一步即暴露。你压低帽檐冷峻折返旧街，此刻唯一可信的只有亲眼核死的铁证。' WHERE id = 9913114 AND topic_id = 9913101;

-- Topic 9913201
UPDATE cms_topic_chapter SET name = '十点零七分', description = '上午十点，海风吹过码头钟楼，阿岚失约了。你低头再看通讯录，她的名字像受潮墨迹般一笔一笔变浅。' WHERE id = 9913211 AND topic_id = 9913201;
UPDATE cms_topic_chapter SET name = '中环坡道', description = '断续声波里终于传来阿岚的嗓音。你走过皇后像广场、铜狮与毕打街坡道，去拾她原本想当面说的旧事。' WHERE id = 9913212 AND topic_id = 9913201;
UPDATE cms_topic_chapter SET name = '检阅广场的门', description = '奥津已察觉你的脚步，守时人戴宁只能送你到大馆检阅广场。那扇看不见的门，藏在你轻声读准的字句里。' WHERE id = 9913213 AND topic_id = 9913201;

-- Topic 9913301
UPDATE cms_topic_chapter SET name = '解放北路80号', description = '见字如晤。你展平泛黄退信，循第一行字迹停在解放北路80号，石柱、金饰与黑牌像旧影般缓缓开口。' WHERE id = 9913311 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '封河前最后一班船', description = '自汇丰石柱缓步至花旗盾徽与铁花拱窗，你拼出那年封河前的仓促道别，一个温柔真名首次浮上信纸。' WHERE id = 9913312 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '航客册第五十四格', description = '你仰望一排洋楼拱窗如旧时钟，对照海水洗淡的信纸抬头，第五十四格里折着一段被藏起的岁数。' WHERE id = 9913313 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '太古洋行落款', description = '信尾画着一幅无题小画。你行至165号太古洋行末块黑牌前，这封走了半生的旧信终于等来迟到的落款。' WHERE id = 9913314 AND topic_id = 9913301;

-- Topic 9913401
UPDATE cms_topic_chapter SET name = '十一条红批', description = '您先别乐，你接过老岔写满“震惊体”的头版草稿，十一条红批看得哭笑不得。先核第一页三条，看他多能编。' WHERE id = 9913411 AND topic_id = 9913401;
UPDATE cms_topic_chapter SET name = '语音越录越短', description = '翻到第二页，老岔标题越吹越玄乎，齐大爷的核实语音却从一分钟缩成仨字。你憋着笑顺街角继续拆台。' WHERE id = 9913412 AND topic_id = 9913401;
UPDATE cms_topic_chapter SET name = '常德道69号', description = '合着最后三条全扎在常德道69号。最爱博眼球的老岔居然把夸张词全删了，只约你周六三点——这回有真话？' WHERE id = 9913413 AND topic_id = 9913401;

-- Topic 9913501
UPDATE cms_topic_chapter SET name = '1897拣字架', description = '自1897行至1925，你捧着四页夹报洇墨的旧手记，穿行五个出版街角，在拣字架与铅字间打捞旧光阴。' WHERE id = 9913511 AND topic_id = 9913501;
UPDATE cms_topic_chapter SET name = '1932纸灰余温', description = '走到1932年的宝山路与宝源路，手记仅余两页，笔迹愈发仓促。你抚过封底，锁孔的答案就停在行末。' WHERE id = 9913512 AND topic_id = 9913501;

-- Topic 9913601
UPDATE cms_topic_chapter SET name = '绿漆信筒', description = '你启开退役绿漆信筒，小学徒、老报务员与分拣师傅三幅笔迹各异，投递方向却温柔地指向外滩同一夜。' WHERE id = 9913611 AND topic_id = 9913601;
UPDATE cms_topic_chapter SET name = '过两座老桥', description = '你顺指南针穿过外滩源、踏上河南路桥。弄堂邮差与守楼人的零星口述，领你望见河畔那座巴洛克钟楼。' WHERE id = 9913612 AND topic_id = 9913601;
UPDATE cms_topic_chapter SET name = '补盖今日邮戳', description = '跨过四川路桥回到南苏州路，第七张明信片的日期轻揭旧夜心事。周时安欠阿宛的尾句，由你补戳续完。' WHERE id = 9913613 AND topic_id = 9913601;

-- Topic 9913701
UPDATE cms_topic_chapter SET name = '北安桥下长影', description = '外公手记字字诡异：桥下探出长身兽、路口哑口黑影、晴夜骤雷。你夜踏北安桥，逐页勘破津门怪谈。' WHERE id = 9913711 AND topic_id = 9913701;
UPDATE cms_topic_chapter SET name = '饮冰室红箭头', description = '旧地图密布的红箭头究竟所指何处？你穿行饮冰室旧宅与意风区广场，重重异闻背后，真影已悄然逼近。' WHERE id = 9913712 AND topic_id = 9913701;
UPDATE cms_topic_chapter SET name = '圆水守夜人', description = '笔记仅余末两页，一页压在海河长水畔，一页直指圆水池心。夜风骤紧，水面不动，守夜人就立在你眼前。' WHERE id = 9913713 AND topic_id = 9913701;

-- Topic 9913801
UPDATE cms_topic_chapter SET name = '无戳航海信', description = '父亲远行一年后，旧航海日志滑出一封无戳信。你刚展平首叶，收藏家秦墨意味深长的来电已抢先响起。' WHERE id = 9913811 AND topic_id = 9913801;
UPDATE cms_topic_chapter SET name = '河岸歪韵诗', description = '一句故意写歪的押韵、一场最慢赛程、藏在弧形转角的楼名……你迎河风逐行破译，秦墨的背影就在前头。' WHERE id = 9913812 AND topic_id = 9913801;
UPDATE cms_topic_chapter SET name = '晚风与蓝盒', description = '信纸仅余最后四页，传说里的蓝盒近在眼前。可一路抢先的秦墨忽然失踪，你立在晚风里，琴声略带惆怅。' WHERE id = 9913813 AND topic_id = 9913801;

-- Topic 9913901
UPDATE cms_topic_chapter SET name = '冷门洞', description = '门洞很冷。你在中华门洞惊醒，掌中值夜簿唯独抹去了你的名字。守页人低声问你：敢去城南寻散页吗？' WHERE id = 9913911 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '未寄家书', description = '一封尘封未寄的家书忽然喊出你遗忘的旧名。你急步穿巷过桥，在古老门额与残迹间拼凑自己破碎的来处。' WHERE id = 9913912 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '门内与门外', description = '门里有人拼死往外推，门外有人死死抵住门闩。灯影摇曳在秦淮河畔，你必须辨清自己究竟站在哪一侧。' WHERE id = 9913913 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '天亮归名', description = '夜雾将散，距离天亮只剩最后三步。立在秦淮桥头，那句封锁百年的真相，此刻唯有你能亲口念出破局。' WHERE id = 9913914 AND topic_id = 9913901;

-- Topic 9914001
UPDATE cms_topic_chapter SET name = '躲雨那页信', description = '宣纸微黄，你展开爷爷的无名画卷，一封从街巷躲雨写起的旧信，领你步入杭州老城烟火里的第一笔淡墨。' WHERE id = 9914011 AND topic_id = 9914001;
UPDATE cms_topic_chapter SET name = '吴山青石阶', description = '把喧闹街市留在身下，你迎着树影拾级登高。画册翻至山石与读书人一页，风里像藏着爷爷当年的轻笑。' WHERE id = 9914012 AND topic_id = 9914001;
UPDATE cms_topic_chapter SET name = '十万家灯火', description = '画册翻至末页，指向能将江湖与十万家灯火收进眼底的山巅。你迎风驻足，替爷爷补完最温润的那笔留白。' WHERE id = 9914013 AND topic_id = 9914001;

-- Topic 9914101
UPDATE cms_topic_chapter SET name = '头版开天窗', description = '距印刷所凌晨开机仅余数小时，头版主稿凭空消失，案头只留潦草字条。倒计时逼近，你披衣冲进夜色。' WHERE id = 9914111 AND topic_id = 9914101;
UPDATE cms_topic_chapter SET name = '砖缝藏头诗', description = '你在暗巷砖缝摸出两行藏头急诗，又翻出画着月亮的老门旧照。究竟是谁在截稿，还是有人冒死为你引路？' WHERE id = 9914112 AND topic_id = 9914101;
UPDATE cms_topic_chapter SET name = '抢回三页清样', description = '天际泛白，滚筒随时启动。手里只差最后三页清样与一句未竟之言——你能在巡捕封街前抢回全部真相吗？' WHERE id = 9914113 AND topic_id = 9914101;

-- Topic 9914201
UPDATE cms_topic_chapter SET name = '三张通告单', description = '替身、一人剧组、场记——三张旧通告单落着同一名字。陶然合上场记板告诉你：这部片子的主角被剪没了。' WHERE id = 9914211 AND topic_id = 9914201;
UPDATE cms_topic_chapter SET name = '0.9秒黑场', description = '约好的试映突然熄灯喊停。你拆开两只铁片盒，盯着那0.9秒黑场停顿，一道取景视线正飘向新华路深处。' WHERE id = 9914212 AND topic_id = 9914201;
UPDATE cms_topic_chapter SET name = '五月三日杀青', description = '五月三日的加密留言揭开了第一刀的隐衷。暗室胶片仍在轻转，什么值得被看见，最后一个按钮由你交还。' WHERE id = 9914213 AND topic_id = 9914201;

-- Topic 9914301
UPDATE cms_topic_chapter SET name = '武夷路155号', description = '傍晚六点半，取件通知把你叫到武夷路155号。推门哪有包裹，是一整摞旧物工会联名递交的停摆辞呈。' WHERE id = 9914311 AND topic_id = 9914301;
UPDATE cms_topic_chapter SET name = '转岗申请表', description = '阿响在老音响厂门口叉腰谈条件，小灯递交清闲岗申请，旧录音机还卡着半句牢骚——你得挨个安抚到位。' WHERE id = 9914312 AND topic_id = 9914301;
UPDATE cms_topic_chapter SET name = '涂白的工头', description = '行至武夷路320弄口，末张被涂白落款的辞呈探出头来。这场旧物罢工的“工头”是谁，等你笑着拍板。' WHERE id = 9914313 AND topic_id = 9914301;

-- Topic 9914401
UPDATE cms_topic_chapter SET name = '名单末行', description = '十年聚会名单末行突然多出个陌生名字，同学群吵作一团。沈川要删、唐麦要留，十一点前你得上街找证人。' WHERE id = 9914411 AND topic_id = 9914401;
UPDATE cms_topic_chapter SET name = '导入记录', description = '你拐回当年散伙的街角，沈川翻出陈年导入记录——余白当年究竟被谁漏掉？嘴硬如他，也得查个明白。' WHERE id = 9914412 AND topic_id = 9914401;
UPDATE cms_topic_chapter SET name = '十一点群发前', description = '站到程予当年拐弯的路口，末行名字的来历终于瞒不住了。离十一点群发只剩几分钟，这封邀请你如何发？' WHERE id = 9914413 AND topic_id = 9914401;

-- Topic 9914501
UPDATE cms_topic_chapter SET name = '“答应”', description = '聊天框凭空多出一条你没发过的“答应”，撤回已超时。你赶往武定路口，先复盘顾舟今晚干了什么好事。' WHERE id = 9914511 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '小群里的分身', description = '陌生小群四条消息精确到分钟，全顶着你的名头热心应局。你盯着屏幕直挠头：那句“好”抢在你前还是后？' WHERE id = 9914512 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '五年前的字条', description = '越查越离谱，还翻出一张五年前被他当成“授权书”的旧字条。你把顾舟堵在街角，听他还能怎么狡辩。' WHERE id = 9914513 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '这回我自己说', description = '走到最后一个街角，替身代跑业务正式打烊。那些被顾舟自作主张应下的局，现在轮到你亲自开口收场。' WHERE id = 9914514 AND topic_id = 9914501;

-- Topic 9914601
UPDATE cms_topic_chapter SET name = '三份猫粮', description = '弄堂口并排贴出三张寻猫启事，花名各不相同，照片里却全是同一只肥猫。你决定替这位干饭选手查查岗。' WHERE id = 9914611 AND topic_id = 9914601;
UPDATE cms_topic_chapter SET name = '封口纸箱', description = '你穿过晒太阳的弄堂口与安静长廊，遇见一只封好胶带的搬家纸箱。三位铲屎官各有小九九，谁在藏心事？' WHERE id = 9914612 AND topic_id = 9914601;
UPDATE cms_topic_chapter SET name = '雨里的猫尾巴', description = '三年前那场雨的旧照里，调皮的猫尾巴刚好挡住年份。你躲到门楼底下避雨，一场软乎乎的重逢正蹦跶靠近。' WHERE id = 9914613 AND topic_id = 9914601;

-- Topic 9914701
UPDATE cms_topic_chapter SET name = '四份“最终版”', description = '排练前夜冒出四份“最终版”歌单，三个嘴硬队友集体装哑巴。末行还空着一格，你拎起吉他先去挨个敲门。' WHERE id = 9914711 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '“那算了”', description = '老厂区红砖水塔还在，三年前散伙那晚的气话却卡到现在。你重走排练路，要把那句“那算了”翻个底朝天。' WHERE id = 9914712 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '四轨磁带', description = '旧烟囱下翻出三年前的登记表和四轨录音带。你戴上耳机，鼓点一响，当年嘴硬没说出口的心事全涌了上来。' WHERE id = 9914713 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '留白那一行', description = '舞台灯光渐亮，演出倒计时已经敲响。跑完两座老园区，你站上台口——歌单最后那行空白，今晚留给谁？' WHERE id = 9914714 AND topic_id = 9914701;

-- Topic 9914801
UPDATE cms_topic_chapter SET name = '九成新相册', description = '石鼓路97号老法院门口，你的清仓闲置被人玩起文字游戏。更离谱的是，陌生买家随手掏出了你的私人相册。' WHERE id = 9914811 AND topic_id = 9914801;
UPDATE cms_topic_chapter SET name = '十倍起拍', description = '沿石鼓路骑楼往南追，破旧闲置报价蹭蹭翻了十倍。你翻开后台乐了：三个戏精买家竟卡着同一分钟抬价。' WHERE id = 9914812 AND topic_id = 9914801;
UPDATE cms_topic_chapter SET name = '龙舟池收件人', description = '吹着龙舟池北岸海风，编号W03的旧钱包终于暴露神秘收件人。真假订单一算清，谁在借清仓跟你耍花枪？' WHERE id = 9914813 AND topic_id = 9914801;

-- Topic 9915101
UPDATE cms_topic_chapter SET name = '红警03:21', description = '日志2043年03:21，零下28°C暴雪压城。全区广播仍在维稳，你眼前的7号传感器却亮起刺目红警。' WHERE id = 9915111 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '倒置的档案', description = '你顶着暴雪穿过静默雕塑群，潜入展示长廊。有人恶意倒置事故档案，你必须在失温前抢回真实时间轴。' WHERE id = 9915112 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '负重取舍', description = '冻雨砸落、体温急坠。配给站、维修站与后勤箱摆在眼前，你背不走全部物资，只能做出冷酷取舍。' WHERE id = 9915113 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '暴风雪三岔口', description = '暴风雪正面撕裂园区，生存窗口转瞬即逝。西南求救、东侧物资车、西侧固守——你只能赌上一条命路。' WHERE id = 9915114 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '白日计划', description = '你在自然博物馆南廊摊开绝密卷宗，逐层剥开“白日计划”冰冷算计——是谁在牺牲名单外暗留一线活口？' WHERE id = 9915115 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '电网临界', description = '黎明前最致命的一小时。你在东廊抢备耗材、疾奔分控箱与南坡标尺之间，全区电网正滑向崩溃临界点。' WHERE id = 9915116 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '05:40', description = '05:40维护窗口仅余二十分钟，四座终局终端在暴雪白雾中同时亮起。第七避难所的存亡，此刻由你落锤。' WHERE id = 9915117 AND topic_id = 9915101;

COMMIT;

-- 2) 回读校验（执行后核对 68 条标题与导读无感叹号）：
-- SELECT COUNT(*) AS updated_cnt FROM cms_topic_chapter WHERE topic_id IN (9913001,9913101,9913201,9913301,9913401,9913501,9913601,9913701,9913801,9913901,9914001,9914101,9914201,9914301,9914401,9914501,9914601,9914701,9914801,9915101) AND name NOT LIKE '结局%';
