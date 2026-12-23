# M1-n 「现在该做什么」示范模块  分支 `dice/m1-n`
只能写：`chengyinhub-xcx/pages/playrun/core/nudge.js`、`pages/playrun/components/run-hint/`、`chengyinhub-xcx/tests/unit/playrun-nudge.test.js`。所有组件共用，10 分钟内先推接口和能用的第一版。
业主要求：玩家随时知道现在该做什么；靠画面和动作说清楚，不加说明性小字。
1. `core/nudge.js` 纯逻辑：`createNudge({clock, delay: 5000, reduced, play, still}) → {start(), touch(), done(), pause(), resume(), free()}`。`start` 后马上示范一次；五秒没动再示范一次；手一碰立刻停并把东西放回原位；做完不再示范；页面隐藏时暂停；减弱动态时不动，改用静止的样子（`still`）。`play(t, 0~1)` 由组件给，画自己那件东西在动。
2. `components/run-hint/`：给没法自己演的组件用的手势示范，一层不挡触摸的画面：`kind` 有 `tap drag link swipe hold tilt shake throw`，`from`、`to` 是坐标，跟着 `look pal` 变样。能让东西自己动的优先让东西自己动，手势只是补充。样子要和四套主题合得来，不用现成的卡通小手。
3. 主次：给一组公用样式和规则：当前要点的按钮最显眼，不能点的退下去，等结果、对、错各有清楚的样子，进度看得见。写成 `components/run-hint/focus.wxss`，各组件 `@import`。
4. 读屏：示范时给一句 `aria-label`，不出现在画面上。
5. `demo.js` 覆盖每一种手势 × 四主题 × 普通和减弱动态。`API.md` 写怎么用，半屏以内，附骰子、排序、连线三个接法例子。
完成：测试证明五秒、打断、放回原位、只演一次、减弱动态都对；示范过程不发出任何玩家操作。
