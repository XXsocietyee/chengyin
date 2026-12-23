分支：dice/m7-g　提交：e9387b7123cd4e61ddf4ea599fb37d82cdebc650　PR：#590
结论：**可以合**（现在没有谁调它，合进来玩家看不到变化；接线时按下面改）

跑过：`tests/playrun/m7-g/panels.test.js` 25 条：第一次和别的测试一起跑时，第 1 条「没开掷骰逐字一样」有一项「获得」的指纹对不上；单独再跑 3 次都全过。`before.js --full` 和 `feat/dice-run` 逐项比，没有差别。没跑：shots.js、真机。

没有发现合进来就会出错的行为。看过：提示面板、我的状态、游玩记录、这一趟、获得小卡、收藏样式挪到 keep.wxss。

### 记后补（接线那一次要改）
- 「用 1 点幸运值」调 `this.onDiceAct({ type:'hint', … })`（play-help-panel.js 的 `tapHelpLuck`），故事页现有的 `onDiceAct` 读 `e.detail.type`，会报错，按钮灰 9 秒；host.js 的 `act` 也不认 `hint`。和 #611 第 2 条是同一处，一起定写法。
- `_stub-stat.js`、`_stub-trio/` 是替身，会进包；`run-card/trio` 已经在 `feat/dice-run` 里，可以换掉。
- 「获得」那一项测试忙的时候偶尔不过：小卡 30 毫秒后会再写一次，取样要在它之前。
