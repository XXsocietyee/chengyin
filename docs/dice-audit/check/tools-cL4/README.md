cL4 的截图脚本。上一级目录要有三个工作区：`web`（proto/dice-run）、`n`（dice/questions-integ）、`q`（只取剧情样例）。
`n` 里 q-shell/demo.js 末尾要补一个 `audit` 场景：读 `window.AUDIT`，用它的 name / patch / opt 开题。
跑法：`TREE=n OUTD=out2 node a/order.js paper main`，参数是主题和哪一段；图和数都在 `out2/`。
