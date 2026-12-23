# 故事组验收

```sh
node chengyinhub-xcx/tests/playrun/story/check.js            # 查当前仓库，出图
node chengyinhub-xcx/tests/playrun/story/check.js --dir <仓库根> --only 5,7 --no-shots --all
node chengyinhub-xcx/tests/playrun/story/check.js --fixture  # 拿好夹具当仓库跑
node chengyinhub-xcx/tests/playrun/story/check.js --selftest # 正反夹具全跑
```
要先 `git fetch origin feat/dice-run proto/dice-run`；要有 Playwright 和它的 Chromium。

退出码：0 全过；1 有「没过」；2 没有「没过」，但有「未交付」或「未验」。结果在 `out/report.json`，图在 `out/shots/`，都不进仓库。

## 怎么验的
`lib/mini.js` 是一个小型的小程序运行时：在无头浏览器里真渲染 WXML / WXSS，画布是真画布，时钟是假的。检查只看外面看得到的（画面、事件、写了几次样式），不管组件里面怎么写。数据按任务书的形状由 `lib/data.js` 给，不靠组件的 `demo.js`。

**验不到的**：Skyline 与 WebView 的差别、真机字体、震动、帧数、开发者工具里的旧主题截图。这些写「未验」。

## 组件要配合的两处
1. 图片揭开、滑到底要有滚动位置。`demo.js` 里除了 `states`，再导出一个 `drive(组件, a)`，把位置交给组件：
   `a = { y 组件顶边在屏上的位置, height, viewH 屏高, scrollTop, scrollHeight, clientHeight, atBottom }`。
   没有 `drive` 时会试 `onScroll` / `onPageScroll` / `scroll` / `setScroll` 方法和 `scrollTop` 属性；都没有就写「未验」。
2. `run-card` 导出 `place(dice)`，返回 `[{x, y, size}]`，才能跑随机 1000 组。

## 夹具
`fixtures/good/` 是最小假组件，带 `.txt` 后缀，免得仓库门禁当成真组件；用时展开到系统临时目录。`fixtures/bad.js` 每次只弄坏一处，并写明哪一小项该判「没过」。加检查时两边一起加。
