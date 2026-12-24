# red-11：第 11 包整套测试的红，改到绿

起点 `dice/base-11`（7e248908 或更新），在支 `dice/red-11` 上做，只推这一支。小程序在 `chengyinhub-xcx/`。

规矩：改代码让测试过，不放宽门、不加白名单、不调高登记数、不删测试。注释和提交说明用中文，中性，不写密钥、地址、真实路线文字。仓库是公开的。每一条先在这台机器上复现，改完再跑同一份。不碰 `pages/play/utils/dice-next.js`、`dice-seat.js`、`story-tail.js`、`pages/playrun/components/story-next/index.js`（base 正在改）；`run-duel/engine` 里 free 那几行也不动。

1. **静态门 ds-gate 硬编码颜色**：`pages/play/utils/dice-map.js`，`playkit/components/run-map/{board,land-cyber,land-survival}.js`，`playrun/components/{run-duel,run-ground,run-pet-mode,story-die,story-echo,story-next}/index.wxss`，`story-next/look.js`。先看同目录别的文件怎么过门的（变量、`ds-ok` 行内说明写在哪种情形），照现成做法改，画出来的颜色一个都不能变。跑 `Mini program static gates` 用的那几条脚本（见 `.github/workflows/ci.yml`），把别的红一起找出来改掉。
2. `wx:key="index"`：`playrun/components/panel-items/book/index.wxml` 第 4、12、20 行。换成条目自己不重复的键，数据里没有就在造数据的地方给一个。不用 `*this`。
3. 假服务器和合同样例对不上：start 少 `canTouch`。以后端和 `contract/dice-run/samples.json` 为准补假服务器。
4. `tests/playrun/m7-u2/story.test.js`「宠物的长话一个字不省」：现在末尾一句被省掉。宠物一次最多三句是新规矩，先看是规矩改了测试没跟上，还是真把话截了。是后者就改代码。
5. `run-die-film/test/film.test.js`「接口和 makeDie 一样」：少 `tip`。
6. `tests/unit/skyline-webview-equiv` 那条：和旧版逐条比样式。逐个文件看是「合并重复声明、画面不变」还是真变了。真变了的改回去；等价的不要改脚本放行，列进报告。
7. `tests/playrun/guard/hands.test.js`：`image · 第二根落在题上：台子没搭好：第一根没拿起来`，另外整份跑得太久会超时。修台子；分几份并着跑，一条不少。
8. GET 矩阵 `get-auth-matrix-contract.test.js`：代码里 56，矩阵写 57。列出多登记的那一处是什么、代码里还在不在，**单独一笔提交**，说明每个 GET 的归属校验在后端哪一行。

报告写 `docs/delivery/dice-run/red-11-done.md`：每条一行，红的原因、改了哪几个文件、跑了哪份测试、结果。没改成的照实写。约 45 分钟内交，做完一条推一条。
