-- ============================================================================
-- 走查2：20 套官方城市剧情主题（9913001–9915101）五声线差异化章节标题与导读升级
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

-- 9913001 夜巡（3 章 · 硬核悬疑 · 暗战生存）
UPDATE cms_topic_chapter SET name = '夜巡册遭暗中篡改', description = '入夜归城，你翻开值守夜巡册，墨迹竟被人连夜篡改！暗巷影子晃动，三道各怀杀机的身影正朝你逼近。' WHERE id = 9913011 AND topic_id = 9913001;
UPDATE cms_topic_chapter SET name = '旧仓暗令绝非军书', description = '一句对不上的死口令，将你逼向匿名旧仓与阴沉庙门。残灯晃动间，有人塞来一封根本不是军令的密信。' WHERE id = 9913012 AND topic_id = 9913001;
UPDATE cms_topic_chapter SET name = '西门重桶撞上新令', description = '西门寒雾锁城，两只去向成谜的重木桶撞上一道来历不明的急令。夜巡册最后一页空白，正等你以命落笔。' WHERE id = 9913013 AND topic_id = 9913001;

-- 9913101 密信（4 章 · 硬核悬疑 · 暗战生存）
UPDATE cms_topic_chapter SET name = '接头令遭暗改切巷', description = '临时接头指令遭人篡改——立刻放弃江边，急拐进外滩背后第二排石街！暗处已有盯梢的目光死锁你的背影。' WHERE id = 9913111 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '石墙破译无字密码', description = '密信此页只给解法，不留一字明码。你必须沿外滩第二立面疾行，在暴露前把数字从百年石墙里逐一抠出。' WHERE id = 9913112 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '灰鹭伪造不了的窗', description = '劲敌“灰鹭”设下连环假讯，但钉在石墙与史志里的铁证无法篡改！你抬头锁死两扇高窗，真母本近在咫尺。' WHERE id = 9913113 AND topic_id = 9913101;
UPDATE cms_topic_chapter SET name = '中缝诱饵绝地折返', description = '晚报启事步步皆饵，走错一步便万劫不复。你压低帽檐冷峻折返旧街，此刻唯能信的，只有你亲眼核死的铁证。' WHERE id = 9913114 AND topic_id = 9913101;

-- 9913201 消失的她（3 章 · 复古电影 · 浪漫书信）
UPDATE cms_topic_chapter SET name = '十点钟楼淡去的名', description = '上午十点，海风吹过码头钟楼，阿岚没有赴约。你低头翻开通讯录，她的名字正像褪色墨水般一笔一笔变浅。' WHERE id = 9913211 AND topic_id = 9913201;
UPDATE cms_topic_chapter SET name = '中环坡道里的回声', description = '断续声波里终于飘来阿岚的嗓音。你穿过皇后像广场、汇丰铜狮与毕打街坡道，去拾她原本想当面讲的心事。' WHERE id = 9913212 AND topic_id = 9913201;
UPDATE cms_topic_chapter SET name = '大馆广场前的一扇门', description = '奥津已察觉你的脚步，守时人戴宁只能陪你走到大馆检阅广场。那扇看不见的门，就藏在你轻声读准的字句里。' WHERE id = 9913213 AND topic_id = 9913201;

-- 9913301 迟到情书（4 章 · 复古电影 · 浪漫书信）
UPDATE cms_topic_chapter SET name = '解放北路八十号信', description = '你展开泛黄退信，循着第一段字迹停在解放北路80号。一排石柱、窗间金饰与黑牌，像老电影般缓缓开口。' WHERE id = 9913311 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '封河前最后一班船', description = '从汇丰石柱漫步到花旗盾徽与拱窗铁花，你拼出那年入冬封河前的匆忙道别，一个温柔真名首次浮上纸面。' WHERE id = 9913312 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '航客册第五十四格', description = '你仰头把一排洋楼拱窗当作旧时钟，对照海水洗淡的信纸抬头，航客册第五十四格里折着一段被藏起的岁数。' WHERE id = 9913313 AND topic_id = 9913301;
UPDATE cms_topic_chapter SET name = '太古洋行迟来落款', description = '信尾画着一幅没有题字的小画。你走到165号太古洋行最后一块黑牌前，这封走了半生的信终于等来落款。' WHERE id = 9913314 AND topic_id = 9913301;

-- 9913401 震惊体（3 章 · 欢乐吐槽 · 社死轻喜剧）
UPDATE cms_topic_chapter SET name = '离谱头版谁写的', description = '接过老岔满纸惊叹号的“震惊体”草稿，十一条红批笑得你差点呛水！先去核第一页三条，看他到底多能编。' WHERE id = 9913411 AND topic_id = 9913401;
UPDATE cms_topic_chapter SET name = '齐大爷语音越来越短', description = '翻到第二页，老岔的标题越吹越神，齐大爷的核实语音却从一分钟缩成仨字！你憋着笑顺着街角继续拆台。' WHERE id = 9913412 AND topic_id = 9913401;
UPDATE cms_topic_chapter SET name = '常德道不震惊了', description = '最后三条全扎在常德道69号。最爱博眼球的老岔居然把惊叹号全删了，只约你礼拜六三点——这回有真话？' WHERE id = 9913413 AND topic_id = 9913401;

-- 9913501 铅字（2 章 · 复古电影 · 浪漫书信）
UPDATE cms_topic_chapter SET name = '排字房里的旧书页', description = '从1897漫步到1925，你捧着四页洇墨夹报的手记，走过五个出版街角，细细打捞铅字里的光阴。' WHERE id = 9913511 AND topic_id = 9913501;
UPDATE cms_topic_chapter SET name = '一九三二纸灰余温', description = '走到1932年的宝山路与宝源路，手记只剩两页，字迹一页比一页仓促。你抚过封底，锁孔的答案就停在行末。' WHERE id = 9913512 AND topic_id = 9913501;

-- 9913601 七封信（3 章 · 复古电影 · 浪漫书信）
UPDATE cms_topic_chapter SET name = '绿漆信筒里的三笺', description = '你拆开退役绿漆信筒，小学徒、老报务员与分拣师傅三幅笔迹各异，笔尖却温柔地指向外滩的同一个夜晚。' WHERE id = 9913611 AND topic_id = 9913601;
UPDATE cms_topic_chapter SET name = '苏州河畔钟楼微光', description = '你顺着指南针穿过外滩源、踏上河南路桥。弄堂邮差与守楼人的零星话语，将你引向河畔那座巴洛克钟楼。' WHERE id = 9913612 AND topic_id = 9913601;
UPDATE cms_topic_chapter SET name = '今日邮戳续写旧笺', description = '跨过四川路桥回到南苏州路，第七张明信片上的日期轻轻揭开旧夜心事。周时安欠阿宛的尾句，由你温柔续完。' WHERE id = 9913613 AND topic_id = 9913601;

-- 9913701 洋楼怪谈（3 章 · 硬核悬疑 · 暗战生存）
UPDATE cms_topic_chapter SET name = '北安桥下长身兽影', description = '外公手记字字诡谲：桥下探出长身兽、路口哑口黑影、晴天骤雷！你踏上北安桥，要在夜色里逐页戳破怪谈。' WHERE id = 9913711 AND topic_id = 9913701;
UPDATE cms_topic_chapter SET name = '饮冰室诡异红箭头', description = '旧地图上密布的红箭头究竟引向何处？你穿行饮冰室旧宅与意风区广场，怪谈重重迷雾背后，真影正悄然逼近。' WHERE id = 9913712 AND topic_id = 9913701;
UPDATE cms_topic_chapter SET name = '圆水中央直面守夜', description = '手记仅剩最后两页，一页压在海河长水畔，一页直指圆水池中央！夜风骤紧，水波震颤，守夜人就在你眼前。' WHERE id = 9913713 AND topic_id = 9913701;

-- 9913801 蓝宝石（3 章 · 复古电影 · 浪漫书信）
UPDATE cms_topic_chapter SET name = '航海日志的无戳信', description = '父亲走后一年，旧航海日志滑出一封无邮戳的信。你刚展平第一页，收藏家秦墨意味深长的电话已先一步响起。' WHERE id = 9913811 AND topic_id = 9913801;
UPDATE cms_topic_chapter SET name = '河岸转角的歪韵诗', description = '一句故意写歪的押韵、一场最慢的赛程、藏在弧形转角的楼名……你迎着河风逐行破译，秦墨的背影就在前头。' WHERE id = 9913812 AND topic_id = 9913801;
UPDATE cms_topic_chapter SET name = '河风渐静与旧蓝盒', description = '信纸只剩最后四页，传说里的蓝盒近在眼前。可一路抢先的秦墨忽然失踪，你站在晚风里，琴声透着几分惆怅。' WHERE id = 9913813 AND topic_id = 9913801;

-- 9913901 失忆之夜（4 章 · 硬核悬疑 · 暗战生存）
UPDATE cms_topic_chapter SET name = '中华门洞无名惊醒', description = '你在阴冷刺骨的中华门洞惊醒，掌中值夜簿竟抹去了你的姓名！守页人低声逼问：你敢去城南旧路寻回散页吗？' WHERE id = 9913911 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '未寄家书惊唤旧名', description = '一封尘封未寄的家书骤然喊出你遗忘的名字！你疾步穿巷过桥，在古老门额与残迹间逼近被掩埋的身世真相。' WHERE id = 9913912 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '秦淮门扉生死两界', description = '门里有人拼死往外推，门外有人死死抵住门闩。灯影诡谲摇曳在夫子庙与秦淮河畔，你必须看清自己站在哪一侧。' WHERE id = 9913913 AND topic_id = 9913901;
UPDATE cms_topic_chapter SET name = '秦淮桥头天亮归名', description = '夜雾将散，破局只剩最后三步！立在秦淮桥头，有一句封锁百年的真相，此刻唯你能亲口念出、斩断循环。' WHERE id = 9913914 AND topic_id = 9913901;

-- 9914001 爷爷的画（3 章 · 古灵精怪 · 软萌治愈）
UPDATE cms_topic_chapter SET name = '躲雨信里的第一笔', description = '你轻轻展开爷爷的无名画卷，一封从街巷躲雨写起的温热旧信，领着你走进杭州老城烟火气里的第一抹淡墨。' WHERE id = 9914011 AND topic_id = 9914001;
UPDATE cms_topic_chapter SET name = '吴山石阶上的旧影', description = '把热闹街市留在脚下，你迎着树影拾级登高。画册翻到山石与读书人那一页，风里像藏着爷爷当年轻声的笑。' WHERE id = 9914012 AND topic_id = 9914001;
UPDATE cms_topic_chapter SET name = '望见万家灯火处', description = '画册翻到最后一页，指向能把江湖与十万家烟火一起收进眼底的山巅。你迎风驻足，替爷爷补上最暖的那笔留白。' WHERE id = 9914013 AND topic_id = 9914001;

-- 9914101 抢稿（3 章 · 硬核悬疑 · 暗战生存）
UPDATE cms_topic_chapter SET name = '死线前的神秘字条', description = '印刷所凌晨开机在即，主稿却凭空消失，桌上只留一张潦草字条！倒计时滴答作响，你抓起外衣立刻冲入夜色。' WHERE id = 9914111 AND topic_id = 9914101;
UPDATE cms_topic_chapter SET name = '暗巷砖缝藏头急诗', description = '你在暗巷砖缝摸出两行藏头急诗，又翻出画着月亮的老门旧照。暗中到底是谁在截胡，还是有人冒死替你引路？' WHERE id = 9914112 AND topic_id = 9914101;
UPDATE cms_topic_chapter SET name = '拂晓开机抢回三页', description = '天际泛白，滚筒随时启动！手里只差最后三页原稿与一句未竟之言——你能在巡捕封街前抢回全部真相吗？' WHERE id = 9914113 AND topic_id = 9914101;

-- 9914201 替身（3 章 · 复古电影 · 浪漫书信）
UPDATE cms_topic_chapter SET name = '被剪出画面的主角', description = '替身、一人剧组、场记——三张旧通告单落着同一个名字。陶然压低声音告诉你：这部片子的主角，被人剪没了。' WHERE id = 9914211 AND topic_id = 9914201;
UPDATE cms_topic_chapter SET name = '试映室零点九秒谜', description = '原本约好的试映突然熄灯喊停。你拆开两只铁片盒，凝视那零点九秒的停顿，一道取景视线正飘向新华路深处。' WHERE id = 9914212 AND topic_id = 9914201;
UPDATE cms_topic_chapter SET name = '五月三日还给她的灯', description = '五月三日的加密留言揭开了第一刀的隐衷。胶片还在暗室轻转，什么值得被看见，最后一个按钮由你亲手交还。' WHERE id = 9914213 AND topic_id = 9914201;

-- 9914301 旧物罢工（3 章 · 古灵精怪 · 软萌治愈）
UPDATE cms_topic_chapter SET name = '武夷路旧物辞职信', description = '傍晚六点半，取件通知把你叫到武夷路155号。推开门哪有什么包裹，是一整摞气鼓鼓的旧物联名罢工辞呈！' WHERE id = 9914311 AND topic_id = 9914301;
UPDATE cms_topic_chapter SET name = '收音机台灯齐讨薪', description = '阿响在老音响厂门口叉腰谈条件，小灯嚷着要换清闲岗，旧录音机还卡着半句牢骚——你得挨个哄好这群小祖宗。' WHERE id = 9914312 AND topic_id = 9914301;
UPDATE cms_topic_chapter SET name = '被涂白的罢工头领', description = '走到武夷路320弄口，最后一张被涂白落款的辞呈探出头来。这场可爱罢工的“工头”是谁，等你笑眯眯拍板。' WHERE id = 9914313 AND topic_id = 9914301;

-- 9914401 陌生同学（3 章 · 热血青春 · 烟火校园）
UPDATE cms_topic_chapter SET name = '同学群炸锅的末行', description = '毕业十年聚会名单末行突然多出个陌生名字，群里瞬间炸锅！沈川要删、唐麦要留，十一点前你得上街找实锤。' WHERE id = 9914411 AND topic_id = 9914401;
UPDATE cms_topic_chapter SET name = '当年是谁手滑删名', description = '你拐回当年散伙的街角，沈川翻出陈年导入记录——余白到底被谁删的？嘴硬如他，哪怕怪自己也得查个明白。' WHERE id = 9914412 AND topic_id = 9914401;
UPDATE cms_topic_chapter SET name = '十一点前发不发群', description = '站到程予当年拐弯的路口，末行名字的来历终于瞒不住了。离十一点群发只剩几分钟，这封邀请你打算怎么发？' WHERE id = 9914413 AND topic_id = 9914401;

-- 9914501 冒牌货（4 章 · 欢乐吐槽 · 社死轻喜剧）
UPDATE cms_topic_chapter SET name = '谁替我回的答应', description = '手机突然蹦出一条你根本没发过的“答应”，社死来得猝不及防！你冲向武定路口，先去复盘顾舟今晚的骚操作。' WHERE id = 9914511 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '小群里的社牛分身', description = '陌生小群里四条消息精确到分钟，全在替你热心肠！你盯着屏幕直挠头：那句“好”，到底是抢在你前还是后？' WHERE id = 9914512 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '五年前的糊涂纸条', description = '路线越走越离谱，还翻出一张五年前被他当成“授权书”的旧纸条！你把顾舟堵在街角，看他还能怎么狡辩。' WHERE id = 9914513 AND topic_id = 9914501;
UPDATE cms_topic_chapter SET name = '这回换我亲自开口', description = '走到最后一个街角，替身代跑业务到此打烊！那些被顾舟自作主张接下的局，现在轮到你亲自来拍板收场。' WHERE id = 9914514 AND topic_id = 9914501;

-- 9914601 一猫三主（3 章 · 古灵精怪 · 软萌治愈）
UPDATE cms_topic_chapter SET name = '三条街的干饭猫王', description = '弄堂口同时贴出三张寻猫启事，名字起得花样百出，照片里却都是同一只肥猫！你决定替这位“干饭王”查查岗。' WHERE id = 9914611 AND topic_id = 9914601;
UPDATE cms_topic_chapter SET name = '长廊尽头的封口箱', description = '你穿过晒太阳的弄堂口和安静长廊，遇见一只贴好胶带的搬家纸箱。三位铲屎官各有小九九，谁在偷偷藏心事？' WHERE id = 9914612 AND topic_id = 9914601;
UPDATE cms_topic_chapter SET name = '猫尾巴遮住的雨年', description = '三年前那场雨的旧照里，调皮的猫尾巴刚好挡住年份。你走到门楼底下避雨，一场软乎乎的重逢正蹦跶着靠近。' WHERE id = 9914613 AND topic_id = 9914601;

-- 9914701 乐队重聚（4 章 · 热血青春 · 烟火校园）
UPDATE cms_topic_chapter SET name = '四份最终版谁认账', description = '排练前夕冒出四份“最终版”歌单，三个嘴硬队友集体装哑巴！末行还空着一格，你拎起吉他决定先去挨个敲门。' WHERE id = 9914711 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '水塔下那句那算了', description = '老厂区红砖水塔还在，三年前散伙那晚的气话却卡到现在。你重走排练路，非把那句“那算了”翻个底朝天！' WHERE id = 9914712 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '旧烟囱翻出四轨带', description = '旧烟囱下翻出三年前的登记表和四轨录音带！你戴上耳机，鼓点一响，当年嘴硬没说出口的滚烫心事全涌了出来。' WHERE id = 9914713 AND topic_id = 9914701;
UPDATE cms_topic_chapter SET name = '歌单末行今晚补齐', description = '舞台灯光渐亮，演出倒计时已经敲响！跑完两座老园区，你站上台口——歌单最后那行空白，今晚到底留给谁？' WHERE id = 9914714 AND topic_id = 9914701;

-- 9914801 毕业清仓（3 章 · 欢乐吐槽 · 社死轻喜剧）
UPDATE cms_topic_chapter SET name = '九成新变私人相册', description = '石鼓路97号老法院门口，你的清仓广告被人玩起了文字游戏！更离谱的是，面前陌生买家居然掏出了私人相册。' WHERE id = 9914811 AND topic_id = 9914801;
UPDATE cms_topic_chapter SET name = '一分钟炒出十倍价', description = '沿着石鼓路骑楼往南追，破旧闲置的报价蹭蹭翻了十倍！你一查后台乐了：三个戏精买家竟卡着同一分钟抬价。' WHERE id = 9914812 AND topic_id = 9914801;
UPDATE cms_topic_chapter SET name = '龙舟池抓包大买家', description = '吹着龙舟池北岸的海风，编号W03的旧钱包终于暴露了神秘收件人。真假订单一算清，谁在借清仓跟你耍花枪？' WHERE id = 9914813 AND topic_id = 9914801;

-- 9915101 末日寒冬（7 章 · 硬核悬疑 · 暗战生存）
UPDATE cms_topic_chapter SET name = '零下廿八度红警响', description = '2043年03:21，零下28°C暴雪压城。全区广播仍在维稳，你眼前的7号传感器却疯闪致命红警！' WHERE id = 9915111 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '雪夜长廊篡改档案', description = '你顶着暴雪冲过静默雕塑群，潜入展示长廊。有人恶意倒置了事故档案，你必须在失温前抢回真实时间轴。' WHERE id = 9915112 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '冻雨夜极限负重局', description = '冻雨砸落、体温急坠。山海关路配给站、石门二路维修站与后勤箱摆在面前，背不走全部，你只能冷酷取舍。' WHERE id = 9915113 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '暴风雪三选一生死', description = '暴风雪正面撕裂园区，生存窗口转瞬即逝。西南梅园求救、东侧物资车、西侧避风固守——你只能赌一条命路。' WHERE id = 9915114 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '白日计划冷血密档', description = '你在自然博物馆南廊摊开绝密卷宗，逐层剥开“白日计划”冰冷算计——是谁在牺牲名单外暗留了一线活口？' WHERE id = 9915115 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '第七避难所电网崩', description = '黎明前最致命的一小时！你在东廊抢备耗材、疾奔分控箱与南坡标尺之间，全区电网正滑向彻底崩溃的临界点。' WHERE id = 9915116 AND topic_id = 9915101;
UPDATE cms_topic_chapter SET name = '五点四十终局落锤', description = '05:40维护窗口仅剩二十分钟，四座终局终端在暴雪白雾中同时亮起！第七避难所的存亡，此刻由你落锤。' WHERE id = 9915117 AND topic_id = 9915101;

-- ============================================================================
-- 【执行后只读回读校验 SELECT（新连接回读，确认 68 条非结局章均已生效且结局章未变动）】
-- SELECT c.id, c.topic_id, t.name AS topic_name, c.name AS chapter_name, CHAR_LENGTH(c.name) AS name_len, CHAR_LENGTH(c.description) AS desc_len, c.description
-- FROM cms_topic_chapter c
-- JOIN cms_topic t ON t.id = c.topic_id
-- WHERE c.topic_id IN (9913001, 9913101, 9913201, 9913301, 9913401, 9913501, 9913601, 9913701, 9913801, 9913901, 9914001, 9914101, 9914201, 9914301, 9914401, 9914501, 9914601, 9914701, 9914801, 9915101)
-- ORDER BY c.topic_id, c.id;
-- ============================================================================
