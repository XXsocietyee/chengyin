# 故事和掷骰之间、故事页两头：怎么接（给 base）

都只在 `run.enabled` 时接；没开掷骰的主题一处都不挂，画面和请求不变。两个 js 和一个 wxs 放在 `pages/play/utils/`，因为按需取的分包给不了故事页 wxs。

## 1. 倒下去、立起来（L2-001、002）
- `index.wxml`：`<wxs module="pf" src="./utils/page-fall.wxs" />`；滚动区 `.chfull__scroll` 加 `change:fall="{{pf.fall}}" fall="{{pageFall}}" data-look="{{掷骰外观}}" data-h data-hz data-f data-rm="{{reducedMotion ? 1 : ''}}"`，并给它 `transform-origin:50% 100%`。`hz`、`f` 用 `page-fall.js` 的 `lens(H)`。
- 世界底图、顶栏、背包按钮不倒，只倒正文。
- 进：收到 `open-roll` 设 `pageFall:'down#'+n`，同时挂 `run-duel`；`onPageFall({dir:'down'})` 以后才让抓骰子。
- 出：`run-duel` 的 `done` 以后设 `'up#'+n`。路上那一掷立起来的是原来那一页；开局、结尾先换好新的一页再立，标题先到，`TITLE`（280 毫秒）以后正文才写。
- 离开页面、换章：设空字符串，立刻还原。
- 末世倒到 58% 时地面起两圈水纹、震动 8：等 dice 组给方法名。
- Skyline：`applyAnimatedStyle('.chfull__scroll', fallUpdater(g, look))`，`g.p` 用 `wx.worklet.timing` 从 0 到 1，时长 `DOWN`／`UP`，线性。

## 2. 正文两头（L2-011）
`page-edges.js`：换章、控件出现或消失、转屏以后量一次，滚动中不量。`style="{{mask(edges(...))}}"` 写在 `.chfull__scroll` 上盖过写死的那两道边；正文末尾留白用 `pad()`。页面正在倒的时候不量。

## 3. 听读（L2-012、013）
- 收成小圆已经有（`walkPill.min`）。差的是停 0.9 秒再展开：`_flowScroll` 里改用 `pillRest((min) => setData({'walkPill.min': min}))`，卸载时 `free()`。
- 宠物的话压到它：`yields(气泡的框, 听读的框)` 为真时先不显示。

## 4. 顶栏淡影（L2-008）、「接着上次」（L2-032）
还没做，见 PR。
