# red-12b：第 11 包测试的红，改到绿

起点 `dice/base-11`，在支 `dice/red-12b` 上做，只推这一支。小程序在 `chengyinhub-xcx/`。

规矩：改代码让测试过，不放宽门、不加白名单、不调高登记数、不删测试。注释和提交说明用中文，中性，不写密钥、地址、真实路线文字。仓库是公开的。每一条先在这台机器上复现，改完再跑同一份。不碰 `pages/play/utils/dice-next.js`、`dice-seat.js`、`story-tail.js`、`pages/playrun/components/story-next/index.js`（base 正在改）；`run-duel/engine` 里 free 那几行也不动。


另有一支同时在改四套的完成页、徽章卡、倒计时条（`pages/play/index.wxml`、`play-help`、`play-overlays`），这几个文件不要动。

怎么跑：一条命令只做一件事、写短，不把读文件、跑测试、开后台连成一长串；整套 `ci/xcx-check.sh` 要跑十分钟以上，只在最后跑一次，平时跑单份。不要去取很老的历史，不要另开工作树。

3. 假服务器和合同样例对不上：start 少 `canTouch`。以后端和 `contract/dice-run/samples.json` 为准补假服务器。
4. `tests/playrun/m7-u2/story.test.js`「宠物的长话一个字不省」：现在末尾一句被省掉。宠物一次最多三句是新规矩，先看是规矩改了测试没跟上，还是真把话截了。是后者就改代码。
5. `run-die-film/test/film.test.js`「接口和 makeDie 一样」：少 `tip`。
7. `tests/playrun/guard/hands.test.js`：`image · 第二根落在题上：台子没搭好：第一根没拿起来`，另外整份跑得太久会超时。修台子；分几份并着跑，一条不少。
8. GET 矩阵 `get-auth-matrix-contract.test.js`：代码里 56，矩阵写 57。列出多登记的那一处是什么、代码里还在不在，**单独一笔提交**，说明每个 GET 的归属校验在后端哪一行。

第 8 条补充：矩阵现在登记的数因为别的支改过，以现在的代码重数一遍，两边对上；多的删、少的补，各写明那个 GET 在后端哪一行校验归属。
另外两份：`tests/unit/dice-run-try.test.js`（假服务器少 `canTouch`、`next`、`touched`，照合同补）、`tests/unit/playrun-dice-wait.test.js`（替身页少 `_taleRun`，照 `pages/play/utils/dice-run.js` 里现在的写法补上）。

报告写 `docs/delivery/dice-run/red-12b-done.md`：每条一行，红的原因、改了哪几个文件、跑了哪份测试、结果。没改成的照实写。约 45 分钟内交，做完一条推一条。
