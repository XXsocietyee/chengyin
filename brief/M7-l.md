# M7-l 结局照网页改 · 分支 `dice/m7-l`（先并入 `origin/dice/m7-c-r2` 的最新提交）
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
