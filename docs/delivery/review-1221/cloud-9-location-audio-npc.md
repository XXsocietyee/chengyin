# cloud-9 · 定位触发语音 + NPC 角色 审查与方案（只读）

> 审查人：cloud reviewer city-review-9（location-audio-npc）· 2026-12-21 · 基线 `origin/r16-z25` @ `84a0ff43`（未改任何代码）
> 范围：城市定向（20 条付费故事线 + 圣诞颂歌 carol）的「到点触发语音」与「常驻角色/NPC」。
> 文中 `file:line` 均指 `r16-z25` 当前源码。

## 执行摘要（10 行）

1. **定位触发语音的引擎其实已经有了，只是没有内容**。`pages/play/utils/walking-sync.js`（`corridorBeats`：LANDMARK 半径 / PROGRESS 进度 / DWELL 停留 + 朝向容差 + `audioUrl` + `speaker` + 字幕胶囊）已经接到 GPS 回调里（`index.js:6109`→`4050`），服务端也有白名单校验和投影。但全仓只有 1 份预制种子（`migration_20261127_prefab_life_worldclass.sql`）带这项数据，编辑器也没有录入入口。
2. 所以 MVP 不需要新写引擎，要补三件事：**编辑器录入**、**冷却 / 精度 / 一次性的规则加固**、**给 20 条线写内容**。
3. **锁屏的现状**：旁白走 `BackgroundAudioManager`，锁屏后还会接着念（`story-narration.js:2-3`）。但 play 页的定位是 `foregroundOnly: true`（`index.js:6096`），`onHide` 时停（`index.js:1279`）。结果是**锁屏后到点语音一条都不会触发**。
4. 要做锁屏触发，只能用 `wx.startLocationUpdateBackground`，并取得 `scope.userLocationBackground`。这同时违反小程序 AGENTS.md 的边界「定位仅前台按需采集」，审核风险也高。**建议 v1 只做前台 + 常亮屏**（复用 `audioSession.keepAwake`）；锁屏后台触发放到 v2，前提是业主批准并做好隐私改造。
5. **角色体系已经上线**：Cast v1（`cms_topic.cast_config`、`cast-play.js`、`theme-cast.js`，包含起名、人物表、信任、线索、结局台词、预设音色 TTS）。另外有节点 NPC（`npc_profile scope_type=4`，只有 name / avatar / greeting）、途中台词 `/api/play/companionLine`（纯模板，只按进度挑，不分节点），以及终章 `storyChat`（只是 CSS 换成气泡）。
6. **断点在这里**：这几套互不相认。corridor `speaker` 是自由字符串，companionLine 读的是 scope 1/3 的 NPC，节点 NPC 只在 `FREE_COLLECT` 模式下才下发（`PlayNodeQueryApplication.java:349`），Cast 不参与任何「到哪里 / 做了什么」的反应。
7. **NPC 方案**：把 Cast 当作唯一真源，让 corridorBeats、companionLine 和新的「留言 / 来电」都只引用 `castId`。角色对玩家的反应只用服务端已有的事实做条件（进度、到站、答错、信任、分支），不新开表。
8. **抄谁**：Zombies, Run! 的「歌间插播 + 无线电角色」节奏；VoiceMap 的 GPS 片段 + 离线包 + 字幕；Detour 的步速同步；Pokémon GO / Ingress 的到点「拾取物」；实景剧本杀 app 的群聊式线索推送。The Walk 的「锁屏走路剧」等后台权限过审后再做。
9. **成本**：TTS 用已接的 DashScope CosyVoice 系统音色（`CastVoicePresets.java`），每条线约 60–120 句，一次性预合成后存为 OSS 静态文件，运行时零合成，成本很低。真人录音每条线约数千元级，留给头部线。
10. **计划**：MVP 1 周，只用现有代码加内容，零 DDL，不碰后台定位。v2 3–4 周，做 Cast 统一、留言 / 来电，以及（经批准后）锁屏后台触发。主要风险是审核、GPS 漂移误触发、和 carol 旁白抢声道。

---

## 0. 依据与限制

- 已读：`AGENTS.md`、`chengyinhub-xcx/AGENTS.md`。**`docs/game-design-skill-draft/SKILL-DRAFT.md` 在 `r16-z25` 和 `master` 上都不存在**（`git ls-tree` 两边都搜不到），本文无法引用，建议补齐或更正任务模板里的路径。
- Cast 合同 `docs/design/cast-contract-1119.md` 被代码多处引用（`cast-play.js:2`、`theme-cast.js:2`），但仓库里没有这个文件，也没有它的 git 历史。这是**文档缺口**。
- **微信官方文档**：本云端会话的网络策略不放行 `developers.weixin.qq.com`（DNS 解析失败），所以今天无法重新抓取。下面的官方口径来自两处：一是仓库内已核实的 `docs/research/20260727-wechat-official-compliance-verification.md`（该文仅抓官方页、HTTP 200），二是公开文档的已知要点。**标「待复核」的条目，上线前须有人打开原页逐字核对**。相关页面：
  - 后台持续定位 `wx.startLocationUpdateBackground`：https://developers.weixin.qq.com/miniprogram/dev/api/location/wx.startLocationUpdateBackground.html
  - 前台持续定位 `wx.startLocationUpdate`：https://developers.weixin.qq.com/miniprogram/dev/api/location/wx.startLocationUpdate.html
  - 位置变化监听 `wx.onLocationChange`：https://developers.weixin.qq.com/miniprogram/dev/api/location/wx.onLocationChange.html
  - 全局配置 `requiredBackgroundModes` / `requiredPrivateInfos` / `permission`：https://developers.weixin.qq.com/miniprogram/dev/reference/configuration/app.html
  - 背景音频 `BackgroundAudioManager`：https://developers.weixin.qq.com/miniprogram/dev/api/media/background-audio/BackgroundAudioManager.html
  - 音频播放 `InnerAudioContext` / `wx.setInnerAudioOption`：https://developers.weixin.qq.com/miniprogram/dev/api/media/audio/InnerAudioContext.html
  - 授权 scope 列表：https://developers.weixin.qq.com/miniprogram/dev/framework/open-ability/authorize.html
  - 隐私协议：https://developers.weixin.qq.com/miniprogram/dev/framework/user-privacy/PrivacyAuthorize.html
  - 运营规范：https://developers.weixin.qq.com/miniprogram/product/

| 官方要点 | 对本项目的含义 | 状态 |
|---|---|---|
| 2022-07-14 后，使用 `getLocation / onLocationChange / startLocationUpdate / startLocationUpdateBackground` 等地理接口，须在 `requiredPrivateInfos` 声明，并在后台「接口设置」开通（compliance 文档 §4，已核实） | `app.json:380-386` 已声明 5 个接口。后台是否开通 `startLocationUpdateBackground`，须业主读回 | 已核实 |
| 后台用户隐私保护指引必须覆盖实际处理的信息，否则接口被禁用（compliance 文档 §3） | 做锁屏定位时，指引要写明「离开小程序后持续获取位置」的用途 | 已核实 |
| `startLocationUpdateBackground` 须 `requiredBackgroundModes: ["location"]`，并要用户授予 `scope.userLocationBackground`。该 scope **不能用 `wx.authorize` 直接弹窗**，首次调用时由系统询问，或引导用户去设置页选「使用小程序期间和离开小程序后」 | `app.json:445-448` 已声明 location。play 页没有引导流程，roam 页只读取了状态（`roam/index.js:894-903`） | 待复核 |
| 使用后台定位时，微信会在顶部 / 胶囊显示「正在使用位置」提示 | 用户能看到，这影响信任，文案和退出路径要设计好 | 待复核 |
| `requiredBackgroundModes: ["audio"]` 让 `BackgroundAudioManager` 在离开小程序或锁屏后继续播放。`title` 必填，否则 iOS 不播。系统悬浮窗和锁屏卡可控制播放 | 已在用（`story-narration.js:24-30`，`narrMeta` 填 title） | 已实现，待复核 |
| `InnerAudioContext` 切后台会被暂停；`obeyMuteSwitch=false` 时不受静音键影响 | 主题音乐切后台就停（`index.js:1352`）；语音设为不跟静音键（`index.js:667`、`audio-session.js:9`） | 已实现 |
| 审核：声明 `requiredBackgroundModes` 后，审核会核对是否真有后台场景。后台定位被视为敏感能力，「与核心功能无关的持续采集」会被驳回或下架 | 必须让「锁屏听故事走路」成为可演示的核心功能，并且一局结束就停 | 待复核 |

---

## 1. 现状盘点（file:line）

### 1.1 定位触发相关

| 能力 | 位置 | 状态 |
|---|---|---|
| play 页持续定位入口 `watchLocation` | `pages/play/index.js:6064-6136`；`bgTracker.acquire(..., { foregroundOnly: true })` 在 `:6094-6096` | LIVE（仅前台） |
| 后台定位唯一开关（引用计数，归零才 stop） | `utils/location/bg-tracker.js:1-13, 161-162`。只有 roam 用后台（`roam/index.js:3984`），play 全是 foreground | LIVE |
| 切后台停定位 | `_suspendForeground` → `_stopTracking`（`index.js:1271-1279`），`onHide` 调用（`:1349`） | LIVE |
| 下一站距离文字随走更新 | `index.js:6113-6116`（`_distText`） | LIVE |
| 50 m 点亮「我已到达」（不自动到达） | `utils/play-location-once.js:188-206`；常量在 `utils/arrival-radius.js:15-21` | LIVE |
| 到达判定 v2：开局 300 m（精度最多放宽 200 m）；自由探索 300–500 m；精度 > 80 m 前端不发自动到达 | `arrival-radius.js:3-15`、`play-accuracy.js:2-8`。服务端为准（`docs/contracts/arrival-policy.v2.json`） | LIVE |
| 导航陪伴态：箭头、剩余距离、地图回灌（≥5 m 节流） | `index.js:6118-6129`、`startNav :6578`、`_updateNav :6622` | LIVE |
| 途中 NPC 气泡：50% / 90% 路程各 1 句，3.5 s 后消失 | `_updateNav → _fetchCompanionLine`（`index.js:6631-6651`）、`showNavBubble :6652`；后端 `PlayPlayerQueryApplication.java:55-141`（模板槽位 explore_first / middle / last，读 `npc_line_cache`） | LIVE（不分节点、无语音） |
| **步行同步走廊叙事 corridorBeats**（LANDMARK / PROGRESS / DWELL、朝向容差、字幕胶囊、音频 duck BGM） | 引擎 `pages/play/utils/walking-sync.js:46-200`；装载 `index.js:4030-4048`；触发 `:4050-4080`；字幕 `index.wxml:2051-2054`；数据来源 `index.js:5178, 5299, 5445-5526`；后端白名单与校验 `AdvancedGameConfigValidator.java:465, 521-534`、`ThemeRuntimeConfig.java:44, 232, 249-253`、`AdvancedGamePublicProjection.java:969-1012`、`PlayNodeQueryApplication.java:890-894, 1254-1340` | **LIVE 但只有 1 份种子数据**（`migration_20261127_prefab_life_worldclass.sql`，4 条）；**编辑器没有入口**（`pages/topic`、`pages/publish` 都搜不到 `corridorBeats` 写入） |
| 静音键穿透 | `walking-sync.js ensureAudioPlaysInSilentMode`，在 `index.js:667` 调用 | LIVE |
| 「P0 途中彩蛋」 | 注释空壳 `index.js:6554-6555`；表 `npc_route_egg` 仍在（`sql/base_schema_20260818.sql`）；2026-09-07 下线（`fabu/index.js:6020`） | **DEAD**（可删注释，表保留） |
| 锁屏到达提醒（服务通知） | 只在设计稿里：`docs/handoff/xfer-20261207-backend-design-notes.md:120-153` | PROTO |

### 1.2 音频相关

| 能力 | 位置 | 状态 |
|---|---|---|
| 章节 / 段落旁白（carol 逐段朗读），后台播放器，锁屏继续念 | `pages/play/utils/story-narration.js:1-30, 205-215`（`playClip` 供 corridor 使用）；`index.js:700, 4463, 4740` | LIVE |
| 一个「音频」开关 `themeBgmOn`（旁白 + 主题配乐 + 章节片段 + 站点配乐） | `index.js:65, 545, 698`；corridor 也服从它（`:4071`） | LIVE |
| 音频会话：来电打断恢复、keepAwake 引用计数、ambient / voice 分类 | `pages/play/utils/audio-session.js:1-105` | LIVE |
| BGM duck（压低） | `_duckBgm`，`index.js:4526`；`walking-sync.js DUCK_RATIO=0.25` | LIVE |
| 章节背景旁白 `cms_topic_chapter.audio_url`、主题音频 `cms_topic.audio_url` | `migration_x10_chapter_audio_20260905.sql`、`migration_topic_audio.sql` | LIVE |
| 耳机检测或「戴上耳机」提示 | 全仓未找到 | 缺失 |

### 1.3 NPC / 角色

| 能力 | 位置 | 状态 |
|---|---|---|
| **角色 Cast v1**（11-19 批准的「角色原型」就是它）：起名 / 身份、人物表、角色卡、信任勾、按章解锁线索、结局台词、页边说话人名、台词 TTS | 玩家端 `pages/play/utils/cast-play.js:1-40`，混入 `index.js:434-477`；编辑器 `pages/publish/fabu/theme-cast.js`、`publish/utils/publish/story-cast.js`；后端 `cms_topic.cast_config`（`migration_20261119_topic_cast_config.sql`）、`CastConfigSupport`、`CastRunRules`、`CastVoicePresets.java:7-30`（5 个 CosyVoice 系统音色）；玩家档案和信任存在 `topic_route_session.state_json` | **LIVE**（已配置的例子：`migration_20261218_xmas_sh_yuyuan.sql`） |
| 节点 NPC 编辑（name / avatar / greeting + 声音复刻） | `pages/topic/components/cy/node-npc-form/index.js:37, 116, 341, 448-574`、`npc-avatar`；入口 `pages/topic/merchantinfo/merchantinfo.wxml:329, 448`；后端 `ApiChapterMerchantNodeController.java:256-279`、`NodeNpcService.java`（`npc_profile scope_type=4`） | LIVE（编辑器） |
| 节点 NPC 下发到玩家 | `PlayNodeQueryApplication.java:349-372`，**只在 `FREE_COLLECT` 模式**下发 `node.npc={name, greeting}`，不含 avatar | LIVE，但城市定向线读不到 |
| 店铺分身对话（AI 文字 / 语音） | `index.js:2234-2245, 2463, 2486-2508` → `/api/ai/npc/shop-chat`、`voice-chat` | LIVE（自由探索） |
| 低模人形 `npc-figure` | `pages/play/utils/npc-figure.js`，`_startNpcFigure` 在 `index.js:2260-2278` | LIVE（店铺分身浮层） |
| 终章 `storyChat`（reveal 块进入视口时整章翻成对话框） | `index.js:531, 2103-2106, 4479`；纯 CSS `.chfull.is-chat`（`index.wxml:171`）。所有正文都是「我发出的」右侧气泡，**不分角色** | LIVE |
| corridor 字幕的 `speaker` | 自由字符串（`walking-sync.js:76`），与 Cast 无关联 | LIVE |
| roam 全局 NPC 事件台词（进入 / 打卡 / 答错 / 答对 / 近店 / 完成） | `pages/roam/index.js:292-302`、`/api/ai/npc/event?cacheOnly` | LIVE（只在漫游） |
| 留言 / 地点便签 / 来电 / 角色短信 | 无（「来电」只出现在系统音频打断的语境里） | 缺失 |
| 角色视觉原型截图 | `docs/handoff/proto-parity-1208/pop/*-cast.jpg`（星尘 / 纸本 / 末世 / 城市 4 种外观） | PROTO |

**结论**：做「到点语音」，缺的是内容和录入入口；做「常驻角色」，缺的是把现有的 4 套角色来源（Cast、节点 NPC、companionLine 用的 NPC、corridor 的 speaker）统一成一个，再接上地点和事件条件。

---

## 2. 设计：定位触发语音（Location-triggered voice lines）

### 2.1 数据模型：沿用 corridorBeats，做向后兼容的扩展

不新建表。仍挂在两个已有位置：章节层 `cms_topic.journey_story_json.corridorBeats`（`PlayNodeQueryApplication.java:1317`）和节点模板层 `advanced_config_json.corridorBeats`。已有字段不改，只**新增可选字段**，并同步加进三处白名单（`AdvancedGameConfigValidator`、`ThemeRuntimeConfig`、`AdvancedGamePublicProjection`）：

```json
{
  "id": "s3-gate-1",                // 已有
  "triggerType": "LANDMARK",        // 已有 LANDMARK|PROGRESS|DWELL；新增 APPROACH(朝站点 N 米时)
  "lat": 31.23, "lng": 121.49,      // 已有；APPROACH 时省略，用 nodeId 的坐标
  "radiusM": 35,                    // 已有，默认 35；建议校验 20–120
  "nodeId": 123,                    // 新增：所属站，用于「只在前往该站途中生效」
  "phase": "enroute|station|after", // 新增：途中 / 站上 / 完成后
  "dwellSec": 8,                    // 已有（DWELL 用）；新增给 LANDMARK 的进圈后停留秒数，默认 0
  "cooldownSec": 120,               // 新增：两条 beat 之间的最小间隔
  "minAccuracyM": 50,               // 新增：精度差于此值不触发
  "bearing": 270, "bearingTolerance": 55,  // 已有
  "text": "……", "fallbackText": "……",     // 已有，同时作字幕
  "audioUrl": "https://…/x.mp3",    // 已有（站内 OSS）
  "castId": "c2",                   // 新增：说话人引用 cast_config.cast[].id；speaker 仍保留作回落
  "requires": {"trustMin": 2, "branch": "b1", "done": [121]},  // 新增，v2：条件
  "once": true                      // 默认 true，跨重进也只触发一次(见 2.2)
}
```

条数上限保持现在的「每层 ≤ 32」。20 条线每条约 8 站，每站 2–4 条，总量在上限内。

### 2.2 触发规则（在 walking-sync.js 内加固）

- **半径**：站上默认 35 m，途中地标默认 25–40 m。半径不得小于「当前精度 × 0.5」，否则在高楼街区永远进不了圈。
- **精度**：`accuracy > minAccuracyM`（默认 50）时不触发、不消费，等下一个读数。没有 accuracy 字段时按 80 m 处理（与 `play-accuracy.js` 同口径）。
- **停留**：LANDMARK 默认 0 s。若 `dwellSec > 0`，要求连续 2 个读数都在圈内，并且累计达到 dwellSec，用来抗单点漂移。现在的 DWELL 锚点是「移动 > 12 m 就重置」（`walking-sync.js:155`），可以直接复用。
- **冷却**：全局两条之间 ≥ `cooldownSec`（默认 90 s）。冷却期内命中的 beat 进一个**最多 1 条**的待播队列，冷却结束后若人仍在圈内就播，否则丢弃。旁白段落正在念时不抢（现有 `sn.held() && !sn.playing()` 逻辑之外，再加「playing 时排队」）。
- **一次性与存档**：`fired` 现在只存在内存里（`walking-sync.js:132`），退出重进会重播。应改为写进 `storyResume.patch(this._runSessionScope(), { firedBeats })`；这个存档机制 `index.js:6572` 已在用。
- **作用域**：`nodeId + phase=enroute` 的 beat 只在 `nav.targetNodeId === nodeId` 或 `nextNode === nodeId` 时生效。这样可以避免走回头路时触发别的站的台词。
- **服务端不参与判定**：语音属于纯呈现，不涉及奖励和完成证明，不需要服务端判定，符合「客户端不得新增本地权威判题」。但 `requires` 里的条件（信任、分支、done）只读服务端已下发的状态。

### 2.3 前台与锁屏

| 模式 | 定位 | 音频 | 触发效果 | 合规 |
|---|---|---|---|---|
| **A. 前台常亮（v1 推荐）** | 现有 `startLocationUpdate` + `onLocationChange` | corridor 走 `playClip` → BackgroundAudioManager | 屏幕亮着时全部生效；用 `audioSession.keepAwake('walk', true)` 防熄屏，到站或停止导航时释放 | 符合 AGENTS「前台按需」 |
| **B. 锁屏续念（已有）** | 停 | 已开始念的段落接着念 | 不会有新的触发 | 已上线 |
| **C. 锁屏触发（v2，须批准）** | `bgTracker.acquire(key, { foregroundOnly: false })` → `startLocationUpdateBackground`；`onHide` 不 release，只在通关 / 退出 / 停导航时 release（bg-tracker 头注释已写好这个约束） | 后台回调里调 `playClip`（BackgroundAudioManager 换 src 在后台可行，**待真机复核** iOS / Android 两端） | 真正的「把手机塞兜里走」 | 要满足四条：① 修改 AGENTS 边界（业主决策）；② 后台隐私指引新增「离开小程序后持续获取位置，用于到点播放故事语音」；③ 开局前专门弹用途说明 + 引导设置页（不能 `wx.authorize`）；④ 一局结束必停，release 测试已有 `bg-location-tracker.test.js` |

**审核风险（C）**：微信对后台定位卡得比较严。驳回最常见的理由有两类，一是「后台定位与核心功能无关」，二是「审核员无法复现后台场景」。建议的应对：
- 提审备注写明路径（买线 → 开局 → 锁屏步行 → 到点自动播放），附录屏；
- 后台模式默认关闭，只在开局页由用户主动打开「锁屏也播」；
- roam 已经用了后台定位，可以先确认 roam 当前版本是否已过审，作为先例。

### 2.4 一个「音频」开关、耳机、字幕

- **开关**：保持唯一的 `themeBgmOn`，不新增「语音」开关；corridor 已经服从它（`index.js:4071`）。关掉时只显示字幕胶囊（现状如此）。
- **耳机提示**：开局页加一行「戴耳机更好」，**一局只显示一次**，按 AGENTS 精简原则不另加说明文字。微信小程序没有稳定的耳机插拔 API（**待复核**；`wx.onAudioInterruptionBegin` 不等于耳机事件），所以不做检测。
- **字幕**：已有 `corridor-cue` 胶囊（`index.wxml:2052`，7 s 后消失，点击关闭）。需要改三点：① 时长 = `max(4s, 字数 × 0.25s)`，有音频时跟随 `onEnd`；② 说话人用 Cast 的颜色和名字（`CAST_COLORS`）；③ 播放过的 beat 进「手记」（`journalCards`），方便回听。

### 2.5 编辑器录入

在章节编辑页（故事流旁边）新增「沿途语音」列表：
1. 「在地图上点一下」选点，复用 node 选点的地图组件；也可以选「本站附近 N 米」，即 APPROACH 类型；
2. 选择说话人（Cast 下拉，可选「旁白」）；
3. 输入台词，作为字幕；
4. 音频：上传录音，或点「生成配音」走 `/cast/voice` 预合成（`ApiTopicController.java:3493` 已有）；
5. 高级设置（默认折叠）：半径、停留、朝向。

保存进 `journey_story_json.corridorBeats`，复用现有校验器。预览时用编辑器的「模拟位置」把 beat 依次推进一遍，`walking-sync.update` 本身就是纯函数，可以直接拿来驱动。

### 2.6 TTS 与录音的成本

- **TTS（推荐默认）**：DashScope CosyVoice 已接入（`DashScopeVoiceClient.java`，5 个预设音色）。每条线约 60–120 句，每句约 40 字，总共约 5 千字/线。按 CosyVoice 公开的按字计价（**以阿里云当期价目为准**），20 条线一次性合成的成本在百元人民币量级。**必须在保存时预合成并落 OSS**，运行时不合成，这样延迟和费用都可控，也不受 `CAST_TTS_NOT_CONFIGURED` 影响。
- **真人录音**：每条线约 1–2 小时棚录 + 后期，按市场价约数千元/线。建议只给 2–3 条销量头部线和 carol 做。
- **声音复刻**：`npc_profile.voice_id` 已有商户复刻流程。可以用于「店主本人当 NPC」，但涉及授权和肖像，须走现有确认流程。

### 2.7 电量

- 前台持续定位 + 常亮屏是主要耗电项，约每小时 15–25%（行业经验值，**需真机测**）。一条线 1.5–2.5 小时，会有低电量风险。缓解办法：① 不在导航态时不常亮；② 到站后 60 s 没有交互就释放 keepAwake；③ 地图回灌已节流到 ≥5 m（`index.js:6121`）。
- 后台定位（模式 C）比常亮省电，因为屏幕关着。这也是做 v2 的理由之一。
- 音频统一用 mp3 64–96 kbps 单声道，一句约 30–60 KB。预取当前站和下一站的 beats（`wx.downloadFile` 缓存），避免在弱网路口卡顿。

---

## 3. 设计：常驻 NPC 角色

### 3.1 统一身份：Cast 是唯一真源

- `cast_config.cast[]`（≤12）作为每条线的固定班底。corridorBeats、companionLine、新增的「消息 / 来电 / 留言」都只存 `castId`。
- **companionLine**：在 `PlayPlayerQueryApplication.companionLine` 中，当主题有 Cast 时，从主题的 `journey_story_json.lines[castId][slot]` 取句子；查不到再回落现有的 `npc_line_cache`。不改表。
- **节点 NPC（scope 4）**：保留给商户和店铺场景，不并入 Cast，因为两者业务合同不同（商户自有分身 vs 作者写的角色）。城市定向线上如果某站配了节点 NPC，就作为「本站路人」出现一次，不进人物表。

### 3.2 角色对「玩家在哪、做了什么」的反应

条件全部来自服务端已下发的事实，客户端只负责呈现：

| 事件 | 来源 | 角色反应 |
|---|---|---|
| 接近站点（APPROACH 150 m / 50 m） | GPS + corridorBeats `phase=enroute` | 「快到了，注意左边那扇绿门」（带朝向回落文本） |
| 在站上停留但没开始玩（DWELL 90 s） | walking-sync DWELL | 提示 1 级：角色发来一条消息 |
| 答错 1 次 / 2 次 | 已有的错答冷却（`cooldownSecondsFor`） | 提示 2 级：另一个角色插话；第 3 次给出明示 |
| 分支选择 / 信任变化 | `/api/play/run/branch` 回包 + Cast trust | 被选中的角色说一句；信任低的角色冷淡回应 |
| 完成本站 | 到达回执 | 角色把「下一站」以一句话交代出来，替代干巴巴的 toast |
| 离开路线 > 200 m | GPS 与路线最近段的距离 | 「你走反了」（冷却 5 分钟） |

**提示梯度**：沿用现有的 hint 机制（`_stopHintCharge` 等），只把提示的「嘴」换成角色说出来。提示的次数和代价规则不变，仍由服务端说了算。

### 3.3 交付形式（三种，都复用现有组件）

1. **消息（chat）**：把终章 `storyChat` 的气泡样式泛化成「角色消息条」，从顶部滑入：头像、名字、一句话，点开展开为对话记录。头像用 Cast avatar，左侧对齐（与现在全部右对齐的「我」区分开）。
2. **来电（call）**：全屏来电卡，显示头像、名字和「接听」按钮，接听后播 beat 音频并显示字幕。**不得模仿系统来电界面**，避免误导和审核问题，统一用主题外观。锁屏时（模式 C）只能播音频，不能弹卡，所以回前台时要补一张「未接来电」卡。
3. **地点留言（note）**：到点后在地图上掉一张「便签」pin，点开是角色留下的字条（可带图），收进手记。这借鉴 Pokémon GO 的 PokéStop 和 Ingress 的 portal 拾取感。

### 3.4 在 4 种外观里的样子（`theme-look.js` STYLES）

| 外观 | 消息条 | 来电 | 便签 |
|---|---|---|---|
| 星尘 STARDUST | 半透明玻璃、星点头像框、淡入淡出 | 光圈扩散 | 发光星点 pin |
| 纸本 PAPER | 牛皮纸条、手写体（`story-font.js handPara`）、印章作头像框 | 「电报」卡 | 夹在地图上的纸片 + 朱印 |
| 末世 SURVIVAL | 对讲机样式、带噪点（Zombies, Run! 的无线电感） | 对讲机呼叫 | 喷漆记号 |
| 城市 CYBER | 霓虹 IM 气泡、故障转场 | 全息来电 | AR 风格的定位标 |

实现上用同一个组件，配四套 class。用 `atmosphereClass` / `lookFx` 的现有 token 切换，不写四份逻辑。参考截图见 `docs/handoff/proto-parity-1208/pop/*-cast.jpg`。

### 3.5 竞品：照抄什么

| 产品 | 抄这一点 | 不抄 |
|---|---|---|
| **Zombies, Run!**（Six to Start） | 「音乐 / 环境音 → 插播一段角色无线电 → 回到音乐」的节奏：每段 30–90 s，间隔 3–5 分钟；固定几个电台角色贯穿全季 | 跑步速度机制 |
| **The Walk**（Six to Start） | 后台走路触发剧情，锁屏可玩；每段都以「继续走」收尾 | 计步器驱动（我们按地点驱动） |
| **VoiceMap** | GPS 片段 + 每段半径可调 + **整线离线下载** + 文字稿同步；创作者后台用地图点片段 | 按片段收费 |
| **Detour**（已停运，设计仍可参考） | 根据步速调整下一句的时机（「再走两步，往右看」），朝向敏感的措辞（我们已有 `bearing` + `DIR_PHRASE` 回落） | — |
| **Pokémon GO** | 到点拾取物（便签 pin）、靠近时的振动提示；「冒险同步」式的低频后台定位 | 抽卡和数值 |
| **Ingress** | 地点即剧情锚点，玩家留下痕迹（v3 可做「玩家留言」，须内容审核） | 阵营对抗 |
| **实景剧本杀 app**（如各类城市剧本游、实景解谜小程序） | 「群聊」式线索推送：角色在群里发线索，玩家可回看；NPC 打电话推进节点；到点解锁「证物」 | 强依赖真人 DM |

---

## 4. 分期计划

### MVP（1 周，零 DDL，不碰后台定位，复用现有代码）

| # | 工作 | 复用 | 估时 |
|---|---|---|---|
| 1 | walking-sync 加固：精度门槛、全局冷却 + 1 条队列、`nodeId` 作用域、`fired` 存进 storyResume | `walking-sync.js`、`storyResume` | 1.5 d |
| 2 | corridor 音频遵守旁白占用规则（念段落时排队）；导航态开 `keepAwake('walk')` | `story-narration.playClip`、`audioSession` | 0.5 d |
| 3 | 字幕胶囊接 Cast 颜色 / 名字（`castId` → speaker）；时长跟随音频 | `cast-config.js`、`corridor-cue` | 0.5 d |
| 4 | 编辑器「沿途语音」列表（选点 / 说话人 / 台词 / 上传或 TTS），写入 `journey_story_json.corridorBeats` | 现有校验器、`/cast/voice` | 2 d |
| 5 | 后端白名单加 `nodeId / phase / cooldownSec / minAccuracyM / castId`（只是可选字段） | 三处白名单 + 现有测试 | 0.5 d |
| 6 | 内容：先做 3 条线（含 carol），每站 2 条，TTS 预合成 | CosyVoice | 并行，由内容侧做 |
| 7 | 测试源码：walking-sync 单测（漂移、冷却、作用域、重进不重播）；白名单单测 | `walking-sync-and-ux.test.js` | 含在上面 |

验收标准：用 2 条不同主题配置跑**同一个** walking-sync 组件（符合 AGENTS「复用验收」）；真机在前台走一站，触发、冷却和字幕都正确；关掉音频开关后只出字幕。

### v2（3–4 周）

- companionLine 读 Cast 台词表；新增 APPROACH / 离线路 / 停留提示三类反应（1 周）。
- 角色消息条（泛化 storyChat）、来电卡、地点便签 pin，4 种外观 class（1.5 周）。
- `requires` 条件（信任 / 分支 / done），只读服务端状态（0.5 周）。
- **锁屏后台触发（模式 C）**：AGENTS 边界修改，加隐私指引，加开局引导，`foregroundOnly:false`，加真机双端测试，再提审。须业主书面批准（1 周 + 审核周期）。
- 整线离线预下载（VoiceMap 式），带包体和存储上限（0.5 周）。

### 风险

| 风险 | 级别 | 缓解 |
|---|---|---|
| 后台定位审核驳回或被投诉 | 高 | v1 不做；v2 默认关闭、用户主动打开、一局必停、录屏提审，并以 roam 的过审情况为先例 |
| 高楼街区 GPS 漂移导致误触发或不触发 | 中 | 精度门槛 + 2 读数停留 + 半径下限；字幕手记兜底，玩家可回听 |
| 和 carol 逐段旁白、结局混音（`playMix`）抢声道 | 中 | 统一由 `story-narration` 一个控制器管理；mix 期间 `playClip` 已返回 false（`story-narration.js:206`） |
| 电量 | 中 | 按需常亮、到站释放；v2 后台模式反而更省 |
| TTS 依赖配置（`CAST_TTS_NOT_CONFIGURED`） | 低 | 保存时预合成并落 OSS，运行时不依赖 |
| 文档缺口（cast 合同、SKILL-DRAFT 不在仓） | 低 | 补回仓库，或更正引用 |
| 内容产能（20 线 × 每线 16–30 条） | 中 | 先做 3 条线验证留存，再扩；编辑器支持批量 TTS |

### 顺手发现（不在本次修改范围）

- `index.js:6554-6555` 的「P0 途中彩蛋」注释是空壳，`npc_route_egg` 表没有读者，可以登记为清理项（表不删）。
- `app.json:387-391` 的 `permission` 只写了 `scope.userLocation` 的用途。做模式 C 时须确认后台定位是否也需要单独的用途描述（**待复核**官方配置页）。
- 小程序 AGENTS.md 写着「app.json 只声明精确位置 scope.userLocation」，与 `requiredBackgroundModes: location` 及 roam 的后台定位并存，表述可以更新得更精确。
