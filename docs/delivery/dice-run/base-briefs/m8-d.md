# M8-d 支线试玩换成真画面  分支 `dice/m8-d`
要的结果：发布者在编辑页点试玩，看到的就是玩家看到的，不再是占位的圆片和方条。

从 `origin/dice/m8-b` 拉，合进最新 `origin/feat/dice-run`、`origin/dice/questions-integ`、`origin/dice/dice-integ`、`origin/dice/pet-integ`。合的时候 `core/`、`contract/` 以 `feat/dice-run` 为准，别的以各自的分支为准；不要改它们的文件。先读 PR #583 正文「换成正式组件：两个口子」，再读 `dice/ed-play` 分支的 `pages/publishkit/components/q-try/`（主线试玩的外壳，已经写好）。
只能写：`chengyinhub-xcx/pages/publishkit/components/run-try/`、`tests/unit/dice-run-try.test.js`。

1. 七种题都用 `q-try`，不自己再写一份。逐项判的那几种引它的 `steps.js`，删掉 `fake.js` 里重复的。
2. 开局、较量、输赢、分点、恢复球用正式组件：`run-open run-duel run-win run-points run-ball`。接口看 `docs/delivery/dice-run/dice-iface.md` 和 `components/run-stage/`（总控怎么挂它们，照着来）。能直接挂 `run-stage` 配上 `fake.js` 当服务器就直接挂，最省，也最不会和玩家看到的不一样。
3. 外观、配色、宠物照传进来的，不写死。
4. 一道题里错几步只算错一次；全部做对或重来以后才再算。
5. 分包没下到、画布起不来：退回现在的占位画面，题一定能做完。
6. 连点、快速开关、换题型再试：画布收干净，同时最多两块。
7. 字体名只用 `CyWenKai`、`CyMaShan`。
8. 连线题右边本来就比左边多（多的那条写在 `right` 里，不在 `extra`）、排序的答案只写了一部分：现在 `form.js` 的 `read` 会按显示顺序重写答案，答案就错了。照 `dice/ed-fields` 分支 `advanced-game-config.js` 的做法改：先按存着的答案排好，条目没动过就原样留着答案。
图：开局、较量、分点、归零、结尾、七种题 × 星尘默认、纸本旧纸。左边网页，右边成品。和网页还差的逐条写。
完成：测试覆盖上面每条；随机走 500 局没有死路。
