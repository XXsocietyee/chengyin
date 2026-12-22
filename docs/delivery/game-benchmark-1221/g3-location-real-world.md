# G3 · 位置类 / 真实世界游戏对标研究（城市定向）

> 研究员：game-benchmark-g3（云端定时任务，2026-12-21）。只读研究：未改代码，未碰生产，未部署。
> 范围：14 个海外产品 + 4 类国内产品；对照城瘾 `chengyinhub-xcx/pages/play` 的现行位置架构（代码引用为本分支基线 `origin/master` 8026a0c96）。
> 带引用的长版笔记在附录：[`g3-appendix-A-sources.md`](g3-appendix-A-sources.md)（Pokémon GO、Ingress、HPWU、Minecraft Earth、Pikmin Bloom、Zombies Run!、The Walk、Orna）和 [`g3-appendix-B-sources.md`](g3-appendix-B-sources.md)（Geocaching/Adventure Lab、Questo、Secret City Trails、Actionbound、VoiceMap、Detour、Strava、Munzee、国内 citywalk/实景解谜/定向赛/语音导览）。
> 说明：任务点名的 `docs/game-design-skill-draft/SKILL-DRAFT.md` 在 master 和所有远端分支上都不存在，本文未参考它。部分一手站点（geocaching.com、questoapp.com、minecraft.net、techcrunch.com 等）在研究环境里打不开，相关说法改用转引它们的媒体报道核对；单一来源或社区逆向得来的数字都标了 **[存疑]**。

---

## 0. 执行摘要

**一句话：** 城瘾的"判到达"已经比大多数对标产品更稳：有三端共用的合同、服务端核验、扫码兜底、桌面完成和申诉，这些都比 Questo、Secret City Trails 和国内多数实景解谜成熟。最大的短板在三处：**"到了之后发生什么"**（声音、NPC、揭示的时刻）、**"走路时的安全与收屏体验"**，以及**"把路线扩到新城市"**。头部产品做大，靠的都是这三件事，而不是更严的围栏。

我们现在的样子（已核实代码）：
- 定位只在**开局校验一次**：首站 300 m，可按精度放宽到最多 500 m（`docs/contracts/arrival-policy.v2.json`；`PlayBasicCommandApplication.java:50-51, 744-748`，业主 2026-11-13 决定）。开局后各站不再要求定位。50 m 内只把「我已到达」按钮点亮，**从不自动到达**。
- play 页的定位**只在前台**跑（`index.js:6104` `foregroundOnly:true`，onHide 即停）。所以锁屏揣兜走路时，走廊旁白（`walking-sync.js`，LANDMARK 35 m / PROGRESS / DWELL）**不会触发**。roam 页反而用后台定位。
- 防作弊：`ArriveLocationGuard`（节流、8 m/s 速度、40 km/h 窗口）的种子配置是 **off**（`migration_20261022_location_guard_switch_seed.sql`），而且只作用于开局那次到达。没有任何模拟定位检测。
- 安全：只有 22:00–06:00 的非阻断提示「夜深了，注意安全」，没有抬头看路、车速锁或危险路段提示。
- 跨城复制：`TopicContentCopyServiceImpl` 已支持 NEW_CITY，并把坐标清空；`locationSlots / locationBindings` 合同也已经有了。但**没有现场核验流程**，小程序端目前只发 SAME_CITY。

**排名前 10 的建议**（详见 §3）：
1. **到站即响的声音 + 揣兜模式**：站点语音和 NPC 台词在进入 50 m 时自动播放；有声线路申请后台定位（复用 `bg-tracker`）。**M**
2. **抬头安全层**：检测到正在走路又在点屏时提示一次；车速超过 25 km/h 暂停触发并问"你是乘客吗？"；作者端有禁设地点清单。**S–M**
3. **"现场知识答案"作为轻量到站证明**：门牌、碑文里的第 N 个字，直接复用 `playkit-qa`，不用写新代码。**S**
4. **守卫先开 shadow 只记不拦，再用三振阶梯**：先摸清作弊和漂移的真实分布，绝不因为一次异常就封号。**S（需业主批准改 sys_config）**
5. **跨城"侦察员"流程**：本地作者到现场把 slot 绑成 `BOUND_VERIFIED`，加上最小站距和禁设地点自动检查，把 NEW_CITY 真正打通。**M**
6. **把"拍任意圣诞树"抽成通用能力"拍任意某类物"**：区域圈 + 视觉判定，邮筒、石狮、老洋房都能用。一份内容就能覆盖所有城市，不需要固定 POI。**M**
7. **队伍同步会话**：一人付费、全队共享暂停和进度，显示"谁在哪一站"（借鉴 Detour 群听、Questo 合作/对抗）。**M**
8. **三段到站体验 + 车头朝上罗盘**：远 / 近 / 到三个状态，到了震动，罗盘跟着手机朝向转（`onCompassChange` 已在雷达模式里用）。**S**
9. **重玩机制**：分路段计时榜，危险路段不计时；"90 天最常来"榜（Strava Local Legend）；每月 3 小时"城市日"。**M**
10. **雨天/揣兜进度**：微信运动步数解锁番外章；桌面完成（DESK）升级成"在家听"模式。**M–L**

我们**不该**学的：
- 拿强 IP 套别人的玩法循环（HPWU 失败）。
- 把 AR 相机或多人当成必选项（Minecraft Earth）。
- 只靠电影级自制内容（Detour）。
- 远程参与可以替代到场（Pokémon GO 远程团体战通行证的教训）。
- 公开热力图或原始轨迹（Strava 军事基地事件）。

---

## 1. 逐个产品拆解

字段固定为：核心循环 · 怎么用位置（POI 密度、半径、防作弊、室内）· 单局时长 · 安全 · 声音还是屏幕 · 社交 · 内容管线与扩城 · 变现 · 留存 ·（已停服的）失败原因 · **偷什么** · 小程序可行性 · 工作量。引用链接见附录对应小节。

### 1.1 Pokémon GO（Niantic → Scopely 2025）
- **核心循环**：走路 → 遇到刷怪就捕捉 → 去补给站转盘拿道具 → 道馆和团体战。设计三支柱是"探索、运动、社交"（Hanke，[BI](https://www.businessinsider.in/The-CEO-behind-Pokemon-Go-explains-why-its-become-such-a-phenomenon/articleshow/53161927.cms)）。
- **位置**
  - POI 最早继承 Ingress 的 portal；之后改由 Wayfarer 收集玩家提名，35 级以上玩家互审（[Wayfarer 标准](https://niantic.helpshift.com/hc/en/21-wayfarer/faq/2770-eligibility-criteria/)）。
  - 密度上限按 S2 L17 格子算 **[存疑：社区逆向]**。
  - 交互半径 2020 年从 40 m 放大到 80 m；2021 年想缩回去，被玩家抵制后又恢复（[PocketGamer.biz](https://www.pocketgamer.biz/niantic-restores-80-metre-interaction-radius-in-pokemon-go)）。
  - 三振处罚：警告并限制约 7 天 → 停封 30 天 → 永封（[Niantic](https://niantic.helpshift.com/hc/faq/39-three-strike-discipline-policy)）。
  - 官方承认高楼区 GPS 会漂移、跳点。
- **时长**：日常是几分钟的碎片；社区日固定 3 小时（2022 年从 6 小时缩回 3 小时，理由是"不想让人在沙发上玩"）。
- **安全**
  - 启动时提示"注意周围环境"。
  - 约 30 mph 以上停止刷怪，并弹窗确认"我是乘客"（[Android Authority](https://www.androidauthority.com/pokemon-go-update-moving-vehicles-723007)）。
  - Wayfarer 要求 POI 对行人安全。
- **声音/屏幕**：以屏幕为主。揣兜玩法靠 Adventure Sync：从 Apple Health / Google Fit 读步数，孵蛋、拿伙伴糖果、每周发汇总。
- **社交**
  - 团体战、社区日、Campfire（外置的社交 App）。
  - 远程团体战通行证 2023 年涨价并限每天 5 次，官方原话是"远程主导了体验，这不是我们本意"（[GameSpot](https://www.gamespot.com/articles/niantic-raises-prices-of-pokemon-go-remote-raid-passes-implements-daily-limit/1100-6512867/)）。
- **内容/扩城**：POI 来自玩家提名和互审，全球自动覆盖；刷怪栖息地另用一套地理数据。
- **变现**：F2P 金币；累计约 85 亿美元，2025 年以 35 亿美元卖给 Scopely（[TechCrunch](https://techcrunch.com/2025/03/12/pokemon-go-maker-niantic-is-selling-its-games-division-to-scopely-for-3-5b)）。
- **留存**：图鉴、连续登录、调查任务、月度固定活动、需要组队的团体战、季节。
- **偷什么**
  - ① 车速锁加"乘客确认"。
  - ② 三振阶梯：先软限制，再停封。
  - ③ 每月固定的 3 小时线下窗口。
  - ④ 远程参与设上限，不能替代到场。
  - ⑤ 用格子做 POI 密度上限。
- **小程序可行性**：车速可以从 `onLocationChange` 的 speed 字段算出（仅前台）。**S**

### 1.2 Ingress / Ingress Prime（Niantic Spatial）
- **核心循环**：两大阵营 → hack 拿道具 → 部署占领 portal → 连线 → 围出控制场按人口计分。
- **位置**
  - portal 是"显著的人造地标"，玩家提交后由众审 OPR 审核，OPR 第一周新增约 6.4 万个。
  - 同一套 POI 数据后来直接变成了 Pokémon GO 的地图，这是**一份 UGC 数据跨产品复用**的最佳案例。
  - 交互半径约 40 m **[存疑]**。
- **时长、安全、声音**：以地图和屏幕为主；大型行动要跨天筹划。
- **社交**：阵营认同感很强；线下 anomaly 活动的结果会写进主线剧情。
- **变现**：轻量商店。
- **偷什么**
  - POI 库是长期资产，建一次就跨主题、跨季复用（与本仓 AGENTS.md 的"新主题优先作为现有引擎的内容和配置"一致）。
  - 按区"点亮"的阵营或城市榜。
- **可行性**：可以做，复用现有 `poi-challenge` 和 roam 的雾格。**M**

### 1.3 Harry Potter: Wizards Unite（2019.6 – 2022.1.31，已停服）
- **循环**：照搬 Pokémon GO 的地图 → 画符咒收集"失物"；客栈、温室、要塞分别对应补给站和道馆。
- **位置**：沿用 Niantic 的 Wayspot。新冠期间加密刷新、把法力放到地图上，让玩家在家也能玩（[GameRant](https://gamerant.com/harry-potter-wizards-unite-changes-play-home/)）。
- **停服经过**：2021-11-02 宣布，没给理由，只说"会把经验带进其他项目"（[GameSpot](https://www.gamespot.com/articles/harry-potter-wizards-unite-is-shutting-down/1100-6497637/)）。
- **停服原因**
  - Sensor Tower 预测首年 4–5 亿美元，实际 2019 全年约 2300 万美元，终身约 4000 万美元（[PhoneArena](https://www.phonearena.com/news/harry-potter-wizards-unite-shutting-down_id136152)）。
  - 评论普遍说它"更像 Pokémon GO 换皮，而不是哈利波特体验"（[PocketGamer.biz](https://www.pocketgamer.biz/comment-and-opinion/76443/harry-potter-wizards-unite-failed-magic/)）。
  - Hanke 事后说"玩家不会容忍平庸的游戏"。
  - 新冠是加速因素，**不是官方给出的原因**。
- **教训**
  - 剧情必须**改变玩家在这个地点要做的事**，不能只换皮。
  - 货币和能量系统太多，会劝退散步型用户。
  - 居家模式要提前准备好，而且只作为临时模式。

### 1.4 Minecraft Earth（2019.10 抢先体验 – 2021.6.30，已停服）
- **循环**：在地图上点"可点物"收集资源 → 在桌面 AR 建造板上搭建 → 原尺寸 AR 冒险。
- **位置/技术**：地图数据来自 OpenStreetMap，用 Azure Spatial Anchors 做共享 AR，后端是 PlayFab；内容按 OSM **程序化生成**，所以没有 UGC 审核队列。
- **停服**：官方原话是核心的"自由移动与协作玩法在当前全球形势下几乎不可能"（新冠）；补偿是送 Bedrock 版、红宝石转成 Minecoins（[GameSpot](https://gamespot.com/articles/minecraft-earth-shutting-down-citing-coronavirus-pandemic/1100-6485894/)）。它一直没离开抢先体验阶段；AR 耗电大、在街上用很别扭 **[分析]**。
- **教训**
  - AR 只能做点缀，不能当核心动作。
  - 程序化的底层内容可以让所有城市第一天就有内容。
  - 停服要有剧本：货币怎么换、数据怎么处理。

### 1.5 Pikmin Bloom（Niantic + 任天堂 2021 → Scopely）
- **循环**：走步数 → 幼苗长大 → 喂花蜜开花得花瓣 → 边走边种花，在地图上留下花路；最多 30 人合打蘑菇；每天生成一份 lifelog 日记。
- **位置**：主要靠步数，关掉 App 也通过 HealthKit 计步，对 POI 依赖很低。定位是"散步伴侣"，"走路时不需要太多注意力"。
- **安全**：大部分时间手机在兜里，从设计上就是安全的。
- **变现**：第 5 年净收入 3610 万美元，是历年最高（[PocketGamer.biz](https://www.pocketgamer.biz/pikmin-bloom-blossoms-in-fifth-year-with-record-36m/)），证明低强度散步游戏能活得久。
- **偷什么**
  - 把走过的路线画成"城市日记"（地图 polyline），生成分享卡发朋友圈。
  - 每天结束时给一张 lifelog 卡。
- **可行性**：`finish-medals`、`recap.js` 已有结算卡，加一条轨迹缩略图即可。**S–M**

### 1.6 Zombies, Run!（Six to Start + Naomi Alderman 2012）
- **循环**：跑步时，歌曲之间插播广播剧片段（你是 Runner 5）→ 自动拾取物资 → 跑完回基地建造 → 解锁剧情。
- **位置**：**完全不绑 POI**，只用距离和配速，所以任何城市都能玩，不需要内容管线。这是它能扩城的关键。
- **声音优先**：Hon 的目标是"跑步时不用看手机"（[Barclays Games Hub](https://games.barclays/resource-hub/games/games-innovation/using-game-audio-to-its-full-potential)）；音频剧情是"主要卖点"。
- **任务节奏**
  - 一个任务约 30 分钟，由片段之间插几首歌决定。
  - 任务结束后进入 Radio Mode，用 DJ 串场陪跑到底。
  - 可选"僵尸追逐"：短时间提速约 10–20%，否则丢物资，等于伪装的间歇训练。
  - 跑步机上切换成计步模式。
- **变现**：2015 年改为 F2P + 订阅；约 850 万下载、30 万月活、5 万付费（[PocketGamer.biz](https://www.pocketgamer.biz/the-slow-steady-progress-of-zombies-run)）。
- **偷什么**
  - ① 章节写成 1–3 分钟的旁白，锁屏也照常播放（`getBackgroundAudioManager`，`story-narration.js` 已在用）。
  - ② 一条线路按 20–40 分钟的"任务"来设计，终章之后可以留一段城市电台式的陪伴。
  - ③ 追逐类节拍封顶在步行速度，**绝不鼓励过马路时跑**。
  - ④ 物资 → 基地（侦探社）这样的元成长。
- **可行性**：旁白播放器已有；缺的是锁屏时定位还能触发（见建议 1）。**M**

### 1.7 The Walk（Six to Start，2013，英国 NHS 资助）
- **循环**：从因弗内斯一路步行到爱丁堡送包裹；用加速度计计步，**不运行 App 也计**；累计到一定里程就解锁下一集。
- **内容规模**：65 集、约 800 分钟音频，按正常走路约 3 个月走完。
- **差评**：每集解锁后都要手动开播（[148Apps](https://148apps.com/reviews/walk-review)）。
- **偷什么**
  - 里程或步数门控的番外章节：任何城市都有保底内容，雨天也能推进。
  - 解锁后**自动排队播放**下一集。
- **可行性**：`wx.getWeRunData` 只给按天汇总，而且要后端解密，做不到实时，只适合"每日解锁"。**M**

### 1.8 Geocaching / Adventure Lab（Groundspeak）
- **循环**：拿到坐标 → 导航 → 找到实物盒 → 签纸质日志 → 线上记录。
- **位置**
  - 不同盒子之间至少相隔 **0.1 英里（161 m）**。
  - 由志愿审核员加各地区的政策维基审核。
  - Adventure Lab：每条最多 5 个地点（付费伙伴可以更多）；**进入地理围栏后才显示问题，答案要在现场才能找到**，证明"人到过"；围栏 20–500 m **[存疑：社区文档]**。
  - 官方说明手机 GPS 最好也只有 3–5 m 精度，高楼区更差。
- **安全**：禁设地点包括铁路、学校、军事设施、医院、机场；盒子不能长得像炸弹；私人地方要有许可。
- **变现**：Premium 订阅（39.99 美元/年），官方称这是"最重要的收入来源"。
- **扩城**：纯 UGC + 志愿审核 + 地区政策，零写手成本铺满全球。
- **偷什么**
  - ① **围栏 + 现场知识答案的双因子**到站（建议 3）。
  - ② 最小站距（100–160 m）。
  - ③ 作者端禁设地点清单。
  - ④ UGC 作者先玩过 N 条线才能同时开一个草稿。
- **可行性**：①②③全部能用现有配置和校验器表达。**S**

### 1.9 Questo（户外密室 / 城市解谜）
- **循环**：选城市和剧情 → App 带路 → 每个地点解一道观察谜题或推进剧情；一局 1.5–3 小时，可以暂停后继续。
- **位置**：GPS 导航，答案靠观察实景；没找到公开的半径值。
- **社交**：合作模式一部手机；对抗模式分队竞速。
- **变现**：单条约 7.99 欧元起；也有 3 天无限次或年卡。
- **内容**：自称 3 万名以上创作者 **[厂商说法]**；公开付费线路要经过真人试玩和发布审核才签分成，私人线路走轻量通道；特意拉密室工作室"把密室搬上街"。
- **偷什么**
  - 双轨发布：私密或团建线路快速发布，公开付费线路必须现场试玩 + 审核。
  - 招募本地密室、剧本杀工作室来当作者。
  - 同一份内容同时提供合作和对抗两种模式。
- 本仓已有 Questo 拆解，见 `docs/questo-teardown/`。**M**

### 1.10 Secret City Trails
- **循环**：街区自助探索 → 用谜语串起各站 → 终点给作者推荐的本地小店地图。
- **社交/变现**：**按队收费**（1–5 人，例如 15 欧元/队）；在 OTA、TUI、easyJet、各地旅游局分销。
- **内容**：本地写手做的城市游戏市场，按被玩次数给写手分成；一个写手负责一个街区。
- **留存**：单个用户留存低（游客产品），规模靠覆盖更多街区和更多渠道。
- **偷什么**
  - ① 一队一个付费人，最多 5 部手机加入。
  - ② 终点的"本地推荐地图"顺便做成商户合作位（与本仓商户域契合）。
  - ③ 上架美团、点评、携程。
- **工作量**：S（终点推荐）/ M（按队计价，涉及支付，需业主批准）。

### 1.11 Actionbound
- **循环**：作者把"元素"串成一个 Bound，元素有信息、问答、拍照/视频任务、比赛、问卷、**Find spot（GPS）**、**扫码**。
- **位置**
  - Find spot 用罗盘箭头导航，**离线和飞行模式也能用**。
  - 默认半径约 20–25 m，作者改不了；官方说城市里 GPS 可能偏 30 m，建议精度要求高的地方改用二维码或描述性问题。
  - 只在 Find spot 时才定位。
- **变现**：教育授权按玩家人数阶梯计价（约 50 人 83 欧元到 500 人 349 欧元 **[存疑]**）。
- **扩城**：B2B2C，学校、博物馆、旅游局自己写内容。
- **偷什么**
  - ① "线路 = 有类型的元素列表"，与本仓"能力 key + 配置"模型同构，印证了现有方向。
  - ② **每个 GPS 元素都有扫码兜底**（我们已有 `checkin_code`）。
  - ③ 团建、学校、文旅局按人数打包。
- **工作量**：S（文档和定价），后端零改动。

### 1.12 VoiceMap（GPS 触发的语音导览）
- **循环**：买线路 → 下载 → 边走边听；**进入触发圈就自动播放**。
- **位置**
  - 默认触发半径 **21 m**，最小 **15 m**；更小容易因为 GPS 漂移漏播；窄巷和高楼区要放大半径。
  - 试走时要核对每段音频能在走到下一个点之前播完；编辑可以把触发点前移约 10 m，修正提前或滞后的触发。
  - 可以设"手动点"（点按播放），室内线路不用 GPS。
  - App 支持离线；网页版不能离线，也没有自动播放（[docs](https://docs.voicemap.me/tour-publishers/choosing-locations/)）。
- **内容**：开放发布平台，每个作者配一名编辑辅导脚本和路线；要求至少上架 36 个月；作者保留版权。
- **偷什么**
  - ① 触发半径默认 20–25 m、下限 15 m，可以逐点覆盖（我们的走廊节拍默认 35 m，合理）。
  - ② **按两点之间的步行时长控制片段长度**，发布前试走检查。
  - ③ 每个点都要有手动播放兜底。
  - ④ 音频走 CDN 并预缓存（包体硬上限 1950 KB）。
- **工作量**：M。

### 1.13 Detour（Andrew Mason，2014 → 2018 被 Bose 收购后关停）
- **产品**：电影级的位置感知语音漫步，讲述者是记者和导演；招牌功能是**多人同步收听**：调整播放速率让大家保持对齐，一人暂停全组暂停，后来群组模式只需一人付费。
- **结局**：2018 年 4 月 Bose 收购软件和内容；团队转去做 Descript；App 在 5 月 31 日后停止服务。TechCrunch 的说法是"始终没能积累可观的用户"（[TechCrunch](https://techcrunch.com/2018/04/24/bose-acquires-andrew-masons-walking-tour-startup-detour)）。
- **失败分析 [分析]**：自制电影级内容的单城固定成本高；游客一城只买一次，复购低；创作者平台上得太晚。
- **偷什么**：群组同步（建议 7）。**避免**只靠自制旗舰内容，旗舰线留给少数城市，扩城靠模板加本地作者。

### 1.14 Strava（路段、挑战）
- **循环**：记录一次运动 → 自动匹配用户创建的路段 → 进排行榜（KOM/QOM）；**Local Legend 按 90 天滚动统计谁跑得最多**，奖励坚持而不是速度。
- **防作弊**：社区举报（交通工具辅助、GPS 跳点、长时间无点）后从榜单移除，但保留在个人主页；也有自动标记。
- **安全**：路段可以标为**危险**，标记后隐藏榜单、不授予 KOM。
- **隐私事故**：2018 年全球热力图暴露了海外军事基地，原因是隐私区默认关闭（[The Register](https://www.theregister.com/2018/01/29/strava_heatmap_military_base_locations/)）。
- **偷什么**
  - 按路段计时的榜单，危险路段不计时；"90 天最常来"榜。
  - 只存打卡事件，**不公开原始轨迹或热力图**。我们 `team-trail` 的 6 小时 TTL 和约 11 m 取整已经做得很好，继续保持。
- **工作量**：M。

### 1.15 Munzee / Orna
- **Munzee**
  - 玩家部署二维码贴纸，其他人扫码"捕获"，双方都得分。
  - 实体码要求**扫码 + 约 91 m（300 英尺）内的 GPS** 双因子；同类 Munzee 之间不能离得太近。
  - 后来从部落战转向合作式月度挑战。
- **Orna**
  - 基于 OSM 程序化生成怪物、地牢、王国，任何地方都能玩；可玩深度来自 RPG 系统，而不是地点。
- **偷什么**
  - 小程序码带 scene 参数 + 服务端校验半径，作为"高价值奖励"站的证明；我们已有一次性签名码 `checkinOnce`，可以给特定站加"码 + 300 m"的可选组合。
  - 作者每被完成一次就得分。
- **工作量**：S–M。

### 1.16 国内：citywalk / 实景解谜 / 城市定向赛 / 景区语音导览
- **citywalk 热潮**
  - 2023 年小红书 citywalk 搜索量被报道同比增长 30 倍以上 **[二手]**；携程等 OTA 的 citywalk 订单增长 1–5 倍（[CBNData](https://www.cbndata.com/information/279603)）。
  - **路线靠笔记传播**，所以分享卡和"打卡机位"跟玩法一样重要。
- **实景解谜**
  - 黄浦区外滩线：小程序 + AR 解谜，剧情改编自蔡骏小说，属于**区政府委托的 IP 线**（[Shine](https://www.shine.cn/news/metro/2312109249/)）。
  - 张园夜游：3–5 小时，可暂停，穿过店铺，通过小红书账号售卖（[China Daily](https://global.chinadaily.com.cn/a/202607/28/WS6a689034a310986e2b467c38.html)）。
  - 十遛（UGC 城市剧本）、MapGame（佛山）。
- **城市定向赛**
  - 例如南京玄武区：每人 99 元含保险，上限 3000 人，有健康排除条款，未成年人需监护人签免责（[ifeng](https://i.ifeng.com/c/8wn7aPjlf6g)）。
  - 打卡用手环刷卡或盖章。
  - 本质是政府、体育局主导的群体赛事，**保险、免责和健康声明是标配**。
- **景区语音导览**
  - 驴迹靠 OTA 分销，被抽走约一半收入，议价能力弱（[界面](https://www.jiemian.com/article/4212677.html)）。
  - 三毛游宣称"微定位"实现走到哪讲到哪 **[厂商说法]**。
  - 文旅 AR 小程序常见问题是定位漂移、卡顿，小景区负担不起。
- **微信平台约束**
  - 定位接口都属于隐私接口，要录屏申请。
  - 后台定位需要 `requiredBackgroundModes`（本仓已声明 location 和 audio）。
  - 开发者反映安卓后台约 30 分钟后会被回收 **[经验之谈]**。所以**不能把完整体验押在后台持续定位上**；后台只服务"锁屏听剧"，到站判定继续走前台按需采集 + 服务端判。
- **偷什么**
  - ① 线路终点设计"打卡机位" + 小红书 / 朋友圈分享卡。
  - ② 团建、文旅局、学校的 B2B 定向赛包：含保险提示、免责、领队端（`ApiClubLeadController` 已有集合、开局、广播）。
  - ③ 少依赖 OTA，以免重蹈驴迹的覆辙。

---

## 2. 与城瘾现行位置架构对照

| 维度 | 头部做法 | 城瘾现状（代码） | 差距 |
|---|---|---|---|
| 到站半径 | Pokémon GO 80 m；VoiceMap 21 m 触发；Actionbound 约 25 m；Munzee 91 m | 开局 300 m（按精度放宽到 ≤500 m）；50 m 只点亮按钮；开局后不再要定位 | 判定足够宽松，没问题；**缺的是"到了"的反馈**（声音、震动、NPC） |
| 证明强度 | Adventure Lab 围栏 + 现场答案；Munzee 码 + GPS | 开局 GPS；之后靠扫码（静态码不证明人在现场，`sensor-contract.js` 已如实提示）、拍照 AI、解题即到站 | 可选的"现场知识答案"零代码可补 |
| 防作弊 | Niantic 三振；Strava 举报 + 自动标记 | `ArriveLocationGuard` 默认 off，只看开局；没有模拟定位检测；roam 心跳拒绝 >35 m/s | 先开 shadow 收数据 |
| 后台、揣兜 | Zombies Run!/The Walk 声音优先；Pikmin 计步 | play 只在前台，onHide 即停（`index.js:1287`）；旁白用 BackgroundAudioManager 能在锁屏时播，但锁屏后定位节拍不触发 | **有声线路要申请后台定位** |
| 位置触发音频 | VoiceMap 自动播放 | 走廊节拍 LANDMARK 35 m / PROGRESS / DWELL 已有（`walking-sync.js`）；站点语音在**打开任务时**才播，到站不播 | 把站点语音挂到"到站"事件上 |
| 地图、罗盘 | Actionbound 离线罗盘；Niantic 车头朝上 | 罗盘北朝上（`flow-walk.js:248`）；雷达模式有 `onCompassChange`；交给微信地图 `openLocation` | 罗盘改车头朝上、加三段状态，S |
| 安全 | 车速锁、乘客确认、危险路段、禁设地点 | 只有夜间提示 + 营业时间 + 出发须知 | 整层缺失 |
| 社交 | Detour 同步、Questo 对抗、团体战 | team-trail 12 s 轮询（需授权、6 小时 TTL）；领队端集合/开局/广播/进度 | 缺"同一会话共享暂停"和按队计价 |
| 扩城 | Wayfarer 众审；Geocaching 志愿审核；Secret City Trails 本地写手；Zombies Run! 不绑 POI | NEW_CITY 复制会清空坐标，有 slot/binding 合同，但没有 VERIFIED、没有侦察流程；圣诞颂歌"拍任意树" + 区域圈已跑通 17 条线 / 10 城 | 打通侦察流程 + 通用化"拍任意某类物" |
| 隐私 | Strava 教训 | team-trail 取整到约 11 m、TTL ≤6 h；roam 需单独同意 | 做得好，保持 |

---

## 3. 排名前 10 的建议

排序依据 = 玩家价值 × 现有代码复用度 ÷ 风险。每条都标注了复用的现有组件，以遵守 AGENTS.md"复用现有引擎"的约束。所有涉及鉴权、定位用途、sys_config、支付的条目都属于 **Ask first**，需要业主拍板后再开工单。

1. **到站即响 + 揣兜有声线路（M）**
   - 做法：
     - 站点语音（`_autoStationVoice`）和 NPC 台词（`/api/play/companionLine`）在**进入 50 m 点亮区**时自动播放一次，并配 `wx.vibrateShort`。
     - 线路配置加一个 `audioWalk: true`：只有这类线路才走 `bg-tracker` 的后台定位（去掉 `foregroundOnly`），让锁屏揣兜也能触发走廊节拍。
     - 后台定位依然只在本局有效、引用计数、结束即停（`bg-tracker.js` 头部注释的原则不变）；用途说明要补"锁屏讲解"。
   - 依据：VoiceMap、Zombies Run!、三毛游。
   - 风险：后台定位属于隐私用途扩展，**需要业主批准，可能还要重新提交审核**；安卓约 30 分钟后回收，必须能降级回前台。
2. **抬头安全层（S–M）**
   - 做法：
     - ① 首次进入 play 弹一次"注意路况"。
     - ② `onLocationChange` 的速度 >7 km/h 且 3 秒内有点按时，给一次轻提示"边走边看注意脚下"（每局至多 2 次）。
     - ③ 速度 >25 km/h 时暂停走廊节拍和计时，弹"我是乘客"。
     - ④ 作者端在 `AdvancedGameConfigValidator`/发布编译时提示禁设地点类别（铁路、高速、水边、学校、军事）。
     - ⑤ 夜间提示保持不阻断。
   - 依据：Pokémon GO、Geocaching、Strava 危险路段。
3. **现场知识答案（S，纯内容）**
   - 做法：编辑规范要求每条线至少 1/3 的站用"只有到现场才答得出"的题（门牌号、碑文第 N 字、壁画颜色），直接用 `playkit-qa` 配置。
   - 好处：比 GPS 更可靠，室内和高楼区也不受影响，而且不改开局后不验定位的业主决定。
   - 依据：Adventure Lab。
4. **守卫开 shadow + 三振阶梯（S，需批准改 sys_config）**
   - 做法：
     - 先把 `play.arrive.location_guard.mode` 调到 shadow，跑 2–4 周，看 `play_arrive_guard_log` 的真实分布。
     - 处罚只影响奖励（与现有 `rewardCeiling`=XP_BADGE_ONLY 同一口径），不封号。
     - 模拟定位检测暂不做，小程序拿不到可靠的设备信号。
   - 依据：Niantic 三振、Strava "移出榜单但保留在个人页"。
5. **跨城侦察员流程（M）**
   - 做法：
     - 小程序端开放 NEW_CITY 采用。
     - slot 列表加"到现场绑定"按钮：作者在现场读一次定位并拍一张照，`locationBindings` 新增 `BOUND_VERIFIED`。改合同需三端同改，属于跨模块变更，Ask first。
     - 发布前自动检查最小站距 100 m 和禁设地点。
     - 公开付费线路必须真人试走（Questo 双轨，VoiceMap 试走）。
6. **"拍任意某类物"通用能力（M）**
   - 做法：把圣诞颂歌 `carol-trees` 的"区域圈 + 视觉判定 + 去重槽位"从 `XmasCardClaimApplication` 的硬编码区域和 `ANY_TREE_REQUIREMENT` 抽成配置：类别描述、区域圈、张数。主题线（邮筒、石狮、老字号招牌）在任何城市都能直接上线。
   - 依据：Zombies Run! 的"不绑 POI 才能扩城"、Orna 和 Minecraft Earth 的程序化底层。
   - 注意：抽配置必须在原组件上做最小扩展，不复制判定。
7. **队伍同步会话（M）**
   - 做法：
     - 领队开局后，队员的章节揭示、旁白播放点、暂停状态跟随领队（复用 `team-progress` 轮询和 `unlock-chapter`/broadcast）。
     - 站点卡显示"谁在第几站"。
     - 按队计价单独立项（涉及支付）。
   - 依据：Detour、Questo、Secret City Trails。
8. **三段到站体验 + 车头朝上罗盘（S）**
   - 做法：
     - 远（>200 m）：方向 + 距离。
     - 近（50–200 m）：罗盘放大 + "找找 XX"提示图。
     - 到（≤50 m）：按钮高亮 + 震动 + 声音。
     - 罗盘针按 `onCompassChange` 的方向旋转，雷达模式已经接入。
   - 依据：Actionbound 罗盘、Pokémon GO 的"附近"感。
9. **重玩机制（M）**
   - 做法：
     - 每条线分路段计时榜（标记为危险的路段不计时）。
     - "90 天最常来"榜。
     - 每月一次 3 小时"城市日"（复用活动和 team-trail）。
     - 远程参与限次。
   - 依据：Strava、Pokémon GO 社区日。
10. **雨天、揣兜进度（M–L）**
    - 做法：
      - 微信运动每天步数解锁番外章（后端解密 `getWeRunData`，新接口需要归属校验）。
      - 桌面完成（DESK）升级成"在家听"：旁白、剧情完整，奖励上限保持探索值 + 徽章。
    - 依据：The Walk、HPWU 居家模式。

### 不建议做的
- 收紧半径或恢复逐站 50 m 围栏：违背业主 2026-11-13 的决定，而且高楼区误杀太多（Pokémon GO 2021 年缩半径引发抵制）。
- 引入 AR 相机作为核心玩法（Minecraft Earth）。
- 公开热力图、原始轨迹（Strava）。
- 为每个主题新建引擎或分包（违反仓库复用规则）。

---

## 4. 小程序可行性速查

| 能力 | API | 约束 |
|---|---|---|
| 前台定位、速度 | `startLocationUpdate` + `onLocationChange`（已用） | 隐私接口已申报 |
| 后台定位 | `startLocationUpdateBackground`（roam 已用） | 用户要选"使用时和离开后"；安卓可能被回收；用途要写进隐私指引 |
| 锁屏音频 | `getBackgroundAudioManager`（已用） | `requiredBackgroundModes: audio` 已声明 |
| 朝向 | `onCompassChange`（雷达模式已用） | 室内、近金属时会偏 |
| 震动 | `vibrateShort` | 无 |
| 步数 | `getWeRunData` | 只有按天汇总，后端要解密 |
| 扫码 | `scanCode` / 小程序码 scene（已用） | 静态码不能证明人在现场 |
| 视觉判定 | 现有 PhotoCheckVisionService | 成本按调用计 |
| VPS 厘米级定位 | 不可用 | 用二维码、拍照、知识答案替代 |
