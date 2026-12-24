# play-slim 交付：`pages/play` 1862.0 → 1843.5 KB

起点 `dice/base-11` 的 `b4d9416c0`。没调上限、登记数、白名单，测试没放宽。没有在开发者工具和真机上看过。

口径是 `scripts/lib/package-graph.js` 的 est，单位 KB。离 1845 只剩 1.5，再往这个包里加东西很快又会过线。

## 搬了什么

| 新文件（`pages/playkit/utils/`） | 从哪来 | 是什么 | `pages/play` 减了 |
|---|---|---|---|
| `theme-backpack-acts.js` | `utils/theme-backpack.js` | 背包里点了才跑的 19 个动作：用掉、丢掉、任务和工具、选费用、奖励预览、领待领奖励 | 11.5 |
| `play-help-acts.js` | `utils/play-help-panel.js` | 提示面板里点了才跑的 7 个动作：点一层、充能、跳过、看结算明细 | 7.0 |

- 方法是整段剪过去的，没改内容。写法照现成的 `clickMixin`（`utils/play-lazy.js`），原处留同名的桩。
- 背包第一次有内容、提示阶梯读到的时候就先把这两份取好（`warm`）。所以平时点下去和原来一样是当场反应。
- 取不到时用原来那种退路：说「没连上，再点一次」，再点重新取。关闭面板的动作都留在原包，断网也关得掉。

故意没搬的：

- `_helpUse`：掷骰的答题页直接调它，要当场置忙来挡连点。
- `syncZeroHpSteps`：里面有 `wx.login`，搬了就得改登录登记表。
- `openZeroHpWeRunSettings`：`wx.openSetting` 要在点的当下叫。
- 真正发出去的两条背包命令：定时和进站也会用到。

## 删了什么

- `theme-backpack.wxss` 里一处 `.brief-drift`。凭据：全仓的 `.js`、`.wxml`、`.wxs`、`.wxss` 里只有这一处写到这个名字，也没有拼 `brief-` 的地方。省 13 字节。

样式扫过 `pages/play` 的页面样式和组件样式，方法和函数扫过全部 `.js`，没找到别的能放心删的：

- `.odd1` 看着没人用，但是和 `.odd2` 一套按段落拼出来的，没删。
- `_failClosedRouteState`、`_precedingHistoryParas`、`toggleStoryAudio`、`_openMedalScreen`、`_firstTryCount` 只有测试在用，没删。

## 每个分包

| 包 | 前 | 后 |
|---|---|---|
| 主包 | 1942.4 | 1942.4 |
| **`pages/play`** | 1862.0 | **1843.5** |
| `pages/playkit` | 1623.6 | 1643.4 |
| `pages/publish` | 1879.0 | 1879.0 |
| `pages/playrun` | 1924.0 | 1924.0 |
| `subpackageMember` | 1157.8 | 1157.8 |
| `pages/merchant` | 1071.0 | 1071.0 |
| `subpackagePass` | 1090.3 | 1090.3 |
| `pages/topic` | 969.8 | 969.8 |
| `pages/club` | 884.7 | 884.7 |
| `subpackageRoam` | 445.0 | 445.0 |
| `subpackageP3` | 302.8 | 302.8 |
| `pages/activity` | 258.4 | 258.4 |
| `subpackageJourney` | 240.0 | 240.0 |
| `pages/coop` | 221.1 | 221.1 |
| `subpackageA` | 203.2 | 203.2 |
| `pages/publishkit` | 212.3 | 212.3 |
| `pages/templatedetail` | 137.4 | 137.4 |
| `pages/square` | 109.0 | 109.0 |
| `subpackageB` | 121.2 | 121.2 |
| `subpackageTools` | 81.8 | 81.8 |
| `pages/shezhi` | 64.4 | 64.4 |
| `pages/gerenziliao` | 59.6 | 59.6 |
| `pages/searchmap` | 57.0 | 57.0 |
| `pages/team` | 62.2 | 62.2 |
| `pages/search2` | 57.1 | 57.1 |
| `pages/mylike` | 34.1 | 34.1 |
| `pages/privacy` | 29.3 | 29.3 |
| `pages/crop` | 22.4 | 22.4 |
| `pages/deregister` | 25.3 | 25.3 |
| `pages/addressinfo` | 9.6 | 9.6 |
| `pages/address` | 9.1 | 9.1 |
| `pages/agreement` | 2.7 | 2.7 |
| `pages/userinfo` | 3.3 | 3.3 |

除 `pages/play`、`pages/playkit` 外都没变，没有超 1950 的。`pages/play/index.wxml` 没动，仍是 1942 个换行。

## 测试

| 范围 | 条数 | 过 | 红 | 起点 |
|---|---|---|---|---|
| 任务点名的（`tests/unit` 里按名字挑的 31 个文件，加 `m7-aa`、`m7-i`、`old-look`、`base-look`、`story-page`），再加会碰到搬走两块的掷骰测试，共 100 个文件 | 792 | 778 | 14 | 红 15，这 14 条都在里面 |
| `tests/unit` 全量（2591 个文件） | 23455 | 23412 | 38 | 见下 |
| 动作台账四个文件，先生成台账再跑 | 85 | 85 | 0 | 一样 |

- `tests/playrun/m7-aa/same.test.js` 7 条全过。`tests/playrun/m7-bag/plain.test.js`（没开掷骰，四套外观各 39 步，每一步的数据、请求、提示逐字比）4 条全过。
- 全量那 38 条红里：
  - 5 条是这次带来的，都在 `play-zero-hp-recovery.test.js`：整页测试没接上搬走的动作，已修，单独重跑 22 条全过。修完没有再跑一遍全量。
  - 其余 33 条起点也红。其中大半是动作台账没生成（台账不入库），生成以后全过。
- 点名那批里剩下的 14 条红，起点上同样红：全部包合计 est（上限早就过了）、`m7-aa/listen` 4 条、`old-look`、`guard`、`m7-f`、`m7-g`、`m7-look` 等。起点另有一条「活动倒计时」这次没红，它时过时不过。
- `m7-f`「没开掷骰：和改之前一字不差」起点就红。直接比两边算出来的全部数据，哈希一样。
- 新加 2 条（`tests/unit/play-click-acts.test.js`）：还没取来时连点两下，请求只发一次；先取好以后第一次点就是同步的。
- 测试只跟着改了读哪个文件，或接上搬走的那一份，断言没改松。`story-page/kit.js` 给搬动的两个文件补了 `require.async`。
- `wxs-syntax-gate`、`wx-key-scan`、`wxml-handler-lint`：过。
- 模板编译检查（`scripts/skyline-compile-check.js`）没跑：要开发者工具自带的编译器，这台机器上没有。这次没动任何 `.wxml`。
- 没跑：`tests/playrun` 里其余的文件，真机。

## 这个分支原有的两笔

`dice/play-slim` 上原来有两笔昨天的提交，把飞越地图的组件挪去 playkit。起点已经用另一种写法搬过，所以合并时以起点为准，只接上历史，没有强推。

## 最大的 40 个文件（起点）

| est KB | 文件 | 谁在用（不算预热清单 `utils/warm.js`） |
|---|---|---|
| 426.4 | `index.js` | 页面本身 |
| 171.4 | `index.wxml` | 页面本身 |
| 158.0 | `index.wxss` | 页面本身 |
| 48.4 | `utils/theme-backpack.js` | index.js |
| 34.8 | `utils/playkit-view.js` | index.js、utils/cast-play.js、utils/client-capabilities.js、utils/journey-check-recovery.js 等 8 处 |
| 34.5 | `components/advanced-game/index.js` | index.json |
| 27.7 | `utils/dice-run.js` | index.js |
| 26.3 | `theme-backpack.wxml` | index.wxml |
| 24.4 | `utils/play-fly.js` | index.js |
| 22.7 | `utils/cast-play.js` | index.js |
| 22.3 | `look-tokens.wxss` | index.wxss |
| 20.0 | `utils/play-look.js` | index.js、utils/dice-run.js、utils/play-order.js |
| 19.8 | `utils/xmas-play.js` | index.js |
| 19.6 | `utils/play-hud-overlays.js` | index.js |
| 19.5 | `merchant/index.js` | 页面本身 |
| 18.0 | `utils/play-help-panel.js` | index.js |
| 18.0 | `utils/player-game-module.js` | index.js |
| 16.7 | `utils/proto-world.js` | index.js、utils/dice-run.js、utils/play-fly.js、utils/play-look.js |
| 16.3 | `play-tools.wxml` | index.wxml |
| 15.9 | `utils/flow-walk.js` | index.js、utils/dice-map.js、utils/dice-next.js、utils/dice-run.js 等 9 处 |
| 15.3 | `utils/play-quiz.js` | index.js |
| 15.0 | `utils/dice-plain.js` | index.js、utils/dice-run.js |
| 14.9 | `utils/play-stage-pops.js` | components/advanced-game/index.js、index.js、utils/game-shell.js |
| 14.2 | `circle/index.js` | 页面本身 |
| 13.3 | `play-stage.wxss` | index.wxss |
| 12.6 | `utils/story-continuous.js` | index.js、utils/dice-cover.js、utils/dice-run.js、utils/play-quiz.js |
| 12.5 | `utils/play-location-once.js` | index.js、utils/fe-story-gate.js、utils/play-quiz.js |
| 11.5 | `utils/story-sky.js` | index.js、utils/dice-run.js、utils/game-shell.js |
| 11.5 | `utils/theme-gameplay.js` | utils/theme-backpack.js、utils/theme-plans.js、utils/theme-player-ops.js、utils/theme-rewards.js |
| 11.4 | `utils/dice-pet.js` | utils/dice-run.js |
| 10.9 | `merchant/index.wxml` | 页面本身 |
| 10.6 | `utils/r5-player-runtime.js` | index.js |
| 10.6 | `index.json` | 页面本身 |
| 10.6 | `utils/play-route-state.js` | index.js |
| 10.3 | `utils/dice-next.js` | utils/dice-map.js、utils/dice-run.js、utils/dice-seat.js |
| 9.5 | `utils/theme-look.js` | index.js、utils/play-look.js |
| 9.2 | `utils/wxs/story-lines.wxs` | index.wxml |
| 9.2 | `flow.wxss` | index.wxss |
| 8.8 | `utils/chapter-flip-data.js` | index.js、utils/play-fly.js |
| 8.7 | `utils/fe-story-gate.js` | index.js |

下一次还想再减，最大的一块是 `advanced-game`（四件合计约 45 KB）。每个玩法开局都要它，还和请求排队共用状态，搬要改行为，这次没动。
