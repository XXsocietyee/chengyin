# M4-c 宠物模式
分支 `dice/m4-c`。只能写 `chengyinhub-xcx/pages/playrun/components/run-pet-mode/`，其中 `games/` 里 M4-d 的那几个文件（hop、pose、fit、light、watch、dice、d20、ask）不碰。

这一屏盖在故事页上面：故事和宠物之间一个开关。只按**玩家正走着的这一段路**给东西和小游戏。**不说剧情，不说地点名，不能打字聊天，不接 AI，不能按住说话。**

对应原型：`proto/run/site/pet.js` 从「一屏两面」往后（`openWalk`、`mode`、`fillTray`、`arrive`、`goStop`、`close`）；`proto/run/site/legs.js`（每一站立着什么、缺哪块、怎么玩、`NEAR` `VERB`）；`proto/run/site/play3d.js` 的 `road()`、`brain()`、`tap()`、摸戳拎、扔球、喂饼干，以及第 147 行往后的小游戏；`proto/run/site/pet.css` 的 `.walk` `.wseg` `.pm*`。原型里打开它：故事页里点右下角的阿蓬。

输入 `data`：`{leg:{thing, part, play, count, m, m0, arrived, got, done}, anchor}`。`thing` `part` `play` 用 `legs.js` 的代号。`leg` 为空就是这一段没有配东西：只有阿蓬和一块地，能戳、能扔球，不出现小游戏。`m` 是离下一站还有几米，**由外面传进来**，组件不自己定位。

要写的：
1. `leg.js`（纯逻辑）：距离变近时该发生什么（东西变近；走过一半刨出缺的那块；90 米内嗅；20 米内到了），每件事只发生一次；阿蓬说哪一句。所有句子放 `lines.js`，照原型 `SAY` `LINE` `NEAR`，**去掉带剧情和地点的**。
2. 主体：上面「故事 / 宠物」开关；中间 `<run-ground mode="free">`；底下托盘：球、饼干（还剩几块）、捡到的那块。戳、摸、拎、扔球接球、喂饼干。到站后托盘里那一块能按：装上去，开始小游戏。东西的图先用 `/tmp/proto` 导出的顶着（M4-b 在做正式的），地址从外面注入。
3. 小游戏框架 `games/index.js`：`{id, start(state), input(state, ev), step(state, ms), view(state)}`，全是纯函数，node 里能把一局玩完；组件只负责把手势喂进去、把 `view` 画出来。这一轮做六个：`turn` 摇、`code` 敲、`strike` 正点、`catch` 接、`hide` 藏、`toss` 投。玩法和难度照原型第一档。其余的（`hop` `pose` `fit` `light` `watch` `dice` `d20` `ask`）由 M4-d 同时在做，每个一个文件 `games/<代号>.js`；**你先把 `games/index.js` 的框架和一个最小的样例推上去**，按文件名登记，文件还没有的不显示入口。
4. 玩完：发 `act {type:'pet.play', payload:{play, win}}`。加不加东西由服务器回，组件只按 `run` 里回来的值显示，**自己不加幸运、不加提示**。
5. 收起：回到故事时发 `done {anchor}`，`anchor` 原样还回去；开着的小游戏先停干净。进出 30 次不留计时器。
6. 小程序基础：触摸用 `bindtouch*`，所有能按的地方 ≥ 44px，右上角微信胶囊的位置让开，底部留安全区。文字最少，不加说明小字。
7. `demo.js`：没配东西、远、近、刨到、到了、每个小游戏、玩完、只剩 0 块饼干、最长的一句、`reduced`。

`run-ground` 现在是空壳，方法名已经定了，照着调。先推 1 和 3，再做画面。
算完成：六个游戏在 node 里各能赢和输一局；所有会说的句子过一遍检查，里面没有地点名和剧情；进出后 `anchor` 一致；同屏只有一块画布。
