# M4-d 宠物模式的另外八个小游戏
分支 `dice/m4-d`。只能写 `chengyinhub-xcx/pages/playrun/components/run-pet-mode/games/` 里的 `hop.js` `pose.js` `fit.js` `light.js` `watch.js` `dice.js` `d20.js` `ask.js`，和 `games/extra-demo.js`。

对应原型：`proto/run/site/play3d.js` 第 147 行到 232 行，`GAMES` 里登记的：`hop` 跳、`pose` 拍、`fit` 对、`light` 木头人、`watch` 数秒、`dice` 比大小、`d20` 二十面骰、`ask` 问；相关的 `proto/run/site/legs.js`、`hands.js`、`props.js`。另外六个（turn code strike catch hide toss）由 M4-c 做。

框架由 M4-c 定，每个游戏导出 `{id, start(state), input(state, ev), step(state, ms), view(state)}`，都是纯函数，node 里能玩完一局。开工先 `git fetch origin dice/m4-c` 看 `games/index.js`；还没有就先按这个形状写，等它到了再对齐。
- `view(state)` 返回要画什么：宠物的 `{act|pose, pos:{x, near}, flip}`、东西的列表 `[{img, x, near, scale, rot}]`、进度 `{n, of, him}`、时间条 0～1、按钮 `{text, hold}`、现在该做什么的示范 `hint`。不碰 `wx.*`，不碰画布。
- 玩法、难度（第一档）、节奏、输赢照原型，不重新设计。随机数用传进来的种子，测试可以重放。
- `d20` 和 `dice` 是宠物模式里玩着玩的，和主线掷骰无关，不影响生命体力幸运，也不发任何奖励；点数在 `view` 里给出，骰子的画面先用一张简单的图顶着，写进对照表，等 dice 组的骰子到了再换。
- `ask` 是和立着的那样东西对话：只用写好的句子和选项，不接 AI，不能打字；句子从外面传进来，没有传就不显示入口。
- 每个游戏的句子不带剧情、不带地点名。

算完成：八个游戏在 node 里各能赢一局、输一局（`ask` 是走完一遍）；同一个种子和同一串输入结果一样；中途退出不留状态；最长一局时长有上限。写一个 `node` 就能跑的自测放在 `games/extra-demo.js`，结果贴进 PR。
