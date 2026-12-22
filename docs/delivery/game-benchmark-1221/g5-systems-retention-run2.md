# G5 · 系统、成长、留存与游戏架构对标（game-benchmark-1221）

> 角色：cloud researcher game-benchmark-g5 · 日期 2026-12-21 · 基线 `master@8026a0c9`
> 性质：**只读研究文档**。未改任何代码、未连生产、未部署。所有"建议"都是待排期的工单草案，不是已做的事。
> 关系：同一定时任务的另一次运行已在本分支提交 `g5-systems-retention.md`（主文档）。本文是独立的第二份研究，结论高度一致，可作交叉核对；差异主要在：本文核实了 `storyGrants` 无落地消费者、`RuleEvaluator` 只判阈值，并给出分期路线。
> 说明：任务要求先读的 `docs/game-design-skill-draft/SKILL-DRAFT.md` **在仓库中不存在**（全仓 find 无命中），本文未能参考它。

---

## 0. 执行摘要（先看这里）

**一句话结论**：城瘾后端其实已经有一个相当完整的"数据驱动叙事引擎"雏形——条件 DSL（`StoryVocabulary`，含 AND/OR/NOT、VISIT_COUNT、ITEM_HELD、ENV_IN…）、效果 DSL（SET/INC/ADD_TAG/ADD_ITEM/GRANT_BADGE…）、按局冻结的状态快照（`TopicRouteEngine.State`）、43 种 kit 的服务端判定。**缺的不是引擎，而是三根"桥"和一个"时间轴"**：

1. **台词没有统一的规则库**：作者台词（chapter `line` 块）、陪伴台词（`/api/play/companionLine`）、AI NPC 事件台词（`npc_line_cache`）、提示（`hint1/hint2` 与 `clues`/hintLadder）是四套互不相通的东西；chapter 的 `when` 还只认一条 `HAS_TAG`。→ 引入 Valve/Hades/Yarn Spinner 式 **"规则 + 事实 + 台词"反应式内容系统**，复用现有 `conditionsPass`，按"最具体匹配优先"选句。
2. **成就不落地**：`GRANT_BADGE`/`GRANT_XP` 只写进本局 `storyGrants` 台账，Java 侧没有任何消费者把它变成 `player_badge`；`RuleEvaluator` 自己注明只判阈值、`aggregate/window` 被忽略，连续天数逻辑写死在 `PlayerProgressionServiceImpl`。→ 补"台账→徽章"桥 + 收集册（Stardew 收集包 / 动森博物馆式套组）。
3. **没有日常仪式与可分享结果**：没有"所有人同一天同一题"的城市日课，没有无剧透分享格（Wordle）。→ 用现有 `dailySign` 的"按服务端日期确定性生成"能力扩成"今日城市题 + 战绩格"。
4. **没有活动时间轴**：`environment.season` 只是一个条件变量，没有赛季/限时活动/日历调度。→ 动森式"活动随配置下发、按真实时间开启"的**活动覆盖层（event overlay）**，不复制路线、只叠加规则与台词。

**Top 10 建议（详见 §4）**：① 反应式台词引擎（M→L）② `storyGrants`→徽章/收集册桥（S）③ 徽章规则引擎补 `window/aggregate`（M）④ 无剧透战绩分享格（S）⑤ 城市日课 + 连签保护（M）⑥ 活动覆盖层与城市季历（M）⑦ 提示阶梯并入规则库（S–M）⑧ UGC "通关验证才能发布" + 标签/精选货架（M）⑨ 站点"地头蛇"榜（Strava Local Legend，按近期次数而非速度）（M）⑩ 作者侧节点漏斗与通过率面板（Slay the Spire 式数据驱动平衡）（M）。

**最大杠杆**：①+⑦ 合起来让 NPC、语音、提示、陪伴共用一套"事实→规则→台词"，作者只写规则和句子，不写代码；这正好落在 AGENTS.md"新主题优先作为现有引擎的内容和配置、不复制判定引擎"的约束里。

---

## 1. 方法与来源说明

- 代码事实来自对当前 master 的只读阅读（文件路径与行号见 §3）；关键缺口（`storyGrants` 无消费者、`RuleEvaluator` 只判阈值、客户端 `story-vocabulary.js` 缺 `ENV_IN`、chapter `when` 仅 `HAS_TAG`）已二次 grep 核实。
- 外部资料来自 GDC Vault 条目、开发者访谈、官方文档与博客（§7 列出）。Valve 讲稿 PDF（Steam CDN）与 emshort 博客在本云会话网络策略下无法直接打开，Valve 系统的细节基于 GDC Vault 摘要、二手综述及广为引用的讲稿内容，**未逐页核对原稿**；Hades 对白触发系统的内部实现 Supergiant 没有公开文档，相关描述是基于 GDC 2021 讲座摘要和访谈的推断，已标注。
- 数据类声明（如 Duolingo 留存提升百分比）只引用官方博客的数字；第三方转述数字未采用。

---

## 2. 逐个对标（14 个产品 + 5 个内容引擎）

每条格式：**核心循环 / 成长与留存 / 内容与数据架构 / 作者工具 / 城瘾该偷什么 / 小程序+RuoYi 可行性 / 工作量**。

### 2.1 Animal Crossing: New Horizons（动森）

- **核心循环**：每天上岛 → 收集（鱼虫化石）/ 交易 / 装扮 → 和村民聊天 → 关机，明天再来。
- **成长与留存**：真实时间时钟；四季、节日、每日刷新（大头菜价、商店货架、村民对话）。京极彩（Aya Kyogoku）说同步真实时间是为了"让玩家把真实生活带进游戏"。节日不再是改系统时间就能到的固定日期，而是**通过在线更新下发**的限时内容；开发团队希望"两三年后还能给玩家惊喜"。
- **内容与数据架构**：日历驱动的内容表（日期窗口 × 半球 × 时段 → 可出现的生物/活动/台词）；博物馆 = 带完成度的收集册；村民台词按性格 × 关系 × 季节 × 最近事件选句。
- **作者工具**：第一方内部工具，无 UGC 编辑器（岛屿设计本身是 UGC，通过"梦境地址"分享）。
- **偷什么**：
  - **城市季历**：同一条路线在春节/元宵/中秋/圣诞有不同的台词、彩蛋和限定徽章——用"活动覆盖层"叠加而不是复制路线（我们已有 `environment.season/daypart/weekpart` 与 `ENV_IN` 条件，缺调度与下发）。
  - **博物馆式收集册**：每座城一本"城市图鉴"，站点/物件/NPC 台词收集都算格子。
  - **按时间刷新的 NPC 台词**："今天下雨，老板说……"——反应式台词的天然用例。
- **可行性**：高。时间判断必须服务端（防改手机时间），已具备 `environment` 注入。
- **工作量**：季历覆盖层 M；图鉴 M。

### 2.2 Stardew Valley（星露谷物语）

- **核心循环**：日循环（体力/时间）× 季循环（28 天 × 4 季决定作物）。
- **成长与留存**：社区中心**收集包（bundles）**——按季节集齐指定物品 → 解锁新区域；好感度"心"解锁人物剧情事件；节日日历固定在季节某天。ConcernedApe 说把社区当"顾问"，但方向必须由自己决定，并提醒内容可能"过多"。
- **内容与数据架构**：大量内容在数据文件中（物品、NPC 日程、事件脚本、对话按"季节_星期/心级"键选取）——这也是 mod 生态繁荣的原因。
- **作者工具**：无官方编辑器，但数据外置使 mod 社区自然生长。
- **偷什么**：
  - **收集包 = 跨路线的目标**：例如"老城七味"——在不同路线里拿到 7 件物品 → 解锁隐藏路线或商家优惠。我们已有 `themeRuntime.inventory`、`ITEM_ACQUIRED` 条件，缺"跨主题的持久收集"。
  - **关系值解锁剧情**：我们已有 `trust{castId:int}`（-2..2 增量），可用作"NPC 好感"解锁后续台词/章节。
  - **台词键约定**：`季节_关系级_事件` 这种可读键，适合作者写句子。
- **可行性**：高。
- **工作量**：跨主题收集包 M（需要持久层，见建议②）。

### 2.3 Hades（Supergiant）

- **核心循环**：一局一局冲出冥界；死亡回到大厅，与角色对话推进剧情。把"死亡"本身变成叙事奖励。
- **成长与留存**：永久升级（Mirror）、关系（礼物、心）、剧情线跨局累积；每次回家都有新对话。官方摘要：不到 20 人的工作室做出 **2 万余句全配音**台词；Kasavin 说同一段对话按与 Megaera 的关系写了三个版本。
- **内容与数据架构（推断）**：每句台词/每段对话是一条带**前置条件**的记录（已见过哪些台词、本局发生了什么、关系等级、刚死于谁），系统在合格候选中按**优先级/新鲜度**挑一条，播完记为"已播"。核心思路：**台词是数据库，不是脚本树**。
- **作者工具**：内部表格 + 脚本；写作与音频总监从第一天并行。
- **偷什么**：
  - **"回家必有新话"**：每次通关/失败回到主题首页或结算页，陪伴 NPC 根据"这次死在哪个站/用了几次提示/第几次玩"说不同的话。我们有 `player_run_session`、`decisionLog`、`sys.mistakes.*`、`sys.outcome.*`，事实都齐了。
  - **台词"已说过"记忆**：避免重复，是反应式系统的第二根支柱。
  - **失败也有奖励**：失败结算发一条剧情碎片，降低挫败感。
- **可行性**：高（纯服务端规则评估 + 现有 TTS 缓存 `CastVoiceAudioCache`）。
- **工作量**：随建议① M–L。

### 2.4 Slay the Spire

- **核心循环**：爬塔一局：战斗 → 选卡/遗物 → 路线分叉选择 → Boss。
- **成长与留存**：角色解锁、进阶难度（Ascension）、每日挑战（固定种子 + 修饰词，全球同题排行）。
- **内容与数据架构**：卡牌/遗物/事件/敌人都是数据；**每局完整记录**上传自建分析工具（Heroku），结合 Discord/主播反馈逐卡调整。GDC 2019《Metrics Driven Design and Balance》。
- **作者工具**：内部；后期 mod 支持（Steam Workshop）。
- **偷什么**：
  - **作者侧数据面板**：每个站点的到达率、通过率、平均尝试次数、提示使用率、弃局点——"哪一站卡死了人"一目了然。我们已有 `game_player_node_outcome`、`topic_route_action`、`game_command_receipt`，只缺聚合视图。
  - **每日固定种子挑战**：`topic_route_session.seed` 已存在，可做"今日种子"——同一天所有人遇到同样的随机分支/题目。
- **可行性**：高；聚合用离线任务（Quartz）写汇总表，不在请求路径上算。
- **工作量**：作者面板 M；每日种子 S（依赖建议⑤）。

### 2.5 Duolingo

- **核心循环**：每天一课（几分钟）→ 维持连胜（streak）→ 联赛周榜。
- **成长与留存**：streak 是核心。官方博客：把"每日目标"与 streak 解耦的 A/B 测试带来 **D14 留存 +3.3%**、日活 +1%；"连胜保护（Streak Freeze）"上限提高到 2 个后日活 +0.38%；Streak Wager 与"周末护身符"实验 D7 留存 +14%。团队做过 600+ 次与 streak 相关的实验；前 7 天留存最脆弱。官方也指出"7 天连胜用户完课率高 3.6 倍"是相关性。
- **内容与数据架构**：课程树 + 大规模 A/B 平台；通知文案按用户状态选择（本身就是一个反应式文案系统）。
- **作者工具**：内部课程编辑器。
- **偷什么**：
  - **最低门槛的"今日完成"**：streak 的计数单位必须极小（"今天在城里做了 1 个打卡/1 道城市题"），而不是"今天走完一条路线"。
  - **连签保护卡**：可由商家赠送/徽章兑换，正好接 `reward_drop_rule`。
  - **里程碑庆祝动画**：官方报告新庆祝动画使新用户 7 日留存 +1.7%——我们已有 `badge-3d`、`subpackagePass/reveal` 动效。
  - **注意**：城市探索有天气、出行成本，不能照搬"每天必须出门"；日课要能在家完成（城市题、明日预告），出门玩是加分项。
- **可行性**：高。微信订阅消息需用户逐次授权（一次性订阅），提醒能力弱于原生 App——要靠"分享回流"补。
- **工作量**：M（含建议③的窗口聚合）。

### 2.6 Wordle

- **核心循环**：每天一题，6 次机会，全球同题。
- **成长与留存**：一天一题的稀缺感（借鉴纽约时报 Spelling Bee）+ 统计/连胜。**分享格是玩家发明的**：新西兰玩家手打 emoji 方块，Josh Wardle 发现后做进游戏；分享上线后约两个月从 90 人涨到 30 万以上。Wardle：彩格"只留颜色，不剧透"。
- **内容与数据架构**：答案列表 + 日期索引，纯前端。
- **偷什么**：
  - **无剧透战绩格**：一局路线 = 一行站点格子：🟩一次过 🟨用提示 🟥失败/跳过 ⭐隐藏彩蛋，加上用时和"第 N 期"。可生成文字（适合粘贴到群）+ 小程序分享卡（画布图）。数据全部来自 `decisionLog`/`game_player_node_outcome`。
  - **"第 N 期"编号**：给日课一个公共期号，群聊里才能比较。
- **可行性**：很高。注意：分享卡不能带精确定位（合规），只带站点序号与结果。
- **工作量**：S。

### 2.7 Fortnite

- **核心循环**：一局大逃杀 / 创意模式。
- **成长与留存**：**赛季**（约 10 周）+ 战斗通行证（2017 年第 2 季引入，后从 70 级扩到 100 级）；新赛季旧通行证作废；2018 年第 4 季起用**一次性实时事件**推动跨赛季剧情（地图改变）。后期 Epic 在 GDC 承认实时事件频率下降，并以 UEFN（创作者工具）作为未来活动的载体。
- **内容与数据架构**：服务端热更的播放列表/活动配置；地图版本化。
- **偷什么**：
  - **城市赛季**：一季 6–10 周的主题（例如"冬夜城"），赛季任务跨多条路线/多个商家；赛季结束有"全城事件"（某天某时全城路线同时解锁一段终章）。
  - **"错过就没了"要克制**：城瘾用户是线下出行，FOMO 过强会伤口碑；赛季徽章可以"限时获得、永久展示"。
- **可行性**：中。赛季通行证若涉及付费，需走现有 `platform_pass_*` 并评估微信虚拟支付规则；本文不建议先做付费通行证。
- **工作量**：赛季框架 M（建议⑥），全城同步事件 L。

### 2.8 Genshin Impact（原神）

- **核心循环**：开放世界探索 + 角色养成；日常委托（每天 4 个 + 领奖）、树脂（体力）限制产出、每周 Boss、约 6 周一个版本。
- **成长与留存**：日 / 周 / 版本三层节奏；限时活动玩法常是**复用基础玩法的新皮**（新规则组合 + 新文本）。评论普遍批评后期日常变成"上线清体力"的苦差。
- **内容与数据架构**：活动 = 配置（活动 ID、开放时间、关卡集、奖励表、文本表），复用通用玩法模板。
- **偷什么**：
  - **活动 = 现有 kit 的配置组合**：这与 AGENTS.md "新主题优先作为现有引擎的内容和配置"完全一致——活动期间给已有站点叠加一个 kit 变体（`variants`）+ 台词 + 徽章即可。
  - **日 / 周 / 季三层节奏**：日课（建议⑤）/ 每周一条新"周末路线"/ 季（建议⑥）。
  - **反例**：不要做体力限制。线下路线本身就有时间成本。
- **可行性**：高（配置层面）。
- **工作量**：随建议⑥。

### 2.9 Jackbox Games / Codenames（机密代号）

- **核心循环**：一个共享大屏 + 每人手机当控制器（Jackbox）；Codenames 两队、队长给一个词的提示，队员猜，信息不对称。
- **设计要点**：Jackbox 手机端组件刻意很少（画画 / 选按钮 / 输入文字），浏览器即可，专门有工程师做"手机代言人"确保旧手机也能玩；"零门槛加入"是派对游戏的生命线。Codenames 的乐趣来自**角色信息不对称**。
- **偷什么**：
  - **组队路线的角色分屏**：我们已有 `roleViews`、`ASSIGN_ROLE`、`game_team_role_assignment`——可以做"队长看到线索、队员看到地图"的 Codenames 式分工站点。
  - **扫码即入局**：同行朋友扫小程序码直接加入队伍、看到同一局，不需要注册流程之外的步骤（登录仍需如实，不得引入假用户）。
  - **手机组件极简**：组队 kit 的子屏只用"选 / 拍 / 输入"三种控件。
- **可行性**：中。实时同步可用短轮询 + `version`（已有乐观锁），无需 WebSocket 起步。
- **工作量**：M。

### 2.10 Ring Fit Adventure（健身环大冒险）

- **核心循环**：用真实运动（深蹲、推环）在 RPG 中战斗推进剧情。
- **设计要点**：把运动"翻译"为游戏动作；强度可调；剧情给运动一个理由。（公开设计访谈较少，主要依据 Nintendo 发布的开发历程报道。）
- **偷什么**：
  - **步行 = 剧情资源**：我们已有 `steps`/`walk` kit 与 `SUBMIT_STEPS`、彩蛋触发 `STEPS`。可把"今天在路线上走的步数"作为反应式台词的事实（"走了 8000 步了，歇会儿吧"）。
  - **强度自适应**：对老人/亲子路线自动启用 `variants.relax`（已存在）。
- **可行性**：高（微信运动步数需授权，已有接入）。
- **工作量**：S（只是新增事实键）。

### 2.11 Strava

- **核心循环**：记录运动 → 上传 → 自动匹配**路段（segment）**排行榜 → 获得点赞（kudos）。
- **成长与留存**：路段是用户创建的；最快者得 KOM/QOM 皇冠。因为皇冠越来越难拿，Strava 推出 **Local Legend**——过去 90 天在该路段**次数最多**的人获得，奖励坚持而非速度，易易主、门槛低。部分排行榜功能后来移入付费。
- **偷什么**：
  - **站点地头蛇**：我们已有 `node_medal_claim`（站点名次奖牌，按先到）——补一个"近 90 天在本站打卡次数最多"的称号，适合本地常客和商家门店（门店站点的常客就是商家最想要的人）。
  - **UGC 路段**：用户自己划"段"，未来可演变为"玩家路线"。
  - **社交证明**：结算页展示"今天有 37 人走过这条线"。
- **可行性**：高；排行用 Quartz 每日汇总到小表，避免实时扫描 `player_node_progress`。
- **工作量**：M。

### 2.12 Dreams / Roblox / Super Mario Maker 2（UGC 管线）

- **Mario Maker 2**：上传前**必须自己通关**（clear check），设置通关条件、两个标签；上传上限从 32 → 64 → 100 逐步放开。这是"质量下限"的最便宜手段。
- **Roblox**：首页"为你推荐"是多阶段排序（候选生成 → 排序，目标包含参与度、变现、生态健康）；另有精选（Today's Picks 试点）、排行、好友、分享等信号；逐步向创作者公开信号与表现分析。
- **Dreams**：Media Molecule 以官方编辑精选（DreamShaping / 每周精选）+ 社区"Dream 冲浪"推广内容（本次检索未取得一手资料，细节未核对）。
- **偷什么**：
  - **发布前通关验证**：作者/商家发布路线前，必须在预览模式完整走通（可用虚拟到达、跳过 GPS，但每个 kit 必须判定 PASS 一次）。现有 `GameplaySupportMatrix.validateNode` 做的是静态校验，缺"动态可通关证明"。
  - **标签 + 编辑精选货架**：模板货架（`tpl-shelf`）已有；补"城瘾精选""本周新路线""商家路线"三个货架和简单热度排序。
  - **创作者看数据**：与 Slay the Spire 面板合并（建议⑩）。
  - **上传配额随信誉放开**：新作者每月 N 条，通过审核/好评后提升。
- **可行性**：中高；审核链（内容安全）必须保留，微信对 UGC 有内容安全要求。
- **工作量**：通关验证 M；货架 S；推荐算法 L（暂不建议）。

### 2.13 Pokémon GO / 现实地点游戏（补充对标）

- 不在任务清单，但对城瘾最直接：地点 = 内容锚点、真实天气影响出现内容、社区日（固定时段全城同玩）。社区日正是"全城同时段活动"的低成本版本，比 Fortnite 式实时事件好落地。工作量：随建议⑥。

---

### 2.14 数据驱动内容引擎（作者工具层）

| 引擎 | 核心模型 | 选择机制 | 对城瘾的意义 |
|---|---|---|---|
| **ink（inkle）** | 纯文本标记流程：knot/stitch、divert、变量；编译成 JSON，由运行时（C# / inkjs）执行；MIT 开源 | 作者显式写分支 | 适合线性章节；我们的 chapter blocks + `branch` 已经相当于简化 ink。**不建议引入 inkjs**（小程序包体 + 判定必须在服务端）。 |
| **Yarn Spinner 3** | 节点 + 变量；**line group**（`=>` 多候选行带条件）、**node group**（同名节点 + `when:` 头） | **saliency**：先过滤条件不满足的候选，默认策略 "best" 选**条件最具体**的；`when: always` 兜底 | **最接近我们要的"台词库"写法**，作者可读性好；直接借鉴其"同名候选 + when + 兜底"的写作模型。 |
| **articy:draft** | 可视化流程（flow fragment、对话、跳转）；全局变量（bool/int/string，按变量集分命名空间）；pin 上的条件/指令（C# 子集 expresso）；技术导出 JSON | 显式流程 + 条件 | 我们的 `theme_state_key`（clue./relation./counter. 命名空间）就是"变量集"；编辑器 `story-rule-sentence.js` 的"句子式条件"比 expresso 更适合非程序作者——保持。 |
| **Valve 动态应答系统（Left 4 Dead，Elan Ruskin GDC 2012）** | 每次"想说话"时把**事实**（说话人、地点、刚发生的事、世界状态、记忆）打包成查询；规则 = 一组条件（criteria）→ 应答组（多条台词） | **最多条件匹配者胜出**（最具体优先，通用规则兜底）；应答可写回事实（"说过了"），实现记忆、连续笑话；可被打断 | **目标架构的原型**（§5）。作者不需程序员就能加"特例"和"梗"。 |
| **Hades/Supergiant 对白优先级（推断）** | 每段对话 = 记录 + 前置条件（已播台词、关系、本局事件），带优先级 | 合格者中按优先级/新鲜度挑，播后记"已播" | 补上 Valve 模型缺的"**叙事推进优先**"：主线台词优先于闲聊。 |

**结论**：Valve 的"事实 + 规则 + 最具体匹配"、Yarn 的"候选组 + when + 兜底"写法、Hades 的"优先级 + 已播记忆"三者叠加，就是我们 §5 的目标形态。我们**已有**条件语言和事实来源，缺的是"台词作为可查询的记录"和"选择策略"。

---

## 3. 现状架构对照（读代码所得）

路径相对仓库根；Java 业务类在 `chengyinhub-system/src/main/java/com/chengyinhub/business/`，控制器在 `chengyinhub-admin/src/main/java/com/chengyinhub/web/`。

### 3.1 已经很强的部分

| 能力 | 现状 | 证据 |
|---|---|---|
| 条件 DSL | EQ/NE/GT…、HAS_TAG、NODE_COMPLETED、ITEM_HELD/ACQUIRED，加 AND/OR/NOT（深度≤3）、VISIT_COUNT、ROLE_IN、HAS_CONDITION、ITEM_EQUIPPED、CHECK_RESULT、ENV_IN；系统只读变量 `sys.hp/luck/mistakes.{node}/outcome.{node}/passed.*` | `service/support/StoryVocabulary.java:22-45`；`AdvancedGameConfigValidator.validateCondition`（约 2378）；`TopicRouteEngine.conditionsPass`（151） |
| 效果 DSL | SET/INC/ADD_TAG/FLOOR/ADD_ITEM/GRANT_BADGE/GRANT_XP/ADD_CONDITION/EQUIP/TICK_CLOCK，可挂在 root、check 成败、选项、outcome `after` 等处 | `TopicRouteEngine.applyEffects`（275）；`TemplateEffects.visit` |
| 状态快照（"事实"来源） | `State`：completed/visitedNodeIds、variables、tags、decisionLog、themeRuntime（背包）、trust{castId}、environment{weather,daypart,weekpart,season}、storyChoices… 整体序列化进 `topic_route_session.state_json` | `TopicRouteEngine.java:487-540` |
| Kit 框架 | 客户端 `KIT_TYPES` 约 43 种，单一 `kitaction` 出口；服务端唯一真源 `AdvancedGameConfigValidator`（SCHEMA_VERSION=1）+ `AdvancedActionJudgement` 纯判定 + 幂等键/回执 | `chengyinhub-xcx/pages/playkit/components/playkit/index.js:6-36`；`AdvancedGameRuntimeServiceImpl`；`ApiAdvancedPlayController` |
| 结果规则 | `outcomeRules{version, pass{after}, fail{after}}`，选项级 `after.nextStepId`；完成型 kit 禁设 fail | `GameplayOutcomeRules.java`、`GameplayOutcomeEngine.java` |
| 路线图 | 边：trigger{type,outcomeCode}、conditions、effects、once、maxVisits、fallbacks、加权选择 | `TopicRouteEngine.advance`（37-60）、`eligibleEdges`（118） |
| 作者工具 | 主题编辑器、章节流编辑器、路线图编辑器、句子式条件编辑器、节点模板编辑器；整题模板复制 + 规则 ID 重映射 | `pages/publish/fabu/index.js`、`pro-editor-story.js`、`story-rule-sentence.js`、`TopicTemplateRuleIdentityRemapper` |
| 角色与语音 | cast（≤12）、语音预设/录音、TTS 缓存 | `CastConfigSupport.java`、`CastVoiceAudioCache` |

### 3.2 缺口（按影响排序）

| # | 缺口 | 证据 | 影响 |
|---|---|---|---|
| G1 | **台词四套互不相通**：chapter `line` 块（作者写）、`/api/play/companionLine`、AI NPC `npc_line_cache`（event_type × node 预生成变体）、`npc_route_egg`（地理彩蛋） | `ChapterFlowCompiler.java:82`；`ApiPlayProgressController`；`ApiAiNpcController` | 同一 NPC 在不同场合"人格分裂"；作者无法写"如果玩家第三次失败就……" |
| G2 | **chapter `when` 只认一条 `HAS_TAG`** | `ChapterFlowCompiler.java:57,93-98,325` | 主 DSL 的强大能力没传到叙事层 |
| G3 | **提示两套**：模板列 `hint1/hint2/answer_reveal` vs advanced `clues`/hintLadder | `CmsMemberTemplate`；`AdvancedGameConfigValidator.validateClues` | 提示无法按"卡了多久/错了几次"自适应 |
| G4 | **`GRANT_BADGE`/`GRANT_XP` 不落地**：只写本局 `storyGrants`，Java 侧除 `TopicRouteEngine` 自身复制/getter 外无读者 | `TopicRouteEngine.java:312-355,523,554,603` | 作者配置的剧情徽章玩家拿不到（或仅在单局内可见） |
| G5 | **徽章规则只判阈值**：`RuleEvaluator` 注释自认 `aggregate/window`（如 natural_day_streak）被忽略；连续天数写死 | `badge/RuleEvaluator.java:9-11,34`；`PlayerProgressionServiceImpl:116-143` | 加新的留存徽章都要改 Java |
| G6 | **没有活动时间轴**：`season` 只是 `environment` 的一个值，无赛季/限时活动/日历调度表 | §3.1 State；全仓无 season/event 调度 | 无法运营节日与赛季 |
| G7 | **没有每日仪式与分享格**：`dailySign`（按服务端日期确定性生成"今日城市签"）只是节点级 addon；分享有 `roam_share_snapshot`、海报，但无"战绩格" | `Runtime.claimDailySign`；`ApiRoamShareController` | 缺少回流引擎 |
| G8 | **客户端词表漂移**：`story-vocabulary.js` 缺 `ENV_IN` | grep 核实 | 作者编辑器写不出季节/天气条件 |
| G9 | **状态分散**：`topic_route_session.state_json`、`game_runtime_session.state_json`、`game_story_state.variables_json`、`player_node_progress` | 各 migration | 跨主题"玩家记忆"（玩过几条线、认识哪些 NPC）无处可查 |
| G10 | **结局/纪念品非通用**：xmas 专用组件与客户端拼图 | `pages/play/components/xmas-finale`、`utils/xmas-end.js` | 每个主题都要重做结局 |
| G11 | **作者看不到数据**：有 outcome/receipt 原始数据，无漏斗聚合 | `game_player_node_outcome`、`topic_route_action` | 无法数据驱动地调难度 |

---

## 4. Top 10 建议（排序）

排序依据：对留存/回流的预期影响 × 对现有架构的复用度 ÷ 工作量。每条给出准备复用的能力、实现路径、可变配置与测试（遵循 AGENTS.md"工单必须写出复用能力 key、实现路径、可变配置和测试"）。

| 排名 | 建议 | 对标 | 复用 | 工作量 | 需先问用户？ |
|---|---|---|---|---|---|
| 1 | 反应式台词引擎（规则+事实+台词），统一 NPC/陪伴/语音/提示 | Valve DRS、Hades、Yarn saliency | `conditionsPass`、`State`、cast、TTS 缓存、`npc_line_cache` 作兜底池 | 第一期 M，全量 L | 是（跨模块） |
| 2 | `storyGrants` → `player_badge` 桥 + 城市图鉴/收集包 | 动森博物馆、Stardew 收集包 | `TopicCompletionAwardServiceImpl.grantOnce` 模式、`player_badge`、`ITEM_ACQUIRED` | S（桥）+ M（图鉴） | 桥：否；图鉴新表：是 |
| 3 | 徽章规则引擎补 `window/aggregate`（自然日连续、N 天内次数、跨主题计数） | Duolingo | `growth_badge.unlock_rule`、`RuleEvaluator`、Quartz | M | 否 |
| 4 | 无剧透战绩分享格（文字 + 分享卡） | Wordle | `decisionLog`、`game_player_node_outcome`、`roam_share_snapshot`、`dailysign-poster.js` 画布 | S | 否 |
| 5 | 城市日课（全城同题、期号、可在家完成）+ 连签保护卡 | Wordle、Duolingo、StS 每日种子 | `dailySign` 确定性生成、`topic_route_session.seed`、现有 qa kit、`reward_drop_rule` | M | 是（新入口） |
| 6 | 活动覆盖层（event overlay）与城市季历 | 动森、原神、Fortnite、Pokémon GO 社区日 | `environment.season`、`ENV_IN`、`variants`、主题 runtime `events` | M | 是（新表/运营后台） |
| 7 | 提示阶梯并入规则库（按错次/时长/尝试次数自适应） | Hades 反应、Valve | `sys.mistakes.*`、`/api/play/puzzle/hint`、`/hint/unlock`、`clues` | S–M | 否（不改判定） |
| 8 | UGC 发布前"通关验证" + 标签 + 精选货架 + 信誉配额 | Mario Maker 2、Roblox | 预览模式、`GameplaySupportMatrix.validateNode`、`tpl-shelf` | M | 是 |
| 9 | 站点"地头蛇"（近 90 天次数最多）+ 社交证明 | Strava Local Legend | `node_medal_claim`、`player_node_progress`、`ApiScopedLeaderboardController` | M | 否 |
| 10 | 作者侧节点漏斗/通过率/提示使用面板 | Slay the Spire | `game_player_node_outcome`、`topic_route_action`、Quartz 汇总 | M | 否 |

### 4.1 各条要点

**① 反应式台词引擎**——见 §5 完整草图。第一期范围：只做"陪伴 NPC 在 4 个时刻说话"（到站 / 通过 / 失败 / 结算），规则存在主题 JSON 内，服务端选句；chapter `when` 放开为完整 `conditionsPass`（同时修 G2）。测试：同一组规则在两个不同主题配置下运行同一 `ReactiveLineEngine`，断言最具体规则胜出、`once` 规则不重复、冷却生效、无匹配时落到兜底。

**② 徽章落地桥**——在 `PlayNodeCompletionApplication` 现有调用 `TopicCompletionAwardServiceImpl.grantOnce` 之处旁边，读取本局 `State.storyGrants` 中 `GRANT_BADGE` 项，按 `(member, source_type=剧情, source_id=topic:node:code)` 幂等写 `player_badge`（唯一键防重复，遵守 owner 校验）。`GRANT_XP` 同理写 `player_growth`。测试：同一局重放/重复提交不重复发；不同成员隔离；失败局按配置是否发放。**图鉴/收集包**：定义"一本册 = 若干格子，每格 = 一个条件"（复用条件 DSL，事实来源换成玩家持久数据），需要新表 → 按规定写 `sql/migration_*.sql` 并先问用户。

**③ 徽章规则窗口**——让 `RuleEvaluator` 真正支持 `window: natural_day_streak | rolling_days:N` 与 `aggregate: count|distinct_topic|sum_mileage`；聚合由 Quartz 每日写快照或在 `onNodeDone` 增量计算；把 STREAK_3/7 从硬编码迁到定义。测试：跨月、跨时区（统一 Asia/Shanghai 自然日）、补签/保护卡。

**④ 战绩格**——格式示例：

```
城瘾·老城夜行 第 12 期  7/8 ⏱ 1:42
🟩🟩🟨🟩⬛🟩🟩⭐
```

🟩 一次通过 · 🟨 用了提示 · 🟥 失败 · ⬛ 跳过 · ⭐ 隐藏彩蛋。不含站点名、坐标、答案。服务端出 `shareGrid` 字段（单一真源，防伪造），客户端只渲染文字和画布卡。测试：格子与 outcome 一一对应；不泄露答案字段。

**⑤ 城市日课**——"今日城市题"：每城每天 1 题（看图认地标 / 城市冷知识 / 方言猜词），复用 `qa` kit 与服务端判题，**不新增判题分支**；题库按 `(city, date)` 确定性抽取（同 `claimDailySign` 思路）；完成计入 streak（建议③）；出战绩格（④）；当天在实地完成某站可得"双倍"。题目来源：路线作者可把自己的站点题"捐"进城市题库（UGC 回流）。

**⑥ 活动覆盖层**——`event = {id, cityScope, window{start,end,timezone}, overlays[{topicId|tag, lines[], variants, grants[]}], badge}`：活动期间对匹配的路线叠加反应式台词、kit 变体与限定徽章，**不复制路线**；时间判断只在服务端（注入 `environment.activeEvents`，用 `ENV_IN` 判断）。先把客户端 `story-vocabulary.js` 补上 `ENV_IN`（G8）。季历：春节/元宵/端午/中秋/国庆/圣诞 + 本地节庆。

**⑦ 提示阶梯**——把 `hint1/hint2/answer_reveal` 与 `clues` 统一表达成 channel=`hint` 的规则：`criteria: sys.mistakes.{node} >= 2` 或 `elapsedSec >= 180` → 解锁下一级。仍走现有 `/hint/unlock` 扣费/计数合同，**不在客户端判定、不泄露答案**。

**⑧ UGC 通关验证**——发布按钮前置条件：本版本内容哈希下，作者账号在预览模式产生过一条"全部站点 PASS"的会话回执；内容一改哈希失效。配合两标签、"本周新路线 / 精选 / 商家路线"货架、新作者每月发布配额。

**⑨ 地头蛇**——每站每日汇总"近 90 天有效打卡次数"（同一人同站每天最多计 1 次，防刷），每站一位地头蛇，结算页与站点卡展示；商家站点可对地头蛇发券（走现有奖励链，需商家授权）。

**⑩ 作者数据面板**——每路线：开局数、各站到达率、通过率、平均尝试、提示使用率、弃局站、平均用时；每 kit 类型全平台基线对比。Quartz 夜间汇总到只读汇总表；作者只能看自己的路线（owner 校验）。

---

## 5. 目标架构草图：反应式内容系统（Reactive Content System, RCS）

### 5.1 设计原则

1. **事实不新建存储**：事实是从现有状态"读"出来的视图（`State` + 玩家持久数据 + 环境 + 本次事件），不搞第二个状态库。
2. **条件不新建语言**：规则的 criteria 就是现有条件 DSL（`StoryVocabulary` + `conditionsPass`），编辑器继续用 `story-rule-sentence.js`。
3. **服务端选句**：选择在服务端完成（防剧透、可审计、AI 生成内容须经审核）；客户端只渲染与播放。
4. **一个引擎，多个通道**：NPC 台词、陪伴、内心声音、提示、到站播报、分享文案都是"通道（channel）"。
5. **作者写句子，不写代码**：Yarn 式"同一个触发点下多个候选 + when + 兜底"。

### 5.2 组件图

```
              ┌────────────── 触发点（Concept）──────────────┐
  到站 arrive │ kit 判定 PASS/FAIL │ 提示请求 │ 结算 │ 回到主题页 │ 活动开始
              └──────────────┬──────────────────────────────┘
                             ▼
   ┌───────────────── FactQuery 构建（只读视图）─────────────────┐
   │ run.*     ← TopicRouteEngine.State（visited/tags/variables/  │
   │             trust/decisionLog/themeRuntime/sys.*）           │
   │ player.*  ← 持久：完成路线数、本城次数、streak、已获徽章      │
   │ env.*     ← weather/daypart/season/activeEvents（服务端时钟） │
   │ event.*   ← concept、nodeId、kitType、outcome、mistakes、     │
   │             elapsedSec、steps                                  │
   │ memory.*  ← 已说过的 lineId / ruleId（本局 + 跨局）           │
   └──────────────────────────┬───────────────────────────────────┘
                              ▼
   ┌──────────── ReactiveLineEngine（纯函数，chengyinhub-system）──┐
   │ 1. 取候选：rules where concept==触发点 && channel∈请求通道     │
   │    来源优先级：活动覆盖层 > 主题规则 > 城市规则 > 平台兜底       │
   │ 2. 过滤：conditionsPass(criteria, facts)；cooldown；once        │
   │ 3. 打分：specificity(=满足的条件数) + priority（主线>闲聊）      │
   │ 4. 取最高分组，组内按 weight + 未说过优先随机（seed 可复现）    │
   │ 5. 输出 Line + 待执行 effects（写 memory.*、trust 等）          │
   └──────────────────────────┬───────────────────────────────────┘
               无匹配 ─────────┼───────── 命中
                 ▼                          ▼
   npc_line_cache（已审核的              Line{text, speaker, voiceRef,
   AI 预生成变体）→ 仍无则静默            channel, ui}
                                            ▼
                         TTS 缓存（CastVoiceAudioCache）→ 客户端渲染
```

### 5.3 数据形状（草案，存于主题 JSON，第一期不新建表）

```json
{
  "reactive": {
    "version": 1,
    "rules": [
      {
        "id": "r_laozhang_fail_twice",
        "concept": "KIT_FAIL",
        "channel": "npc",
        "speaker": "c_laozhang01",
        "priority": 10,
        "criteria": { "op": "AND", "children": [
          { "op": "GTE", "key": "sys.mistakes.{node}", "value": 2 },
          { "op": "EQ",  "key": "relation.laozhang", "value": 1 }
        ]},
        "once": false,
        "cooldown": { "scope": "run", "concepts": 3 },
        "lines": [
          { "id": "l1", "text": "又错了？别急，看看门楣上的字。", "weight": 1 },
          { "id": "l2", "text": "我年轻时也在这儿卡过——抬头。", "weight": 1 }
        ],
        "effects": [ { "op": "INC", "key": "counter.laozhang_help", "value": 1 } ]
      },
      {
        "id": "r_fallback_fail",
        "concept": "KIT_FAIL",
        "channel": "npc",
        "speaker": "c_laozhang01",
        "criteria": null,
        "lines": [ { "id": "f1", "text": "再试一次。" } ]
      }
    ]
  }
}
```

- `concept` 枚举（首批）：`ARRIVE`、`KIT_PASS`、`KIT_FAIL`、`HINT_REQUEST`、`IDLE`（长时间无操作）、`RUN_END`、`RETURN_HOME`、`EVENT_START`。
- `channel`：`npc`、`companion`、`voice`（内心声音）、`hint`、`narration`、`share`。
- `{node}` 占位由引擎在构建事实时替换为当前节点。
- `memory.*` 写回：引擎自动记录 `memory.said.{ruleId}`；作者可在 effects 中写 `relation.*`/`counter.*`（复用现有效果 DSL 与 `theme_state_key` 注册）。
- 跨主题（城市/平台级）规则与活动覆盖层需要独立存储 → 第二期再议新表，按规定先问用户。

### 5.4 与现有组件的接线

| 现有组件 | 在 RCS 中的角色 | 改动性质 |
|---|---|---|
| `TopicRouteEngine.conditionsPass` / `applyEffects` | criteria 求值、effects 执行 | 复用，不改语义 |
| `AdvancedGameConfigValidator` | 新增 `reactive` 段校验（复用 `validateCondition`、`MAX_STATE_REFS`） | 扩展 |
| `ChapterFlowCompiler` | chapter `line`/`text` 的 `when` 放开为完整条件（G2） | 小扩展 |
| `/api/play/companionLine` | 改为 RCS 的 `companion` 通道出口 | 内部替换，接口不变 |
| `npc_line_cache` | 无规则命中时的已审核兜底池 | 复用 |
| `hint1/hint2/answer_reveal`、`clues` | 编译成 `hint` 通道规则（兼容读取旧字段） | 适配层 |
| `CastVoiceAudioCache` | 台词语音 | 复用 |
| `story-rule-sentence.js` | 作者写 criteria | 复用；补 `ENV_IN`（G8） |

### 5.5 风险与边界

- **剧透与判定安全**：hint 通道不得返回答案字段；规则选择只在服务端；客户端不缓存未解锁台词。
- **AI 内容**：AI 生成的台词只能经 `npc_line_cache.audit_status` 审核后入池，不得实时直出到规则命中位。
- **性能**：每次触发规则数有上限（建议每主题 ≤ 500 条、单 concept ≤ 50 条），纯内存求值；`state_json` 已在会话中加载，不新增查询。
- **兼容**：`reactive` 段可选；旧主题行为不变；`SCHEMA_VERSION` 不必升级（可选段）。
- **AGENTS.md 合规**：改 Validator/跨模块属"Ask first"；新表必须走 `sql/migration_*.sql`；本文不改任何代码。

---

## 6. 分期路线（建议）

| 阶段 | 内容 | 依赖 |
|---|---|---|
| P0（1–2 周） | ② 徽章落地桥；④ 战绩格；G8 客户端补 `ENV_IN` | 无 |
| P1（3–4 周） | ① RCS 第一期（陪伴 4 个触发点 + chapter `when` 放开）；⑦ 提示阶梯 | 用户批准跨模块 |
| P2（4–6 周） | ③ 徽章窗口；⑤ 城市日课；⑨ 地头蛇；⑩ 作者面板 | ③ 先于 ⑤ |
| P3 | ⑥ 活动覆盖层 + 首个城市季（春节）；⑧ UGC 通关验证与货架；图鉴 | 新表审批 |

---

## 7. 来源

**游戏与产品**
- Animal Crossing：[Game Developer — Why Nintendo's new Animal Crossing features allow instant change](https://gamedeveloper.com/design/why-nintendo-s-new-i-animal-crossing-i-features-allow-instant-change-in-the-real-time-game)；[GamesRadar — developers think playing without time travel's best](https://gamesradar.com/animal-crossing-new-horizons-developers-think-playing-without-time-travels-best-in-the-long-run)；[Nookipedia — New Horizons](https://nookipedia.com/wiki/New_Horizons)；[Wikipedia — ACNH](https://en.wikipedia.org/wiki/Animal_Crossing:_New_Horizons)
- Stardew Valley：[Game Informer — How Stardew Valley keeps building on success (2020)](https://www.gameinformer.com/2020/09/08/how-stardew-valley-keeps-building-on-success)；[NPR — legacy and future of Stardew Valley (2025)](https://www.npr.org/2025/01/24/g-s1-44510/the-legacy-and-future-of-the-farming-game-stardew-valley)；[Wikipedia — Stardew Valley](https://www.wikipedia.org/wiki/Stardew)
- Hades：[GDC — Dive into the dialogue of Hades (GDC 2021)](https://gdconf.com/news/dive-dialogue-hades-gdc-2021)；[Game Developer — Dive into the dialogue of Hades](https://gamedeveloper.com/audio/dive-into-the-dialogue-of-i-hades-i-at-gdc-2021)；[Game Developer — How Supergiant weaves narrative rewards into Hades](https://gamedeveloper.com/design/how-supergiant-weaves-narrative-rewards-into-i-hades-i-cycle-of-perpetual-death)；[GDC Podcast ep.16 — Greg Kasavin](https://gdconf.com/news/roguelikes-and-narrative-design-hades-creative-director-greg-kasavin-gdc-podcast-ep-16)；[GameRant — Hades writer on Meg](https://gamerant.com/hades-writer-meg-detail/)
- Slay the Spire：[GDC — Learn Slay the Spire's metrics-driven approach (GDC 2019)](https://gdconf.com/news/learn-slay-spires-successful-metrics-driven-approach-game-balancing-gdc-2019)；[Game Developer — How Slay the Spire's devs use data to balance](https://gamedeveloper.com/design/how-i-slay-the-spire-i-s-devs-use-data-to-balance-their-roguelike-deck-builder)
- Duolingo：[Duolingo Blog — Improving the streak](https://blog.duolingo.com/improving-the-streak)；[Duolingo Blog — How the streak builds habit](https://blog.duolingo.com/how-duolingo-streak-builds-habit)；[Duolingo Blog — Streak research](https://blog.duolingo.com/duolingo-streak-research/)；[Making Duolingo — How streaks keep learners committed](https://making.duolingo.com/how-streaks-keep-duolingo-learners-committed-to-their-language-goals)；[Lenny's Newsletter — Duolingo streaks](https://www.lennysnewsletter.com/p/duolingo-streaks)
- Wordle：[Game Developer — Josh Wardle reflects on Wordle](https://www.gamedeveloper.com/marketing/josh-wardle-reflects-on-the-the-unconventional-road-to-wordle-s-success)；[The Spinoff — those coloured boxes are New Zealand's fault](https://thespinoff.co.nz/media/13-01-2022/those-coloured-boxes-on-twitter-are-new-zealands-fault)；[NPR — Wordle phenomenon](https://www.npr.org/2022/01/14/1072980440/a-simple-word-game-is-the-newest-social-media-phenomenon)；[Wikipedia — Wordle](https://en.wikipedia.org/wiki/Wordle)
- Fortnite：[Wikipedia — Fortnite Battle Royale](https://en.wikipedia.com/wiki/Fortnite_Battle_Royale)；[Aftermath — Donald Mustard interview](https://aftermath.site/fortnite-donald-mustard-interview/)；[Giant Bomb — Expiration date: Fortnite and volatile content](https://www.giantbomb.com/profile/gamer_152/blog/expiration-date-fortnite-and-volatile-content/260018/)
- Genshin Impact：[PC Gamer — Genshin's endgame grind](https://pcgamer.com/genshin-impacts-endgame-grind-is-as-frustrating-as-it-is-unnecessary)；[PC Gamer — Resin system changes](https://pcgamer.com/genshin-impact-resin-patch-changes)；[Medium/GGDigest — AAA and F2P problems](https://medium.com/ggdigest/genshin-impact-has-the-problems-of-a-major-aaa-game-and-a-major-f2p-game-cc6a12d295cb)
- Jackbox：[Built In — design principles behind Jackbox](https://builtin.com/articles/jackbox-games-design-party-pack)；[Nintendo Life — Jackbox CEO interview](https://www.nintendolife.com/features/time-to-laughter-is-like-zero-jackbox-games-ceo-on-quiplash-t-shirts-and-10-years-of-party-packs)
- Ring Fit Adventure：[GoNintendo — conception of Ring Fit Adventure](https://gonintendo.com/stories/368192-nintendo-shares-insight-into-ring-fit-adventure-s-conception-how)；[Wikipedia — Ring Fit Adventure](https://en.wikipedia.org/wiki/Ring_Fit_Adventure)
- Strava：[Strava Support — Segments](https://support.strava.com/hc/en-us/articles/216917137-Strava-Segments)；[BikeRadar — Strava Local Legend](https://www.bikeradar.com/news/strava-local-legend/)；[DC Rainmaker — Strava Legends feature](https://dcrainmaker.com/2020/06/strava-legends-feature.html)
- Mario Maker 2 / Roblox：[Shacknews — How to upload levels in SMM2](https://shacknews.com/article/112641/how-to-upload-levels-in-super-mario-maker-2-course-maker)；[GameSpot — SMM2 upload limit](https://www.gamespot.com/articles/super-mario-maker-2-now-lets-you-upload-a-lot-more/1100-6472553/)；[Roblox Creator Docs — Discovery](https://create.roblox.com/docs/discovery)；[Roblox DevForum — Discovery past, present and future](https://devforum.roblox.com/t/discovery-on-roblox-past-present-and-future-vision/2859111)；[Roblox DevForum — Today's Picks pilot](https://devforum.roblox.com/t/introducing-today%E2%80%99s-picks-a-new-curated-sort-on-home-pilot/2910867)
- Dreams：本次检索未获一手资料，§2.12 中相关描述未核对。

**内容引擎**
- Valve：[GDC Vault — AI-driven Dynamic Dialog through Fuzzy Pattern Matching (Elan Ruskin, 2012)](https://gdcvault.com/play/1015317/AI-driven-Dynamic-Dialog-through)；讲稿 PDF（Valve Steam CDN，本会话网络不可达，未逐页核对）；[Game Developer — Creating behaviours with fuzzy pattern matching](https://gamedeveloper.com/blogs/creating-behaviours-with-fuzzy-pattern-matching)
- Yarn Spinner：[Saliency](https://docs.yarnspinner.dev/write-yarn-scripts/advanced-scripting/saliency)；[Storylets and Saliency: A Primer](https://docs.yarnspinner.dev/write-yarn-scripts/advanced-scripting/storylets-and-saliency-a-primer)；[Node groups](https://docs.yarnspinner.dev/write-yarn-scripts/advanced-scripting/node-groups)；[Blog — Saliency systems and state mutation](https://yarnspinner.dev/blog/saliency-and-state-mutation/)
- ink：[inkle/ink (GitHub)](https://github.com/inkle/ink)；[ink JSON runtime format](https://github.com/inkle/ink/blob/b1d54e7444713a84770c2df1dbc6fdc83706d7aa/Documentation/ink_JSON_runtime_format.md)；[inkjs](https://github.com/y-lohse/inkjs)
- articy:draft：[Flow fragments](https://www.articy.com/help/Flow_Objects_FlowFragment.html)；[Conditions & instructions](https://www.articy.com/help/adx/Flow_Conditions_Instructions.html)；[Scripting in articy](https://www.articy.com/help/adx/Scripting_in_articy.html)；[Global variables tutorial](https://www.articy.com/en/articydraft-first-steps-tutorial-series-l08-global-variables/)

---

## 8. 中文简述

本次对标了动森、星露谷、Hades、杀戮尖塔、多邻国、Wordle、堡垒之夜、原神、Jackbox/机密代号、健身环、Strava、Mario Maker/Roblox/Dreams 及 ink、Yarn Spinner、articy、Valve 动态应答、Hades 对白优先级等内容引擎。核心发现：城瘾已有完整的条件/效果 DSL 和按局状态快照，缺的是**统一台词规则库**、**剧情徽章落地**、**每日仪式与分享格**和**活动时间轴**。首推"规则+事实+台词"反应式内容系统（复用 `conditionsPass`，最具体匹配优先），让 NPC、语音、提示、陪伴共用一套；P0 先做徽章落地桥、战绩分享格和客户端补 `ENV_IN`。
