# red-12a：第 11 包测试的红，改到绿

起点 `dice/base-11`，在支 `dice/red-12a` 上做，只推这一支。小程序在 `chengyinhub-xcx/`。

规矩：改代码让测试过，不放宽门、不加白名单、不调高登记数、不删测试。注释和提交说明用中文，中性，不写密钥、地址、真实路线文字。仓库是公开的。每一条先在这台机器上复现，改完再跑同一份。不碰 `pages/play/utils/dice-next.js`、`dice-seat.js`、`story-tail.js`、`pages/playrun/components/story-next/index.js`（base 正在改）；`run-duel/engine` 里 free 那几行也不动。


另有一支同时在改四套的完成页、徽章卡、倒计时条（`pages/play/index.wxml`、`play-help`、`play-overlays`），这几个文件不要动。

怎么跑：一条命令只做一件事、写短，不把读文件、跑测试、开后台连成一长串；整套 `ci/xcx-check.sh` 要跑十分钟以上，只在最后跑一次，平时跑单份。不要去取很老的历史，不要另开工作树。

1. **静态门 ds-gate 硬编码颜色**：`pages/play/utils/dice-map.js`，`playkit/components/run-map/{board,land-cyber,land-survival}.js`，`playrun/components/{run-duel,run-ground,run-pet-mode,story-die,story-echo,story-next}/index.wxss`，`story-next/look.js`。先看同目录别的文件怎么过门的（变量、`ds-ok` 行内说明写在哪种情形），照现成做法改，画出来的颜色一个都不能变。跑 `Mini program static gates` 用的那几条脚本（见 `.github/workflows/ci.yml`），把别的红一起找出来改掉。
2. `wx:key="index"`：`playrun/components/panel-items/book/index.wxml` 第 4、12、20 行。换成条目自己不重复的键，数据里没有就在造数据的地方给一个。不用 `*this`。
6. `tests/unit/skyline-webview-equiv` 那条：和旧版逐条比样式。逐个文件看是「合并重复声明、画面不变」还是真变了。真变了的改回去；等价的不要改脚本放行，列进报告。

第 1 条已经知道的：除了硬编码颜色，静态门还有这几类红，一起改：组件里写了没人读的 `setData` 字段（U4）、行内样式数字没带单位的兜底、跨分包引的图、有 `aria-label` 的画布少角色。动画在页面藏起来时要停。

报告写 `docs/delivery/dice-run/red-12a-done.md`：每条一行，红的原因、改了哪几个文件、跑了哪份测试、结果。没改成的照实写。约 45 分钟内交，做完一条推一条。
