分支：dice/m7-i　提交：919629947c224420004976136745fcc59283a9e6　PR：#621
结论：**改完再合**（全部提交已经在 #623 里，在 #623 上改就行，本 PR 不用单独合）

跑过：`tests/playrun/m7-i/page.test.js` 13 条（在 #623 上）→ 全过；另外走 2、4、5、8 站各退出重进一次。没跑：shots.js、真机。

### 1. [重要] 走完全程、还没掷结尾，「接着上次」回到第一章
- 位置：chengyinhub-xcx/pages/play/utils/dice-cover.js:49；chengyinhub-xcx/pages/play/index.js:5297、:5593
- 触发和证据：见 dice__story-real.md 第 4 条。走 2、4、5 站时都对。
- 应该：照 `run.road.chapterId`、`run.road.nodeId` 落位。
- 把握：跑出来的

### 记后补
- 分支路线：dice-cover.js:52 取站点列表里这一章最后一个做完的，不一定是玩家最后走的那一站。读代码追到的。
- 换手机往前走过再回来：同一章里用本机旧位置（:53），会落在前面。读代码追到的。

章首图：没配外观、分包没到、图加载失败，都退回原来的图；没开掷骰的主题没有变化。
