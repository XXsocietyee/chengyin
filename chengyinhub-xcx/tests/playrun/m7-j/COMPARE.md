# 网页对照表 · M7-j 手写带进结局、圆记号

网页出处在 `proto/dice-run` 的 `proto/run/src/`。小程序文件在 `chengyinhub-xcx/pages/playrun/`。图在 `shots/`，左网页右小程序，用 `node tests/playrun/m7-j/shots.js <原型目录>` 重画。
只在无头浏览器里比过；真机、开发者工具没跑。

| 元素 | 网页出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|
| 写完那一刻记下字、字号、断行、停顿、接的正文 | `echo.js` `K.open` | `story/host.js` `question-done`、`story/ink-memory.js` | 做到 | 真的 `q-shell`、`q-story` 还没合进本分支，测试照它们写明的事件发 |
| 关掉重进还在 | `echo.js` `put`、`load`（按主题） | `story/ink-memory.js` | 有差别 | 网页只按主题存；这里按用户、主题、局号分开，最多 12 局、约 60 KB |
| 记录和这一题对得上才用 | `echo.js` `fits` | `story/place.js` `saidOf` | 有差别 | 网页对剧情分支；这里对服务器 `echo` 的字，不一样就只用服务器的字 |
| 没有记录时倒推一条走法 | `echo.js` `guess` | — | 没做 | 小程序有服务器的字，不用猜 |
| 故事里的回声：断行、字号、笔迹 | `echo.js` `row` | `components/story-echo/` | 做到 | 当时怎么断就怎么断；正文比题窄几个像素也不改 |
| 选完接的正文 | `echo.js` `settle` | `story/place.js`、`components/story-echo/` | 做到 | 服务器给了先用服务器的，没给用本机的 |
| 支线那一句 | `echo.js` `settle`、`sideSaid` | `story/place.js` `sideOf` | 做到 | |
| 结局：当面再写一遍，停过的地方还会停 | `echo.js` `INK.live`、`epilogue` | `components/story-ending/` | 有差别 | 快慢用同一份停顿；总时长 0.6～1.4 秒，网页 1.5～5.2 秒（共同约定要 4 秒内看明白结局） |
| 结局写到一半：星尘的水雾 | `kinds/story/kind.js` | `components/story-echo/ink.js` `fog` | 有差别 | 网页是流体，这里是描出来的边，鼓包形状不一样 |
| 结局写到一半：城市的灯管 | `kinds/story/kind.js` | `components/story-ending/draw.js` | 做到 | 原来没给离屏画布，结局里是实心字；这次补上 |
| 结局写完、遗憾版停在第几个字 | `echo.js` `cutAt` | `components/story-echo/ink.js` `cutAt` | 做到 | |
| 结局的英文字距 | `echo.js` `cells` | `components/story-ending/draw.js` `ruler` | 做到 | 原来按字数估，现在和故事用同一把尺；拿不到画布时仍按估的 |
| 停得久的字更亮、洇开 | `kinds/story/kind.js` | `components/story-echo/ink.js` `dwell` | 有差别 | 这次加深了；纸本网页是有边的墨渍，这里是一团淡墨；停得不久的字网页也有一点，这里看不出 |
| 纪念卡正面那一句 | `echo.js` `card` | `components/run-card/draw.js`、`model.js` | 有差别 | 样例断行一样；字号小 2px 左右，长句能少一行时少一行（M7-d 定的），个别句子断行会和网页不同 |
| 纪念卡背面支线那一句 | `echo.js` `card` 的 `sideSaid` | `components/run-card/index.js`、`index.wxss` | 有差别 | 字号、左边改成和网页一样，光晕不再被切；位置靠卡底，网页紧跟章节 |
| 纸本英文字距 | `echo.js` `color().face` | `components/run-card/draw.js`、`index.js` | 做到 | 补上 `look` |
| 换手机只有字：默认断行 | `echo.js` `wrap`（用浏览器分词） | `components/story-echo/ink.js` `wrap` | 有差别 | 小程序没有分词，加了虚字规则，常见句子不拆词；个别长句仍会断在词中间，如「想／起来」 |
| 圆记号：错几次缺几个口，最多九个 | `dot.js` `face` | `story/place.js` `markOf`、`components/story-echo/dot.js` | 有差别 | 网页用全局错误数，这里是每站自己的；服务器没给就是素圆 |
| 圆记号：一次答对画一整圈 | `dot.js` `face` | 同上 | 有差别 | 网页按全局比例画一段弧，这里是这一站的真假，画整圈 |
| 读屏「你写的：…」 | `echo.js` `row`、`epilogue`、`card` | 三个组件 | 做到 | 没改 |
| 没开掷骰的主题 | — | `pages/play/utils/dice-run.js` | 做到 | 不取分包，不读不写这份存储，`page.test.js` 有证明 |
