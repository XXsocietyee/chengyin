# 16 号：小程序两颗骰子之间改成一整条光
从 `dice/dg-duel` 切 `dice/dg-light`。总负责的话：两颗之间那一圈小圆粒去掉，业主不要点，用一条光。
网页已经做好，照它一模一样：`dice/web-one` 的 `proto/run/src/win.js`，看 `STEP_VS`、`STEP_FS` 和 `function steps`。图在这份任务书旁边的 `light-lose.jpg`、`light-win.jpg`。
- 一整条，不分格。走到哪里亮到哪里；没走到的是一根细线；输了，差的那一截变红。屏幕上宽度固定，不跟远近变粗细，两头收尖。
- 小程序在 `pages/playrun/components/run-win/engine/`（`shaders.js`、`win.js`、`flat/play.js`、`timeline.js`）。时间、声音、震动、谁先谁后一处不改，只换画的东西。平面那条路（没有 WebGL）也要换成同一条光。
- 顶点数不能比原来多一倍以上；每帧不新建对象。
- 顺便搜一遍掷骰、赢、输、引导这几屏，还有没有别的发光小圆点、星星点点往上冲的东西，有就去掉（场景里原来的星空、雨不动）。
- 测试跟着改成量「一条连着的光」：中间不断开、赢时走满、输时红的那段等于差的点数。
做完：`run-win`、`run-duel`、`m7-aa/same.test.js` 相关测试跑一遍写结果；四套的赢、输各一张，和网页并排。PR 目标 `dice/dg-duel`，标题「[dg-light] 两颗之间一整条光」。
