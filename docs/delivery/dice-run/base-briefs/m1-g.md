# M1-g 预先画好的骰子：两边对上、接进较量  分支 `dice/m1-g`
要的结果：手机跑不动 WebGL 时自动换成预先画好的骰子，玩家看不出少了什么，一局照样玩完。

从最新 `origin/feat/dice-run` 拉，合进 `origin/dice/m1-e`（出图，PR #597）、`origin/dice/m1-f`（播放，PR #599）、`origin/dice/dice-integ`（较量和骰子）。先读两个 PR 的正文、`tools/run-die-film/README.md`、`run-die-film/HOOK.md`。
只能写：`chengyinhub-xcx/pages/playrun/components/run-die-film/`、`tools/run-die-film/`、`run-duel/engine/stage.js` 里「没有 gl 时用哪颗」那几行、较量对应的测试。

格式两边现在对不上，**以出图那边为准，改播放**：
1. 每套多一层地面 `ground`：先画地面那格，再画骰子那格，同一个位置同样大小；滚的时候用 `ground.index.roll` 和 `ground.loop[]`，落定用 `ground.land[]`，停下以后按输赢取 `face`、`face-ok`、`face-no`、`crit`、`luck`、`wait`。有了地面图，代码画的影子和光就不再画一遍。
2. 骰子自己的跳在图里已经有了，代码只管整张左右、前后挪。现在代码又跳一次，去掉。
3. 帧数照清单的 `fps` 24、`loop` 30 格、`land` 15 格。`land` 最后一格灯没亮，用约 250 毫秒淡到静止图。
4. `face-luckN` 只有 n ≤ N 的那几格；`face-wait[N]` 是手里有 N 颗、还没扔。检查清单时别把「没有的格」当成错。
5. 20 的金色在 `face-ok[20]`，不用另外的 `face-crit`。
6. 同时在用的大图最多三张（滚、落定、地面），地面一直留着。
7. 每格里骰子多大：照出图脚本里真实的比例写进清单的 `fill`。
再接进较量：没有 WebGL、出错、上下文丢了、太慢，就换；半路换不改点数。太慢的线先用 40 毫秒（真机上 WebGL 是 61 帧，这条只留给老手机）。
用 `node tools/run-die-film/make.js --only stardust-default,paper-yellow` 出两套真图来测，图不进仓库。
图：开局、拿在手里、滚、停、赢、输、20、五颗幸运 × 星尘默认、纸本旧纸；左 WebGL 那颗，右这一颗。再录一段从扔到停，抽 12 格拼成一张。
完成：两套真图过 `art.check`；每个数各试 50 次，看到的数等于服务器给的数；换画法 60 次点数不变。
