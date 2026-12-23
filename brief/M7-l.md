# M7-l 结局照网页改 · 分支 `dice/m7-l`（先并入 `origin/dice/m7-c-r2` 的最新提交）

> **14:20 总负责转业主：纪念卡、结尾地图、护照要重做，等网页定稿。** 这份任务书里碰到这三样的都不做：
> - 第 2 条（字飞到纪念卡标题）停，不改 `run-card`、`dress.js`、`flow.js` 里 `story-ending → run-card` 那几行。
> - L2-101（结算页三颗小骰子）停。
> - 截图到最后一屏为止，不截后面的卡、地图、护照。
>
> 只做两屏：写的那句话、最后一屏。
audit 看完并排图，总负责定了要改回来的：
1. **结局正文按四套主题各自的方式出字**，不再都是淡入。网页 `proto/run/src/ends.js`、`echo.js`、`scroll.js`，以及故事页现有的逐字显形（`utils/wxs/story-lines.wxs`、`tfx`）——现有的能用就用现有的。
2. **点「收下」，那行字飞到纪念卡的标题上。** 你负责起飞这一侧：`story-ending` 的 `done` 带 `fly: { text, x, y, w, size, weight }`（px）；`run-stage` 把它放进 `run-card` 的 `data.fly`（`engine/dress.js`、`flow.js` 最少几行）。落地那一侧由 M7-m 写在 `run-card` 里。
3. 末世和城市两套，最后一段的断行要和网页一样。找出为什么不同（字宽、字体、宽度），改对，写一条断行测试。
4. 结局最后一屏的截图要垫真背景：天空、雨、宠物、顶栏。用这个主题真正的背景图层，不垫空底。
保持不变：最后一屏几段放在一屏里，不用滑。
能写：`components/story-ending/`、`run-stage/engine/dress.js` 和 `flow.js` 里 `story-ending → run-card` 那几行、`tests/playrun/m7-l/`。
交：四套主题、赢和没掷过两种，出字过程给连续截图（每套 4 帧），飞字给 5 帧。

## 13:35 补充
- 结局放不下的那几句已改成讲结局时先读（`playrun/story/ending-text.js`），整段换掉的也先开结局章、图留着。你不用再做，出图时放一张长的遗憾版：先读的那几段，和最后一屏。
- 写过的话被白底盖住半个字、单个字断到下一行；星尘白的字有灰影。这两样归你，样例自己造长句，不用真实路线的字。


## 13:50 补充：逐行对照查出来的
- **L2-078** 字、字号、位置一样（差 3.5 像素）；网页 0.9 秒后写约 2.3 秒，小程序 0.12 秒后写 0.9 秒；手写字体页面没传，真机会成系统楷体。看 `chengyinhub-xcx/pages/playrun/components/story-ending/flow.js:13`；图 `shots/cL2-23.jpg`
- **L2-080** 网页写完停 2.4 秒、滑 2.6 秒；小程序停 0.65 秒、换屏 0.6 秒。看 `chengyinhub-xcx/pages/playrun/components/story-ending/flow.js:13`；图 `shots/cL2-23.jpg`
- **L2-081** 网页跟着手指走三分之一、400 像素内淡完；小程序是一次 0.34 秒的过渡，不跟手。看 `chengyinhub-xcx/pages/playrun/components/story-ending/index.wxss`；图 `shots/cL2-23.jpg`
- **L2-082** 网页写的时候顶栏、宠物全收起；小程序宠物不在，但顶栏、罗盘没有收。看 `chengyinhub-xcx/pages/play/utils/dice-run.js`
- **L2-083** 字号 21 和 27 一样；第一句到最后一句的空，网页约 104 像素、小程序 52。看 `chengyinhub-xcx/pages/playrun/components/story-ending/model.js`；图 `shots/cL2-23.jpg`
- **L2-085** 网页每行多 30 像素；小程序每行多 26，几段合在一屏后字号从 21 变 18.5。看 `chengyinhub-xcx/pages/playrun/components/story-ending/model.js`；图 `shots/cL2-24.jpg`
- **L2-088** 网页直接写好、停在那里不自己走；小程序写好 1.8 秒后自己换到最后一屏。看 `chengyinhub-xcx/pages/playrun/components/story-ending/flow.js:12`；图 `shots/cL2-25.jpg`
- **L2-101** 网页结算有三颗小骰子；小程序 trio 组件写了，结算页没放。看 `chengyinhub-xcx/pages/playrun/components/run-card/trio/`
手写字体用 `core/fonts.js` 登记的名字，页面把名字传进来。