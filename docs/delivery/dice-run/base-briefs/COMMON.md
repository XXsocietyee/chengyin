# base 组每个代理都先读
你在公开仓库 XXsocietyee/chengyin 里干活。先跑：
```sh
for b in feat/dice-run proto/dice-run dice/base-brief; do git fetch --depth 1 origin "$b:refs/remotes/origin/$b"; done
git show origin/proto/dice-run:RULES.md
git show "origin/proto/dice-run:plan/小程序方案.md"
```
再读：`docs/delivery/dice-run/base-iface.md`（在 feat/dice-run）、`chengyinhub-xcx/AGENTS.md`，然后读自己的任务书。`RULES.md` 第 8 节是业主最新要求，优先。
原型放到仓库外看：`mkdir -p /tmp/proto && git archive origin/proto/dice-run | tar x -C /tmp/proto`。

- 分支从 `origin/feat/dice-run` 拉，名字见任务书；草稿 PR 目标 `feat/dice-run`。分支已存在就接着做，先读 PR 正文看还差什么。
- 只改任务书写明的路径。越界就停下来写进 PR。
- 方案里说骰子是二维画布，写错了：原型的骰子和输赢是 WebGL 着色器，小程序用原生 WebGL1 重写，不带 three.js。
- 网页和规则对不上的，总负责已定，别照抄网页：宠物模式不写站名；故事里没有要玩家点的句号；开了掷骰，主题自己的角色按钮收起；结尾掷完 4 秒内看明白输赢和哪一版；分点时生命、体力最少 1；路上那一掷随时能补，不掷就掷不了结尾；不做声音，只留一个「音频」开关；归零只做恢复球；骰子落定到能点下一步 ≤ 4 秒。
- 任何组件收 `pet` 属性，不写死阿蓬。
- 约 15 分钟时先提交、推送、开好草稿 PR，再继续。PR 正文第一行：`STATUS: DONE` / `STATUS: PARTIAL 还差…` / `STATUS: BLOCKED 因为…`。
- 正文附：跑了哪些命令和结果、没跑的写「未跑」、真机的写「未验」、网页对照表（元素、网页出处、小程序文件、做到没有、差在哪）。
- 提交用中文，带 feat/fix/test/docs 前缀。不合并，不动 master、integ/r17-*、release/*。不放宽任何门禁基线；要登记的列在 PR 里。
- 仓库公开：不写密钥、手机号、服务器地址、真实路线剧情。样例只用《最后一件失物》。
- 不新增玩家能看到的页面，不加说明性小字。
- 结束时用中文写三五句总结。
