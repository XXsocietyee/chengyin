# proto-parity-1208 · lane harness — 一条命令拍齐原型每个状态

DevTools 里把 5 个官方主题 × 9 个原型状态拍成与 `shots/proto/<theme>-<state>.jpg` **同名**的截图，再批量出像素差表 + 热力图。另有两种模式：44 个玩法 × 开始/答对/答错，以及合成玩家主题 × 4 外观 × 5 配色。

只用开发脚本，不改应用代码，所以也**不需要**只在预览模式下生效的测试钩子。

| 文件 | 作用 |
|---|---|
| `chengyinhub-xcx/scripts/_shot_states.js` | DevTools 驱动 + 纯函数（状态清单、命名、kit 构造、外观矩阵、回环判断） |
| `chengyinhub-xcx/scripts/_pixdiff_batch.py` | 原型图与小程序截图按名字配对，逐对跑 `_pixdiff.py`，写 `README.md` 表、`summary.json` 和 `<name>.heat.png` |
| `chengyinhub-xcx/tests/unit/shot-states-harness.test.js` | 纯函数单测（7 条） |
| 根 `.gitignore` | 放行上面两个 `scripts/_*`，写法与 `_shot_parity.js` 相同 |

## 用法（Mac，在 `chengyinhub-xcx/` 下执行）

```bash
npm i --no-save miniprogram-automator                # 或设 NODE_PATH 指向已装的那份
# 可选：章节图和封面（同 _shot_parity.js）、开场飞行底图（同 _mp2.js 的 MAP_BASE / CITY_BASE）
#   cp <proto>/web/assets/{covers,chapters}/*.jpg scripts/_fixtures/parity/ && (cd scripts/_fixtures/parity && python3 -m http.server 8765 --bind 127.0.0.1)
#   相册 / 找东西 / 猜图的演示图就用这批原名（99146 那条路线：9914611–9914613.jpg + 封面 9914601.jpg），不需要另外改名
# DevTools：设置 → 安全 → 打开服务端口；详情 → 本地设置 → 勾选「不校验合法域名」

# 1) 5 主题 × 9 状态 → $OUT/<theme>-<state>.png
WX_AUTO_PORT=9451 OUT=/tmp/mp node scripts/_shot_states.js
THEMES=yimao,chidao STATES=intro,gate,read node scripts/_shot_states.js   # 只拍子集

# 2) 批量像素差（目标 ≤5%）→ /tmp/mp/diff/README.md + 热力图；有超标或缺图时退出码为 1
python3 scripts/_pixdiff_batch.py --proto ../docs/handoff/proto-parity-1208/shots/proto --mp /tmp/mp --out /tmp/mp/diff

# 3) 玩法模式：44 玩法 × start/correct/wrong，用一种外观 → $OUT/games/<style>-<palette>-<key>-<phase>.png
MODE=games LOOK=PAPER/YELLOW node scripts/_shot_states.js
MODE=games GAMES=qaPick,sort PHASES=start,wrong node scripts/_shot_states.js

# 4) 外观模式：合成玩家主题 × 4 外观 × 5 配色（默认状态 intro,gate,read）→ $OUT/looks/<style>-<palette>-<state>.png
MODE=looks STATES=read,tools node scripts/_shot_states.js

# 5) 流程模式：读 → 解锁 → 玩 → 判定 → 继续 → 往回滚，一个主题只开一次预览、一步一帧 → $OUT/flow/<theme>-<nn>-<step>.png
#    每帧在 manifest-flow.json 里记着正文的 scrollTop、段落种类、正文是否被藏起来（hidden）；对照 flow/proto-*.jpg 和 FLOW.md
MODE=flow THEMES=yimao node scripts/_shot_states.js

# 6) 圣诞颂歌收尾（xmas-end，业主 12-10 定稿）：收尾页 + 圣诞抽奖照片卡 → $OUT/xm-finale.png、$OUT/xm-pop.png
#    对照 origin/proto/brief-1208:docs/handoff/proto-parity-1208/xmas-end/xm-finale.png / xm-pop.png。
#    素材上 OSS 之前：把 assets/xfer-20261207/xmas-end/ 用 http.server 起在本机，XMAS_END_BASE 指过去（写进 getApp().globalData.xmasEndBase）。
#    默认 XMAS_PHOTOS=9,16,30（3 / 4 / 5 列与「超过 25 取最近 25」；9 张时文件名不带张数）→ xm-finale、xm-pop、xm-*-16、xm-*-30。
#    照片默认取 OSS 上的 30 张圣诞树照片（PHOTO_BASE 可换成本机）。组件经游玩页 selectComponent('#xmasFinale') 驱动（glass-easel 下按标签名选不到），
#    挂不上时 manifest-xmas.json 里记诊断（showFinish / xmasFinale.show / route / isPreview）。
MODE=xmas node scripts/_shot_states.js
MODE=xmas XMAS_END_BASE=http://127.0.0.1:8765/oss/xmas-end/ STATES=xm-pop XMAS_PHOTOS=25 node scripts/_shot_states.js

node scripts/_shot_states.js --plan     # 不连 DevTools，只列出要写的文件名（检查参数用）
```

环境变量：

| 变量 | 说明 |
|---|---|
| `WX_AUTO_PORT` | 默认 9451 |
| `OUT` | 默认 `<repo>/.lane-logs/mp-states` |
| `THEMES` | 键（`yimao chidao qifeng yeye jiuwu`）或中文名 |
| `STATES` | 下面 9 个状态名的子集 |
| `MODE` | `states`、`games`、`looks`、`frames` 或 `flow` |
| `LOOK` | `STYLE/PALETTE` |
| `GAMES` | 原型 `KIT_GROUPS` 键 |
| `PHASES` | `start`、`correct`、`wrong` 的子集 |
| `SETTLE_MS` | 每张截图前额外等待的毫秒数 |
| `MAP_BASE`、`CITY_BASE`、`PARITY_IMG_BASE` | 本地图源 |
| `WX_CLI` | DevTools 命令行路径 |

参数写错时会直接报错（例如 `unknown state reading`），不会静默跳过。每次运行都会在 `$OUT/manifest-<mode>.json` 里记下每张图。某个状态没到达时，原因会写进 `notes`（例如 `route fly never appeared`），不会把没拍到的状态当成拍到了。

## 不会请求生产环境

1. 连上 DevTools 后先读 `getApp().globalData.siteBaseUrl`。如果不是 127.0.0.1、localhost 或 `[::1]`，就用 `mockWxMethod` 拦下 `wx.request`、`uploadFile`、`downloadFile`、`connectSocket`：回环地址照常放行，其他地址一律走 `fail`。
2. 每个状态都先 `reLaunch('/pages/play/index?preview=1')`。页面上的 `isPreview` 不是 `true` 就中止；截图前再断言一次 `route === 'pages/play/index' && isPreview === true`。

## 状态 → 游玩页真实方法

每个状态都从全新预览开始：`reLaunch` → `applyPreviewData(_shot_parity.convert(theme))`。

| 状态 | 原型（shots/README.md） | 小程序步骤（`STATE_STEPS`） |
|---|---|---|
| intro | 出发前 | 只喂 fixture，等 2 秒 |
| fly-mid | `showRoute()` 后 3 秒 | `startStoryIntro()`（→ `_flyStart`）→ 等 `routeFly.show` → 再等 3 秒 |
| fly-end | 后 10 秒 | 同上，等 10 秒（应停在路线卡） |
| gate | `chapterGate(0)` | 起飞 → 路线卡「进入第一章」`onRouteFlyGo()` → `openChapterFull` → 等 `chapterGate.show` → 再等 3 秒 |
| read | `openChapter()` | gate 之后 `continueChapterGate()`，等 1.8 秒 |
| tools | `openTools()` | read 之后 `toggleSessionTools()`（`tools-sheet`） |
| map | `mapPopup()` | read 之后 `onNavTap()`（罗盘 → 雷达）→ 等 `radarImg` 烘好 → 再 `onNavTap()` → `openMapPopup()`（`cy-map-popup`） |
| bag | `openBag()` | read 之后 `openThemeBackpack()`（`proto-bag`，`theme-backpack.wxml`） |
| finale | `finale()` 后 4 秒 | read 之后调 `_openFinale(false)`：临时把 `isPreview` 置为 false，`allDone` 和 `showFinish` 置为 true，调完立即恢复 `isPreview`（与 `_shot_parity.js` 相同），等 4 秒 |

`_openFinale` 核对结果：当前 master（9efec70d）的 `pages/play/index.js` 里只有一处定义，在 **10693 行**（`_openFinale(isShopDay) { if (this._xmasFinale(isShopDay)) return true; …`）。9752 行只是调用点（`if (!this._openFinale(isShopDay)) this._openMedalScreen();`），不是第二份定义。brief 里说的「两份定义、后者生效」在这个 master 上不成立。如果别的 lane 的分支又加了一份同名方法，对象字面量里后写的那份会覆盖前面的，届时以 10693 行这份为准。

## 玩法模式

- 键是原型 `KIT_GROUPS` 的 44 个（`games.js` 的初始组，加上 `moregames.js` 和 `dice3d.js` 里追加的），顺序与分组都和原型一致。
- kit **全部由生产代码构造**：
  - 37 个走编辑器试玩的 `advanced-game-preview.js` `_builders`。其中 accusation 走 `buildPreviewKit` 的 qa+accusation 分支。
  - 7 个编辑器没有构造器的（compare、musiccorner、diyname、slowtask、silentorder、objectCard、album）走玩家页 `pickPlayKit(view)`，输入是合成的服务端会话视图。
- 题面文案取自原型 `DEMO`。单测断言 kit 里没有 `correct`、`answer`、`answerId`、`answerOrder`、`pairs` 这类答案字段。
- 显示方式：先走到阅读页，让外观和章节配色先生效，再 `setData({ playKit: { show: true, kit } })`，交给整屏玩法外壳 `#playKit`（`index.wxml` 里的 `cy-playkit`）。
- correct / wrong：把服务端判完后回包会写回的字段补进 kit（`passed`、`lastCorrect`、`attempts`、`failureSeq`、`lastOptionId`、`receipt`、`result` …）。组件内部的点击状态不伪造。
- 没有对错之分的 17 个玩法（coin、dice、musiccorner、silentorder、slowtask、steps、countdown、random、album、note、profile、dailySign、diyname、scan、bingo、predict、branch）只拍 start 和「完成」，wrong 在 manifest 里记为 n/a。

## 外观模式

外观来自 `theme-look.js` 的 `STYLES × PALETTES`，即 4 × 5 = 20 种。XMAS 只属于圣诞寻树主题，不进矩阵。

合成主题用 `topicId: harness-synthetic`，不借官方主题的 id 和名字。外观**只经** `d.look` 进入 `applyPreviewData → _applyLook`，与玩家上传的 `look_json` 走同一条路径。manifest 里记下每张图实际生效的 `lookClass`。

## 基线：用 lead 已有的 mp-master 截图跑一次 `_pixdiff_batch.py`

输入是 `shots/proto` 对 `shots/mp-master`（master+#112，用旧的 `_shot_parity.js` 拍的）。旧 harness 只能拍到 intro 和 read 两个同名状态，所以只比了 10 对：

| 状态 | diff % | | 状态 | diff % |
|---|---:|---|---|---:|
| yimao-intro | 4.45 过 | | yimao-read | 26.27 |
| chidao-intro | 7.65 | | chidao-read | 96.90 |
| qifeng-intro | 7.52 | | qifeng-read | 98.35 |
| jiuwu-intro | 45.85 | | jiuwu-read | 46.30 |

另外 35 个状态（fly-mid、fly-end、gate、tools、map、bag、finale）在旧截图里没有同名图，表里列为「缺小程序截图」。这一类正是新 harness 要补上的。yimao-intro 的 4.45% 与 lead 记的 3.7% 接近，差别在于这里整张比、没有扣掉状态栏（可以加 `--ignore-top`）。

## 云端验证了什么，还有什么没验证

- **已验证**：纯函数单测 7/7。`--plan` 三种模式分别得到 45、115、60 个文件名。驱动用一个仿 automator 的假对象跑通了 states（9 张）、games（qaPick、coin、d20 共 8 张）和 looks（20 张）三种模式，生产护栏的 mock 分支也走到了。`_pixdiff_batch.py` 用 lead 的真实截图跑通（见上表）。
- **没验证**：没有在真实 DevTools 里跑过。云端跑不了 DevTools，等待时长和异步条件都按源码推算，需要 lead 第一次实跑后修正。

## 还没解决的问题

| 项 | 原因 / 建议 |
|---|---|
| 真机 DevTools 首跑 | 云端跑不了；第一次跑完看 `manifest-states.json` 的 `notes` |
| fly-mid / fly-end / map 依赖飞行底图 | `_flyLayout` 要靠 `MAP_BASE` / `CITY_BASE` 的本地图源（同 `_mp2.js`）。没有图源时 `notes` 会写 `route fly never appeared` 或 `mapPopup not shown`，gate 状态会退回成直接进章 |
| finale 帧可能是空白 | lead 用旧脚本拍的 finale0-2 是空白；这里沿用同一个 `_openFinale` 入口，只是等到 4 秒。如果还是空白，需要从 `finishView` 的真实入口（`_isFinishViewCurrent`）进入，可能要加一个只在预览模式生效的测试钩子（目前**没有**加） |
| bag 在预览里可能是空背包 | `themeBag` 来自服务端；preview fixture 不带 inventory，所以拍到的是空的 proto-bag。原型 `openBag` 用的是 6 格加照片和线索 |
| ~~玩法模式只走整屏外壳~~(2026-12-08 kitsA 改) | 现在按原型 `modeOf` 分档:`presentOf(kit)` 读玩家页 `story-kit-card.js` 的名单,内嵌档用 `gamePatch` 把 kit 放进正文流(`playKit.show=false` + `chapterParas:[{kind:'kit'}]` + `readSkip`);`GAME_MODE=full` 回到旧拍法。**这条改动没在开发者工具里跑过** |
| 玩法和外观没有原型参考图 | `_pixdiff_batch` 支持 `games/` 和 `looks/` 子目录配对；要做原型参考，需要在 mp.html 里用 `tryGame(k)` 逐个拍，这次没拍 |
| 截图尺寸 | `_pixdiff.py` 会把 DevTools 截图缩放到 390×844 再比；模拟器请选 390×844 的机型，比如 iPhone 12/13/14，否则比例会失真 |

## 检查结果（推送前，分支 proto/harness-1208）

- `node --test tests/unit/shot-states-harness.test.js`：7/7 通过
- `npm run test:unit`：19868 条，19867 通过，0 失败，1 跳过（A3 包体积测试这次也没有红）
- `npm run lint`：通过；`bash chengyinhub-xcx/scripts/ds-hardcode-gate.sh --ci`：退出码 0；`bash ci/xcx-check.sh`：小程序静态门通过
- 包体积变化：0。只改了 `scripts/_*`、`tests/`、`docs/` 和根 `.gitignore`，都在 packOptions 之外，没有新增图片

## r7（2026-12-09）：原型全部状态函数

- 原型 `mp.html` 暴露 41 个 UI 状态函数，现在每个都有了同名状态。对照表在 [STATES-MAP.md](STATES-MAP.md)：
  - 27 个在小程序里有对应，其中 8 个只是部分对应。
  - 14 个列为 MISSING。
- `STATES=proto` 拍这 27 个，`STATES=all` 拍 9 + 27 个。默认仍然只拍 9 个，旧的状态名和步骤都没有改。
- 新增 `scripts/_proto_states.js`，在云端或本机用 playwright 出原型参考图，文件名与小程序截图逐字相同。PNG 不进仓。
- 新增的通用步骤：
  - `['call', 方法名]`：调游玩页的真实方法。
  - `['await', 数据路径, 超时]`：等页面数据可见。
- 预览模式下读不到数据的面板，用真实的视图构造器喂 fixture：
  - 人物表：`normalizeCast`
  - 我的角色：`charView`
  - 各站奖励：用 `journeyRewards` 的行
  - 游玩记录：空历史
- 不改应用代码。修了一个开发脚本：`_shot_parity.js` 原来只给 `hint`，现在补上 `hint1`/`hint2`（页面 normNode 读的是这两个键），否则「看提示」永远不会出现。

## motion-pop（2026-12-09）：慢放与逐帧

用来逐帧对比弹层、底部卡和按压的动效。

```bash
cd chengyinhub-xcx
# 原型：40 帧，每 150ms 一帧，慢 10 倍
MOTION_SCALE=10 MODE=frames STATES=cast,charCard,toast FRAMES=40 FRAME_MS=150 node scripts/_proto_states.js
# 小程序（DevTools）：同名输出 OUT/frames/<theme>-<state>/f000.png …
MOTION_SCALE=10 MODE=frames STATES=tools,bag,map,cast,charCard FRAMES=40 FRAME_MS=150 node scripts/_shot_states.js
```

- `MOTION_SCALE`（0.1–50，默认 1）：
  - 小程序：写 `getApp().globalData.motionScale`。接了 `utils/motion-scale.js` 的时长都乘以它（JS 用 `ms(d)`；WXS 弹簧读宿主的 `data-ms`；WXSS 用 `calc(时长 * var(--ms, 1))`）。线上恒为 1。也可以在 DevTools 控制台里直接改这个值。
  - 原型：页面里装一只虚拟时钟。`performance.now`、`Date.now` 和 rAF 时间戳都除以倍数，`setTimeout`、`setInterval` 的延时乘以倍数，所以 `spring.js` 的弹簧、sheet 覆写和 `pop()` 都变慢。Web Animations 以及 CSS animation、transition 的 `playbackRate` 设为 1/倍数，相当于时长乘以倍数。
- `MODE=frames`：两边都先照原速走到状态的「触发步」之前，再设慢放，然后触发，每 `FRAME_MS` 拍一帧，共 `FRAMES` 帧，不等动画落定。
  - 小程序的触发步是去掉末尾 `wait` 后最后一个做事的步骤（`await` 不算）。
  - 原型的触发步是状态函数本身。
  - DevTools 截一张图大约要 150–400ms，所以每帧的实际时刻记在 `manifest-frames.json` 的 `atMs` 里。
- 拍完后，小程序的 `motionScale` 会还原为 1。
