# M7-w 背包、线索、提示、奖励、记录接进页面 · 分支 `dice/m7-w`
M7-f（PR #611，分支 `dice/m7-f`）和 M7-g（PR #590，分支 `dice/m7-g`）把面板和数据都写好了，只差故事页和总控接线，所以玩家现在看不到任何变化。
1. 从 `origin/dice/story-real` 拉分支，并入这两个分支，冲突两边都留。
2. 照两边的 `HOOK.md` 逐处接：`pages/play/index.*`、`utils/dice-run.js`、`story/host.js`。`HOOK.md` 里写「归 base」的，总负责已同意由你接。
3. `dice/m7-f` 里的 `run` 从 `this.data.dice.run` 来（没有就从 `onDiceRun` 存一份），每次总控给新的都要刷新开着的面板。
4. M7-g 还缺的三样：收藏里纪念卡的小图用 `components/run-card/die-mini.js` 和卡面缩图，不留 `stub`；提示用了几次用 `run.swaps` 加已看过的条数；彩蛋数用现有接口的字段，没有就不显示那一行，不编数。
5. audit 的 PN-023、PN-026 不做了。其余 PN 条目逐条对一遍，见 `origin/dice/story-brief` 的 `brief/panels.md`。
能写：两个分支已经改过的文件、`pages/play/index.js`、`index.wxml`、`index.wxss`、`utils/dice-run.js`、`story/host.js` 里接线那几行、`tests/playrun/m7-w/`。
没开掷骰的主题一处不变，两边原有的「没有 run」测试都要过。

## audit 看过 25 张图，要改的（12-23 11:00，一起改掉）
1. 旧站的提示：拿掉「用 1 点幸运值」按钮和「这一站现在能拿 N 分」，旧站保持现在的样子；「{pet}换来的，免费」留着。
2. 背包的颜色，只改开了掷骰的局：「使用」「装进背包」照网页，纸本红色毛边、城市黄色方角；末世格数条是橙色（见 01 里末世那条）；城市的「背包」两个字用黄色。
3. 收藏那一排：纸本邮票是照片加齿孔，不是竖排字；末世天气图标压暗。结算单那一排现在是空框，和收藏用同一套画法，做一次两处都换。
4. 结算单的三颗骰子换成 `components/run-card/die-mini.js` 那一套，大小照网页（现在大三成）；末世、城市是深色透明。
保持不变：分数条用主题色；归零那一行放最上面；幸运骰子金色。彩蛋那条不做。「没用一条提示」照 `run.swaps` 和提示记录，凑不准就不显示，写进 PR。
图里要有纸纹和毛边。接好以后照 `accept-panels.md` 最后 9 步用真页面测试走一遍（在 `origin/dice/story-brief` 的 `brief/accept-panels.md`）。

## 13:35 补充：接 #611（dice/m7-f）以前先改两处（review 跑出来的）
- 它把一个对象存进 `this._dice`，和 `pages/play/utils/dice-run.js` 的 `this._dice` 抢名字：打开一次背包，骰子就没了，到不了结局。换成别的名字，加一条测试：打开背包再关，骰子还在，能走到结局。
- 用道具、丢道具会报错。每样各一条测试。细节在 #611 的评论。
