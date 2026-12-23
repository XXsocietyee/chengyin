# M7-m 纪念卡照网页改 · 分支 `dice/m7-m`（先并入 `origin/dice/m7-d` 的最新提交）

> **14:20 停。** 业主要重做纪念卡、结尾地图、护照，等网页定稿再写新任务书。下面的先不做。
1. **转动纪念卡时高光跟着手指走**：网页有，小程序现在是一层不动的淡白。读 `proto/run/src` 里纪念卡的拖动和高光，位置、强弱、松手以后怎么收都照它。
2. **「收下」那行字落到标题上**：`data.fly = { text, x, y, w, size, weight }`（px，由结局那一侧 M7-l 给）。没有 `fly` 时照现在的进场。有就先摆在那个位置，按网页的时间和曲线飞到标题的位置、大小，落定以后标题接上，不闪、不跳。减弱动态直接到位。
3. 角落里小宠物的图：`petArt` 取真图，五只都要（PR #552 写着 pet 图取不到，先弄清原因）。
4. 出一张五只宠物并排的图：同一张卡，`peng douya gudu mashu mian`，星尘默认色。
5. 交一份卡背后的底、分享图、背面，和网页再对一遍，差的逐条写。
保持不变：幸运那颗用金底深字；宠物位置。
能写：`components/run-card/`、`tests/playrun/m7-m/`。
6. 看图发现的（M7-j 的「城市-纪念卡」）：背面地图比网页高（网页约 170，小程序约 205），下面的章名和手写因此低一截；正面整块比网页低约 7px，标题也是。四套主题都量一遍改齐。先并入最新的 `origin/dice/story-real`（M7-j 已经在里面，`run-card` 有改动）。

## 13:20 补充（review 查到的）
- 卡上现在没有宠物：`run-stage/engine/dress.js` 的 `card()` 没给 `pet`。选中的那只要上卡，图按素材表取，取不到就不放，不留空框。`dress.js` 是总控的文件，改动只许这一处，PR 里写明。
- 三个震动名已换成表里的：进场、吸住 `snap`，轻点翻面 `tap`。`HOOK.md`、`COMPARE.md`、`browser-check.js` 里的旧名一起改。
- 卡上的字偏小；缺结局名和地名。照网页补。


## 13:50 补充：逐行对照查出来的
- **L2-091** 位置一样；字号小程序小约 2 像素；手写字体页面没传，真机会成系统楷体。看 `chengyinhub-xcx/pages/playrun/components/run-card/draw.js`；图 `shots/cL2-26.jpg`
- **L2-092** 网页纸本用楷体；小程序纸本用宋体。字号规则 25、19 一样。看 `chengyinhub-xcx/pages/playrun/components/run-card/draw.js`；图 `shots/cL2-27.jpg`
- **L2-095** 同一句，网页放大后折三行，小程序两行；其余重排一样。看 `chengyinhub-xcx/pages/playrun/components/run-card/draw.js`；图 `shots/cL2-29.jpg`
- **L2-098** 字和大小一样；网页紧跟在章节下面，小程序靠在卡底，低约 60 像素。看 `chengyinhub-xcx/pages/playrun/components/run-card/index.wxss`；图 `shots/cL2-26.jpg`
手写字体用 `core/fonts.js` 登记的名字，页面把名字传进来。