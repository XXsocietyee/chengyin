# 城瘾 · 游戏对标与城市定向评审 · 总合成决策文档（SYNTHESIS）

> 日期：2026-12-21（北京时间）· 合成人：synthesis lead（只读，未改代码、未碰生产、未部署、未合并）
> 输入：14 个分支全部到齐（无缺失）——
> - 游戏对标：`review/games-1221-g1`（叙事与选择）· `g2`（解谜与侦探）· `g3`（位置与现实世界，含附录 A/B）· `g4`（中国手游与社交，run1+run2）· `g5`（系统与留存，run1+run2）→ `docs/delivery/game-benchmark-1221/*.md`
> - 产品评审：`review/city-1221-c1 … c9` → `docs/delivery/review-1221/cloud-1 … cloud-9-*.md`（旅程、玩法 ×2 轮、内容、UI 动效、性能、反馈闭环、可靠性、增长、定位语音与 NPC）
>
> **输入缺口（如实列出）**
> 1. 任务要求先读的 `docs/game-design-skill-draft/SKILL-DRAFT.md` **在 master 和所有远端分支上都不存在**（本合成与 g1–g5、cloud-9 各自独立核实）。本文没能引用它，请补齐或更正任务模板里的路径。
> 2. Cast 合同 `docs/design/cast-contract-1119.md` 被 `cast-play.js:2`、`theme-cast.js:2` 引用，但仓库里没有这个文件，也查不到历史（cloud-9）。
> 3. 各报告的 WebFetch 大多被代理拦截，外部事实（销量、留存百分比、GDC 细节）主要来自搜索摘要，原报告分别标了「未溯源 / unverified / 存疑」。**对外引用这些数字前，请回原始出处复核。**
> 4. 9 份 city 评审基于 `r16-z25 @84a0ff43`（Skyline），游戏对标基于 `master @8026a0c9`（WebView 线上）。下文标 **[LIVE]** 的，表示线上 master 上同样存在。只在 r16 存在的单独标出。
>
> **本合成亲自抽查过的事实**（master @8026a0c9）：
> - qa 选项确实没有打乱。`AdvancedGamePublicProjection.java:395` 的 `copyQa` 不调用 `:554` 的 `displayOrder`。
> - `_openMedalScreen() {}` 是空函数（`pages/play/index.js:10628`）。
> - play 页定位是 `foregroundOnly: true`（`index.js:6105`）。
> - `finishNearbyRoute` 默认关（`finish-route-recommendation.js:5`）。
> - `storyGrants` 在 `TopicRouteEngine` 之外没有任何读者。
> - `pages/playkit/components/` 下有 42 个 `playkit-*` 目录。
> - carol 故事流死胡同的修复 `555a1157` 只在 `r16-z25` 和 `fix/sales-batch-1222` 上，**不在 master**。

---

## 1. 执行摘要（一页）

**一句话：城瘾的引擎是业界中上水准，但线上内容只用到了引擎最浅的一层，而且付费内容现在有成片的事实性和一致性错误。** 最该先补的是内容可信度和「卡住了谁都不知道」，不是再造新系统。

**我们在 100+ 款对标产品里的位置**
- **比多数对标强的地方**
  - 只在服务端判题，答案从不下发，有幂等回执和 CAS。g2 评价为「excellent」，比 Questo、Secret City Trails 和国内多数实景解谜都成熟。
  - 有类型化的提示梯（TEXT/IMAGE/LETTER/DIGIT/ANSWER/SKIP/POOL_TRIM）和 100→70→40 的分数上限。
  - `TopicRouteEngine` 是带条件的有向图，`StoryVocabulary` 的条件 DSL（AND/OR/NOT、VISIT_COUNT、ENV_IN、CHECK_RESULT…）已经达到 Fallen London 式 QBN 的表达力。
  - `JourneyRpg` 有进度钟、魔鬼交易和动量，与 Citizen Sleeper 同源。
  - Cast v1 有信任值和 TTS。
  - 走廊叙事引擎 `walking-sync.js`（corridorBeats）已经接上 GPS 回调。
  - 有 42 个玩法组件。
- **比多数对标弱的地方**
  - 内容层：20 条付费路线 193 站里，选项题约占一半，99/100 的正确答案是 A，76/100 的提示和揭晓属于另一道题。
  - 结构层：选择没有后果，结局输不了，没有推理终局。
  - 体验层：到站无声无息，走路时没有叙事，NPC 不认人。
  - 运营层：玩家卡住时零信号。
  - 增长层：完局后的转介绍全部丢失。

### 五大差距（Gaps）

| # | 差距 | 证据 | 最接近的对标 |
|---|---|---|---|
| G1 | **付费内容不可信**：76/100 道 PICK 的提示、完成卡和揭晓答的是另一道题；7 站的答错回复直接写出答案；至少 7 处「真实历史」写错；4 站以上用了未确认授权的商业录音；carol 脚本有低俗插科打诨（这条线卖到 01-03） | c3-P0-1~6、c2-P0-3 | Questo / Unlock：提示与判题器同源 |
| G2 | **没有代价，也就没有成就感**：99/100 正确项是 A；无限次作答；冷却只在客户端；提示免费，最后一级直接是答案；指控 `maxTries:0` 永远不会输；`_openMedalScreen` 是空函数 | c2-P0-1/2、c2-P1-4/7、g2 §0.2/0.5 | Obra Dinn 三个一组确认、Golden Idol「≤2 处错」、MIT Hunt 猜测锁、Layton 扣分下限 |
| G3 | **选择的幻觉，地点不参与谜题**：37 个 ADD_TAG，0 个 HAS_TAG；种子内容 `BRANCH_GRAPH` 零命中；78/100 的题坐在沙发上就能答；只用了 9–11/42 种 kit；14/20 条路线是「百科题 + 拍照 + 终局选择」 | c2-P1-1/2/6、g1 §1.4、g2 §0.6 | Telltale「TA 会记住的」、Detroit 流程图、The Witness / Tunic 环境谜题 |
| G4 | **「到了以后」和「走路途中」是空的**：站点语音要打开任务才播，到站不播；走廊引擎全仓只有 1 份种子，编辑器没有入口；NPC 分 4 套身份互不相认；第一章到起点之间没有距离也没有导航 | cloud-9 §1、g3 §0、c1-P0-2 | Zombies, Run!、VoiceMap、Firewatch 对讲机、Pokémon GO 到点反馈 |
| G5 | **卡住看不见，留不住也传不开**：埋点队列会被一条坏事件整批毒死；章末没有任何事件；没有卡住巡检；完局分享丢掉 ref；iOS 上通票下单后才失败；付款后落到票夹而不是开始游戏；召回订阅模板为空 | c6-P0-1~3/C2、c8-P0-2/3、c8-P1-2/6 | Sentry 哑点击、Duolingo「报告问题」、瑞幸邀请 |

### 五大机会（Opportunities）

| # | 机会 | 为什么我们特别适合 | 主要复用 |
|---|---|---|---|
| O1 | **到站即响 + 走路电台**：定位触发的角色语音和 NPC 台词 | 「走路时段」是城市定向独有的叙事时间（g1）。引擎、TTS 和后台音频都已具备，缺的只是内容和录入入口；MVP 1 周、零 DDL（cloud-9） | `walking-sync.js`、`story-narration.js`、CosyVoice、Cast |
| O2 | **地点本身就是谜题**：现场观察题、街道序列、Riven 式每局种子 | 所有电脑游戏都做不到，这是我们相对全部对标的独有优势（g2 §0.6）；纯内容就能先做 | `playkit-qa` TYPE、`compass`、`photocheck`、`displayOrder` |
| O3 | **推理闭环**：多槽指控、推理板、证言 × 证据 | 判题、投影剥答案和线索背包都已就绪；Golden Idol 的「案件即数据」几乎就是我们的 kit 模型 | `playkit-accusation`、`AdvancedActionJudgement`、`themeBag.clues` |
| O4 | **一套「事实 → 规则 → 台词」反应式内容系统**（Valve DRS + Hades + Yarn） | 条件语言和事实都有了，缺的是「台词作为可查询的记录」。一个服务就能统一 NPC、陪伴、提示、答错回复和终章（g5 两轮结论一致） | `conditionsPass`、`StoryVocabulary`、`npc_line_cache`、`CastVoiceAudioCache` |
| O5 | **局外与群体层**：结局图鉴 + 全城占比、无剧透战绩格、团队指认、内鬼、节日活动覆盖层 | 国内头部叙事和社交产品（隐形守护者、剧本杀、光·遇、羊了个羊）的长期留存都建在这一层；我们已有 A/B/C/D 角色视图和 carol 收尾骨架 | `role-card-view.js`、`selectEndingResults`、`xmas-finale`/carol 骨架 |

**给业主的三个结论**
1. **本周只做止血**：内容错位、答案位置和 carol 合规这三件，加上卡住监控。它们大多是 S 级，配置或 SQL 草稿就能完成，而且不做的话，任何新功能都建立在玩家已经不信任的内容上。
2. **两周 MVP 优先做「代价 + 提示 + 到站语音 + 推理终局」**，全部是现有组件的扩展，符合 AGENTS.md 的「主题与玩法复用」约束。
3. **包体只剩 3,176 B 余量**（cloud-5）。任何新 kit 上线前，必须先把 `subpackagePass/frames` 和 `templatedetail/art`（约 3.1 MB）挪到 CDN。

---

## 2. 游戏索引（共 108 项，去重后）

> 列：类型 · 最值得偷的一个机制 · 映射到我们的模块。来源：g1–g5 是游戏对标报告，c2/c3 是产品评审里引用的参照。
> 模块代号：**叙事**（journeyStory / branch / TopicRouteEngine / chapter blocks）· **Kit**（playkit 组件）· **判定**（AdvancedActionJudgement / 计分 / 冷却）· **提示**（hintLadder / play-help）· **到站**（定位 / 围栏 / 罗盘）· **音频**（story-narration / walking-sync）· **NPC**（Cast / npc_profile / companionLine）· **组队**（role-card-view / team / coop）· **增长**（分享 / 购买 / 召回）· **留存**（徽章 / 活动 / 日课）· **作者**（publish 编辑器 / 发布门 / UGC）· **运营**（埋点 / 告警 / 看板）

### 2.1 叙事与选择（g1）
| # | 游戏 | 类型 | 最值得偷的机制 | 映射模块 |
|---|---|---|---|---|
| 1 | Disco Elysium (ZA/UM, 2019) | 对话 RPG / 侦探 | 白检定（可重试）和红检定（只此一次）+ 技能化成「内心声音」的条件插话 | 判定 `GameplayCheckEngine` / 叙事 |
| 2 | Detroit: Become Human (Quantic Dream, 2018) | 互动电影 | 章末流程图 + 全球选项占比 | 叙事结局页 / `selectEndingResults` |
| 3 | Life is Strange (Dontnod, 2015) | 分集叙事 | 蝴蝶图标标出关键选择（反面教训：结局与之前的选择无关） | 叙事 branch / 作者 lint |
| 4 | Heavy Rain (Quantic Dream, 2010) | 互动电影 | 没有 Game Over，失败本身就是剧情分叉 | 判定 `outcomeRules.fail` |
| 5 | The Walking Dead S1 (Telltale, 2012) | branch-and-bottleneck | 「Clementine 会记住的」即时提示 | 叙事 branch option `remember` |
| 6 | Until Dawn (Supermassive, 2015) | 互动恐怖 | 预示未来的图腾收集物 | 叙事 `optionalClues` / 证据卡 |
| 7 | 80 Days (inkle, 2014) | 路线叙事 | 旅程本身就是故事，加时间资源压力 | 叙事 / Kit `timewindow` |
| 8 | Her Story (Sam Barlow, 2015) | 关键词检索 | 关键词搜索，每次最多返回 5 条结果 | Kit `typein` 多答案 |
| 9 | Pentiment (Obsidian, 2022) | 历史推理叙事 | 开局身份选择解锁专属对话 | 叙事 `call.options.effects` |
| 10 | Kentucky Route Zero (Cardboard Computer, 2013–20) | 魔幻叙事 | 表达型选择，后幕点名回收 | 叙事 `sys.asked` + chapter `when` |
| 11 | Firewatch (Campo Santo, 2016) | 步行叙事 | 对讲机边走边聊 + 按显著性选句 | 音频 走路电台 |
| 12 | What Remains of Edith Finch (Giant Sparrow, 2017) | 步行选集 | 机制即叙事，每段一种独有玩法 | Kit 剧情化包装 |
| 13 | Oxenfree (Night School, 2016) | 对话冒险 | 边走边聊，可以打断或沉默 | 音频 / NPC |
| 14 | Citizen Sleeper (Jump Over The Age, 2022) | 骰子叙事 | 常驻进度钟 + Drive（心愿）代替任务 | 叙事 `JourneyRpg.clocks` / `play-topbar` |
| 15 | Fallen London (Failbetter) | QBN / storylet | storylet 受 quality 控制，金卡只出一次 | 叙事 边的 `once`/`maxVisits` |
| 16 | Heaven's Vault (inkle) | 考古翻译 | 猜测要用过 3–4 次后才确认对错 | Kit `typein`/`hangman` 碑文站 |
| 17 | Sorcery! (inkle) | 游戏书 | 可以倒回任意节点（报告仅一句提及） | 叙事 replay |

### 2.2 解谜、侦探与 puzzle hunt（g2）
| # | 游戏 | 类型 | 最值得偷的机制 | 映射模块 |
|---|---|---|---|---|
| 18 | Return of the Obra Dinn (Lucas Pope, 2018) | 演绎推理 | 命运只以 3 个一组确认，确认后定为「永久铅字」 | 判定 `confirmInSets` / Kit 指控 |
| 19 | The Case / Rise of the Golden Idol (Color Gray, 2022/24) | 演绎推理 | 「两处或更少错误」提示 + 词库填空 + 按主题分类的提示 | 判定 `closeHint` / Kit casebook / 提示 `topic` |
| 20 | Outer Wilds (Mobius, 2019) | 知识门控探索 | 飞船日志的 rumor 图（未到访的地方显示「?」卡） | 叙事 路线菜单 / Kit casebook |
| 21 | The Witness (Thekla, 2016) | 环境解谜 | 无文字教学行；一个验证器多个实例 | Kit teach-row / photocheck 环境对位 |
| 22 | Portal 2 (Valve, 2011) | 物理解谜 | 隔离 → 测试 → 组合的教学法 + 靠试玩找卡点 | 作者 规则 / 运营 节点漏斗 |
| 23 | The Room 系列 (Fireproof, 2012–) | 触屏机关 | 一段时间没进展后提示图标才出现 | 提示 `hintReadyAfter` |
| 24 | Myst / Riven (Cyan, 1993/97) | 环境解谜 | 每局随机化关键值，防止分享答案 | 判定 每局种子 |
| 25 | Professor Layton (Level-5) | 解谜冒险 | 在场景里找到提示币；答错扣分有下限 | 提示 到站赚提示 / 判定 扣分下限 |
| 26 | Ace Attorney (Capcom) | 法庭推理 | 证言 × 证据：追问免费，出示有代价 | Kit `playkit-testimony`（新） |
| 27 | Inscryption (Daniel Mullins, 2021) | 卡牌 + 密室 | 答案藏在规则书和卡面上 | 内容 真实标牌即答案 |
| 28 | Baba Is You (Hempuli, 2019) | 规则解谜 | 无限撤销，提交才算 | Kit sort/match 自由重排 |
| 29 | Tunic (Andrew Shouldice, 2022) | 知识进度 | 「Holy Cross」方向序列语言 | Kit `playkit-streetseq`（新） |
| 30 | Monument Valley (ustwo, 2014) | 视错觉解谜 | 一个强调色 =「这里可以碰」 | Kit 强调色 token |
| 31 | Hitman: World of Assassination (IOI) | 沙盒潜行 | 挑战作为数据叠加在已完成的关卡上 | 留存 路线挑战层 |
| 32 | 实体密室（Nicholson 2015 调研） | 线下密室 | 按需提示（约 2/3 爱好者偏好） | 提示 opt-in |
| 33 | MIT Mystery Hunt（2022 规则） | puzzle hunt | 短时间错 5 次 → 锁 5 分钟；meta 谜题 | 判定 服务端限流 / 叙事 汇总终局 |
| 34 | DASH（多城同日 hunt） | 步行 hunt | 走路时计时暂停；三档难度 | 判定 计时 / 内容 难度曲线 |
| 35 | Geocaching (Groundspeak) | UGC 寻宝 | 最小间距 161 m + 禁设地点清单 + 志愿审核 | 作者 发布校验 |
| 36 | Adventure Lab (Geocaching) | 围栏问答 | 围栏 + 现场知识答案，双因子到站 | 到站 / Kit qa 现场题 |
| 37 | Questo | 城市解谜 App | 线索来自周边环境；双轨发布（私密快发 / 公开须试玩） | 内容 / 作者 |

### 2.3 位置与现实世界（g3）
| # | 游戏 | 类型 | 最值得偷的机制 | 映射模块 |
|---|---|---|---|---|
| 38 | Pokémon GO (Niantic, 2016) | LBS 收集 | 车速锁 +「我是乘客」确认；三振阶梯；社区日 | 到站 安全层 / 防作弊 / 留存 城市日 |
| 39 | Ingress (Niantic, 2012) | LBS 阵营 | POI 众审（Wayfarer），建一次跨产品复用 | 作者 POI 库 / 跨城 |
| 40 | Harry Potter: Wizards Unite (2019–22，已停服) | LBS（反面） | 剧情必须改变「在这里做什么」，不能只换皮 | 主题复用原则 |
| 41 | Minecraft Earth (2019–21，已停服) | AR LBS（反面） | 用 OSM 程序化底层，让所有城市第一天就有内容 | 跨城「拍任意某类物」 |
| 42 | Pikmin Bloom (Niantic, 2021) | 散步伴侣 | 把走过的路线画成城市日记 | 增长 结算卡轨迹 |
| 43 | Zombies, Run! (Six to Start, 2012) | 音频剧跑步 | 声音优先、锁屏可听、不绑 POI，音乐间插播无线电 | 音频 走路电台 |
| 44 | The Walk (Six to Start, 2013) | 步数门控音频剧 | 步数解锁番外章，解锁后自动排队播放 | 留存 微信运动番外 |
| 45 | Secret City Trails | 街区探索 | 按队收费（1 人付费、最多 5 部手机） | 组队 / 增长 定价 |
| 46 | Actionbound | 寻宝编辑器 | 每个 GPS 元素都有扫码兜底 | 到站 `checkin_code` |
| 47 | VoiceMap | GPS 语音导览 | 进圈自动播放（21 m）+ 片段长度按步行时长 + 离线包 | 音频 corridorBeats |
| 48 | Detour (2014–2018) | 电影级语音漫步 | 多人同步收听：一人暂停全组暂停 | 组队 同步会话 |
| 49 | Strava | 运动社交 | Local Legend（近 90 天来得最多）；危险路段不计时 | 留存 站点常客 |
| 50 | Munzee | 二维码寻宝 | 扫码 + 约 91 m GPS 双因子 | 到站 `checkinOnce` |
| 51 | Orna (Northern Forge) | OSM 地理 RPG | 深度来自系统而不是地点 | 跨城底层 |
| 52 | Niantic Lightship VPS（技术参照） | 视觉定位 | 小程序不可用 → 改用扫码、拍照、知识答案做「精确层」 | 到站证明分层 |
| 53 | 外滩 AR 解谜小程序（区政府委托 + 小说 IP） | 实景解谜 | 政府 + IP + 小程序的样板 | 文旅 B 端 |
| 54 | 张园夜游（上海） | 夜间实景解谜 | 3–5 小时可暂停，穿过店铺 | 商户 / 暂停恢复 |
| 55 | 十遛（上海） | UGC 城市剧本 | 用户自制剧本和「暴走盲盒」 | 作者 UGC |
| 56 | MapGame（佛山） | 街道密室 + RPG | 把密室搬上街 | 竞品 |
| 57 | 南京玄武 / 成都城市定向赛 | 政府赛事 | 保险、免责声明、领队端是标配 | 组队 B2B 赛事包 |
| 58 | 驴迹导游 | 景区语音 | 教训：OTA 抽成约 50% | 增长 渠道 |
| 59 | 三毛游 | AI 导游 | 「走到哪讲到哪」的微定位 | 音频 到站即响 |
| 60 | 大唐不夜城《长安梦影录》 | 街区 NPC 演艺 | 台词写进角色本，不绑定演员 | NPC 商户 NPC |

### 2.4 中国手游与社交（g4）
| # | 游戏 | 类型 | 最值得偷的机制 | 映射模块 |
|---|---|---|---|---|
| 61 | 百变大侦探 | 线上剧本杀 | 不对称个人剧本 + 分轮放线索 + 投票 + 复盘 | 组队 `role-card-view` / Kit 指控 |
| 62 | 我是谜 | 剧本杀语聊 | 系统 DM（程序化主持）；掉线不算逃跑 | 组队 服务端状态机 |
| 63 | 原神 Genshin Impact (HoYoverse) | 开放世界 | 旧地图新玩法的限时活动；体量克制 | 留存 活动覆盖层 |
| 64 | 光·遇 Sky (thatgamecompany) | 社交冒险 | 匿名优先 + 双向点亮；牵手带路 | 组队 带新同行 / 点位留痕 |
| 65 | 恋与制作人 | 乙女 / 手机系统叙事 | NPC 来电和局后来信（放在正文之外） | NPC 来电卡 / 来信 |
| 66 | 恋与深空 | 乙女（教训） | 零预告改角色引发口碑事故 → 承诺管理 | 运营 活动文案 |
| 67 | 光与夜之恋 | 乙女陪伴 | 回流问候「许久不见」+ 情侣头像 | 增长 召回 / 纪念物 |
| 68 | 世界之外 (网易) | 无限流乙女 | 同一角色跨世界换身份重逢（教训：未公告涨价） | NPC 跨路线陪伴 |
| 69 | 隐形守护者 | 真人影像分支 | 结局流程图 + 全城选择占比 | 叙事 结局图鉴 |
| 70 | 纸嫁衣系列 | 中式民俗解谜 | 本地民俗入谜 + 中元档期（反面：看广告换提示） | 内容 / 留存 节日日历 |
| 71 | 山河旅探 | 晚清推理 AVG | 「论破」：用证据卡指出证词矛盾 | Kit testimony |
| 72 | 江南百景图 | 历史城市经营 | 「失忆寻城」框架 + 点亮城市图鉴 | 留存 城市图鉴 |
| 73 | 羊了个羊 | 微信小游戏 | 省份榜的群体归属（反面：分享换道具） | 增长 集体榜 |
| 74 | Among Us (Innersloth) | 社交推理 | 内鬼 + 紧急会议投票 | 组队 内鬼模式 |
| 75 | 鹅鸭杀 Goose Goose Duck | 社交推理 | 中立角色可以独自获胜 | 组队 内鬼扩展 |
| 76 | 不眠之夜 Sleep No More（上海） | 沉浸式剧场 | 多线一次看不全 → 换视角复刷 | 叙事 平行支线 |
| 77 | 知音号（武汉） | 沉浸剧 | 规模参照：3000+ 场 | 线下业态 |
| 78 | 万岁山「王婆说媒」 | 景区 NPC 演艺 | NPC 时刻的病毒式传播 | NPC 商户时刻 |
| 79 | X 先生密室 | 密室门店 | 场次从 2 小时缩到 1 小时，门票收入翻倍 | 内容 时长 |
| 80 | 剧宿 / 博物馆剧本游 | 剧本游 | 长时沉浸的高客单价 | 文旅 B 端 |
| 81 | 北京「脚印智趣游」/ 北海《琼岛风云》 | 公园剧本游小程序 | 谜题必须与场景贴合 | Kit 现场题 |
| 82 | 上海松江「开仓集」 | 街区剧本游 | 扫码即玩，节庆首日约 3000 人 | 运营 大并发 |
| 83 | Wanderway | 城市游戏 | 竞品，仅列出 | — |
| 84 | 溜达 / City Walks | citywalk 内容 | 竞品（没有游戏层） | — |

### 2.5 系统、留存与内容引擎（g5）
| # | 游戏 / 系统 | 类型 | 最值得偷的机制 | 映射模块 |
|---|---|---|---|---|
| 85 | Animal Crossing: NH (Nintendo, 2020) | 真实时钟 | 活动按真实日历以数据包下发，只认服务端时钟 | 留存 活动覆盖层 |
| 86 | Stardew Valley (ConcernedApe, 2016) | 农场社交 | 收集包（bundle）：集齐一套就解锁 | 留存 徽章 set 规则 |
| 87 | Hades (Supergiant, 2020) | Roguelite 反应叙事 | 带前置条件的台词池 + 只播一次的记忆 + 优先级分层 | NPC / 反应式台词 |
| 88 | Slay the Spire (Mega Crit, 2019) | 卡牌 roguelike | 指标驱动平衡 + 每日固定种子 | 运营 作者漏斗 / 留存 日课 |
| 89 | Duolingo | 习惯养成 | 可宽恕的 streak（冻结卡） | 留存 每周连签 |
| 90 | Wordle (Josh Wardle, 2021) | 每日一题 | 无剧透的 emoji 分享格 | 增长 战绩格 / 留存 城市日课 |
| 91 | Fortnite (Epic) | 赛季制 | 赛季做成限时覆盖层 + 全城事件 | 留存 覆盖层 |
| 92 | Jackbox Party Packs | 派对游戏 | 每部手机都是私密控制器，扫码零门槛加入 | 组队 角色模式 |
| 93 | Codenames (CGE, 2015) | 信息不对称桌游 | 同一份状态按角色给出不同视图 | 组队 `roleViews` |
| 94 | Ring Fit Adventure (Nintendo, 2019) | 健身 RPG | 走路即玩法，不惩罚休息 | Kit `walk`/`steps` |
| 95 | Super Mario Maker 2 (Nintendo, 2019) | UGC | 作者必须自己先通关才能上传 | 作者 发布门 |
| 96 | Roblox Discovery | UGC 平台 | 用人均质量信号排序 | 作者 `recommendation_score_daily` |
| 97 | Dreams (Media Molecule, 2020) | UGC 套件 | 主题 jam 策展（教训：依赖人工的策展很脆弱） | 作者 精选 |
| 98 | Valve Dynamic Response System（L4D，Ruskin GDC 2012） | 对白规则库 | 事实查询 + 最具体的规则胜出 + 记忆写回 | NPC 反应式系统原型 |
| 99 | ink (inkle) | 叙事脚本 | 自动访问计数可以直接当条件事实 | 叙事 `VISIT_COUNT`（不引入运行时） |
| 100 | Yarn Spinner 3 | 对话脚本 | saliency：条件最具体的候选胜出 + 稳定的 line ID | NPC 选句策略 / TTS 缓存 |
| 101 | articy:draft | 可视化叙事编辑器 | 一份 schema 同时生成表单、校验器和清单 | 作者 统一 kit 清单 |

### 2.6 产品评审中引用的参照（c1–c9）
| # | 游戏 / 产品 | 类型 | 最值得偷的机制 | 映射模块 |
|---|---|---|---|---|
| 102 | EXIT: The Game (KOSMOS) | 密室桌游 | 三级提示卡：去哪看 / 做什么 / 答案 | 提示 四级梯 |
| 103 | Unlock! | 密室卡牌 App | 第 3 级提示与判题器同源 | 作者 由 adv 派生提示 |
| 104 | Sherlock Holmes Consulting Detective | 侦探桌游 | 按跟进了多少条线索计分 | 组队 信息拆分 |
| 105 | Puzzled Pint | 月度 hunt | 每站抽一个字，终局汇总成 meta | 叙事 汇总终局 |
| 106 | Urban Adventure Quest | 城市寻宝 | 代价看得见：答错 −5、最多 4 次 | 判定 计分 |
| 107 | Agent Hunt | 城市解谜 | 每道题都要读现场实物，自由输入 | Kit qa TYPE |
| 108 | Escape Effect 冷却式提示 | 密室 | 团队共享冷却，代替「N 次免费」 | 组队 coop-help |

（另有作为非游戏参照引用的：Sentry 哑点击、Klook/携程通票、瑞幸邀请、Keep 完赛海报、美团门票卡、Headspace 减少动效等，见 cloud-4/6/8。）

---

## 3. 架构对比与目标架构

### 3.1 我们现在有什么（4 层 + 横切）

| 层 | 代码真源 | 能力 | 内容实际用到 |
|---|---|---|---|
| A 站内分支 | `playkit-branch`、服务端 `Runtime.choose` | `steps[]`、`effects`、`terminal`、`outcomeCode`；整棵树只在服务端 | carol 的「跟哪个幽灵走」；37 个 ADD_TAG，**0 个 HAS_TAG** |
| B 路线图 | `TopicRouteEngine.java`（`advance`/`conditionsPass`/`applyEffects`） | LINEAR / BRANCH_GRAPH，条件边、优先级、加权、`once`/`maxVisits`、fallback | 种子 SQL 里 `BRANCH_GRAPH`/`edges` **零命中** |
| C 主题剧情 | `JourneyStory` / `PlayJourneyStoryServiceImpl` | `call` 开场来电、`stages[].end.changed`、≤6 个结局、`exhibits`、`optionalClues` | 只用了 `endings` + HAS_TAG；同一结局文案在 3 处各存一份，而且内容不一致 |
| D 站点结果 | `GameplayOutcomeRules` / `outcome-after.js` | pass/fail 回复、costs、effects、`nextStepId` | 部分在用；branch 选项级 after「暂未开放」 |
| 状态 | `TopicRouteEngine.State` → `topic_route_session.state_json` | variables / tags / inventory / trust{castId} / environment / `sys.asked.*` / `sys.mistakes.*` | 状态分散在 4 处（g5 E13） |
| 条件 | `StoryVocabulary`（AND/OR/NOT、VISIT_COUNT、ENV_IN、CHECK_RESULT…） | 完整 DSL | chapter `when` **只认 HAS_TAG**（`ChapterFlowCompiler.java:57`）；客户端 `story-vocabulary.js` 缺 ENV_IN |
| 判定 | `AdvancedActionJudgement` + `AdvancedGamePublicProjection` | 服务端判题，投影剥离答案，幂等回执 | 全部二元判定；qa 不打乱；冷却不在服务端执行 |
| Kit 注册 | 客户端 42 个 `playkit-*` / 分发器约 41–46 个分支；服务端 `GameplaySupportMatrix` 35 + 10 addon；`MAIN_GAMEPLAYS` 30 个 | — | **三张清单互相漂移**（g5 E1）；付费内容只用了 9–11 种 |
| 提示 | 模板列 `hint1/hint2/answer_reveal` + 高级 `hintLadder` | 两套系统 | overhaul 只写了后者，前者没改，导致 c3-P0-1 |
| 台词出口 | chapter `line`、`/api/play/companionLine`、`npc_line_cache`（6 种写死的事件）、`npc_route_egg`（DEAD）、corridor `speaker`（自由字符串）、Cast | — | **4 套以上互不相认**，同一个 NPC「人格分裂」 |
| 定位 | `arrival-policy.v2.json`：开局 300–500 m 校验一次，50 m 内只点亮按钮；`foregroundOnly:true` | `walking-sync.js` LANDMARK/PROGRESS/DWELL | 全仓只有 1 份 corridorBeats 种子；锁屏后不触发 |
| 成就 | `GRANT_BADGE`/`GRANT_XP` 写入 `storyGrants` | — | **没有消费者，作者配置的徽章玩家拿不到**；`RuleEvaluator` 忽略 `window`/`aggregate` |

### 3.2 与最佳参照逐项对比

| 参照 | 它的核心机制 | 我们已有 | 缺口 | 目标做法（全部是现有组件的扩展） |
|---|---|---|---|---|
| **Disco Elysium**：技能检定 + Thought Cabinet | 白检定 / 红检定；被动检定（技能 + 6 对阈值，达到就多一句独白）；思想要「研究」一段时间才改变角色构筑 | `GameplayCheckEngine` d20 + `counter.*` + reroll + aspects + `CHECK_RESULT` | 白/红标签不可见；没有被动检定展示；没有「思想」这种延迟生效的状态 | 检定配置加 `retry: WHITE\|RED` 展示语义；站点正文加 `when: GTE counter.观察 4` 的条件插话段（依赖 chapter `when` 放开）。Thought Cabinet 映射为 `statusConditions` + `TICK_CLOCK`：拿到「念头」后走 N 站才生效（远期，g1 未给方案，属本合成的推断） |
| **Detroit**：流程图 + branch-and-bottleneck | 以章为瓶颈分叉，章末流程图显示全部路径和全球占比 | 引擎 ≥ Telltale | 内容是线性链 + 末尾一个分叉；选择是静默的 | ① 「TA 会记住的」即时回响（S）；② 结局图鉴：已达成的亮、未达成的显示剪影 + hint，只读聚合给出全城占比，样本 ≥30 才显示，不建表；③ 结局单一真源：由 `journeyStory.ending` 派生其余两处；④ 发布 lint：结局条件至少引用 2 个章节的状态（只提示，不阻断） |
| **Hades / Valve**：反应式对白规则 | 事实查询 → 规则 criteria → 匹配条件最多的胜出 → 台词播出后把记忆写回；优先级分层（主线 > 回应 > 闲聊），保底台词 | 条件 DSL、State、`npc_line_cache`、`CastVoiceAudioCache` | 台词不是可查询的记录；没有优先级、记忆和「只说一次」 | **ReactiveLineEngine**：纯函数，放在 chengyinhub-system，复用 `conditionsPass`。一期规则存在主题 JSON 的 `reactive{rules[]}` 段，零 DDL；记忆写入 `memory.said.{ruleId}`，与回执在同一次 CAS 里提交；一个服务对外提供 npc / companion / hint / wrong-reply / finale / share 六个通道。发布门 lint 检查兜底规则、被遮蔽的规则、答案泄露 |
| **Obra Dinn / Golden Idol**：推理验证 | 多槽陈述（谁 / 怎么 / 为什么）；三个一组确认；「≤2 处错」；词库里放诱饵词 | 服务端判题、线索背包、指控的线索门槛 | 指控是单槽 `SUBMIT_QA`，`maxTries:0` 永远不会输；线索只当便签展示，不能作为输入 | ① `accusation.slots[]` + 新 action `SUBMIT_ACCUSATION`（组合数从 4 升到 64）；② sort/classify/match/hangman 加 `closeHint{within:2}`，只给数量不给位置；③ 服务端滑动窗口限流，返回 `retryAfterSec`；④ 远期做 casebook kit：chip 来自已完成站点，服务端校验 chip 的归属 |
| **Pokémon GO / Ingress**：POI 设计 | POI 众审，建一次跨产品复用；最小间距；车速锁；三振只影响奖励；社区日 | 开局校验一次、扫码兜底、DESK 桌面完成、申诉；`TopicContentCopyServiceImpl` 支持 NEW_CITY | 守卫默认 off；没有安全层；NEW_CITY 没有现场核验；POI 跟着路线内容走，不能复用 | ① **不收紧半径**，维持业主 2026-11-13 的决定；② 守卫先开 shadow 只记录不拦截；③ 三段到站反馈（远 / 近 / 到）+ 震动；④ 作者端最小站距 100 m + 禁设地点；⑤ 侦察员流程（`BOUND_VERIFIED`）；⑥ 把「拍任意圣诞树」抽成「拍任意某类物」的通用能力 |
| **Zombies, Run!**：音频故事 | 声音优先，锁屏可听，音乐和环境音之间插播 30–90 秒的无线电角色 | `walking-sync` 引擎、`BackgroundAudioManager` 锁屏续念、BGM 闪避、CosyVoice | 没有内容，编辑器没有入口；定位只在前台；`fired` 只存在内存里 | **MVP（1 周，零 DDL）**：加固 walking-sync（精度门槛、全局冷却 + 1 条待播队列、按 nodeId 限定作用域、`fired` 写入 storyResume）；旁白在念时语音排队；字幕接 Cast 的颜色和名字；编辑器加「沿途语音」；预合成 TTS 存 OSS。**v2**：锁屏触发（`startLocationUpdateBackground`），须业主批准 |
| **剧本杀**：角色扮演 | 不对称个人剧本，分轮释放线索，投票指认，复盘 | A/B/C/D 角色视图由服务端按入队顺序分配；团队投票 `decidesEnding` | 角色视图只是把同一份内容切成几段，队友之间不互相需要；指认只能单人做 | ① `requiredFragments`：每个角色拿到当站必需的一块碎片；② 团队指认（每人一票，服务端汇总后公布 + 复盘）；③ 集合点节拍；④ 内鬼模式（只在信息层对抗）。不需要 WebSocket，4–10 秒轮询就够 |

### 3.3 目标架构（不新增引擎，只加 3 座桥 + 1 个服务）

```mermaid
flowchart TB
  subgraph Client["小程序 chengyinhub-xcx（只渲染，不判定）"]
    Story["故事流 story-continuous<br/>chapter blocks（when 全条件）"]
    Kits["playkit ×42<br/>（单一 kit 清单生成）"]
    Walk["walking-sync 走廊语音<br/>corridorBeats + castId"]
    NPCUI["NPC 呈现<br/>字幕胶囊 / 消息条 / 来电卡 / 便签 pin"]
    Hint["提示面板<br/>四级 + topic + 提示就绪"]
    Finale["完局面板<br/>结局图鉴 + 战绩格 + 下一条"]
    Tele["埋点<br/>chapter_* / tap_dead / flow_dead_end"]
  end

  subgraph Server["chengyinhub-system（唯一真源）"]
    Facts["FactQuery 只读视图<br/>run.* / player.* / env.* / event.* / memory.*"]
    Cond["StoryVocabulary + conditionsPass<br/>（唯一条件语言）"]
    Route["TopicRouteEngine<br/>LINEAR / BRANCH_GRAPH"]
    Judge["AdvancedActionJudgement<br/>+ 打乱 / 接近度 / 多槽 / 限流 / 计分"]
    RCS["ReactiveLineEngine（新服务）<br/>最具体者胜 → 优先级 → 新鲜度"]
    Bridge["storyGrants → player_badge 桥"]
    Overlay["活动覆盖层（后期）<br/>env.activeEvents"]
    Manifest["kits.json 单一清单<br/>→ SupportMatrix / MAIN_GAMEPLAYS / KIT_TYPES"]
    Gate["TopicRoutePublishGate<br/>内容 lint + 由 adv 派生提示/揭晓"]
    Mon["playStuckMonitorTask<br/>→ AlarmService"]
  end

  subgraph Data["已有存储（一期零 DDL）"]
    SJ["topic_route_session.state_json"]
    TJ["主题 JSON：journey_story_json<br/>reactive{} / corridorBeats / cast_config"]
    Cache["npc_line_cache（兜底池）<br/>CastVoiceAudioCache / OSS 预合成"]
    Ev["biz_event_log / topic_route_action"]
  end

  Story & Kits & Hint --> Judge
  Judge --> Route --> SJ
  Route --> Cond
  Facts --> Cond
  RCS --> Cond
  RCS --> Facts
  TJ --> RCS
  Cache --> RCS
  RCS --> NPCUI & Hint & Finale
  Walk --> NPCUI
  TJ --> Walk
  Route --> Bridge
  Overlay --> Facts
  Manifest --> Judge & Kits
  Gate --> TJ
  Tele --> Ev --> Mon
  SJ --> Mon
  Judge --> Finale
```

**设计原则**（同时满足 AGENTS.md「主题与玩法复用」和「边界」两节）
1. **一套条件语言**：只用 `StoryVocabulary` + `conditionsPass`。chapter `when` 放开为完整条件，客户端词表补上 ENV_IN。g5 run1 主张新建 `CriteriaValidator`，run2 主张直接复用现有 DSL；本合成采用 run2，复用现有 DSL。
2. **一张 kit 清单**：`kits.json` 同时生成服务端矩阵、`MAIN_GAMEPLAYS` 和客户端 `KIT_TYPES`，加一个漂移测试。
3. **一个台词服务**：ReactiveLineEngine，一期规则放在主题 JSON 里，`npc_line_cache` 只当已审核的兜底池。
4. **三座桥**：`storyGrants` → 徽章；提示和揭晓由 adv 派生；corridor `speaker` → `castId`。
5. **服务端权威不变**：反应层只选择「怎么说」，不改变判定；提示通道不返回答案字段；AI 生成的台词必须经过 `audit_status` 审核才能入池。
6. **验收**：两份不同主题配置执行同一个生产组件，同时保持实例隔离、原有权限、完成证明以及次数和奖励的围栏。

---

## 4. 排序路线图：Top 20（跨全部报告去重）

> 排序依据：玩家影响 ÷ 工作量，再按依赖关系调整。工作量 S ≤ 3 人日，M 1–2 周，L > 2 周。
> 「先问」：按 AGENTS.md 属于 Ask first 的项（改鉴权/判题/计分、新依赖、跨模块大改、生产 DDL、改 sys_config）。
> **所有 SQL 都只写成 `sql/draft_*` 或 `sql/migration_*` 草稿，由业主走 chengyin-db-migrate 只读预检并确认后执行。本合成没有、也不会连接任何生产库。**

### Now：P0 / Bug 止血（本周到下周）

| # | 改动 | 玩家影响 | 工作量 | 依赖 / 先问 | 基于的现有代码 | 来源 |
|---|---|---|---|---|---|---|
| 1 | **内容错位一次修**：76 站 PICK 的 `hint1/hint2/answer_reveal` 由 `hintLadder` 和正确选项生成（按 adv 的 MD5 做守卫）；改写 7 处泄露答案的 fail 回复；修正 7 处虚假史实（茂根大楼、曾国藩、《黄土地》、戒欺、吴山、冒牌货 #6 等）；EN 草稿**等中文修完再上** | 极高：每条付费路线都受影响 | S–M | 生产数据变更 → 业主确认；根治要在 `TopicRoutePublicationCompiler` 发布时由 adv 派生（M） | `applied_20261204_overhaul_part1-4`、`PuzzlePlayServiceImpl.java:200`、`flow-walk.js:164` | c3-P0-1/3/4/5、c2-P0-3、c3 附录 C |
| 2 | **qa 选项服务端打乱 + 答案位置 lint**：在两处 projection 对 qa 调用现有的种子化 `displayOrder`；发布 lint：同一主题里正确项落在同一位置的不超过 60% | 高：现在一直选 A 就能赢 | S | 判题按 optionId，不受影响；仍建议先问（判题投影） | `AdvancedGamePublicProjection.java:395/554`、`AdvancedGameRuntimeServiceImpl.java:3240-3254` | c2-P0-1 |
| 3 | **carol 季末止血（01-03 截止）**：① 兑奖步骤去掉「分享给朋友」，加活动规则 sheet（诱导分享合规风险）；② 脚本删除低俗插科打诨、重复段落和错误人名，最后一站不再写「下一站」；③ 把 `555a1157`/`7378f8a1` 死胡同修复带进线上，并加 `flow_dead_end` 渲染不变量 | 高：合规 + 在售付费线 | S | ① 需业主确认是否有意为之；重录只改动到的句子 | `xmas-finale/index.wxml:61`、`carol-end/index.wxml:119`、`xmas-script-20261212-applied/*`、`index.js:4333-4352` | c8-P0-1、c3-P0-6 / 附录 F、c6-C2 |
| 4 | **让「卡住」看得见**：① 埋点改为逐条校验，返回 `rejected[]`，修掉整批毒丸；② 加 `chapter_enter`/`chapter_end_shown`/`chapter_continue_tap`/`tap_dead`；③ 加 `playStuckMonitorTask`（照抄 `AuditBacklogMonitorTask`）→ `AlarmService`，并入 `photo_check_intent` 超时检查；④ `kit_fail{subpkg_load}`、`client_perf` 属性修复 | 高（间接）：今天的 carol 卡死只能靠玩家截图发现 | S–M（共约 3 人日） | 新 Quartz 任务、改埋点拒收语义 → 先问；生产是否配了 `alarm.webhook` 需业主读回（地址不进公开仓） | `ApiAnalyticsController.java:233-283`、`utils/analytics.js`、`AlarmService.java`、`play-boot.js:38-43`、`perf-probe.js:77-84` | c6-P0-1/2/3、C1/C3/C4/C6 |
| 5 | **漏斗断点五件套**：① landing 保留 `ref`，结算朋友圈卡改开公开页；② iOS 上通票、双人票和礼物票提前标注或隐藏；③ 付款后主按钮「开始游戏」（`_goAfterReveal('play')` 已写好）；④ 冷启动返回改为 `switchTab` 首页；⑤ 海报标题改用路线名，徽章数改用玩家实际拿到的数量 | 高：获客和转介绍 | S（每件） | ② 中期的虚拟支付注册见决策 9 | `settle/index.js:506-520`、`landing/index.js:163`、`MarketingProductPurchaseServiceImpl.java:330`、`pass-reveal/index.js:59`、`topic/index/index.js:1452`、`index.js:10365` | c8-P0-2/3、c8-P1-2、c1-P0-3、c1-P1-1/7 |
| 6 | **首局到站体验**：第一章末插入「去起点」卡（距离 + 腾讯地图导航）；拦截弹窗补上实际距离；拒绝定位后**不再静默永久降级**为 DESK（r16 新增问题）；进入 50 m 时震动 + 横幅「你到了：X」；开场视频加常驻的跳过按钮 | 高：首局流失 | M | 只用前台定位，不改到达政策 | `route-fly`、`play-fly.js:316`、`flow-walk.js`、`run-start-mode.js:71-77`、`play-location-once.js:186-205`、`fly-video.js` | c1-P0-1/2、c1-P1-5、g3#8 |
| 7 | **性能 P0 + 包体余量**：解码效果改为路径更新；在 /arrive 或游戏行进入一屏内时预发 `/advanced/start`；`chapterPrior` 只完整保留 1–2 章；`storyIntro.bg` 改用临时文件；给组件加 `pageLifetimes.hide`；**`subpackagePass/frames` 和 `templatedetail/art` 移到 CDN（约 +3.1 MB 余量）** | 高：现在 kit 要约 5 秒才出现，低端机卡顿；而且现在**加不了任何新 kit** | M | CDN 资源走现有 OSS | `play-look.js:237-255`、`advanced-game/index.js:221`、`story-continuous.js:62`、`play-fly.js:167`、`scripts/lib/package-graph.js` | c5-P0-1/2/3、c5-P1-2/5、c5 I-1/I-2 |
| 8 | **静默失效与可读性小修包**：组队幂等键按成员区分；D20 永久 pending 改为同 actionId 重发；高级站失去资格时显示全屏态；**`storyGrants` → `player_badge` 桥**（作者配置的徽章现在拿不到）；浅色配色的白字和「答对了」绿字对比度修复 | 中–高 | S（每件，合计约 4 人日） | 徽章桥按 `(member, source)` 唯一键做幂等 | `play-action-key.js:38`、`journey-check-recovery.js`、`business-refusal.js`、`TopicRouteEngine.java:312-355`、`TopicCompletionAwardServiceImpl.grantOnce`、`gen-look-palettes.js:127` | c7-P1-1/2/4、g5 E7、c4-P1-1/2 |

### Next 2 weeks：MVP 功能

| # | 改动 | 玩家影响 | 工作量 | 依赖 / 先问 | 基于的现有代码 | 来源 |
|---|---|---|---|---|---|---|
| 9 | **代价与计分**：一次答对才给满分，答错每次 −15、底分 40（Layton 式下限）；冷却在服务端执行并按 2/5/10 秒递增（MIT 式滑动窗口，返回 `retryAfterSec`）；ANSWER 级须先尝试 1 次或等 90 秒才解锁，并确认「这一站记 0 分」；PICK 的 `maxTries` = 选项数 − 1；指控 `maxTries:1–2`，加一个「指认错误」结局 | 高：成就感的前提 | M | **先问**（计分、判题）；依赖 #2；客户端显示服务端算出的剩余次数和冷却 | `PuzzleScorePolicy.java:20-31`、`PlayHelpOutcomeSupport.java:184-205`、`AdvancedGameRuntimeServiceImpl.java:3689/4465`、`mistake-cooldown.js` | c2-P0-2、c2-P1-4、g2#5、决策 1 |
| 10 | **提示梯 v2**：固定四级「去哪看 → 怎么做 → 部分答案（LETTER/DIGIT）→ 答案」；每级加 `topic` 分类（人物/地点/动机/操作）；`hintReadyAfter{wrong:2, idleSec:90}` 时入口脉动，但从不自动打开；到站送一次免费提示；把找不到地方（方向，不扣分）和解不出（提示，扣分）分开 | 高：卡住率和流失 | S–M | 依赖 #9 的计分；不改判定 | `/api/play/help`、`PlayHelpUsagePolicy`、`play-help-panel.js`、`playkit-hidden` 的 `HINT_AT=3` | g2#4、c2-P1-3、c2 IMPROVE（EXIT / Questo）、g5 R2-⑦ |
| 11 | **定位触发语音 MVP**（cloud-9 MVP 原样）：加固 walking-sync；旁白在念时语音排队；导航态 `keepAwake`；字幕接 Cast；编辑器「沿途语音」写入 `journey_story_json.corridorBeats`；后端白名单加 `nodeId/phase/cooldownSec/minAccuracyM/castId`；先做 3 条线（含一条头部线），每站 2 条，TTS 预合成 | 高：「到了以后」第一次有了声音，走路时段有了叙事 | M（工程约 5 人日 + 内容并行） | 零 DDL；只用前台（锁屏触发见决策 2）；依赖 #7 包体余量 | `walking-sync.js:46-200`、`story-narration.playClip`、`audio-session.js`、`CastVoicePresets.java`、`/cast/voice`、三处白名单 | cloud-9 §4、g3#1、g1 R3、g4r1#5 |
| 12 | **推理终局**：① 指控改为多槽 `slots[]`（谁 + 怎么 + 为什么），新 action `SUBMIT_ACCUSATION`；② sort/classify/match/hangman 加可选 `closeHint{within:2}`；③ 5 条悬疑线（9913101/701/901、9914101、9915101）终局前加指控，或做一个用 typein 汇总的 meta 谜题（每站 `passText` 给一个字） | 高：悬疑线从「任选即结案」变成真推理 | M | **先问**（新 action 和判定形状）；依赖 #9 | `playkit-accusation`、`AccusationOutcomePolicy`、`AdvancedActionJudgement`、`playkit-typein`、`passText` | g2#1/#2/#10、c2-P1-4、c2 IMPROVE（MIT / Puzzled Pint） |
| 13 | **选择可见化**：branch 选项加 `remember` 字段，选中后弹一行「{NPC} 会记住这件事」；chapter `when` 放开为完整 StoryVocabulary，支持隔章回收和 Disco 式条件插话；发布 lint：终局分支必须写一个结局会读的 tag，中途分支至少有 1 个 HAS_TAG 回收；没有效果的分支禁止发布 | 中–高：「选择算数」 | S–M | 改 `ChapterFlowCompiler` 属跨模块小扩展，先问；客户端 `story-vocabulary.js` 补 ENV_IN | `playkit-branch`、`/journey/stage-end`、`loadStageEnd`、`ChapterFlowCompiler.java:57`、`ChapterBlockReadSupport.java:127`、`sys.asked.*` | g1 R1/R6、g5 E3/E12、c2-P1-6 |
| 14 | **内容重做第一批（最弱 5 条 + 现场化）**：每 3 站至少 1 道现场观察题（以 9913001 大鹏所城为模板）；审过后应用 `draft_20261207_stopgames_content.sql`，恢复章节里描述的玩法；kit 换成更贴合的（9914701→mixer、9914801→pricepair/barter、9915101→countdown/quiethold…）；发布 lint 套装：单一 kit ≤40%、L2 ≠ 答案原文、罗盘提示 L1 不出现数字、现场题 ≥30%；处理版权音乐 | 高：兑现「到现场才能玩」的核心承诺 | M–L（内容为主） | 依赖 #1；版权见决策 4；只改内容和配置，复用现有 kit | `draft_20261207_stopgames_content.sql`、`draft_20261207_theme_fixes.sql`、`playkit-qa` TYPE、`AdvancedGameConfigValidator` | c2-P1-1/2、c3-P0-2、c3-P1-e/j、g3#3、c2b IMPROVE#5 |
| 15 | **NPC 一体化（脚本化，不做 AI 自由聊天）**：Cast 作为唯一真源；`companionLine` 在主题有 Cast 时读 `journey_story_json.lines[castId][slot]`，查不到再回落 `npc_line_cache`；在正文之外交付消息条和来电卡（不得模仿系统来电界面），4 种外观各一套 class；反应条件只用服务端已下发的事实：接近站点、站上停留、答错 1–2 次、信任变化、离线路 >200 m | 中–高：角色认人、有记忆 | M（约 2.5 周） | 依赖 #11；Cast 书页式合同的适用范围见决策 7；**AI 自由聊天另立项** | `cast-play.js`、`PlayPlayerQueryApplication.companionLine`、`theme-look.js` STYLES、`storyChat`、`/api/ai/npc/voice-chat`（现有自由探索） | cloud-9 §3/v2、g4r1#5、g4r2#1 |
| 16 | **完局循环**：结局图鉴（剪影 + 全城占比，样本 ≥30 才显示，只读聚合，不建表）；无剧透战绩格（服务端输出 `shareGrid`，作为单一真源）；「下一条路线」放到分享卡正下方，排除已拥有和已完成的，打开 `finishNearbyRoute`，48 小时内第二条 8 折；路线评级 S/A/B（复用 medal-screen，依赖 #9） | 高：二刷、传播、复购 | M | 分享不附任何奖励（合规）；依赖 #5、#9 | `selectEndingResults`、`life-archive.js`、`finish-route-recommendation.js`、`finish-offer.js`、`dailysign-poster.js`、`completion-share-card` | g1 R2、g4 r1#3/r2#3、g5 R2-④、c8-P1-5、c1-P1-6、c2-P1-7 |

### Later：平台化与社交层

| # | 改动 | 玩家影响 | 工作量 | 依赖 / 先问 | 基于的现有代码 | 来源 |
|---|---|---|---|---|---|---|
| 17 | **反应式内容系统 RCS**：ReactiveLineEngine + FactQuery，统一 NPC、陪伴、提示框架台词、答错回复、终章和分享文案；规则存主题 JSON 的 `reactive{}` 段；单一 kit 清单 `kits.json` 加漂移测试；作者「台词表」页签支持 CSV 导入导出，加发布门 lint | 高（长期）：回头客每次都听到新台词；作者只写规则和句子，不写代码 | M → L | **先问**（跨模块）；依赖 #13、#15；规则存储方式见决策 6 | `conditionsPass`、`State`、`npc_line_cache`、`CastVoiceAudioCache`、`GameplaySupportMatrix`、`TopicRoutePublishGate`、`story-rule-sentence.js` | g5 R1-1/R1-2、R2-①/⑦ |
| 18 | **推理 kit 家族**：`playkit-casebook`（路线词库 + 句子面板 + 永久铅字 + 未到访站「?」卡）、`playkit-testimony`（证言 × 证据，可信度归零只重启证言，从不让路线失败）、`playkit-streetseq`（街道方向或地标序列 + 每局种子） | 高（悬疑线）：独有的「地点即谜题」 | L | **先问**（新 kit 和 action）；依赖 #7 包体、#12；状态存在 session JSON，不建表 | `themeBag.clues`、`WrongReplies`、`playkit-compass` + `sensor-contract.js`、sort 判定 helper | g2 kit A/B/C、g4 山河旅探 |
| 19 | **组队社交层**：互补线索（`requiredFragments`）→ 团队指认（每人一票 + 复盘）→ 集合点节拍 → 内鬼模式（熟人队和俱乐部活动优先，导演台可以人工接管）；同步会话（暂停跟随领队） | 中–高：组队从「一个人拿手机」变成「必须合作」 | M–L | 改组队角色分配 → 先问；依赖 #12；按队计价另立项（支付） | `role-card-view.js`、`/api/play/encounter` roleView、`coop-help.js`、`team-progress`、`director.js` | g4 r1#1/#2/#8、r2#2/#8、g3#7、c2-P1-5 |
| 20 | **留存运营层**：活动覆盖层 + 城市节日日历（元宵 → 七夕 → 中元 → 中秋），退役写死的圣诞模块；徽章引擎补 `window`/`aggregate`/`set`；每周城市连签（冻结卡永不出售）；城市日课 + 无剧透格；作者节点漏斗面板；UGC 作者必须先通关才能发布 | 中–高（长期） | M–L | 新表和新入口 → 先问；依赖 #8 徽章桥、#17 | `environment.season`/`ENV_IN`、`xmas-*`/`carol-*`/`ApiXmasCardController`、`RuleEvaluator`、`claimDailySign`、`game_player_node_outcome`、`chengyinhub-quartz` | g5 R1-3/4/6/7/8、R2-③/⑤/⑥/⑧/⑩、g4r2#6 |

**没进前 20、但值得排期的**（工作量 S–M，可以穿插着做）：
- 抬头安全层：走路时点屏提示一次；车速 >25 km/h 暂停触发并问「你是乘客吗？」；作者端禁设地点（g3#2）
- 守卫 shadow + 三振阶梯（g3#4，改 sys_config 要先问）
- 跨城侦察员 `BOUND_VERIFIED`（g3#5）
- 「拍任意某类物」通用能力（g3#6）
- 首页首屏价值行「¥29 起」（c8-P1-1）
- 通票省钱行 / 补差升级（c8-P1-4）
- 召回订阅模板（c8-P1-6）
- 活动 `end_date` 宽限期（c7-P1-3）
- 限时站部署宽限（c7-P1-5）
- 定向模式离线缓存（c5-P1-6）
- Skyline 过渡与「减少动态效果」（c4-P1-3/4，r16）
- 孤儿反馈和工单接口接上调用方与后台页（c6-P1-1/C5）
- 进度钟常驻顶栏（g1 R10）
- 开局身份（g1 R9）

### 依赖关系（简图）

```mermaid
flowchart LR
  N1[1 内容错位] --> N14[14 内容重做]
  N2[2 qa 打乱] --> N9[9 代价计分]
  N9 --> N10[10 提示 v2]
  N9 --> N12[12 推理终局]
  N9 --> N16[16 完局循环]
  N5[5 漏斗断点] --> N16
  N7[7 性能+包体] --> N11[11 到站语音]
  N7 --> N18[18 推理 kit]
  N11 --> N15[15 NPC 一体化]
  N13[13 选择可见] --> N17[17 RCS]
  N15 --> N17
  N12 --> N18
  N12 --> N19[19 组队社交]
  N8[8 徽章桥] --> N20[20 留存运营]
  N17 --> N20
  N4[4 卡住监控] -.度量.-> N10
  N4 -.度量.-> N14
```

---

## 5. 需要业主拍板的事（10 项）

| # | 决策 | 选项 | 建议 | 理由 |
|---|---|---|---|---|
| D1 | **是否引入「代价」**（答错扣分、一次答对奖励、服务端冷却、ANSWER 门槛）——改 `PuzzleScorePolicy`，属于 Ask first | A 不改 / B 只显示不扣分 / C 扣分但有底分 40 | **C**，同时在点之前就写明代价（「再错 −15」） | 现在一路猜也能拿满分，评级和徽章都没有意义（G2）；底分保证不劝退休闲玩家；Urban Adventure Quest、Layton、EXIT 都是这种模型 |
| D2 | **锁屏后台定位**（到点语音在锁屏后也触发），需要修改小程序 AGENTS.md 的「定位仅前台按需」边界 | A 永不 / B v1 前台常亮，v2 只对「有声线路」开放后台 / C 现在就开 | **B**：v2 默认关、开局时由用户主动开「锁屏也播」、一局结束必停、提审录屏；先确认 roam 当前的后台定位版本是否过审 | 审核和隐私风险高（cloud-9）；前台 MVP 已经能验证价值；后台模式关屏反而更省电，是做 v2 的理由 |
| D3 | **内容修复路径** | A 只止血：提示和揭晓对齐 PICK / B 全量恢复原玩法（stopgames 草稿）/ C 先 A，再按路线逐条做 B | **C**：本周发 #1 的 SQL 草稿；最弱的 5 条（末日寒冬、冒牌货、毕业清仓、消失的她、乐队重聚）先做 B | A 当天就能消除「答案是另一道题」；B 才能兑现「现场观察」的承诺，但工作量 L |
| D4 | **版权音乐**（9913929、9914225、9914227、9914524 等答题音频和背景曲） | A 取得授权 / B 换原创或已授权曲目 / C 暂留 | **B**：没有书面授权的，本周一律下线替换 | 付费产品用商业录音是直接的法律风险；替换是内容侧 S–M |
| D5 | **carol 脚本里的低俗插科打诨**（「意淫」「吗的」等，16 城共用、已录成旁白），以及 01-03 前是否重录 | A 保留 / B 只改文本 / C 改文本 + 重录改动句 | **C**：先确认是否有意为之，再改文本，只重录改动到的句子 | 在售 12 天的季节付费线，口碑和审核风险都高；全量重录不划算 |
| D6 | **反应式台词规则存在哪** | A 扩展 `npc_line_cache` 表（g5 run1，需要 DDL）/ B 主题 JSON 的 `reactive{}` 段（g5 run2，零 DDL） | **B**：一期零 DDL；跨主题和城市级规则等确有用例时再议建表 | 符合「不默认新建表」；冻结快照和发布门的机制天然适用 |
| D7 | **NPC 交互边界**：Cast v1 合同禁止正文聊天气泡；是否允许**正文之外**的消息条、来电卡和局后来信？AI 自由聊天是否扩展到路线角色？ | A 都不允许 / B 允许正文外的脚本化交付，AI 聊天暂缓 / C 全部放开 | **B**；同时补回缺失的 `docs/design/cast-contract-1119.md`，写清适用范围；TTS 台词标注「AI 合成」 | g4 两轮和 cloud-9 都建议「正文保持书页式，局外和正文外做角色时刻」；AI 自由聊天有审核、成本和人设漂移问题，应单独立项 |
| D8 | **活动 `end_date` 宽限** | A 一刀切（现状）/ B 结束前已开局的允许延长，上限可配（默认 2 小时） | **B**，play 顶栏显示「距活动结束 X 分钟」 | 自玩已有「开了就能走完」的规则，活动却没有，玩家付了钱却无法完成（c7-P1-3） |
| D9 | **iOS 上的通票、双人票和礼物票** | A 隐藏或标注（短期）/ B 注册为虚拟支付商品 / C 争取「线下服务可走 JSAPI」的裁定 | **短期 A**（本周），**中期 B 和 C 并行** | 现在 iPhone 用户下单后才失败（c8-P0-2），是最差的体验 |
| D10 | **防作弊与围栏**：守卫是否开 shadow；是否收紧半径或做模拟定位检测 | A 维持 off / B shadow 只记录 2–4 周，处罚只影响奖励、不封号 / C 收紧半径 | **B**；**不收紧半径**，维持 2026-11-13 的决定；暂不做模拟定位检测（小程序拿不到可靠的设备信号） | g3 主报告与附录在这点上分歧，主报告的论证更贴合现状；先拿到真实的作弊和漂移分布再决定 |

**另需业主读回的生产事实**（只读，本合成无权访问）：
- 生产是否配置了 `alarm.webhook`（#4 的前提）
- 生产的 `finishNearbyRoute` 取值（#16）
- 后台是否开通了 `startLocationUpdateBackground`（D2）
- `photo_check_intent` 的 UNKNOWN 状态是否本来就会长期停留（#4）
- 9921601 上海愚园路的来历（c3-F-12）
- c2 两轮之间的分歧，需要真机确认：kit 站到底计不计分；carol 拍照是自动通过还是走 AI 判定

---

## 6. 报告间分歧与本文的取舍

| 议题 | 分歧 | 本文取舍 |
|---|---|---|
| kit 数量 | 40 / 41 / 42 / 43 / ~50 / 60（各报告口径不同） | 以目录为准：42 个 `playkit-*`；付费内容实际用 9–11 种（c2 两轮分别只统计 applied 文件 / 含草稿） |
| 选项题数 | 86（c2 pass1）/ 99–100（c2 pass2、c3） | 采用 100 道 PICK（c3 逐站核对，c2 pass2 只计 applied） |
| 条件语言 | g5 run1 新建 `CriteriaValidator` / run2 复用 `StoryVocabulary` | 复用（零新语言） |
| 第一优先 | g4 run1 互补线索 / run2 角色来信；g5 run1 kit 清单 / run2 台词引擎 | 都放进 Later（#17、#19）；Now 和 Next 先做内容可信度和代价 |
| 半径 | g3 附录建议收紧到 30–80 m / 主报告不收紧 | 不收紧（D10） |
| carol 分享 | g4 run1 认为合规（服务端不要求分享）/ c8 认为文案暗示分享才能兑奖 | 两者都对：服务端合规，**文案不合规** → Now #3 |
| g1 工作量合计 | 自报「3S + 5M + 2L」，但其表格里没有任何一条标 L | 按表格逐条计 |

---

## 7. 中文简短总结

- **现状**：城瘾的引擎能力（服务端判题、条件图引擎、走廊语音、Cast、42 个 kit）在 108 个对标里处于中上；但线上 20 条付费路线只用了引擎最浅的一层。而且内容可信度出了系统性问题：答案几乎都是 A，76% 的提示和揭晓答的是另一道题，还有若干史实错误和版权音乐。carol 季节线另有合规和低俗文案风险，在售截止 01-03。
- **本周（Now 1–8）**：
  - 修内容错位，修 qa 打乱
  - carol 止血
  - 卡住监控
  - 漏斗断点
  - 首局到站体验
  - 性能和包体余量（只剩 3 KB）
  - 静默失效小修
  - 大多数是 S 级，以配置和 SQL 草稿为主
- **两周 MVP（Next 9–16）**：
  - 代价和计分
  - 提示梯 v2
  - 定位触发语音（1 周、零 DDL）
  - 多槽推理终局
  - 选择可见化
  - 内容现场化
  - 脚本化 NPC 一体化
  - 完局循环（结局图鉴、战绩格、下一条路线）
- **之后（Later 17–20）**：
  - 反应式内容系统（Valve/Hades 式，一个服务统一所有台词）
  - 推理 kit 家族
  - 组队社交层（互补线索、团队指认、内鬼）
  - 留存运营层（活动覆盖层、节日日历、徽章引擎）
- **需要拍板的 10 件事**：最关键的是 D1「引入代价」、D2「锁屏后台定位」、D3「内容修复路径」、D4「版权音乐」和 D5「carol 文案」。
- **输入缺口**：`SKILL-DRAFT.md` 和 Cast 合同文件在仓库里都不存在；14 个输入分支全部到齐，没有缺失。
