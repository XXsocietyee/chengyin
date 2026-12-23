# M0-c 总控 run-stage  分支 `dice/m0-c`
只能写：`chengyinhub-xcx/pages/playrun/components/run-stage/`、`tests/unit/playrun-stage.test.js`。
故事页只认识它。它拿服务器给的一局状态，决定现在该演哪个组件，收组件的 `act` 去问服务器，把回执交回去，`feel` 交给 `core/haptic.js`（没到先空转）。
1. 流程照原型 `proto/run/src/run.js`：开局掷骰 → 分点数 → 走站扣体力 → 路上一掷（赢进支线，做完回主线；没掷随时能补，不掷就掷不了结尾）→ 生命或体力归零进恢复球 → 结尾一掷 → 圆满或遗憾 → 纪念卡。写成 `engine/flow.js` 纯函数：`next(state, event) → {state, view, ask}`，node 能测。**点数、输赢、生命、体力、幸运、结局版本只认服务器回执，这里一个都不算。** 合同已定：`contract/dice-run/README.md`，字段直接用，不翻译；规则参考 `rules.js`，样例 `samples.json`。请求用现成的 `core/run-api.js`，`why` 的每一种都要有画面。
2. 子组件：`run-duel run-open run-points run-win`（dice 组，接口在分支 `dice/dice-integ` 的 `docs/delivery/dice-run/dice-iface.md`）、`run-ball run-feel`、`run-ground run-pet run-pet-mode`（分支 `dice/pet-integ` 的 `components/run-pet/API.md`）、七种题 `q-*`（分支 `dice/questions-integ`）、`story-ending run-card`（分支 `dice/m7-*` 的 `HOOK.md`）。用 `wx:if` 挂，离开就卸，同屏画布不超过两块。没到的先放占位替身。
3. 状况都要走得通：网慢、断网、8 秒没回来停回手里、同一步重发、回执来两次、杀掉重进恢复到中间任何一步、`run.pet` 中途不变、减弱动态、组件报错时给一个能继续的静态画面。开局和分点不能被跳过。
4. 每一步只有一件当前要做的事。`flow` 的每个状态都有 `focus`（现在该动的是谁），子组件据此示范。
5. `demo.js` 用 `contract/dice-run/mock-server.js` 的 `call`（截图工具里不能引用 `http` 时，直接用 `rules.js` 包一层），能一口气走完：全赢、全输、归零、断网、重进。
完成：流程测试覆盖原型里每一个分支；随机走 2000 局没有死路、没有跳步。
