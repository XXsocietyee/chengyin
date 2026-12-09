# proto-parity-1208 · harness r7：原型全部状态 → 小程序状态

原型 `mp.html` 暴露 41 个 UI 状态函数。每个函数都对应两张同名截图：

- **原型参考图**：`scripts/_proto_states.js` 生成，存为 `proto/<theme>-<fn>.png`。
- **小程序截图**：`scripts/_shot_states.js` 生成，存为 `<theme>-<fn>.png`，需要加 `STATES=proto` 或 `STATES=all`。

`_pixdiff_batch.py` 按名字把两张图配成对。

结果：

- **完全对应：** 19 个状态。
- **部分对应：** 8 个状态。小程序有近似的界面，但构图或内容不同。表中写明差在哪里。
- **MISSING：** 14 个状态。小程序里没有这个界面，harness 不拍，也不造 UI。用 `STATES=proto` 跑时，manifest 会记一条 `missing: true`，并写明原型在这一步画的是什么。

原型的行号以 `origin/design/prototype-web` 上的 `prototype/web/src/world/` 为准。小程序的行号以本分支 `chengyinhub-xcx/pages/play/` 为准。

## 怎么跑

```bash
# 原型参考图。在云端或本机运行，需要 playwright。只开回环地址，非回环请求一律拦下。
git fetch origin design/prototype-web
cd chengyinhub-xcx
node scripts/_proto_states.js                                  # 5 主题 × 41 状态 → .lane-logs/proto-states/<theme>-<fn>.png
MODE=games node scripts/_proto_states.js                       # 44 玩法 × 答对/答错 × 4 外观 → games/<look>-default-<key>-<phase>.png
PROTO_DIR=/path/to/prototype/web STATES=cast,toast THEMES=yimao node scripts/_proto_states.js

# 小程序截图。在 Mac 上用 DevTools 跑，见 HARNESS.md。
STATES=proto OUT=/tmp/mp node scripts/_shot_states.js          # 27 个有对应的状态 × 5 主题
MODE=games LOOK=PAPER/DEFAULT node scripts/_shot_states.js     # 与原型 games/paper-default-* 同名

python3 scripts/_pixdiff_batch.py --proto ../.lane-logs/proto-states --mp /tmp/mp --out /tmp/mp/diff
```

小程序侧的每个状态都从全新预览开始：`reLaunch(/pages/play/index?preview=1)`，然后调 `applyPreviewData`。状态可见以后，再等入场动画走完才拍。具体做法是：

1. 先 `['await', <数据路径>]`，等这个数据路径为真。
2. 再 `['wait', ≥900]`。

原型侧的做法是：

1. 每个状态都在新页面里执行 `OVR={style:null,pal:null}; startGame(GAMES[g]); openChapter()`，再调用状态函数。
2. 等页面上所有有限时长的 Web Animation 和 CSS transition 结束。
3. 再按状态补等一段时间。

`R` 表示 read 状态的那一串步骤：`startIntro → skipFly → awaitGate → continueGate → previewFix → settleRead`。

## 对照表

| 原型函数（文件:行） | 原型画的是什么 | 小程序状态 / 步骤 | 小程序实现（文件:行） | 对应程度 |
|---|---|---|---|---|
| `showHome` core.js:136（home.js:6 覆盖） | 三棱锥选主题 | — | 不在游玩页。游玩页的返回走 `goBackDetail` index.js:5129 → navigateBack | **MISSING** |
| `showBrief` core.js:159 | 出发前简报 | `showBrief` = `intro` | `startStoryIntro` index.js:4732；`_introBrief` utils/play-look.js:56；index.wxml:591 | 对应 |
| `greet` core.js:176 | 「出发前」角色弹窗，角色说开场白 | `call openBriefGreet` → `await briefGreet.show` | utils/play-fly.js:317；index.wxml:600 | 对应（需要 `look.story.guide`，5 个官方 fixture 都有） |
| `leaveConfirm` core.js:215 | 「暂停 / 回到主题列表？」 | `R` + `call openLeaveConfirm` → `await leavePop.show` | utils/play-look.js:312；index.wxml:2121 | 对应。预览模式下 `rd-back` 不显示，所以直接调方法 |
| `lightbox` core.js:326 | 点图放大，图从原位置弹簧式展开，下方显示图注 | `R` + `openHero` → `await heroBox.on` | `openHeroPic` utils/play-look.js:248；index.wxml:2114 | 对应 |
| `endCard` core.js:338 | 正文末尾的卡片：本章走完 · 下一章：… · 进入下一章 | `R` + `toNextChapter`（逐站 `advancePreview`）→ `await chapterGate.show` | `advancePreview` index.js:6819；`showChapterGate` index.js:5004；chapter-flip `endInfo` | **部分**：小程序在下一章的章门里显示「第 N 章完成」，章末没有按钮（业主 2026-11-24 裁决，index.wxml:363） |
| `leaveChapter` core.js:344（finale.js:23 正文溶解） | 正文溶解后进入第二章的路段镜头 | `R` + `toNextChapter` → `awaitLeg` | `_beginChapterLeg` utils/play-fly.js:176 → `_legStart` :225；route-fly 路线卡 | **部分**：没有正文溶解这一步。`_flyDone` 或减少动效时没有路段骑行，这时 manifest 的 notes 会写明，截到的是章门 |
| `showGallery` core.js:373 | 组件库，4 外观 × 5 配色 | — | 用 `MODE=looks` 拍外观矩阵 | **MISSING** |
| `celebrate` map.js:131 | 开场飞完后放彩纸 | — | route-fly 飞完没有彩纸。`_triggerCelebration` index.js:8433 只在完成任务、得勋章、通关时触发 | **MISSING**（原型的矢量开场 vmap.js 也不调用 celebrate，见下文） |
| `introCard` map.js:137 | 飞完后居中的路线卡：城市 · 统计 · 各章 · 进入第一章 | `introCard`，与 `fly-end` 同态 | `_flyStart` utils/play-fly.js:122；route-fly | 对应 |
| `themeOpening` map.js:97（vmap.js:244 覆盖） | 开场俯冲 + 路线逐站点亮 | `themeOpening`，与 `fly-mid` 同态（+3s） | `_flyStart` utils/play-fly.js:122；`flySeek` :265 | 对应 |
| `nextCard` stop.js:21 | 正文里的下一站卡：地图条 · 下一站 · 到了，开始 · 怎么走 | `R` + `scrollGame` | 正文里的玩法入口 `kind:'game'` index.js:258 → index.wxml:333 | **部分**：没有地图条，也没有「到了，开始 / 怎么走」两个按钮。圣诞线有完整的卡（components/xmas-finale/stop） |
| `openStop` stop.js:43 | 站点半屏：第 N 站 · 就在前方 / 导航 / 到达提醒 / 扫码到达 / 还在路上 / 我到了 | `R` + `openStopSheet` → `await sheet.show` | `openSheet` index.js:6713；index.wxml:1115 | 对应（文案差异由 read 和 pop 两个 lane 处理） |
| `arrive` stop.js:58（games.js:282 覆盖为 playStop） | 到站，直接开玩法 | `R` + `startFirstGame` | `startStoryGame` index.js:6620 → `startGame` index.js:7222。预览模式下 `arrive()` 会直接把站记成完成，所以 harness 走真实的开玩法入口 | 对应 |
| `challenge` stop.js:59（games.js:287 覆盖） | 同 arrive，在半屏里开玩法 | 同 `arrive` | 同上 | 对应 |
| `hintLink` stop.js:60（hints.js:28 qaPick 内的「要个提示」） | 题目下方的「要个提示」 | `R` + `startHintGame` → `await canHint` | gp2「看提示（1/2）」index.wxml:1372；`canHint` index.js:7317 | 对应。本 PR 修正了 `_shot_parity.js` 的键名：原来只给 `hint`，页面读的是 `hint1`/`hint2`（index.js:5443） |
| `hintPop` hints.js:7 | 提示弹窗，显示代价和下一条提示 | `hintLink` + `call useHint` | `useHint` index.js:7832 | **部分**：预览模式下提示就地显示，没有带代价的弹窗。正式游玩时走提示面板 `openHelpPanel` utils/play-help-panel.js:178，需要网络 |
| `doneView` stop.js:92 | 本站完成：✓ · 站名 · 过站文字 · 继续阅读 | `R` + `completeOne` + `openDoneSheet` → `await sheet.show` | `_completePreviewNode` index.js:6804；`openSheet`（已完成的站） | 对应（没有「继续阅读」按钮，业主裁决点任意处关闭） |
| `cast` stop.js:148 | 人物表 | `R` + `castFixture` + `call openCastBill` → `await cast.bill.show` | `_castSet` utils/cast-play.js:314；`openCastBill` :427；cast-play.wxml:19 | 对应。预览模式下 `_applyCast` 不执行，所以用主题向导喂一份 `normalizeCast` |
| `hintsList` stop.js:149 | 工具 → 提示列表 | — | `openHelpPanel` 在预览模式下不读数据，入口只在玩法打开时出现 | **MISSING**（预览模式） |
| `cluesList` stop.js:150 | 本局线索。新开局时为空：「完成站点后…」 | `R` + `call openClueDrawer` → `await clueDrawer.show` | index.js:4053；index.wxml:2061 | 对应。新开局为空，与原型同态 |
| `evidence` stop.js:151 | 证据卡。新开局时为空 | `R` + `call openEvidenceCards` → `await evidence.show` | utils/evidence-cards.js:11；play-help.wxml:65 | 对应（小程序的证据卡是文字卡 passText，原型是照片） |
| `rewards` stop.js:152 | 各站奖励列表 | `R` + `rewardsFixture` | `journeyRewards` play-topbar.wxml:25。`openJourneyRewards` utils/play-topbar.js:127 要读网络，所以用站点列表喂行 | 对应 |
| `record` stop.js:153 | 我的游玩记录（本局时长、站数、答题、拍照） | `R` + `recordFixture` | cy-theme-records index.wxml:2030。`openThemeHistory` utils/theme-records.js:27 在预览模式下不执行 | **部分**：小程序是历史局列表，预览模式下为空 |
| `settings` stop.js:154 | 设置：动态效果 / 大字号 / 角色语音 / 背景声 | `R` + `openTools` | 工具菜单底部的 tsh-shelf，index.wxml:525 | **部分**：没有单独的设置弹层，也没有「角色语音」 |
| `playersSheet` platform.js:75 | 同主题的玩家（app 版） | — | — | **MISSING** |
| `chatWith` platform.js:90 | 私信（app 版） | — | — | **MISSING** |
| `race` platform.js:99 | 比赛条（app 版） | — | — | **MISSING** |
| `notify` platform.js:4 | 顶部通知横幅「城印 · 已到达」（mp.html 里是微信样式） | — | 系统订阅消息，不是页内 UI | **MISSING** |
| `watchSay` platform.js:21 | Apple Watch（app 版，mp.html 上没有画面） | — | — | **MISSING** |
| `arTurn` platform.js:54 | AR 箭头取景（app 版） | — | — | **MISSING** |
| `rewardCard` stats.js:29 | 「获得 桂花糕 · 已装进背包」小卡 | `R` + `completeOne` + 1.4s | `issueThemeCollectible` utils/theme-backpack.js:301 → proto-bag `issueCollectible` | **部分**：城印飞进背包，不是物品卡 |
| `charCard` stats.js:34 | 角色卡：生命 / 体力 / 幸运 + 物品 | `R` + `charFixture` → `await charOv.show` | `openCharOverlay` utils/play-hud-overlays.js:183；play-overlays.wxml:3。用原型 `ST()` 的初值经 `charView` 喂进去 | 对应 |
| `eggCard` hints.js:38 | 彩蛋卡「得到一个念头」 | — | 只有正文里的 thought 段（index.wxml:323），预览 fixture 没有 thoughts | **MISSING** |
| `recapSheet` stamps.js:100 | 结算回顾，含得分 | `R` + `openFinale` + 1.2s | `_openFinale` index.js:10692 / `openFinish` index.js:9692 | 对应 |
| `islandNotify` island.js:9 / :234 | 灵动岛（app 版） | — | — | **MISSING** |
| `shareCard` platform.js:184 | 分享卡弹层：封面 · 保存图片 | `R` + `openFinale` + 4s | 纪念卡上的保存 / 分享 `saveFinale` index.js:10716 | **部分**：没有独立的分享弹层 |
| `widgetPreview` platform.js:190 | 主屏幕小组件（app 版） | — | — | **MISSING** |
| `openWalk` walk.js:69 | 边走边听整屏 | `R` + `call openWalk` → `await walk.show` | utils/flow-walk.js:254；index.wxml:2110 | 对应 |
| `statsStrip` stats.js:23（只在背包顶部，stats.js:70） | 生命 / 体力 / 幸运状态条 | — | 外观主题的阅读页和背包都没有这条。小程序背包里只有 hp（theme-backpack.wxml:7） | **MISSING** |
| `toast` core.js:70 | 轻提示 | `R` + `toast`（`diegetic`） | index.js:8254 → cy-toast index.wxml:2 | 对应 |
| 玩法 `gameApi` ok/bad games.js:71 | 每个玩法答对 / 答错后的反馈 | `MODE=games`（start / correct / wrong） | cy-playkit index.wxml:1803 / cy-play-verdict :1806 | 对应 |

## 原型侧要说明的几点（`_proto_states.js`）

- **需要参数的函数**：参数都取自原型自己的数据，包括 `S.next()`、有提示的 qaPick 站、`ITEMS.cake`、`NICKS[0]`、`arrivalLine()`。`arrivalLine` 写在 kits.js 里，而 kits.js 没有打进 mp.html，所以脚本里照抄了同一张表。
- **返回元素的函数**（`endCard`、`nextCard`）：先找正文里已有的那个元素，滚到视口中央。章末卡在原型里要等本章各站走完才会揭开（它有 `[hidden]` 祖先），所以拍之前先揭开这一层，并记进 notes。
- **`celebrate`**：五个官方主题的开场都走矢量地图（vmap.js），而矢量开场不调用 `celebrate`（它的到达效果是旗子加沿线扫光）。脚本把 `introCard` 推后 6 秒，拍的是路线卡出现之前那一帧，notes 写明有没有放彩纸。
- **app 版专属的函数**（playersSheet、chatWith、race、watchSay、arTurn、islandNotify、widgetPreview）：在 mp.html 上照样调用并截图，notes 标 `app-only`。其中 watchSay 和 islandNotify 在 mp.html 上没有画面。
- **玩法反馈**：选项上标了 `ok` 的玩法（qaPick、music…）真的点「选项 → 确认」，走原型自己的判定。其余玩法调用这个 kit 的 `gameApi(box).ok('答对了') / .bad('不对，再想想。')`。
  - 截图时机：答对等 1.5 秒，让闪色收拢走完；答错等 0.7 秒，赶在 2.2 秒开始淡出之前。
  - 没有对错之分的玩法（与 `_shot_states.js` 的 `NO_VERDICT` 是同一份名单）不拍 wrong。
- **非回环请求**：一律拦下。目前只有 cdnjs 上的 three.js r128 被拦。用到 3D 的骰子和宠物会退回 2D，manifest 的 `blocked` 字段会列出被拦的地址。
