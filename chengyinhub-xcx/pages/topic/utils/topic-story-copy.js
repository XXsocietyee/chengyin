// 走查2：20 套官方城市剧情主题（9913001–9915101）五种风格声线主题导读与 68 章剧本杀文案。
// 纯函数，不依赖 wx / app；仅覆盖非结局剧情章，结局章保持原样不剧透。
// 五种声线：
//   1. comedy_roast      — 欢乐吐槽 / 社死轻喜剧（震惊体、冒牌货、毕业清仓）
//   2. whimsical_cozy    — 古灵精怪 / 软萌治愈（一猫三主、旧物罢工、爷爷的画）
//   3. youth_band        — 热血青春 / 烟火校园（乐队重聚、陌生同学）
//   4. vintage_cinema    — 复古电影 / 浪漫书信 / 百年人文（消失的她、迟到情书、七封信、铅字、蓝宝石、替身）
//   5. hardcore_thriller — 硬核悬疑 / 谍战 / 志怪 / 冰封末日（末日寒冬、夜巡、密信、抢稿、失忆之夜、洋楼怪谈）

const VOICE_PROFILES = {
  comedy_roast: '欢乐吐槽 · 社死轻喜剧',
  whimsical_cozy: '古灵精怪 · 软萌治愈',
  youth_band: '热血青春 · 烟火校园',
  vintage_cinema: '复古电影 · 浪漫书信',
  hardcore_thriller: '硬核悬疑 · 暗战生存',
};

const TOPIC_INTROS = {
  // === Voice 1: 欢乐吐槽 / 社死轻喜剧 ===
  '9913401': {
    voice: 'comedy_roast',
    voiceLabel: VOICE_PROFILES.comedy_roast,
    tagline: '满纸震惊体，三条离谱瓜，天津卫现场核实',
    storyIntro: '老岔交来一份写满“震惊体”的头版草稿，十一条红批看着都替他尴尬。你揣着齐大爷越来越短的语音走上五大道，倒要看看这三条瓜到底能扯出什么乐子。',
  },
  '9914501': {
    voice: 'comedy_roast',
    voiceLabel: VOICE_PROFILES.comedy_roast,
    tagline: '你还没开口，冒牌货已经替你把饭局全答应了',
    storyIntro: '手机突然多出一条你压根没发过的“答应”，点开小群才发现，冒牌货顾舟正顶着你的名头到处应局。你一路赶去武定路口，今晚怎么也得当场把人堵住。',
  },
  '9914801': {
    voice: 'comedy_roast',
    voiceLabel: VOICE_PROFILES.comedy_roast,
    tagline: '破伞破钱包翻十倍，这届买家比我还会演',
    storyIntro: '毕业清仓摆个小摊，石鼓路97号门口却画风跑偏：旧钱包被炒出十倍价，陌生买家还掏出了你的私人相册。你拿着账本沿骑楼往下追，看究竟是谁在演戏。',
  },

  // === Voice 2: 古灵精怪 / 软萌治愈 ===
  '9914601': {
    voice: 'whimsical_cozy',
    voiceLabel: VOICE_PROFILES.whimsical_cozy,
    tagline: '一只圆滚滚的猫，同时在三条街混饭吃',
    storyIntro: '弄堂口并排贴着三张寻猫启事，名字各叫各的，照片里却全是同一只圆滚滚的小家伙。这位同时在三条街端水混饭的猫主子，正等你揣着小鱼干去查岗。',
  },
  '9914301': {
    voice: 'whimsical_cozy',
    voiceLabel: VOICE_PROFILES.whimsical_cozy,
    tagline: '老收音机带头写辞呈，整条街的旧物一起罢工',
    storyIntro: '傍晚六点半，取件通知把你叫到武夷路155号，推门却是一摞歪歪扭扭的辞职信。老音响嫌加班、小台灯想转岗，今晚你得挨家挨户给这群傲娇旧物顺顺毛。',
  },
  '9914001': {
    voice: 'whimsical_cozy',
    voiceLabel: VOICE_PROFILES.whimsical_cozy,
    tagline: '展开爷爷的无名画卷，把老城烟火慢慢走成诗',
    storyIntro: '晴朗的午后，你抖开爷爷留下的无名画卷，一封从老巷躲雨写起的旧信轻轻滑落。沿着杭州老城与吴山青石板拾级而上，阳光正替你把画里的留白一笔笔照亮。',
  },

  // === Voice 3: 热血青春 / 烟火校园 ===
  '9914701': {
    voice: 'youth_band',
    voiceLabel: VOICE_PROFILES.youth_band,
    tagline: '四份最终版歌单，三个嘴硬队友，今晚能不能开演',
    storyIntro: '开演前夜，手里居然冒出四份“最终版”歌单，三个嘴硬的前队友谁也不肯先低头。从红砖水塔走到旧烟囱，你得把三年前那句“那算了”掰扯清楚，今晚才能照常上场。',
  },
  '9914401': {
    voice: 'youth_band',
    voiceLabel: VOICE_PROFILES.youth_band,
    tagline: '毕业十年聚会群吵成一团，名单末行是谁塞进来的',
    storyIntro: '毕业十年同学聚会，微信群聊差点吵散架——名单最后一行多出个没人认得的名字。沈川嚷着直接删，唐麦坚持要留，十一点群发前，你揣着旧同学录上街找证人。',
  },

  // === Voice 4: 复古电影 / 浪漫书信 / 百年人文 ===
  '9913201': {
    voice: 'vintage_cinema',
    voiceLabel: VOICE_PROFILES.vintage_cinema,
    tagline: '上午十点的天星码头，她的名字在通讯录里变浅',
    storyIntro: '约好上午十点在天星码头钟楼下见，阿岚却失了约，通讯录里她的名字正一笔一笔变淡。穿过中环的坡道、铜狮与旧日回声，你要在时间合拢前接住她未说完的话。',
  },
  '9913301': {
    voice: 'vintage_cinema',
    voiceLabel: VOICE_PROFILES.vintage_cinema,
    tagline: '一封迟到半生的退信，在解放北路等一个落款',
    storyIntro: '你拆开一封泛黄退信，纸页间仍留着那年封河前最后班船的咸涩江风。从解放北路80号的石柱走到太古洋行的黑牌，你要替这封迟到半生的情书，找回迟来的落款。',
  },
  '9913601': {
    voice: 'vintage_cinema',
    voiceLabel: VOICE_PROFILES.vintage_cinema,
    tagline: '退役绿漆信筒里，七张明信片写满外滩那一夜',
    storyIntro: '拆开退役绿漆信筒，七张不同笔迹的旧明信片次第展开，字里行间都指向苏州河畔的巴洛克钟楼。跨过两座老桥，你要替周时安续完欠给阿宛的那句晚安。',
  },
  '9913501': {
    voice: 'vintage_cinema',
    voiceLabel: VOICE_PROFILES.vintage_cinema,
    tagline: '从1897到1932，在排字房与纸灰间打捞旧书香',
    storyIntro: '四页洇墨夹报的旧手记，串联起1897至1932年的上海出版街角。从喧闹的排字房走到宝山路的寂静纸灰，你摩挲着余温未散的铅字，去寻那把锁在行末的答案。',
  },
  '9913801': {
    voice: 'vintage_cinema',
    voiceLabel: VOICE_PROFILES.vintage_cinema,
    tagline: '航海日志滑出无戳信，河岸旧诗指向一只蓝盒',
    storyIntro: '父亲远行一年后，旧航海日志里滑出一封无邮戳信，神秘收藏家秦墨的来电却比翻页还早一步。循着河岸写歪的押韵与弧形转角，你要抢在落幕前找到那只蓝盒。',
  },
  '9914201': {
    voice: 'vintage_cinema',
    voiceLabel: VOICE_PROFILES.vintage_cinema,
    tagline: '胶片停顿零点九秒，被剪掉的主角藏在新华路',
    storyIntro: '替身、一人剧组、场记——三张旧通告单写着同一个名字，陶然却说主角早被剪没了。走进新华路的梧桐光影与寂静试映室，你要替那零点九秒的胶片留白讨一个公道。',
  },

  // === Voice 5: 硬核悬疑 / 谍战 / 志怪 / 冰封末日 ===
  '9915101': {
    voice: 'hardcore_thriller',
    voiceLabel: VOICE_PROFILES.hardcore_thriller,
    tagline: '零下28°C暴雪夜，05:40维护窗口生死倒计时',
    storyIntro: '2043年凌晨3:21，零下28°C暴雪吞没全城。广播声称供热正常，7号传感器却亮起刺目红警。05:40维护窗口关闭在即，第七避难所的生死由你裁决。',
  },
  '9913001': {
    voice: 'hardcore_thriller',
    voiceLabel: VOICE_PROFILES.hardcore_thriller,
    tagline: '夜巡册墨迹遭篡改，三道疑影暗伏城门外',
    storyIntro: '入夜归城，值守夜巡册上的墨迹竟被人暗中涂改，城巷暗处三道杀机隐隐逼近。对不上的暗号、匿名旧仓、西门重木桶——这一夜，你必须亲手核清城墙内外的真假军令。',
  },
  '9913101': {
    voice: 'hardcore_thriller',
    voiceLabel: VOICE_PROFILES.hardcore_thriller,
    tagline: '接头指令遭篡改，对手“灰鹭”已锁死江边',
    storyIntro: '临时接头指令遭人暗改，江边已是死局，必须立刻切进外滩背后第二排石街。劲敌“灰鹭”布下假讯，你只能在石墙与晚报中缝间杀出回头路，送达真回执。',
  },
  '9914101': {
    voice: 'hardcore_thriller',
    voiceLabel: VOICE_PROFILES.hardcore_thriller,
    tagline: '距印刷所开机仅剩数小时，头版主稿不知去向',
    storyIntro: '凌晨开机死线迫在眉睫，头版主稿却不见踪影，桌上只剩一张潦草字条。巡捕暗探步步紧咬，你必须在天亮前穿过暗巷、破译砖缝藏头诗，把最后三页原稿抢回来。',
  },
  '9913901': {
    voice: 'hardcore_thriller',
    voiceLabel: VOICE_PROFILES.hardcore_thriller,
    tagline: '醒在冰冷中华门洞，值夜簿上抹去了你的名字',
    storyIntro: '你在寒气逼人的中华门洞惊醒，手里值夜簿竟无你姓名。守页人冷声提醒，散页遗落在城南旧路。门内有人死推，门外有人死抵，天亮前你必须找回被抹去的真名。',
  },
  '9913701': {
    voice: 'hardcore_thriller',
    voiceLabel: VOICE_PROFILES.hardcore_thriller,
    tagline: '北安桥下长身兽影，红箭头指向圆水守夜人',
    storyIntro: '外公遗留的怪谈手记字字诡异：北安桥下探出长身兽、路口哑口黑影、晴天骤响惊雷。循着旧地图上密密麻麻的红箭头夜探意风区，风起水动，你即将直面圆水守夜人。',
  },
};

const TOPIC_CHAPTERS = {
  '9913001': [
    { id: '9913011', name: '被涂改的夜巡册', description: '入夜归城，你翻开值守夜巡册，墨迹竟被人连夜篡改。暗巷影子晃动，三道各怀杀机的身影正朝你逼近。' },
    { id: '9913012', name: '非军令', description: '一句对不上的死口令，将你逼向匿名旧仓与阴沉庙门。残灯晃动间，有人塞来一封根本不是军令的密信。' },
    { id: '9913013', name: '西门重桶', description: '西门寒雾锁城，两只去向成谜的重木桶撞上一道来历不明的急令。夜巡册最后一页空白，正等你落笔。' },
  ],
  '9913101': [
    { id: '9913111', name: '“别去江边”', description: '临时接头指令遭人篡改，你只能放弃江边，急拐进外滩背后第二排石街。暗处已有盯梢的目光锁死你的背影。' },
    { id: '9913112', name: '石墙无字', description: '密信此页只给解法，不留一字明码。你必须沿外滩第二立面疾行，在暴露前把数字从百年石墙里逐一抠出。' },
    { id: '9913113', name: '两扇高窗', description: '劲敌“灰鹭”设下连环假讯，但钉在石墙与史志里的铁证无法篡改。你抬头锁死两扇高窗，真母本近在咫尺。' },
    { id: '9913114', name: '晚报中缝', description: '晚报启事步步皆饵，走错一步便万劫不复。你压低帽檐折返旧街，此刻唯能信的，只有你亲眼核死的铁证。' },
  ],
  '9913201': [
    { id: '9913211', name: '十点钟楼', description: '上午十点，海风吹过码头钟楼，阿岚没有赴约。你低头翻开通讯录，她的名字正像褪色墨水般一笔一笔变浅。' },
    { id: '9913212', name: '毕打街回声', description: '断续声波里终于飘来阿岚的嗓音。你穿过皇后像广场、汇丰铜狮与毕打街坡道，去拾她原本想当面讲的心事。' },
    { id: '9913213', name: '检阅广场', description: '奥津已察觉你的脚步，守时人戴宁只能陪你走到大馆检阅广场。那扇看不见的门，就藏在你轻声读准的字句里。' },
  ],
  '9913301': [
    { id: '9913311', name: '解放北路80号', description: '你展开泛黄退信，循着第一段字迹停在解放北路80号。一排石柱、窗间金饰与黑牌，像老电影般缓缓开口。' },
    { id: '9913312', name: '封河前最后一班船', description: '从汇丰石柱漫步到花旗盾徽与拱窗铁花，你拼出那年入冬封河前的匆忙道别，一个温柔真名首次浮上纸面。' },
    { id: '9913313', name: '第五十四格', description: '你仰头把一排洋楼拱窗当作旧时钟，对照海水洗淡的信纸抬头，航客册第五十四格里折着一段被藏起的岁数。' },
    { id: '9913314', name: '太古洋行', description: '信尾画着一幅没有题字的小画。你走到165号太古洋行最后一块黑牌前，这封走了半生的信终于等来落款。' },
  ],
  '9913401': [
    { id: '9913411', name: '十一条红批', description: '你接过老岔写满“震惊体”的草稿，十一条红批看得哭笑不得。先去核对第一页三条，看看他到底多能编。' },
    { id: '9913412', name: '语音越听越短', description: '翻到第二页，老岔的标题越吹越神，齐大爷的核实语音却从一分钟缩成三个字。你憋着笑顺着街角继续拆台。' },
    { id: '9913413', name: '常德道69号', description: '最后三条全扎在常德道69号。最爱博眼球的老岔居然把夸张词全删了，只约你礼拜六三点——这回有真话？' },
  ],
  '9913501': [
    { id: '9913511', name: '排字房', description: '从1897漫步到1925，你捧着四页洇墨夹报的手记，走过五个出版街角，细细打捞铅字里的光阴。' },
    { id: '9913512', name: '1932的纸灰', description: '走到1932年的宝山路与宝源路，手记只剩两页，字迹一页比一页仓促。你抚过封底，锁孔的答案就停在行末。' },
  ],
  '9913601': [
    { id: '9913611', name: '绿漆信筒', description: '你拆开退役绿漆信筒，小学徒、老报务员与分拣师傅三幅笔迹各异，笔尖却温柔地指向外滩的同一个夜晚。' },
    { id: '9913612', name: '过两座桥', description: '你顺着指南针穿过外滩源、踏上河南路桥。弄堂邮差与守楼人的零星话语，将你引向河畔那座巴洛克钟楼。' },
    { id: '9913613', name: '今日邮戳', description: '跨过四川路桥回到南苏州路，第七张明信片上的日期轻轻揭开旧夜心事。周时安欠阿宛的尾句，由你温柔续完。' },
  ],
  '9913701': [
    { id: '9913711', name: '北安桥下', description: '外公手记字字诡谲：桥下探出长身兽、路口哑口黑影、晴天骤雷。你踏上北安桥，要在夜色里逐页戳破怪谈。' },
    { id: '9913712', name: '饮冰室红箭头', description: '旧地图上密布的红箭头究竟引向何处？你穿行饮冰室旧宅与意风区广场，怪谈迷雾背后，真影正悄然逼近。' },
    { id: '9913713', name: '圆水守夜人', description: '手记仅剩最后两页，一页压在海河长水畔，一页直指圆水池中央。夜风骤紧，水波震颤，守夜人就在你眼前。' },
  ],
  '9913801': [
    { id: '9913811', name: '无戳信', description: '父亲走后一年，旧航海日志滑出一封无邮戳的信。你刚展平第一页，收藏家秦墨意味深长的电话已先一步响起。' },
    { id: '9913812', name: '歪韵诗', description: '一句故意写歪的押韵、一场最慢的赛程、藏在弧形转角的楼名……你迎着河风逐行破译，秦墨的背影就在前头。' },
    { id: '9913813', name: '晚风与蓝盒', description: '信纸只剩最后四页，传说里的蓝盒近在眼前。可一路抢先的秦墨忽然失踪，你站在晚风里，琴声透着几分惆怅。' },
  ],
  '9913901': [
    { id: '9913911', name: '中华门洞', description: '你在阴冷刺骨的中华门洞惊醒，掌中值夜簿竟抹去了你的姓名。守页人低声问你：敢不敢去城南旧路寻回散页？' },
    { id: '9913912', name: '未寄家书', description: '一封尘封未寄的家书忽然喊出你遗忘的名字。你疾步穿巷过桥，在古老门额与残迹间逼近被掩埋的身世真相。' },
    { id: '9913913', name: '门内与门外', description: '门里有人拼死往外推，门外有人死死抵住门闩。灯影摇曳在夫子庙与秦淮河畔，你必须看清自己站在哪一侧。' },
    { id: '9913914', name: '天亮归名', description: '夜雾将散，破局只剩最后三步。立在秦淮桥头，有一句封锁百年的真相，此刻唯你能亲口念出、斩断循环。' },
  ],
  '9914001': [
    { id: '9914011', name: '躲雨那封信', description: '你轻轻展开爷爷的无名画卷，一封从街巷躲雨写起的温热旧信，领着你走进杭州老城烟火气里的第一抹淡墨。' },
    { id: '9914012', name: '吴山石阶', description: '把热闹街市留在脚下，你迎着树影拾级登高。画册翻到山石与读书人那一页，风里像藏着爷爷当年轻声的笑。' },
    { id: '9914013', name: '十万家灯火', description: '画册翻到最后一页，指向能把江湖与十万家烟火一起收进眼底的山巅。你迎风驻足，替爷爷补上最暖的那笔留白。' },
  ],
  '9914101': [
    { id: '9914111', name: '开机前夜', description: '印刷所凌晨开机在即，主稿却凭空消失，桌上只留一张潦草字条。倒计时滴答作响，你抓起外衣立刻冲入夜色。' },
    { id: '9914112', name: '砖缝藏头', description: '你在暗巷砖缝摸出两行藏头急诗，又翻出画着月亮的老门旧照。暗中到底是谁在截胡，还是有人冒死替你引路？' },
    { id: '9914113', name: '最后三页', description: '天际泛白，滚筒随时启动。手里只差最后三页原稿与一句未竟之言——你能在巡捕封街前抢回全部真相吗？' },
  ],
  '9914201': [
    { id: '9914211', name: '三张通告单', description: '替身、一人剧组、场记——三张旧通告单落着同一个名字。陶然压低声音告诉你：这部片子的主角，被人剪没了。' },
    { id: '9914212', name: '0.9秒', description: '原本约好的试映突然熄灯喊停。你拆开两只铁片盒，凝视那零点九秒的停顿，一道取景视线正飘向新华路深处。' },
    { id: '9914213', name: '五月三日', description: '五月三日的加密留言揭开了第一刀的隐衷。胶片还在暗室轻转，什么值得被看见，最后一个按钮由你亲手交还。' },
  ],
  '9914301': [
    { id: '9914311', name: '武夷路155号', description: '傍晚六点半，取件通知把你叫到武夷路155号。推开门哪有什么包裹，是一整摞气鼓鼓的旧物联名罢工辞呈。' },
    { id: '9914312', name: '罢工清单', description: '阿响在老音响厂门口叉腰谈条件，小灯嚷着要换清闲岗，旧录音机还卡着半句牢骚——你得挨个哄好这群小祖宗。' },
    { id: '9914313', name: '被涂白的落款', description: '走到武夷路320弄口，最后一张被涂白落款的辞呈探出头来。这场可爱罢工的“工头”是谁，等你笑眯眯拍板。' },
  ],
  '9914401': [
    { id: '9914411', name: '名单末行', description: '毕业十年聚会名单末行突然多出个陌生名字，群里吵作一团。沈川要删、唐麦要留，十一点前你得上街找实锤。' },
    { id: '9914412', name: '导入记录', description: '你拐回当年散伙的街角，沈川翻出陈年导入记录——余白到底被谁删的？嘴硬如他，哪怕怪自己也得查个明白。' },
    { id: '9914413', name: '十一点之前', description: '站到程予当年拐弯的路口，末行名字的来历终于瞒不住了。离十一点群发只剩几分钟，这封邀请你打算怎么发？' },
  ],
  '9914501': [
    { id: '9914511', name: '“答应”', description: '手机突然蹦出一条你根本没发过的“答应”，尴尬来得猝不及防。你赶去武定路口，先复盘顾舟今晚干了什么。' },
    { id: '9914512', name: '小群里的替身', description: '陌生小群里四条消息精确到分钟，全在替你热心肠。你盯着屏幕直挠头：那句“好”，到底是抢在你前还是后？' },
    { id: '9914513', name: '五年前的纸条', description: '路线越走越离谱，还翻出一张五年前被他当成“授权书”的旧纸条。你把顾舟堵在街角，看他还能怎么解释。' },
    { id: '9914514', name: '这回我自己说', description: '走到最后一个街角，替身代跑业务到此打烊。那些被顾舟自作主张接下的局，现在轮到你亲自来拍板收场。' },
  ],
  '9914601': [
    { id: '9914611', name: '三张启事', description: '弄堂口同时贴出三张寻猫启事，名字起得花样百出，照片里却都是同一只肥猫。你决定替这位干饭选手查查岗。' },
    { id: '9914612', name: '封口纸箱', description: '你穿过晒太阳的弄堂口和安静长廊，遇见一只贴好胶带的搬家纸箱。三位铲屎官各有小九九，谁在偷偷藏心事？' },
    { id: '9914613', name: '雨里的猫尾巴', description: '三年前那场雨的旧照里，调皮的猫尾巴刚好挡住年份。你走到门楼底下避雨，一场软乎乎的重逢正蹦跶着靠近。' },
  ],
  '9914701': [
    { id: '9914711', name: '四份“最终版”', description: '排练前夕冒出四份“最终版”歌单，三个嘴硬队友集体装哑巴。末行还空着一格，你拎起吉他决定先去挨个敲门。' },
    { id: '9914712', name: '“那算了”', description: '老厂区红砖水塔还在，三年前散伙那晚的气话却卡到现在。你重走排练路，要把那句“那算了”翻个底朝天。' },
    { id: '9914713', name: '四轨带', description: '旧烟囱下翻出三年前的登记表和四轨录音带。你戴上耳机，鼓点一响，当年嘴硬没说出口的心事全涌了出来。' },
    { id: '9914714', name: '留白的那一行', description: '舞台灯光渐亮，演出倒计时已经敲响。跑完两座老园区，你站上台口——歌单最后那行空白，今晚到底留给谁？' },
  ],
  '9914801': [
    { id: '9914811', name: '相册', description: '石鼓路97号老法院门口，你的清仓广告被人玩起了文字游戏。更离谱的是，面前陌生买家居然掏出了私人相册。' },
    { id: '9914812', name: '十倍起拍', description: '沿着石鼓路骑楼往南追，破旧闲置的报价蹭蹭翻了十倍。你一查后台乐了：三个买家竟卡着同一分钟抬价。' },
    { id: '9914813', name: '龙舟池收件人', description: '吹着龙舟池北岸的海风，编号W03的旧钱包终于暴露了神秘收件人。真假订单一算清，谁在借清仓跟你耍花枪？' },
  ],
  '9915101': [
    { id: '9915111', name: '红警03:21', description: '2043年03:21，零下28°C暴雪压城。全区广播仍在维稳，你眼前的7号传感器却亮起刺目红警。' },
    { id: '9915112', name: '倒置的档案', description: '你顶着暴雪冲过静默雕塑群，潜入展示长廊。有人恶意倒置了事故档案，你必须在失温前抢回真实时间轴。' },
    { id: '9915113', name: '负重取舍', description: '冻雨砸落、体温急坠。山海关路配给站、石门二路维修站与后勤箱摆在面前，背不走全部，你只能冷酷取舍。' },
    { id: '9915114', name: '暴风雪三岔口', description: '暴风雪正面撕裂园区，生存窗口转瞬即逝。西南梅园求救、东侧物资车、西侧避风固守——你只能赌一条命路。' },
    { id: '9915115', name: '白日计划', description: '你在自然博物馆南廊摊开绝密卷宗，逐层剥开“白日计划”冰冷算计——是谁在牺牲名单外暗留了一线活口？' },
    { id: '9915116', name: '电网临界', description: '黎明前最致命的一小时。你在东廊抢备耗材、疾奔分控箱与南坡标尺之间，全区电网正滑向彻底崩溃的临界点。' },
    { id: '9915117', name: '05:40', description: '05:40维护窗口仅剩二十分钟，四座终局终端在暴雪白雾中同时亮起。第七避难所的存亡，此刻由你落锤。' },
  ],
};

const CHAPTER_COPY_BY_ID = {};
const TOPICS_COVERED = Object.keys(TOPIC_CHAPTERS);

for (const topicId of TOPICS_COVERED) {
  for (const entry of TOPIC_CHAPTERS[topicId]) {
    CHAPTER_COPY_BY_ID[entry.id] = { name: entry.name, description: entry.description, topicId };
  }
}

function cleanText(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

function isExplicitEndingName(name) {
  return cleanText(name).indexOf('结局') === 0;
}

function lookupTopicIntro(topicId) {
  const tid = cleanText(topicId);
  return (tid && TOPIC_INTROS[tid]) || null;
}

function lookupChapterCopy(chapter, chapterIndex, topicId) {
  if (!chapter || typeof chapter !== 'object') return null;
  if (isExplicitEndingName(chapter.name)) return null;
  const cid = cleanText(chapter.id);
  if (cid && CHAPTER_COPY_BY_ID[cid]) {
    return CHAPTER_COPY_BY_ID[cid];
  }
  // 已有明确 id 但不在非结局映射表里时（如 9914715–9914719 结局章），绝不用下标兜底误覆盖
  if (cid) return null;
  const tid = cleanText(topicId || chapter.topicId || chapter.topic_id);
  const list = tid && TOPIC_CHAPTERS[tid];
  if (!list || typeof chapterIndex !== 'number' || chapterIndex < 0 || chapterIndex >= list.length) {
    return null;
  }
  const hit = list[chapterIndex];
  return hit ? { name: hit.name, description: hit.description, topicId: tid } : null;
}

function applyChapterCopy(chapter, chapterIndex, topicId) {
  const copy = lookupChapterCopy(chapter, chapterIndex, topicId);
  if (!copy) return chapter;
  chapter.name = copy.name;
  chapter.description = copy.description;
  return chapter;
}

module.exports = {
  VOICE_PROFILES,
  TOPIC_INTROS,
  TOPIC_CHAPTERS,
  CHAPTER_COPY_BY_ID,
  TOPICS_COVERED,
  lookupTopicIntro,
  lookupChapterCopy,
  applyChapterCopy,
};
