# M0-b 检查与合并工具  分支 `dice/m0-b`
只能写：`chengyinhub-xcx/scripts/dice-gate/`、`docs/delivery/dice-run/gates.md`。
1. 把 `ci/xcx-check.sh` 从头读到尾，在 `feat/dice-run` 上逐项跑，记下每一项：通过、没过、云端跑不了，以及用时。已有的失败记成基线，不修、不放宽。
2. `scripts/dice-gate/run.sh`：一条命令并行跑能跑的检查，约一分钟内出结果，最后一张表。包括：现有单元测试、lint、包大小、`playrun` 多大（目标 680 KB，超了只提醒；2 MB 才算不过）、故事页 ≤ 1950 KB、主包没变大。
3. `scripts/dice-gate/scope.js <分支>`：越界检查。读一张「编号 → 允许路径」的表（按小程序方案第 4 节和 `docs/delivery/dice-run/*` 的任务书写），列出这个分支改到的别人的文件。
4. `scripts/dice-gate/rules.js`：查 `pages/playrun` 里：`Math.random` 决定点数或输赢（`demo.js`、`test/` 和纯装饰粒子除外，装饰的要在同一行注明）、`Date.now`/`setTimeout` 做动画（`core/clock.js`、`core/run-api.js` 除外）、组件里直接 `wx.request`、写死「阿蓬」或 `peng` 图名、`clip-path`/`mix-blend-mode`、颜色没从 `skins/` 取、引用 three.js、「示例文字」、密钥样子的字符串、真实服务器地址。
5. 逐一检查现有「登记类」门禁（按钮台账、动作证据、远程素材、接口存在等）：新分包加了组件以后哪几份登记要更新、怎么生成。写进 `gates.md`，谁都看得懂。
每条检查都要有一个故意写错的样例证明它真能抓到。
