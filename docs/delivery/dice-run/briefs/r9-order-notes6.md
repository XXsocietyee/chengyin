# r9-order：finale 要把进场动画和护照接进来，两边别各改一份

从 999176ad 接，哪套先好先接。

| 归谁改 | 文件 |
|---|---|
| finale | `src/fin/` 整个文件夹，`src/base.html` 和 `build.py` 里加载这些文件的那几行 |
| 你 | `src/steps.js`、`src/dice.js`、`src/open.js`、`order.mjs`，以及别的 |

- 从现在起你不改 `src/fin/`。要动，写进 `status/r9-order.md` 的「请 finale 改」，不要自己改。
- finale 每套开一个 PR 到 `dice/web-order`，由组长看过再合，你不用合。
- `site/` 两边都会生成，冲突时不手改，合完用 `build.py` 重出。
- **接口不要改名、不要改意思**：`FIN.enter(w, {to, run})`、`DOCK.make/land/drop/cur`、`STEPS.done('enter')`、`HEAVEN.take`。非改不可，先写进状态文件。
- 每合进来一套，你给那一套跑 `order.mjs` 的全部情形，重录一段完整录像。多查三条：进场最后一格和掷骰第一格是同一处，不跳；半路退出再进，不重放整段进场，直接接着没走完的那步；断网时不卡在进场里。
- 手上在录的五段、乌金笺那段照旧做完，写好状态文件再收工。
