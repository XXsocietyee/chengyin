# r16-red：清掉归掷骰组的几条红

从 `dice/r13-rc3` 切 `dice/r16-red`，草稿 PR 目标 `dice/r13-rc3`。这支里有最新候选和掷骰整屏。只动 `pages/playrun/components/` 下的 `run-duel`、`run-die`、`run-die-film`、`run-ground`、`run-win`、`run-ball`，和它们自己的测试。画面和手感一概不变。

另一个代理（r14-win）正在改 `run-die/engine` 里停稳那一瞬的字、`run-duel` 的红纸天色。这两处别碰，撞上就让它。

1. `run-duel/index.wxml`：两处列表的 `wx:key` 会取到空值或重复值，换成真有、不重复的字段。
2. `run-duel/index.wxml` 用了 `hover-class="dz--on"`，样式表里没有。看它本来要什么：要按压反馈就补样式，不要就写 `none`。
3. 按下去没反应的：`run-die`、`run-die-film`、`run-ground`、`run-win`、`run-duel` 里能点的元素都要有按压反馈。画布上点的，反馈画在画布里也算，那种照 `tests/unit/press-feedback-coverage-contract` 认得的写法来；它不认的写进状态文件，别改它的登记数。
4. `run-ball/test/page`：补「减少动态」那条测试。
5. `run-ball/index.wxml`：读屏的说明放在接手指的那一层，画布标 `aria-hidden="true"`（现在标在画布上，读屏的人点不到）。写法照 `dice/dice-integ` 里那一份。
6. `run-die-film/test` 里替身图有两份：`sheets.js` 和 `stub/sheets.js`。留 `sheets.js`，把用到 `stub` 的改过来，删掉那份。
7. 本组还有 19 组 `@keyframes`。会连着触发的改成过渡或画布里算；只播一次、不会重来的不用动。改之前和之后各拍一次对照，看不出差别才算。

检查：`node --test` 跑这六个组件；`tests/unit` 里带 `press-feedback`、`hover-class`、`wx-key`、`keyframes` 的几份；分开、同时跑。写清哪条从红变绿、哪条还红、红在谁那里。
不加白名单，不调高登记数，不删测试。
`status/r16-red.md`：头一行 `STATUS: DONE` 或 `PARTIAL`。
