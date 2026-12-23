# M1-n 「现在该做什么」示范模块  分支 `dice/m1-n`
只能写：`chengyinhub-xcx/pages/playrun/components/run-hint/`、`chengyinhub-xcx/tests/unit/playrun-hint.test.js`。所有组件共用，10 分钟内先推接口和能用的第一版。
业主要求：玩家随时知道现在该做什么；靠画面和动作说清楚，不加说明性小字。
1. `core/nudge.js` 组长已写好并有测试（`playrun-hands.test.js`），接口不许改，直接用；发现毛病写进 PR。
2. `components/run-hint/`：给没法自己演的组件用的手势示范，一层不挡触摸的画面：`kind` 有 `tap drag link swipe hold tilt shake throw`，`from`、`to` 是坐标，跟着 `look pal` 变样。能让东西自己动的优先让东西自己动，手势只是补充。样子要和四套主题合得来，不用现成的卡通小手。
3. 主次：给一组公用样式和规则：当前要点的按钮最显眼，不能点的退下去，等结果、对、错各有清楚的样子，进度看得见。写成 `components/run-hint/focus.wxss`，各组件 `@import`。
4. 读屏：示范时给一句 `aria-label`，不出现在画面上。
5. `demo.js` 覆盖每一种手势 × 四主题 × 普通和减弱动态。`API.md` 写怎么用，半屏以内，附骰子、排序、连线三个接法例子。
完成：每种手势 × 四主题的截图；示范过程不发出任何玩家操作。
