# M8-c 掷骰的表接进主题详情  分支 `dice/m8-c`
要的结果：发布者在现有的主题详情里打开掷骰，把表填完、把支线的题配好、当场试玩，全程不改代码。只用现有页面，不加新页。

从最新 `origin/feat/dice-run` 拉，再把 `origin/dice/m8-a`、`origin/dice/m8-b` 合进来。先完整读 PR #579、#583 的正文，#579 里「要 M0 加的」「请别人定的」就是这次的接法。
只能写：`chengyinhub-xcx/pages/publish/fabu/`、`pages/publish/utils/publish/story-initial-state.js`、`pages/publishkit/components/run-rules/`、对应单测。`pages/publish/temp/` 归别人，不碰。

1. 照 #579 四步接上，`run-try` 放进 `slot="question"`。故事里已有的图传给 `pics`，结局传给 `endings`，主题的外观、配色、宠物也传。只能看的时候两个都只读。
2. 章末结语算能放骰子的地方，记下的 `afterKey` 要等于存盘以后结语那一块真正的 `key`（`stops.js` 现在写死 `cap-end`，去核）；关掉再打开，填过的都还在（存的时候只把 `enabled` 写成 `false`）。
3. 一段里有换行的（支线故事、圆满、遗憾）：打开、碰一下、保存，前后相等。改 `run-rules/form.js` 的 `block`、`lines`。
4. 前面加一站、删一站、换先后：`afterStop` 和几组站号跟着原来那一站走；那一站删了就空着并标出来，不能悄悄指到别的站。
5. 结局章换先后、删一个：每个结局的遗憾版还跟着原来那个结局。结局代码是按顺序现编的（`withEndingChapters`），保存时要跟着换。
6. 老主题（没有掷骰）打开再保存，存的内容一个字都不变。老 d20 和新掷骰不能同时开。
7. 半屏叠在主题详情上时，安卓返回键先关半屏。
图：主题详情里这一行的开和关、打开的半屏、支线七种题各一张、试玩一张；左边网页的填题栏，右边成品。网页的填题栏在 `proto/run/src/panel.js`。
完成：上面每条都有测试，`node contract/dice-run/check.js` 过，跑一遍小程序单测并和 `feat/dice-run` 对比有没有新增没过的。
