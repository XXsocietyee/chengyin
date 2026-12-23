# M7-w 背包、线索、提示、奖励、记录接进页面 · 分支 `dice/m7-w`
M7-f（PR #611，分支 `dice/m7-f`）和 M7-g（PR #590，分支 `dice/m7-g`）把面板和数据都写好了，只差故事页和总控接线，所以玩家现在看不到任何变化。
1. 从 `origin/dice/story-real` 拉分支，并入这两个分支，冲突两边都留。
2. 照两边的 `HOOK.md` 逐处接：`pages/play/index.*`、`utils/dice-run.js`、`story/host.js`。`HOOK.md` 里写「归 base」的，总负责已同意由你接。
3. `dice/m7-f` 里的 `run` 从 `this.data.dice.run` 来（没有就从 `onDiceRun` 存一份），每次总控给新的都要刷新开着的面板。
4. M7-g 还缺的三样：收藏里纪念卡的小图用 `components/run-card/die-mini.js` 和卡面缩图，不留 `stub`；提示用了几次用 `run.swaps` 加已看过的条数；彩蛋数用现有接口的字段，没有就不显示那一行，不编数。
5. audit 的 PN-023、PN-026 不做了。其余 PN 条目逐条对一遍，见 `origin/dice/story-brief` 的 `brief/panels.md`。
能写：两个分支已经改过的文件、`pages/play/index.js`、`index.wxml`、`index.wxss`、`utils/dice-run.js`、`story/host.js` 里接线那几行、`tests/playrun/m7-w/`。
没开掷骰的主题一处不变，两边原有的「没有 run」测试都要过。
