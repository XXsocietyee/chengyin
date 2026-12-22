# G1 · 叙事与选择类游戏对标研究（Narrative & Choice）

> 研究员：game-benchmark-g1（云端定时任务）· 日期：2026-12-21 · 分支：`review/games-1221-g1`
> 性质：**只读研究**，未改任何代码、配置或数据。没有访问生产环境，没有部署，没有合并。
> 对标范围：14 款主研究游戏和 3 款补充游戏。主研究：Disco Elysium、Detroit: Become Human、Life is Strange、Heavy Rain、The Walking Dead S1、Until Dawn、80 Days、Her Story、Pentiment、Kentucky Route Zero、Firewatch、What Remains of Edith Finch、Oxenfree、Citizen Sleeper。补充：Fallen London（QBN/storylets）、Heaven's Vault、Sorcery!。
>
> **来源说明**：外部事实来自网页检索。本会话的代理拦截了 wikipedia.org、pcgamer.com、gamedeveloper.com、gameinformer.com 等站点的全文抓取，所以大部分引用依据的是**搜索结果摘要**，没有逐页通读。标「(未溯源)」的是常识性描述，没有找到可引用的出处。凡是写进推荐的点，都尽量落在有出处的事实上。
> 另外，任务要求先读的 `docs/game-design-skill-draft/SKILL-DRAFT.md`：master 和所有远端分支都**不存在这个文件**，本报告没有用到它。

---

## 0. 执行摘要（Executive Summary）

**一句话结论：城瘾的叙事引擎能力远强于它现在讲出来的故事。瓶颈不在引擎，在三处：作者工具、玩家看得见的「后果反馈」、以及走路途中的叙事空档。**

1. **引擎层已经达到业界中上水准。**
   - 后端 `TopicRouteEngine` 是带条件的有向图：条件边、优先级、加权随机、`once`/`maxVisits`/`allowLoop`、fallback、终点集合。
   - 条件词表覆盖了 Fallen London 式 QBN（数值/标签/道具）、Disco 式检定（`CHECK_RESULT`）、天气/时段（`ENV_IN`）、角色（`ROLE_IN`）和到访次数（`VISIT_COUNT`）。
   - `JourneyRpg` 已经有 Blades in the Dark 系的进度钟（clocks）、魔鬼交易（bargain）、动量（momentum）和特质（aspects），与 Citizen Sleeper 同源。
   - 系统变量 `sys.asked.{站}.{选项}`、`sys.outcome/mistakes/passed.{站}` 等于自动记住玩家说过什么、过没过关。
2. **实际内容几乎只用了最浅的一层。**
   - 仓库里的种子内容（31 个圣诞寻树主题、4 条圣诞颂歌路线）全部是 `LINEAR` 线性章节链，只在末尾放一个分支站：二选一，`ADD_TAG`，再按 `HAS_TAG` 和 fallback 落到 2 个结局。
   - 种子 SQL 里 `BRANCH_GRAPH` 和 `edges` **零命中**。
   - 同一份结局文案在 3 处各存一遍：分支站终点 body、`journey_story_json.ending.endings`、`theme_runtime_config_json.endings`。
   - 这正是 Telltale 被骂「选择的幻觉」的结构（branch-and-bottleneck 只在最后一个瓶颈分叉），却还没有 Telltale 那套弥补手段：「TA 会记住的」提示、章末选择占比、结局流程图。
3. **对标后最该偷的，按投入产出排的 Top 3：**
   - **R1「TA 会记住的」即时回响**（S）。选择落地时弹一行「圣诞老人会记住你选了未来」，第 2–3 章再用 `stages[].end.changed` 把它点名回收。数据（`sys.asked`、tags）和展示位（章末结算半屏 `loadStageEnd`）都已经有了。
   - **R2 结局图鉴和全国占比**（M）。终章显示全部 ≤6 个结局：已解锁的亮、未解锁的剪影，加上「32% 的玩家走到这里」（Detroit 流程图）。这直接推动二刷，也天然是分享图。
   - **R3 走路电台**（M）。在两站之间的步行空档播 NPC 语音（Firewatch 的对讲机、Oxenfree 的边走边聊），复用已有的章节配音后台播放器和 NPC 声音克隆。这是城市定向**独有**的叙事时间：电脑游戏的玩家在走路时什么也不做，我们的玩家走路时正好在听。
4. 其余 7 条见 §4。**10 条都不需要新判题引擎、新插件加载器或新表**，全部是现有组件的配置、展示或最小扩展，符合 AGENTS.md「主题与玩法复用」的约束。工作量合计约 3S + 5M + 2L。

---

## 1. 我们现在的叙事架构（读代码和数据得出）

### 1.1 四层结构

| 层 | 代码真源 | 能力 | 内容实际用到 |
|---|---|---|---|
| **A 站内分支**（kit `branch`） | `pages/playkit/components/playkit-branch/index.js`、服务端 `Runtime.choose` | `branch.steps[]`：每步有 title、body、options（≤4）、`nextStepId`、`effects`、`terminal`、`outcomeCode`。整棵树**只在服务端**，客户端只拿当前一步，防止剧透 | ✅ 圣诞颂歌「跟哪个幽灵走」 |
| **B 主题路线图** | `chengyinhub-system/.../support/TopicRouteEngine.java`、`pages/publish/utils/publish/topic-route-graph.js` | `routeMode`：`LINEAR` 或 `BRANCH_GRAPH`。边带 `trigger{type: CHOICE \| PREFERENCE_RESULT \| ADVANCED_RESULT, outcomeCode}`、`conditions`、`effects`、`priority`、权重、`once`/`maxVisits`/`allowLoop`。另有 `fallbacks` 和 `terminalNodeIds` | ❌ 种子内容 0 处 |
| **C 主题剧情**（journeyStory） | `domain/JourneyStory.java`、`JourneyStoryValidator`、`PlayJourneyStoryServiceImpl` | `call`：开场 NPC 来电，含 opener、2–4 个选项、各自的 reply 和 brief。`stages[]`：每章一个问题，章末 `end.changed[when,text]` 写「这一章改变了什么」，`end.open` 写「接下来打开什么」。`ending`：`endings`（≤6 个，恰好 1 个默认）、`epilogues`、`exhibits`、`badges`、`optionalClues`、`dispositionNodeId` | 只用了 `ending.endings`/`badges` 的 `HAS_TAG` 和 fallback |
| **D 站点结果规则**（outcomeRules v1） | `pages/publish/utils/publish/outcome-after.js`（与服务端 `GameplayOutcomeRules` 同一口径） | 每站分 pass 和 fail 两种结果：回复（≤2000 字）、配图（≤3）、costs、effects（INC/FLOOR）、`nextStepId`。答题、比价、盲品、预测、抽卡、骰子各选项都可以单独写 after。**branch 的选项级 after 显示「暂未开放」** | 部分 kit 在用 |

### 1.2 状态模型

- **变量**：`variables`（数值）、`tags`、`inventory`/`acquired`/`equipped`（道具）、`statusConditions`（状态或特质）、`decisionLog`（到访序列）、`usedEdgeIds`/`edgeVisits`。
- **系统事实**：
  - `sys.asked.{nodeId}.{optionId}`：问过或选过哪一句，相当于 KRZ 式的「表达型选择」记录。
  - `sys.outcome.{nodeId}`、`sys.mistakes.{nodeId}`、`sys.passed.{nodeId}`：过关、出错次数、检定结果。
  - `sys.momentum`。
- **条件词表**：
  - 旧词：EQ/NE/GT/GTE/LT/LTE、HAS_TAG、NODE_COMPLETED、ITEM_HELD/ACQUIRED。
  - F5 新增（`StoryVocabulary`）：AND/OR/NOT、VISIT_COUNT、ROLE_IN、HAS_CONDITION、ITEM_EQUIPPED、CHECK_RESULT、ENV_IN。
- **效果**：SET、INC、ADD_TAG、FLOOR、ADD_ITEM、GRANT_BADGE、GRANT_XP、ADD/REMOVE_CONDITION、EQUIP/UNEQUIP、TICK_CLOCK。
- **RPG 层**（`JourneyRpg`）：environment（天气/时段/周/季）、clocks（2–12 段，分 danger 和 progress 两种）、bargain、momentum、aspects（atStart 表示开局自带）。`GameplayCheckEngine` 负责服务端掷骰：技能绑定 `counter.*`，带 mods、幸运支付和重掷（reroll）。
- **团队**：投票、计划（`plans[].endingKey`、`decidesEnding`）可以让队伍表决结局，见 `GameSessionRuntimeServiceImpl`。

### 1.3 玩家看得到的叙事界面

- **连续故事流**（`story-continuous.js`）：已解锁的章节整章铺开，一条滚动读下来。
- **章节配音**（`story-narration.js`）：用 `wx.getBackgroundAudioManager`，锁屏后仍继续播放。
- **章末结算半屏**（`loadStageEnd` → `/api/play/journey/stage-end`）：显示 `changed[]` 和 `open`。
- **结局页**：「这一生的档案」（`life-archive.js`）、证据卡（`evidence-cards.js`）、徽章和纪念品（`finish-medals`、`xmas-finale`）。
- **NPC**（`pages/topic/components/cy/node-npc-form`）：每个点位一个角色，含名字、像素头像（预设或照片像素化）、一句台词、声音克隆。
- **玩法组件**：`pages/playkit/components/` 下有 **42 个 `playkit-*` 目录**，任务描述里写的「约 14 种」已经过时。比如 typein、hangman、accusation、predict、quiethold、ballshake、compass、photocheck、timewindow、silentorder 等。
- **四种视觉 look**（`look-tokens.wxss`、`play-look.js`）。

### 1.4 诊断

1. **能力和用量严重倒挂。** B 层图引擎、C 层 call/stages/epilogues/exhibits、RPG 层，都没有出现在任何种子内容里。原因很可能是作者工具门槛：编辑图要手写 `edges` 和条件，还要在 3 处同步结局。（这里只看了仓库里的种子 SQL，作者在生产后台自建的内容没法核对。）
2. **结局数据三处重复。** 颂歌路线里，同一个结局分别写在 `branch` 终点 body、`journey_story_json`、`theme_runtime_config_json`，前两处 summary 文案还不一样（「万斯变了…」对「明年的今天，它还会在这里等你」）。这是 DX 和内容一致性风险。
3. **选择是静默的。** `ADD_TAG` 落地时，玩家得不到任何「这个选择被记住了」的信号。branch kit 删掉了「你选了」反馈块（L02-147），选项级 after 也是「暂未开放」。
4. **后果只在终点兑现。** 中段没有回收，等于一个瓶颈前只有一个分叉。
5. **步行时段没有叙事。** 两站之间平均要走几百米，这段时间只有地图。

---

## 2. 逐款研究

每款游戏按七项写：核心循环、关键机制、叙事架构、引导、反馈与失败、口碑、**偷什么**。最后一项写明对应模块、小程序可行性和工作量：S ≤ 3 人日；M 1–2 周；L > 2 周。

### 2.1 Disco Elysium（ZA/UM, 2019）
- **核心循环**：在马蒂奈斯探索，与人对话，过技能检定，得到新信息、想法或任务。几乎没有战斗。[ZA/UM](https://wikipedia.com/wiki/ZA/UM)
- **关键机制**
  - 4 个属性下各 6 项技能，共 24 项。每项技能都是脑内的一个声音，会在对话里插话。[Skills wiki](https://breezewiki.discard.no/discoelysium/wiki/Skills)、[Reverse Shot](https://reverseshot.org/features/2788/righteous_skills)
  - **被动检定**不掷骰：技能 + 6 对阈值，达到就自动多出一句内心独白。[gamepressure](https://www.gamepressure.com/disco-elysium/skill-tests/zfe3e2)
  - **白检定**在技能升级或研究了相关思想后可以重试；**红检定**只有一次机会。[gamepressure](https://www.gamepressure.com/disco-elysium/can-skill-checks-be-repeated/zee405)
  - **思想柜**（Thought Cabinet）：对话中得到的想法需要「研究」一段时间，研究完改变角色构筑。Kurvitz 说这个功能差点拖垮项目。[GameSpot](https://gamespot.com/articles/how-the-feature-that-almost-sunk-disco-elysium-was/1100-6472676/)
- **叙事架构**
  - 用 articy:draft 写成，开发者说 articy「要为游戏这么话多负责」，团队给每个任务设了字数上限。[articy showcase](https://www.articy.com/en/showcase/disco-elysium/)
  - 文本量大到工具卡死。[PC Gamer](https://www.pcgamer.com/games/rpg/disco-elysium-had-so-much-text-it-broke-the-branching-narrative-software-we-were-writing-too-much)
  - 脚本超过 100 万词，Final Cut 版的配音录了 14 个月。[DualShockers](https://www.dualshockers.com/disco-elysium-script-length-one-million-words/)、[PSU](https://psu.com/news/it-took-za-um-14-months-to-record-over-a-million-words-of-dialogue-for-disco-elysium-the-final-cut-on-ps5-and-ps4)
  - 结构是开放地图 hub 加大量状态 flag，即「微反应」（micro-reactivity）。[GDC 2021 Justin Keenan: Meaningless Choices and Impractical Advice](https://gdcvault.com/play/1027160/contactUs)、[Game Developer 解读](https://gamedeveloper.com/business/understanding-the-meaningless-micro-reactive-and-marvellous-writing-of-i-disco-elysium-i-)
- **引导**：任务日志，技能声音提示，搭档 Kim 引路。(未溯源)
- **失败设计**：fail-forward。「成功或失败，你都得玩下去，承受后果」。失败的红检定不会卡关，但可能关掉一条支线。[gfinity](https://gfinity.net/disco-elysium/can-you-fail/)、[PC Gamer: Why I love failing](https://www.pcgamer.com/why-i-love-failing-in-disco-elysium)
- **口碑**：写作和技能声音的反应性封神。抱怨集中在文本量太大、初版没有配音。
- **偷什么**
  1. **白/红检定标签**（S–M，对应 kit 检定和 `GameplayCheckEngine`）：检定卡上标出「可重试（白）」或「只此一次（红）」。服务端已经有 reroll 和次数，只差展示与作者开关。失败照样走 `outcomeRules.fail` 继续推进，不卡关。
  2. **「内心的声音」**（S）：把 aspects 和 `counter.*` 技能做成站点正文里的条件插话段，比如「【观察】你注意到门牌是新换的」。用 `HAS_CONDITION` 或 `GTE` 做段落门控，不用新引擎。
  3. **被动检定**：到站时如果玩家某项数值达到阈值，自动多给一段文字，直接用条件块。
  - **可行性**：高。小程序只负责渲染条件段，判定在服务端。

### 2.2 Detroit: Become Human（Quantic Dream, 2018）
- **核心循环**：三个仿生人主角轮流出章。每章依次是调查、对话或 QTE、章末流程图。(轮换细节未溯源)
- **关键机制**
  - **章末流程图**列出本章所有大小决策和没走的路，并显示全球玩家在每个选项上的占比。[PlayStation LifeStyle](https://www.playstationlifestyle.net/2019/07/15/detroit-become-human-flowchart/amp/)、[Twinfinite](https://twinfinite.net/features/detroit-become-human-is-a-game-that-begs-to-be-played-more-than-once/)
  - Cage 承认 Heavy Rain 没做这个是错误。
  - 分支数是 Heavy Rain 的 3 倍，并且可以从任意节点重玩。[GamesRadar](https://www.gamesradar.com/au/detroit-has-three-times-the-branches-of-heavy-rain-and-will-let-you-go-back-at-any-time-and-replay-from-a-specific-point)
  - 主角会永久死亡。
- **叙事架构**
  - 以章为瓶颈的 branch-and-bottleneck。
  - 剧本 2000 页以上，约 85 个结局点（彼此有重叠）。[wccftech](https://wccftech.com/detroit-become-human-player-choice/)、[WePC](https://www.wepc.com/gaming/detroit-become-human-endings/)
  - Cage 公开过内部流程图，复杂得「荒唐」。[Push Square](https://www.pushsquare.com/news/2018/08/david_cage_offers_behind_the_scenes_look_at_detroit_become_humans_complex_branching_narrative)
- **引导**：目标标记，Connor 的心智宫殿。(未溯源)
- **失败设计**：失败也推进剧情，角色死后，他后面的章节就没了。
- **口碑**：选择的「永久性」受好评；剧本说教、重玩其他分支「不过瘾」受批评。[GameSpot 评测](https://gamespot.com/reviews/detroit-become-human-review-to-err-is-human/1900-6416915/)、[OpenCritic 79](https://opencritic.com/game/5804/detroit-become-human)
- **偷什么**
  1. **结局图鉴/流程图**（M，对应 finale 和 `life-archive`）：终章展示全部结局，已达成的亮、未达成的剪影，配一句提示文案。上限 6 个结局，一屏放得下。
  2. **全国占比**（M）：服务端按主题聚合 `ending_code` 和分支选项计数，只读、匿名，接口只给百分比。终章和分享卡都写上「你是 18% 走到这里的人」。
  3. **从章节重玩**：已有 `story-resume` 和 replay，可以作为远期项（L）。
  - **可行性**：中。需要新增聚合查询；读模型可以复用现有的 ending 记录（`selectEndingResults`），不新建表。

### 2.3 Life is Strange（Dontnod, 2015）
- **核心循环**：5 集，每集都是探索、对话、选择，然后可以**倒带**重选。[Wikipedia](https://Www.wikipedia.org/wiki/Life_Is_Strange_(video_game))
- **关键机制**
  - 短程倒带受检查点限制：换了场景或做了重大选择之后不能倒带。[GDC 2017 Narrative Review PDF](https://media.gdcvault.com/gdc2017/GameNarrativeReview/Desiree%20Cifre%20Narrative%20Review.pdf)
  - 蝴蝶图标标出关键选择。[GodIsAGeek 访谈](https://www.godisageek.com/2015/01/life-is-strange-interview-with-creative-director-jean-maxime-moris)
  - Dontnod 收集了选择遥测数据。[Red Bull](https://www.redbull.com/us-en/life-is-strange-interview)
- **叙事架构**
  - 跨集的 branch-and-bottleneck，后果有短期也有长期，可能「现在好、以后坏」。
  - 最终结局是二选一，**与之前的选择无关**。[CinemaBlend](https://www.cinemablend.com/games/Why-Life-Strange-Ending-Wasn-t-Tied-Game-Choices-According-Dev-132147.html)
- **失败设计**：倒带让大多数失败都可以撤回，节奏比 TWD 松，压力小。[Shacknews](https://shacknews.com/article/117561/from-chaos-the-aspirational-storytelling-of-life-is-strange?page=4)
- **口碑**：倒带谜题受好评；结局无视前面的选择被骂「一团糟」。[Kotaku](https://kotaku.com/life-is-stranges-ending-is-a-hot-mess-1738291856)
- **偷什么**
  1. **蝴蝶标记**（S，对应 branch kit）：会影响结局的选项带一个小图标。作者在选项上勾「影响结局」，或者由发布编译器检测到该选项的 effect 被结局条件引用时自动标记。
  2. **反面教材**：我们的颂歌路线也是「最后一题定结局」。**结局条件应该至少引用 2 个不同章节的状态**，可以作为发布期提示（不强制）。
  3. 倒带不适合 GPS 实地场景，不偷。

### 2.4 Heavy Rain（Quantic Dream, 2010）
- **核心循环**：四个可操作角色追查折纸杀手，场景由情境动作、QTE 和对话组成，结果一路累积。(未溯源)
- **关键机制**：**没有 Game Over**。角色可以死，故事照常继续，四人全死也有结局。[Engadget](https://www.engadget.com/2009-06-03-heavy-rain-no-game-over-just-game-endings.html)
- **叙事架构**：剧本约 2000 页，15 个以上结局。[PSLS](https://www.playstationlifestyle.net/?p=41868)、[GDC 2016 Narrative Review PDF](https://media.gdcvault.com/gdc2016/GameNarrativeReview/Lucas_Game%20Narrative%20Review.pdf)。Cage 提到约 72% 的完成率。[GameSpot](https://www.gamespot.com/articles/david-cage-on-creating-emotion-in-heavy-rain/1100-6301812/)
- **失败设计**：QTE 失败会让剧情分叉（受伤、被捕或死亡），不重试。
- **口碑**：「真实的选择与后果」受好评；剧情漏洞、表演质量受批评。[Emily Short 分析](https://www.gamedeveloper.com/game-platforms/analysis-i-heavy-rain-i-s-storytelling-gaps)
- **偷什么**
  1. **失败也是剧情**（S，对应 `outcomeRules.fail` 和 `nextStepId`）：kit 失败时走「另一段剧情」而不是「再试一次」。引擎已经支持（fail → effects/next）。要做的是在作者模板里把「失败分支」做成显眼的一栏，并给出示例文案。
  2. **72% 完成率**提醒我们：分支内容要保证大多数玩家看得到，不要把精华藏在 5% 的路径里。

### 2.5 The Walking Dead S1（Telltale, 2012）
- **核心循环**：5 集，每段都是探索、限时对话、QTE、重大抉择。(未溯源)
- **关键机制**
  - **「No Good Choice」**：没有好选项，几乎不给思考时间，选完就得承受后果。[Bruner 经典 postmortem](https://gamedeveloper.com/design/classic-postmortem-telltale-games-the-walking-dead-2012)
  - **限时对话**，「永远没有足够时间权衡」。[GameWorldObserver](https://gameworldobserver.com/2019/04/10/choices-telltale-games-made)
  - **「Clementine 会记住的」**提示。[Game Informer](https://www.gameinformer.com/b/features/archive/2015/02/03/why-your-choices-dont-matter-in-telltale-games.aspx)
  - 有决策回滚功能，但「没人用」。[Game Informer](https://gameinformer.com/b/news/archive/2013/07/20/telltale-talks-walking-dead)
- **叙事架构**
  - branch-and-bottleneck 加状态 flag，只有第 2 集分出两条明显不同的路线。[Den of Geek](https://www.denofgeek.com/games/the-walking-dead-false-promises-telltale/)
  - GDC 2013 上团队说：过度分支会「出卖选择之所以重要的原因」。[PC Gamer GDC 2013](https://www.pcgamer.com/the-walking-dead-panel-gdc-2013-clementine)、[Saving Doug 要点](https://www.mtv.com/news/njc0xl/gdc-2013-9-takeaways-from-saving-doug-empathy-character-and-choice-in-the-walking-dead)
- **口碑**
  - 共情和 Clementine 封神。
  - 「选择的幻觉」争议，比如 Shawn 怎么选都会死。[Giant Bomb](https://Www.giantbomb.com/articles/the-walking-deads-faces-of-death-part-1/1100-4335/)
  - 也有人认为这种幻觉本身就有价值。[GamesBeat](https://gamesbeat.com/the-illusion-of-player-choice-in-the-walking-dead/)
  - 公式化后来成了 Telltale 衰落的原因之一。[Game Developer](https://www.gamedeveloper.com/production/charting-the-missteps-that-led-to-the-decline-of-telltale-games)
- **偷什么**（**这是和我们结构最像的一款**）
  1. **「TA 会记住的」**（S，对应 branch kit、NPC、stage-end）：选项确认后浮出一行，例如「过去之灵 会记住这一点」，主语取本站 NPC 名字（`npc_profile`）。下一章章末的 `changed[]` 用 `sys.asked.*` 或 tag 写出回收句。这是成本最低、最能让人感觉「选择算数」的手法。
  2. **限时选择**：branch kit 已经有 `limitSeconds`。作者模板里可以推荐只在高压场景用。
  3. **章末选择占比**：与 R2 合并做。

### 2.6 Until Dawn（Supermassive, 2015）
- **核心循环**：8 个角色，线性探索找线索和图腾，经历选择和 QTE，目标是活到天亮。每个角色都可能死。[Wikipedia](https://www.wikipedia.org/wiki/Until_Dawn)
- **关键机制**
  - **蝴蝶效应菜单**记录关键选择和它引发的连锁后果，号称「上百种结局、上千条分支」。[Destructoid](https://www.destructoid.com/until-dawn-has-hundreds-of-endings-and-thousands-of-branches/)
  - **图腾**：30 个，分死亡、失去、危险、指引、幸运 5 类，给出未来片段，看到的坏结局大多能避开。
  - **「Don't Move」**：用手柄陀螺仪做静止检定。[Gamereactor](https://www.gamereactor.eu/until-dawn-review/)
- **失败设计**：QTE 失败或 Don't Move 失败可能导致永久死亡，故事继续。「无法挽回的死亡」既带来紧张感，也被抱怨随机。[GameSpot 用户评测](https://www.gamespot.com/until-dawn/user-reviews/2200-12830641/)
- **偷什么**
  1. **图腾，即预示线索**（S，对应 `ending.optionalClues`/`exhibits` 和站点收集）：在支线站埋「预示卡」，比如「你看见一盏灭了的灯」，暗示某个结局的条件。玩家收集后，在背包或证据卡里回看。字段都已经有了，主要工作是写内容。
  2. **Don't Move 对应现成的 `playkit-quiethold`**（静止保持）和 `ballshake`。可以把它们包装成「剧情压力检定」：失败走 fail 剧情，不重来。零新开发。
  3. **蝴蝶效应菜单**：与 R1 和 R2 合并（「本局的选择」列表）。

### 2.7 80 Days（inkle, 2014）
- **核心循环**：在地球仪上选路线，买卖行李、管理金钱、健康和时间，每座城市读一段分支文本，再选下一程。目标是 80 天内回到伦敦。[Game Developer](https://gamedeveloper.com/business/-i-80-days-i-building-the-perfect-text-adventure-for-mobile)
- **关键机制**：资源压力；每局价格和时刻表都不同；游戏经过平衡，伦敦「总能到达」，平均旅程约 80 天。[PocketGamer.biz](https://www.pocketgamer.biz/rewriting-the-text-adventure-the-making-of-80-days)
- **叙事架构**
  - 用 **ink** 写成（knot、choice、divert、变量，weave 式回收）。
  - 50 万到 60 万词，约 12000 个节点，开发约 8 个月。[Ingold/Medium](https://medium.com/game-writing-guide/introduction-to-ink-3e6c224865f8)
  - [GDC 2016 Ink: The Narrative Scripting Language](https://gdcvault.com/play/1023221/Ink-The-Narrative-Scripting-Language)、[80 Days postmortem](https://gdcvault.com/play/1021666/80-DAYS-Post-mortem-Letting)
- **失败设计**：破产不算结束，只是会延误；超过 80 天只是输掉赌约，旅程照样完整。[GOG](https://www.gog.com/en/game/80_days?page=3)
- **口碑**：获 IGF 2015 叙事优秀奖，写作和重玩性都受赞誉。
- **偷什么**
  1. **「旅程本身就是故事」**：80 Days 的城市就是我们的站点。时间预算可以对应 `kit timewindow`/`countdown` 和 clock（danger，即「天黑前」），它压缩的是可选支线，不是主线（M）。
  2. **自由探索模式（mode 2）做成 80 Days 式的「每站一段可读的城市故事」**，下一站的选择由玩家自己定。这是现有能力，属于内容工作。
  3. **ink 作为作者格式**：远期可以做 ink 子集（knot/choice/divert/变量）转 `branch.steps` 的导入器（L），给专业写手用。

### 2.8 Her Story（Sam Barlow, 2015）
- **核心循环**：输入关键词，看匹配的审讯视频片段，从台词里提取新关键词，再搜。
- **关键机制**
  - 约 271 段视频（另有约 300 的说法）。[Wikipedia](https://en.wikipedia.org/wiki/Her_Story_(video_game))
  - **每次搜索最多显示 5 条结果**，逼玩家把关键词收窄。[Kairos](https://kairos.technorhetoric.net/21.2/reviews/karabinus-batti/basics.html)
  - 搜索框开局预填「MURDER」。[TV Tropes](https://www.tvtropes.org/pmwiki/pmwiki.php/VideoGame/HerStory)
  - 玩家可以给片段打自己的标签，标签也能被搜索。
- **叙事架构**：**非线性发现**。内容固定，变的只是发现顺序；没有分支，也没有失败。Barlow 在 GDC 讲的是「强有力的故事需要模糊性」。[Game Developer](https://gamedeveloper.com/design/-powerful-stories-require-ambiguity-a-story-about-i-her-story-i-)
- **口碑**：机制新颖受好评；结局突兀、进度追踪藏在窗口后面受批评。[Giant Bomb](https://giantbomb.com/reviews/her-story-review/1900-705/)
- **偷什么**
  1. **「关键词档案」站**（M，对应 `playkit-typein` 加站内分支）：玩家在城市里找到线索词（招牌、门牌、碑文），在「档案柜」站输入，解锁对应的故事片段，每次最多 N 条。实现上：typein 的服务端判定加 branch 的 step 下发。注意要**扩展 typein 的多答案映射**，不能复制一个新判题引擎。
  2. **开局预填第一个关键词**是很好的引导，可以照搬。

### 2.9 Pentiment（Obsidian, 2022）
- **核心循环**：在一天的有限时段里走访村民，决定指控谁，然后时间跳过数年，看到后果。
- **关键机制**
  - 开局选主角的教育背景、爱好和游历地，这些会解锁专属对话选项。[ScreenRant](https://screenrant.com/all-background-choices-guide-pentiment/)
  - **只有自动存档，不能读档刷结果**。[GameSpot](https://www.gamespot.com/reviews/pentiment-review/1900-6417998/)
  - 三幕之间跨越多年，后果隔代显现。[TheGamer 访谈](https://www.thegamer.com/interview-obsidian-josh-sawyer-pentiment/)
  - **字体即角色**：6 套定制字体、超过 2700 个字形。中产阶级用花体，读过大学的人用人文主义手写体，老修士用哥特体；印刷工说话时，字像铅字一样「压」进对话框。[PC Gamer](https://www.pcgamer.com/how-pentiments-hand-crafted-fonts-give-pen-and-ink-a-voice)、[Lettermatic](https://lettermatic.com/custom/pentiment)
- **叙事架构**：选择少而精（「少数几个有分量的选择，而不是一百万个」），后果延迟兑现，真凶永远不揭晓。[Digital Trends](https://digitaltrends.com/gaming/pentiment-interview-alec-frey-choice)
- **口碑**：美术、写作和社群刻画受好评；节奏慢、文字动画慢、不能手动存档受批评。[Kotaku](https://kotaku.com/pentiment-review-impressions-obsidian-xbox-gamepass-rpg-1849774671)
- **偷什么**
  1. **开局身份选择**（M，对应 `journeyStory.call` 加 `aspects.atStart` 和 `ROLE_IN`）：开场来电的 2–4 个选项不只换一句回复，还写入 aspect，后面的站点据此多一句专属台词。`call.options` 现在只有 line 和 reply，**需要给 option 加 effects**。这是最小扩展，有现成 effect 词表可用。
  2. **服务端权威，没有「读档」**：我们已经是这样（命令回执，不自动重发）。这是可以写进产品文案的卖点：「你的选择不能重来」。
  3. **字体即角色**：已有 `storyFont`（HAND 等）和 `paper-font.js`。可以让 NPC 台词按角色指定字体（S–M），但要注意中文字体的包体积：只能用系统字体或按需加载的子集。
  4. **后果隔章显现**：见 R6。

### 2.10 Kentucky Route Zero（Cardboard Computer, 2013–2020）
- **核心循环**：在魔幻现实的地点之间开车或步行，选台词，读文本。
- **关键机制**
  - **选择是表达，不是后果**：很多选项通向同一结果，只塑造主角 Conway 这个人。[PC Gamer](https://pcgamer.com/kentucky-route-zero-interview-choice-and-introspection-in-the-magic-realist-adventure)
  - Jake Elliott 把它比作演员给角色编背景故事。[Digital Trends](https://www.digitaltrends.com/?p=411596)
- **叙事架构**：主线基本线性，选择改变的是角色色彩和回忆。部分选择会在后面几幕被提起，比如你说过 Conway 父母什么。[Haywire](https://haywiremag.com/columns/opened-world-kentucky-route-zero-act-iii/)
- **口碑**：文笔和终章封神；节奏慢、晦涩、错过的细节无法重看受批评。[GameSpot](https://www.gamespot.com/reviews/kentucky-route-zero-review-where-the-streets-have-/1900-6417404/)
- **偷什么**
  1. **表达型选择并不廉价**（S）：对线下文旅路线来说，「无对错」的选择（qa PICK + `judge:false`，已经支持）配上后面一句「你说过……」，内容成本极低，代入感很强。`sys.asked` 已经记下了玩家选过什么，只差在后续段落里引用。
  2. **可重看**：KRZ 被批评错过就无法重看，我们的连续故事流已经解决了这一点，保持即可。

### 2.11 Firewatch（Campo Santo, 2016）
- **核心循环**：在怀俄明荒野里靠地图和指南针行走，发现东西后用对讲机呼叫 Delilah，选择回话的语气。
- **关键机制**
  - 限时对话选项决定语气，也可以选择沉默不回。[Game Informer](https://www.gameinformer.com/games/firewatch/b/playstation4/archive/2016/02/08/firewatch-review-gabbin-in-the-woods.aspx)
  - 纸质地图和指南针。
  - **只有对讲机**，没有口型和动画，因此大量分支台词在成本上可行。[Inverse](https://www.inverse.com/article/11478-firewatch-showcases-the-power-of-dialogue-in-video-games)
- **叙事架构**
  - branch-and-bottleneck，单一结局。
  - 对话没有可视化的树，系统根据此前的选择和行为挑「最贴切的下一句」，即显著性（salience）驱动。[Game Developer](https://www.gamedeveloper.com/design/writing-i-firewatch-i-and-capturing-the-beauty-of-being-alone)
  - [GDC: Do You Copy? Dialog System and Tools in Firewatch](https://gdcvault.com/play/1024000/Do-You-Copy-Dialog-System)、[Interactive Story Without Challenge Mechanics](https://www.gdcvault.com/play/1026087/)、[Designing for Exploration and Choice in Firewatch](https://www.gdcvault.com/play/1022108/)
- **失败设计**：刻意不设失败状态。
- **口碑**：Delilah 的对话是全作巅峰；结局仓促、主线大节点无视玩家选择受批评。[GameSpot](https://Gamespot.com/reviews/firewatch-review/1900-6416353/)
- **偷什么**（**和城市定向的物理形态最像**）
  1. **走路电台**（M，对应 NPC 声音、`story-narration` 后台播放、到达判定）：玩家离开上一站后，播 1–3 句 NPC 语音，比如「你往东走，看见那棵老榕树了吗？」。接近下一站时（端上预检距离），再播一句「到了告诉我」。台词按 `sys.asked` 和 tags 选，即 Firewatch 式的显著性选线。
  2. **可以「不回答」**：branch kit 支持超时（`limitSeconds`）。超时可以作为一个有含义的选项，即「沉默」本身算一种选择（M）。
  3. **地图和指南针**：已有 `playkit-compass` 和 flat-map，保持低 HUD。
  - **可行性**：高。后台音频已经接好；位置只在前台按需取，符合 AGENTS 的合规要求。所以「接近时播放」**不做后台持续定位**，只在前台定位刷新时触发，或者改成「离站后 N 秒播放」。

### 2.12 What Remains of Edith Finch（Giant Sparrow, 2017）
- **核心循环**：探索家族老宅，找到某位家人的遗物，以他的视角玩一段死亡短篇，再回到老宅。
- **关键机制**
  - **每段短篇一种独有机制**，从 13 个原型里提炼，目标是玩家「没见过但不用教就能懂」。[GDC 2018 Weaving 13 Prototypes into 1 Game](https://www.gamedeveloper.com/design/video-weaving-13-prototypes-into-1-game-for-i-what-remains-of-edith-finch-i-)
  - 例：Lewis 用右摇杆切鱼，左摇杆同时进行一场幻想冒险。
  - 文字直接写在场景里。[GodIsAGeek](https://www.godisageek.com/2017/04/interview-with-ian-dallas-creative-director-on-what-remains-of-edith-finch/)
- **叙事架构**：线性选集，老宅是 hub，没有状态分支。
- **失败设计**：每个故事都以死亡收尾，而死亡就是奖励。[Game Developer](https://gamedeveloper.com/design/making-repeated-deaths-a-reward-in-i-what-remains-of-edith-finch-i-)
- **口碑**：「进化版步行模拟」，节奏极好；互动有限、部分小游戏无聊受批评。
- **偷什么**
  1. **「机制即叙事」**（S–M，对应 42 个 kit）：这是我们最被低估的资产。每个站点的 kit 应该**用剧情包装**，例如「秒表」改叫「赶在钟声停之前」，「静止保持」改叫「屏住呼吸躲过巡夜人」。按 AGENTS 的复用约束，只改主题配置和文案，同一个 kit 用不同主题配置运行。
  2. **作者指引**：编辑器里给每个 kit 附 2–3 条「剧情化示例」（DX/AX），降低作者把 kit 当纯小游戏用的倾向。

### 2.13 Oxenfree（Night School Studio, 2016）
- **核心循环**：边走边聊，实时选对话气泡，调收音机频率解谜。
- **关键机制**
  - 头顶出现 2–3 个对话气泡，可以打断、等待或沉默，角色会对沉默做出反应。[Kotaku](https://kotaku.com/oxenfree-the-kotaku-review-1753813513)
  - 调到正确频率时出现强反馈（变红加轰鸣）。[HG101](https://www.hardcoregaming101.net/oxenfree/)
- **叙事架构**
  - 自研流图对话工具，主程花了第一年约 8 个月来做；**不是 Yarn Spinner**（Yarn Spinner 是 Night in the Woods 用的）。[PC Gamer](https://www.pcgamer.com/the-future-of-dialogue-in-games)、[Yarn Spinner showcase](https://yarnspinner.dev/showcase/night-in-the-woods/)
  - 剧本约 1200–1500 页，非线性。[MCV](https://mcvuk.com/business-news/i-thought-we-were-going-to-go-out-of-business-sean-krankel-on-the-development-of-oxenfree)
  - 角色关系值驱动结局，一些重要选择看起来很不起眼。
  - [GDC 2017 Building Game Mechanics to Elevate Narrative in Oxenfree](https://gdcvault.com/play/1024270/)
- **失败设计**：不会死，也不会卡关，但很多选择不可逆。
- **口碑**：对话自然受好评；选一句话会打断别人、谜题少、流程短受批评。[TrustedReviews](https://www.trustedreviews.com/oxenfree-review)
- **偷什么**
  1. **边走边聊**：与 Firewatch 的走路电台合并成 R3。
  2. **调频机制**对应现成的 `playkit-compass`/`estimate`，可以做「拨到正确的频率」的剧情包装（S）。
  3. **关系值驱动结局**：用一个 `variables.trust_xxx`（INC），在结局条件里写 `GTE`。现有引擎直接能表达，作者模板应提供示例。

### 2.14 Citizen Sleeper（Jump Over The Age, 2022）
- **核心循环**：每个周期掷骰，把骰子分配给行动，推进进度钟，管理体能和金钱，追随驱动（Drive）。[Steam](https://store.steampowered.com/app/1578650/Citizen_Sleeper)
- **关键机制**
  - 骰子数量由身体状况决定，低点数风险高；5 项技能。
  - **进度钟、骰子和压力都来自 Blades in the Dark**。[Rascal](https://www.rascal.news/tracing-citizen-sleepers-circuitous-vector-from-tabletop-to-hit-video-game/)
  - 用 Drive 代替传统任务。
- **叙事架构**：时钟门控、类 storylet 的多线并行。作者说 ink「完全必不可少」。工具栈来源有冲突：一说 Unity + Playmaker，一说 Adventure Creator + ink。[Creative Bloq](https://creativebloq.com/3d/video-game-design/game-development-is-more-accessible-than-ever-how-citizen-sleeper-2-was-created-without-coding)、[Game Developer](https://www.gamedeveloper.com/business/how-citizen-sleeper-was-inspired-by-tabletop-rpgs-and-gig-work)
- **失败设计**：掷骰失败消耗资源，但不终结游戏。
- **口碑**：故事因为「是你的骰子」而显得个人化；后期压力消失、骰子不再重要受批评。[Destructoid](https://www.destructoid.com/reviews/citizen-sleeper-review-pc-steam-game-pass/)
- **偷什么**
  1. **我们的 `JourneyRpg.clocks` 就是这套机制**。现在玩家只能在角色卡弹层（`play-hud-overlays.js` 的 `charView`）和章末结算格（`rpgCells`，最多 3 格）里看到，**地图上没有常驻显示**。**常驻进度钟**（M，对应 `play-topbar` 和 `ring-meter` 组件）：危险钟（「巡夜人逼近 3/6」）和进度钟（「线索拼图 4/8」）显示在地图顶栏。引擎、`TICK_CLOCK` 和比较条件都有了，只差渲染和作者 UI。
  2. **Drive 代替任务**：自由探索模式里，用 2–3 个「心愿」替代清单，各自绑定一个进度钟（M）。
  3. **吸取教训**：后期压力消失，所以钟的段数要随章节递增，不要一个钟贯穿全程。

### 2.15 补充：Fallen London、Heaven's Vault、Sorcery!
- **Fallen London**
  - QBN 是指「小块互动故事（storylet），它们的出现受可变状态（quality）控制，同时也会改变这些状态」。[Failbetter](https://www.failbettergames.com/news/storynexus-developer-diary-2-fewer-spreadsheets-less-swearing)
  - 每 10 分钟恢复 1 个行动点；白色故事卡可以反复刷，金色卡只出现一次。[FL wiki](https://fallenlondon.wiki/wiki/Beginner's_Guide)
  - 失败会累积对应的「威胁」（Menace），威胁高了消耗的是时间，而不是进度。[Helsinki](https://www.cs.helsinki.fi/u/vajo/fallenlondon/Chapter2b.html)
  - 概念梳理：[Emily Short: Beyond Branching](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/)、[Storylets: You Want Them](https://emshort.blog/2019/11/29/storylets-you-want-them/)
  - **对我们的意义**：TopicRouteEngine 加 `conditions`，再加自由探索模式，本质上就是 QBN 引擎。「金卡/白卡」可以直接对应边的 `once` 和 `maxVisits`。
- **Heaven's Vault**
  - 古文字翻译：猜测在 3–4 次使用后才被确认或否定；猜错也只是走了弯路，不算失败。[Game Developer](https://www.gamedeveloper.com/design/how-inkle-developed-its-own-ancient-language-for-i-heaven-s-vault-i-)
  - **对我们的意义**：城市里的「碑文、老招牌」可以用 `typein`/`hangman` 做延迟确认的解读站。
- **Sorcery!**：可以倒回任意节点。Ingold 说「游戏书基本上是不公平的」。[PocketGamer.biz](https://www.pocketgamer.biz/the-making-of-sorcery/)

---

## 3. 对比表：城瘾当前叙事架构 vs 对标游戏

| 维度 | 城瘾（引擎能力 / 内容现状） | 最佳对标 | 差距 |
|---|---|---|---|
| **分支模型** | 引擎：条件有向图加 fallback 加加权随机（B 层），另有站内 step 树（A 层）。内容：线性链，末尾一个分叉 | TWD/LiS 的 branch-and-bottleneck；Detroit 的章内多分叉；FL 的 QBN | 引擎 ≥ TWD，内容 < LiS。**作者工具是瓶颈** |
| **状态追踪** | 数值、标签、道具、状态、到访次数、`sys.asked`/`outcome`/`passed`，冻结快照，服务端 CAS | DE 的 articy 变量；ink 变量；FL 的 qualities | 持平 |
| **检定** | 服务端 d20：技能 `counter.*`、mods、幸运、重掷、魔鬼交易、动量 | DE 的白/红检定、被动检定；Citizen Sleeper 的骰子分配 | 缺**白/红标签**、被动检定的展示 |
| **进度钟** | `JourneyRpg.clocks`（danger/progress，2–12 段），只在角色卡和章末结算格里显示 | Citizen Sleeper、Blades in the Dark | 缺**地图常驻**显示 |
| **选择的即时反馈** | 无（静默 `ADD_TAG`，「你选了」块已删） | TWD「会记住的」；LiS 蝴蝶 | **缺** |
| **后果中途回收** | 有 `stages[].end.changed`（章末「改变了什么」），内容未用 | TWD 集末回顾；KRZ 后幕点名；Pentiment 隔代后果 | 有底座，缺内容和模板 |
| **结局呈现** | ≤6 个结局（恰 1 个默认）、徽章、档案、证据卡 | Detroit 流程图加全球占比；Until Dawn 蝴蝶菜单 | 缺**图鉴、剪影、占比** |
| **开局身份** | `call`（NPC 来电，选项只换回复）、aspects atStart、ROLE_IN（团队角色） | Pentiment 背景选择 | call 选项**不写状态** |
| **失败设计** | `outcomeRules.fail` 可以带 effects 和 next，失败可以继续推进 | Heavy Rain 无 Game Over；DE fail-forward；80 Days 破产也继续 | 引擎持平，模板没有把「失败剧情」放在显眼处 |
| **引导** | GPS 加点按到达，路线图，`open` 文案，背景配音 | Firewatch 对讲机；Her Story 预填词 | 缺**走路时段的叙事** |
| **机制即叙事** | 42 个 kit，多数按小游戏呈现；颂歌有「幽灵卡」特化 | Edith Finch | 缺剧情化包装模板 |
| **反剧透** | 分支树只在服务端，客户端只拿当前一步 | 普遍做法 | **领先** |
| **不可读档** | 服务端权威，不自动重发 | Pentiment | 领先（可以做成卖点） |
| **作者工具** | 编辑器表单，手写 edges；结局 3 处重复 | ink / articy / Yarn / Firewatch 自研工具 | **主要差距** |
| **团队叙事** | 投票、计划、`decidesEnding`（队伍表决结局） | 对标游戏几乎都是单人 | **独有优势** |
| **环境叙事** | `ENV_IN`（天气、时段、季节），条件可读 | 无直接对标 | **独有优势**（「雨天才出现的支线」） |
| **内容体量** | 单主题约 5–15 站，结局 ≤6 个，正文按 200 字/段校验 | DE 100 万词，80 Days 50–60 万词，Detroit 2000 页 | 体量注定小，所以**每个选择都必须被看见** |

---

## 4. Top 10 推荐（按价值 ÷ 成本排序）

每条都写明：复用的能力 key、实现路径、可变配置、需要的测试，以及合规或约束。

### R1「TA 会记住的」即时回响和章末点名 · **S**
- **偷自** TWD、LiS、KRZ。
- **做法**：branch 或 qa PICK 的选项确认后，服务端回执带一行 `remember`（作者可写；没写就默认「{本站 NPC 名} 会记住这一点」）。客户端用现有 `cy-result-sheet` 风格轻提示，1.5 秒自动消失。下一章的 `stages[].end.changed` 用 `HAS_TAG` 或 `sys.asked` 条件写回收句。
- **复用**：`branch.steps[].options[]`、`npc_profile`、`/journey/stage-end`、`loadStageEnd`。
- **最小扩展**：option 增加可选字段 `remember`（≤40 字），在服务端回执里透出。branch 的选项 after 目前是「暂未开放」，这一步**不需要**打开它。
- **测试**：同一个 branch 组件用两份不同主题配置，各自回显自己的 remember；未选状态不能泄漏其他选项的 remember。
- **约束**：不能下发未选选项的后果，保持反剧透。

### R2 结局图鉴、剪影和全国占比 · **M**
- **偷自** Detroit、Until Dawn。
- **做法**：终章和「这一生的档案」底部列出全部结局。已达成的显示标题和插图；未达成的显示剪影加作者写的一句 hint（新字段 `endings[].hint`，可选），**不显示条件**。每个结局旁边显示全国占比（达到最低样本量，比如 ≥30 局，才显示）。
- **复用**：`journeyStory.ending.endings`、`selectEndingResults`、`life-archive.js`、`finish-medals`、分享卡绘制 `_drawRoute`。
- **后端**：只读聚合接口，按 `topicId` 返回 `{code: pct}`，不返回任何个人数据，加缓存。**不新建表**，在现有结局记录上做 count（需要先确认索引）。
- **测试**：样本不足时不显示；默认结局永远可见；冻结快照中的旧主题有超过 6 个结局时，展示照常。

### R3 走路电台（Walk-and-talk） · **M**
- **偷自** Firewatch、Oxenfree。
- **做法**：节点增加可选的 `transit` 段（1–3 句：文字加 NPC 语音），在玩家**确认完成本站、切到下一站的导航**时播放。台词可以带 `when` 条件（复用 `conditionsPass`），实现显著性选线。
- **复用**：`story-narration.js`（`BackgroundAudioManager`）、NPC 声音克隆（`node-npc-form` 的 voice）、`conditionsPass`。
- **合规**：**不靠后台定位触发**，只在完成或导航事件时触发，符合「定位仅前台按需」。
- **测试**：两条不同主题路线复用同一个播放器；锁屏后继续播放；同时有章节配音时不重叠（播放器已经保证「两段不重叠」）。

### R4 作者工具：结局单一真源和「两难选择」模板 · **M**（DX/AX，R1–R3 的放大器）
- **偷自** ink、articy、Firewatch 工具链的经验：工具决定内容复杂度。
- **做法**
  1. 发布编译器从 `journeyStory.ending.endings` 派生 `theme_runtime_config.endings`，branch 终点只引用 `endingCode`。消除 3 处重复，修掉文案不一致。
  2. 编辑器提供 3 个一键模板：「二选一 → 两结局」「三章累积 → 三结局」「信任值 → 好坏结局」。生成的是现有的 `branch`、`effects`、`endings.when` 配置。
  3. 发布期**提示**（不阻断）：结局条件只引用了 1 个站时，提示「玩家只有最后一个选择算数」。
- **注意**：这一条涉及跨模块的发布编译器（system 加 xcx publish），按 AGENTS 属于「跨模块大改，先问」。建议拆成先只做模板、再做去重两步。
- **测试**：发布前后结局集合等价；旧主题的冻结快照不重算（D-66 口径）。

### R5 失败也是剧情（Fail-forward 模板） · **S**
- **偷自** Heavy Rain、DE、80 Days。
- **做法**：编辑器里把 `outcomeRules.fail.reply/next` 从「没通过之后」改成并列的「剧情分支 B」，给出示例文案，并在 kit 模板里默认开启。不需要新引擎，`outcome-after.js` 已经支持。
- **测试**：现有 `outcome-main-kits-1118` 一类的测试扩展到「fail 也推进」的主题样例。

### R6 后果隔章回收（Callback lines） · **S（内容）+ S（UI）**
- **偷自** KRZ、Pentiment。
- **做法**：章节正文段支持 `when` 条件（若已有 block requires，就复用 `conditionsPass`）。作者在第 3 章写「你还记得在钟楼说过的话吗……」，绑定 `sys.asked.{钟楼站}.{选项}`。配合 R1 形成「埋设 → 提示 → 回收」的闭环。
- **测试**：条件段只下发给满足条件的玩家（服务端过滤），不能下发后在端上隐藏。

### R7 白/红检定标签和内心声音 · **S–M**
- **偷自** Disco Elysium。
- **做法**：检定配置增加 `retry: WHITE | RED` 的展示语义。WHITE 映射到现有的 reroll 或「升级后可再试」，RED 表示一次性。检定卡显示技能名，并显示作者写的「技能低语」一句（`HAS_CONDITION`/`GTE` 门控）。
- **复用**：`GameplayCheckEngine`（reroll）、`check-section.js`、`theme-d20.js`。
- **注意**：不能在客户端算成功率，成功率只读服务端下发的展示值（如果已经有的话）。改检定重试规则属于鉴权或规则层，需要先问。

### R8 预示线索（Totems / Omens） · **S**
- **偷自** Until Dawn。
- **做法**：用现有的 `ending.optionalClues` 和 `exhibits` 在支线站埋「预示卡」，玩家可以在证据卡（`evidence-cards.js`）里回看。终章图鉴（R2）的剪影 hint 与预示卡呼应。基本是内容加展示，零引擎改动。

### R9 开局身份（Pentiment 式背景选择） · **M**
- **做法**：`journeyStory.call.options[]` 增加可选的 `effects`（仅允许 ADD_TAG、ADD_CONDITION、SET），让开场来电的选择写入 aspect。后续站点据此多一句专属台词（R6），结局条件也可以引用。
- **复用**：现有 effect 词表和 `JourneyRpg.aspects`。
- **测试**：call 只能结算一次，迟到或重复的响应不能重复写入。

### R10 进度钟常驻和「心愿」（Citizen Sleeper） · **M**
- **做法**：角色卡和章末结算格已经展示钟（`charView`、`rpgCells`）。要补的是把 `JourneyRpg.clocks[visible=true]` 中最紧迫的 1 个，用 `ring-meter` 组件常驻在 play-topbar，并在 `TICK_CLOCK` 生效时动一下。danger 钟和 progress 钟用不同的颜色 token，并跟随 4 种 look。自由探索模式可以用 2–3 个 progress 钟当「心愿」。
- **复用**：`TICK_CLOCK`、比较条件，以及 `play-hud-overlays.js` 里现成的 clocks 视图数据。
- **教训**：段数随章节递增，避免出现 Citizen Sleeper 那样的后期无压力。

### 未进 Top 10、可以作为储备
- Her Story 关键词档案站：typein 多答案映射到 branch step（M–L）。
- ink 子集导入器（L）。
- 超时沉默作为有含义的选项（M）。
- NPC 台词按角色指定字体（S–M，受包体积约束）。
- Edith Finch 式 kit 剧情化文案库（S，纯内容和编辑器提示）。
- 「雨天专属支线」示范主题：用 `ENV_IN` 展示独有优势（S，内容）。

### 工作量汇总

| # | 推荐 | 工作量 | 模块 | 需先问用户 |
|---|---|---|---|---|
| R1 | TA 会记住的 | S | branch kit、NPC、stage-end | 否 |
| R2 | 结局图鉴与占比 | M | finale、life-archive、后端只读聚合 | 是（新接口和聚合查询） |
| R3 | 走路电台 | M | NPC voice、narration、节点配置 | 否（不碰定位策略） |
| R4 | 结局单一真源与模板 | M | publish 编译器、编辑器 | **是**（跨模块） |
| R5 | 失败也是剧情 | S | outcomeRules 编辑器 | 否 |
| R6 | 隔章回收 | S+S | 章节正文条件段 | 否 |
| R7 | 白/红检定 | S–M | 检定 UI、配置 | 是（规则层） |
| R8 | 预示线索 | S | optionalClues、evidence-cards | 否 |
| R9 | 开局身份 | M | journeyStory.call | 是（校验器扩展） |
| R10 | 进度钟常驻 | M | topbar、ring-meter | 否 |

---

## 5. 附：关键代码定位（便于后续工单）

- 路线图引擎：`chengyinhub-system/src/main/java/com/chengyinhub/business/service/support/TopicRouteEngine.java`
  - `advance`：选边，按优先级加权重，无边可选时走 fallback。
  - `conditionsPass`：条件求值。
- 词表：`.../support/StoryVocabulary.java`；RPG：`.../support/JourneyRpg.java`；检定：`.../support/GameplayCheckEngine.java`
- 主题剧情：`.../domain/JourneyStory.java`；校验：`.../support/JourneyStoryValidator.java`（`MAX_ENDINGS = 6`，`MAX_OPTIONS = 4`，`MAX_TEXT = 200`）
- 结果规则：`chengyinhub-xcx/pages/publish/utils/publish/outcome-after.js`
- 路线图编辑：`chengyinhub-xcx/pages/publish/utils/publish/topic-route-graph.js`（`ROUTE_MODES`、`TRIGGER_TYPES`、`ROLE_CODES`）
- 分支 kit：`chengyinhub-xcx/pages/playkit/components/playkit-branch/index.js`
- 章末结算：`chengyinhub-xcx/pages/play/index.js` 的 `loadStageEnd()`（`/api/play/journey/stage-end`）
- 连续故事、配音、档案、证据卡：`pages/play/utils/story-continuous.js`、`story-narration.js`、`life-archive.js`、`evidence-cards.js`
- NPC：`chengyinhub-xcx/pages/topic/components/cy/node-npc-form/index.js`
- 内容样例：`sql/xmas-routes-20261212-applied/part-1b-topic-9921101-insert.sql`（圣诞颂歌，模板 9921143 是分支站）
