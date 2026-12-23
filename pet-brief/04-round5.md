# 第五轮（M4-l、M4-n），和前面几份冲突的以这份为准
业主今天问「是不是和网页一模一样」，答案还是「不是」。这一轮只消差别，不加新东西。
- **从 `dice/pet-next` 切**，草稿 PR 也开到 `dice/pet-next`。`dice/pet-integ` 正在等合并，不要推、不要往它开 PR。
- 每一条都要「上网页、下小程序、同一时刻」并排看过，才可以写「一样」。没并排的写「没验」，差的写差多少。
- 组长同时在改这几处，别碰：`run-pet/space.js`、`run-pet-mode/cam.js`、`run-pet-mode/games/`、`run-pet-mode/sprites.js`、`run-pet/bubble.js`、`run-pet/index.*`、头上那张信的位置（`run-ground/scene.js` 的 `cardBox`）。
- 小游戏的地平线会由组长从 .20 改到 .10（网页就是 .10），所以小游戏里的画面别拿来对。
- 新加的进场、出场、弹一下，用过渡做，照 `run-pet-mode/index.js` 里 `soon` / `play` 的写法；**不许新加 `@keyframes`**，全仓已经超上限。
- `setData` 的字段名写明，不用 `setData(变量)` 或 `[变量]: 值`。颜色收进文件头上的表，不在属性后面直接写色值。
- 列表的 `wx:key` 用真有且不重的字段，不用 `index`、`*this`（数字、字符串列表除外）。
- 每做完一条就推；中途停了，做过的也还在。
