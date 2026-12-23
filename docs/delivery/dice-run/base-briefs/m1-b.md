# M1-b 底座 core：找毛病、补齐  分支 `dice/m1-b`
**组长已经把 core 写好并推到 `feat/dice-run`（提交 210e0ba）：`run-api nudge touch assets clock canvas look pet base-behavior`，合同也已合进来。先 `git fetch` 最新的 `feat/dice-run` 再开工，不要重写这些文件。**
只能写：`chengyinhub-xcx/pages/playrun/core/`（`haptic.js`、`nudge.js` 除外）、`chengyinhub-xcx/tests/unit/playrun-core-*.test.js`。
1. 用现有真实代码对一遍 `run-api.js`：故事页的请求函数（`app.js`、`utils/transport/request-client.js`、`pages/play/index.js` 里的封装）成功、非 200、断网、超时、401 重登各给出什么形状，`run-api.js` 认不认得；POST 的编码对不对；写接口的登录判断认不认得 `run/*` 这几个路径。不认得就修，每个修复先写一条会失败的测试。
2. 对着 `contract/dice-run/README.md` 逐条查：每个接口、每个错误码、`seq`、`all`、重复请求、晚到的回应、换账号、急停（`enabled=false`）。用 `mock-server.js` 随机玩 500 局，随机丢包、延迟、冲突，状态最后必须和服务器一致，没有死路。
3. `assets.js`：接 `skins/assets-manifest.js`（还没有就按 m1-c 任务书的格式写替身），图和字体的域名沿用现有配置；失败重试一次；在低内存警告时放掉。加上字体：`loadFont(name)`，同一个字体能用在普通文字和画布里。
4. `touch.js`：在 Skyline 里 `touches`、`changedTouches`、`timeStamp`、`clientX` 是否都有，查官方文档，没有的给退路。
5. `canvas.js`：加 WebGL 上下文的获取、丢失和恢复（骰子要用），以及一屏最多两块画布的登记和检查。
已有函数的名字和参数别的组在用，只许加，不许改。
