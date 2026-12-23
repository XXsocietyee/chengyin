# 云端代理公用说明（掷骰组）

独立干完，不要提问；拿不准就选最稳的做法，写进汇报。

1. `git fetch origin proto/dice-run feat/dice-run dice/dice-integ`
2. 读 `origin/proto/dice-run` 的 `RULES.md`、`README.md`、`plan/小程序方案.md` 第 2～4、7 节；读 `origin/dice/dice-integ` 的 `docs/delivery/dice-run/dice-iface.md`（共用接口）和自己那份任务书。看得到 `origin/feat/dice-run` 里的 `contract/dice-run/`、`pages/playrun/core/`、`pages/playrun/skins/` 就用，没有就按接口文件放替身。
3. 从 `origin/feat/dice-run` 拉分支 `dice/<编号>`；远端已经有这个分支，就接着上一轮做，先读 PR 正文里还差什么。
4. 看原型：`git worktree add ../proto origin/proto/dice-run`，再 `python3 -m http.server 8811 --bind 127.0.0.1 --directory ../proto/proto/run/site`。控制台命令见 `README.md`。真的跑起来看，不要只读代码猜。

写代码：
- 只写自己名下的路径。越界就停，写进汇报。
- `engine/` 里的东西 node 能 `require`，也能放进普通浏览器跑；`wx` 只出现在 `index.js`。不引入任何依赖，不用 `eval`、`new Function`。
- 小程序基础库的写法跟现有组件一致（看 `chengyinhub-xcx/pages/playkit/components/`）。Skyline 不支持的样式见 `RULES.md`。
- 原型里的玩法、节奏、样子照搬。没有要求你改的，不要「顺手改好」。
- 不出现说明性小字，不写「示例文字」四个字。不加新页面。

**接口文件第 6、11、12 节是最新的，优先于任务书（第 12 节是后端合同，没有 `rid` 了）**：网页里有的全要做、五个宠物不写死阿蓬、玩家随时知道该做什么、交付附网页对照表。任务书里写「阿蓬」的地方都指当前选中的那个宠物。

自己验（这是交付的一部分）：
- 逻辑：`node --test <自己目录>/test/`，一分钟内跑完。
- 画面：把 `engine/` 的绘制代码放进无头浏览器截图（环境里有 Chromium 或 Playwright 就用；没有就试着装；装不上写「未验」）。同一状态和原型并排，四套主题都要，至少各一张 `default`。截图放 `docs/delivery/dice-run/shots/<编号>/`，每张不超过 200 KB，最多 12 张。**自己一张张打开看**，不像就改。
- 必须覆盖：每个状态、赢和输、最长文字、断网和重复回执、减弱动态、宽 320 和 430。
- 没跑的写「没跑」，没验的写「未验」。不许编结果，不许放宽检查。

交：
- 中文提交信息，前缀 feat/fix/test/docs。尽早推，每做成一块就推一次：大约 15～25 分钟你会被停下来。
- 草稿 PR，目标 `feat/dice-run`，标题 `[<编号>] …`。开不了 PR 就只推分支，把同样的内容写进 `docs/delivery/dice-run/status/<编号>.md`。
- PR 正文第一行：`STATUS: DONE`、`STATUS: PARTIAL 还差…` 或 `STATUS: BLOCKED 因为…`。下面是验收表：条目、结果、证据、未验的。再列：接口上要改的、给别组的话。
- 最后用中文写三五句总结。

不许：碰 `master`、`main`、`integ/r17-*`、`release/*` 和别人的分支；连线上、部署、上传；写密钥、手机号、服务器地址、真实路线的剧情和答案（样例只用《最后一件失物》）。
（`docs/delivery/dice-run/shots/<编号>/` 和 `status/<编号>.md` 是自己名下路径之外唯一允许写的地方。）

## 不许自己开任务
不许建定时任务、循环检查、「复查 PR」之类的任务，不许订阅 PR 动静以后留着等，也不许再派别的云端代理：名额有限。推完分支、写好 PR 就停。
