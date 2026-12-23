# pet 组公共部分（四个代理都先读这一份）

你在公开仓库 `XXsocietyee/chengyin` 里做小程序的「阿蓬」。你是云端代理，一次大约 15～25 分钟就会停，所以**先推能跑的，再补细节**，每完成一小块就提交并推送。

## 先做这几步
```bash
git fetch --depth 1 origin proto/dice-run dice/pet-integ feat/dice-run dice/pet-brief
git worktree add /tmp/proto origin/proto/dice-run      # 原型，只读
git ls-remote --heads origin dice/<你的编号>            # 已有就接着做，没有就新建
git checkout -B dice/<你的编号> origin/dice/pet-integ   # 新建时
```
若分支已经存在：`git fetch origin dice/<你的编号> && git checkout -B dice/<你的编号> FETCH_HEAD`，读草稿 PR 第一行的 STATUS，接着做没做完的。

必读：`/tmp/proto/RULES.md` 全文；`/tmp/proto/plan/小程序方案.md` 第 2.2 节和第 4 节 M4；`chengyinhub-xcx/pages/playrun/components/run-pet/API.md`（接口，**不许改名改含义**；要加东西写在 PR 里）。
原型跑起来：`python3 -m http.server 8811 --bind 127.0.0.1 --directory /tmp/proto/proto/run/site`，控制台里 `RP.set(0,'stardust','default')`、`RP.go('start','')`、`RP.q('order')` 能跳到任何一步。外观、动作、节奏以跑起来的原型为准，比例和数值照抄，不自己重新设计。

## 大家都要守的
- 只写自己名下的路径。`app.json`、`pages/play/*`、`core/`、`skins/` 归 base 组，不碰。
- `core/`、`skins/` 可能还没推。先看 `origin/feat/dice-run` 里有没有；没有就在自己目录里放一个小文件（例如 `_local.js`），写明「等 skins 到了换掉」，不停工。
- 纯计算写成不依赖微信的 CommonJS 模块（`require` 就能在 node 里跑）；画图的函数只收 `ctx` 和数据，`wx.*` 只出现在 `index.js`。这样同一份绘制代码能放进无头浏览器截图。
- 语法用现有小程序的写法，看 `chengyinhub-xcx/AGENTS.md`。Skyline 不支持 clip-path、混合模式；一个元素只写一种毛玻璃。
- 二维画布宽高都不超过 1365 像素：清晰度取 `min(dpr, 2, 1365/最长边)`。组件离开就停钟、放图。
- 计时用时间戳算进度，不用帧数。页面隐藏就停，回来接着走。
- `reduced` 时直接到结果，流程一步不少，Promise 照样 resolve。
- 不加说明性小字，不加新页面，不用 emoji。阿蓬说的话不带剧情、不带地点名，只用写好的句子。看到「示例文字」不要抄进产品。
- 不写密钥、服务器地址、真实路线内容。样例只用《最后一件失物》。
- 不合并、不碰别人的分支、不跑部署、不上传小程序、不执行 SQL。
- 测试没跑就写没跑。截图自己打开看过再说好。

## 交付
- 同目录 `demo.js`：导出每个状态的假数据。
- 草稿 PR，目标分支 `dice/pet-integ`，标题「<编号> 中文说明」。正文第一行 `STATUS: DONE` / `STATUS: PARTIAL 还差…` / `STATUS: BLOCKED 因为…`，下面写：做了什么、跑了哪些检查和原始输出、没验的、接口上想加的。如果没有建 PR 的工具，就把这些写进 `chengyinhub-xcx/tests/playrun/pet/notes/<编号>.md` 一起推上去。
- 推送 `dice/<编号>` 被拒绝，就推到 `claude/dice-<编号>`，并在结尾说明。
- 最后用中文写三五句总结。
