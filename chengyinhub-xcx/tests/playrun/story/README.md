# 故事组验收

```sh
node chengyinhub-xcx/tests/playrun/story/check.js            # 查当前仓库，出图
node chengyinhub-xcx/tests/playrun/story/check.js --dir <仓库根> --only 5,7 --no-shots --all
node chengyinhub-xcx/tests/playrun/story/check.js --fixture  # 拿好夹具当仓库跑
node chengyinhub-xcx/tests/playrun/story/check.js --selftest # 正反夹具全跑
```
要先 `git fetch origin feat/dice-run proto/dice-run`；要有 Playwright 和它的 Chromium。

退出码：0 全过；1 有「没过」；2 没有「没过」，但有「未交付」或「未验」。结果在 `out/report.json`，图在 `out/shots/`，都不进仓库。

组件散在各自分支、还没合到一起时：在临时 worktree 里把各分支的组件目录 `git checkout <分支> -- <目录>` 拼起来，再 `--dir` 指过去。不用合并。

## 怎么验的
`lib/mini.js` 是一个小型的小程序运行时：在无头浏览器里真渲染 WXML / WXSS，画布是真画布，时钟是假的。检查只看外面看得到的（画面、事件、写了几次样式），不管组件里面怎么写。数据按任务书和 `contract/dice-run` 的形状由 `lib/data.js` 给，不靠组件的 `demo.js`。

**验不到的**：Skyline 与 WebView 的差别、真机字体、震动、帧数、开发者工具里的旧主题截图。这些写「未验」。

## 滚动位置怎么交给组件
依次试：`demo.js` 导出的 `drive(组件, a)`；`HOOK.md` 里约定的 `link({host, scroll})`、`moved()`；`onScroll` / `onPageScroll` / `scroll` / `setScroll` 方法；`scrollTop` 属性。组件自己用观察器或 wxs 看位置的，不用交也能验。都没有、滑过去又没反应，写「未验」。
`a = { y 组件顶边在屏上的位置, height, viewH 屏高, scrollTop, scrollHeight, clientHeight, atBottom }`。

`run-card` 导出 `place(dice)` 且返回 `[{x, y, size}]`，才多跑一项随机 1000 组；没有就只跑画面上的 40 局。

## 夹具
`fixtures/good/` 是最小假组件，带 `.txt` 后缀，免得仓库门禁当成真组件；用时展开到系统临时目录。`fixtures/bad.js` 每次只弄坏一处，并写明哪一小项该判「没过」。加检查时两边一起加。
