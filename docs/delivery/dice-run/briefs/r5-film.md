# r5-film 放图的骰子也要有输赢的光

分支 `dice/r5-film`，从 `origin/dice/dice-integ` 拉，草稿 PR 目标 `dice/dice-integ`。先把 `origin/dice/m1-g`（#648）合进来。
只写：新建 `components/run-win/engine/flat/` 下的文件和它的测试、`components/run-duel/parts.js`、`tools/run-die-film/duel-index.patch` 涉及的三处（`run-duel/index.js`、`index.wxml`、`parts.js`）、`docs/delivery/dice-run/status/r5-film.md` 和 `shots/r5-film/`。`run-win` 里现有的文件有人在改，只读；`run-die-film` 要改就把补丁写进状态文件。

## 事实
手机跑不动立体骰子时，换成预先画好的图。`run-win` 只会画 WebGL，换过去以后输赢的光全没了：地上那片光、一格一格亮的路、碎片、幸运面的金色地裂。掷出 20 和落在幸运面差得最明显。

## 要做
1. 打上 `duel-index.patch`。`run-duel/index.js` 刚加了 `park`（提前挂好停着），补丁对不上就手工接，两样都要在。放图时 `park` 也要能用：图先下好，点开马上演。
2. 用二维画布画输赢的光：layer 写 `draw2d(ctx, view)`，和放图的骰子画在同一块画布上，不加新画布。
3. 接口和 `playWin`、`prepareWin` 一样：`promise`、`skip`、`tap`、`leave`、`free`、`marks`、`onHand`，时刻一毫秒不差。时间、位置、颜色、亮到第几格都从 `run-win` 现有的计划里取，不另写一套数。
4. 要有的：地上那片光、从你那颗到它那颗一格一格亮的路、越过门槛那一下、险胜、差一点、掷出 20、掷出 1、幸运的金色地裂、输了以后暗下去。碎片可以少一半。
5. 渐变先画成小图再贴，每帧不新建渐变、不用 `filter` 和 `shadowBlur`。老手机也要跑得动：每帧画图和填色加起来不超过 60 次，写进测试。
6. 减弱动态：不闪不抖，直接给结果那一帧。
7. 代码只放在 `pages/playrun` 这个分包，图和清单从 OSS 取，包里不许加图。写明加了多少 KB，超过 12 KB 要说为什么。

## 交什么
四套主题，每套赢、险胜、输、掷出 20、幸运五种，左网页、中立体、右放图，同一毫秒。逐条写还差什么。连着开关 30 次不涨内存；中途换画布、切后台、快进、半路离开各一条测试。
做完前照网页看一遍：一个没见过的人，分得清赢和输、是不是幸运吗？分不清就没做完。
