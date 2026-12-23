# M7-p 故事页零碎几件 · 分支 `dice/m7-p`
1. 按下去要有反应：`story-die` 的 `.sd__hit`，`story-side` 的 `.sd__go`、`.sd__next`，用 `hover-class`，样子照网页 `:active`，样式写在各自文件里。
2. 震动名字：`story-side` 用的 `tap`、`next` 对 `core/haptic.js` 的表（base 的 PR #608 补齐了，先并入它或等它进 `feat/dice-run`）；支线做完发 `cheer`；走到了发 `arrive`。`playrun-feel-names` 那条测试要过。
3. 画布里写手写体：真机画布写不出，凡是在画布里写字的（`story-echo/ink.js`、结局、纪念卡背面若有），把 `fillText`、`strokeText`、`measureText` 换成 `q-kit/pen.js` 的 `pen.fill`、`pen.stroke`、`pen.width`，用法在 `q-kit/API.md` 最后一节。`run-card`、`story-ending` 两个目录有人在改，只列出要改的行，不改。
4. `story-die/draw.js:16` 的 `'#000000'` 行尾加 `ds-ok` 和理由。
5. 做完的站原来能点（`onDoneStopTap`），换成 `story-echo` 以后没有接点击：先看网页能不能点（`echo.js`），能就接回来，点按区域不小于 44px。
6. 「再走一条线」从纪念卡直接点（原来的通关面板没打开过）要能用：补测试，坏了就修（`replayThemeSession` 要先有 `themeRecordsState` 或 `themeBag`）。
7. 总控发的 `quiet { on }`、`mid-seen` 页面还没用：`quiet` 是写字、出字时别的东西安静，照网页做；骰子露出来 700 毫秒后才算看见，再发 `mid-seen`。
8. 总控要去普通页面演的那条退路没接：页面侧照 `pages/playrun/visit` 的说明和 `run-stage/HOOK.md` 接 `canvasHost.pick(this)`、`remote`、`visit.open`、`onBack → stage.resume(state, left)`、`visit.tell(...) || stage.tell(...)`，写在新文件 `pages/play/utils/dice-visit.js`。默认骰子就在故事页，这条只在拿不到画布时用。
能写：`components/story-die/`、`story-side/`、`story-echo/`、`pages/playrun/story/host.js`、`pages/play/utils/dice-visit.js`、`tests/playrun/m7-p/`；`utils/dice-run.js`、`index.wxml` 只加接线那几行。每条单独一个提交。
