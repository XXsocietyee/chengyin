# things：路尽头的东西和零件（23 条）

先读 `common.md` 全文。你的支：`dice/w100-things`，从 `dice/base-11` 的 4186999af 切。

**归你改的文件**（在 chengyinhub-xcx/pages/playrun/ 或写明的路径下）：components/run-pet-mode/{move,parts,sprites,toy,art}.js。别的文件要动，写进交付单的「要别人接的」，不自己动。

## L5-349 宠物模式 · 路尽头的东西 · 大钟 怎么动
- 网页：平时走真实时间；敲时铜钟晃，慢慢停
- 什么时候：玩小游戏、点它、平时；网页源码：proto/run/site/props.js:34-35
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/move.js:25 敲时铜钟只往一边摆一下 0.35 秒就回来；网页是晃、慢慢停。走真实时间有

## L5-367 宠物模式 · 路尽头的东西 · 梧桐树 怎么动
- 网页：树冠轻轻摆
- 什么时候：玩小游戏、点它、平时；网页源码：proto/run/site/props.js:44
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/move.js:22 动法表 HOW 里没有 tree，树冠这一层拆出来了但一直不动

## L5-377 宠物模式 · 路尽头的东西 · 老船 怎么动
- 网页：船身轻晃，烟囱冒三团烟
- 什么时候：玩小游戏、点它、平时；网页源码：proto/run/site/props.js:49
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/move.js:32 三团烟有，船身不晃

## L5-381 宠物模式 · 路尽头的东西 · 套娃 怎么动
- 网页：轻轻左右晃；说话时左右摇、小跳
- 什么时候：玩小游戏、点它、平时；网页源码：proto/run/site/props.js:52-56
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/move.js:22 动法表里没有 doll：不左右晃、说话时也不摇不跳，只有点中时缩一下

## L5-389 宠物模式 · 路尽头的东西 · 没配过的线
- 网页：按题型给默认：拍照站给相机／胶卷／拍；岔路站给信筒／邮票／投 6 个；其余给大门／门环／敲
- 什么时候：路线表里没有；网页源码：proto/run/site/legs.js:16-18
- 小程序上一遍看到的： 宠物模式只按服务端逐站配置摆东西，没配的站没有按题型给默认的相机/信筒/大门
- **定了**：没配过的站照网页按题型给默认：拍照站相机／胶卷／拍，岔路站信筒／邮票／投 6 个，其余大门／门环／敲。只管画什么、玩什么，不改服务器给的到站和奖励。

## L5-391 宠物模式 · 路尽头的东西 · 其他路线的配法表
- 网页：另有 5 条路线的表，共 46 站；这些路线不在这份原型里，现在没有被调用
- 什么时候：别的路线；网页源码：proto/run/site/legs.js:9-15
- 小程序上一遍看到的： 小程序和服务端都没有这 5 条路线 46 站的表（网页原型里也没被调用）
- **定了**：五条真实路线的表不进公开仓库。不做，写进「要问的」。

## L5-410 宠物模式 · 缺的零件 · 摇把（crank）
- 网页：铜摇把加木柄；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题第 3 站；网页源码：proto/run/site/props.js:65
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看
- **定了**：十七样零件同一个做法：举在头顶时转着给你看。优先用现有图做出厚度和转动（不加新图，包已经满了）；看着假就写进「要问的」并给连拍。

## L5-411 宠物模式 · 缺的零件 · 电键帽（knob）
- 网页：黑色圆键帽加铜杆；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题第 1 站；网页源码：proto/run/site/props.js:66
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-412 宠物模式 · 缺的零件 · 指针（hand）
- 网页：铁指针，尖头菱形；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题第 6 站；网页源码：proto/run/site/props.js:67
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-413 宠物模式 · 缺的零件 · 麻绳（rope）
- 网页：一盘黄麻绳，绳头翘起；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题第 5 站；网页源码：proto/run/site/props.js:68
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-414 宠物模式 · 缺的零件 · 铜翅膀（wing）
- 网页：一只铜翅膀，五片羽；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题没用到；别的路线表用；网页源码：proto/run/site/props.js:69
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-415 宠物模式 · 缺的零件 · 胶卷（film）
- 网页：黄色胶卷筒，拉出一截；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题没用到；别的路线表用；网页源码：proto/run/site/props.js:70
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-416 宠物模式 · 缺的零件 · 镜头（lens）
- 网页：铜圈玻璃镜头；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题没用到；别的路线表用；网页源码：proto/run/site/props.js:71
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-417 宠物模式 · 缺的零件 · 邮票（stamp）
- 网页：绿底圆图邮票；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题第 4 站；网页源码：proto/run/site/props.js:72
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-418 宠物模式 · 缺的零件 · 铜钥匙（key）
- 网页：铜钥匙；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题第 8 站；网页源码：proto/run/site/props.js:73
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-419 宠物模式 · 缺的零件 · 门环（ring）
- 网页：铜球挂门环；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题没用到；别的路线表用；网页源码：proto/run/site/props.js:74
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-420 宠物模式 · 缺的零件 · 梧桐叶（leaf）
- 网页：橙黄梧桐叶；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题没用到；别的路线表用；网页源码：proto/run/site/props.js:75
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-421 宠物模式 · 缺的零件 · 灯泡（bulb）
- 网页：发暖光的灯泡；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题第 7 站；网页源码：proto/run/site/props.js:76
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-422 宠物模式 · 缺的零件 · 水桶（bucket）
- 网页：带铁箍的小木桶；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题没用到；别的路线表用；网页源码：proto/run/site/props.js:77
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-423 宠物模式 · 缺的零件 · 毛笔（brush）
- 网页：木杆毛笔；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题第 2 站；网页源码：proto/run/site/props.js:78
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-424 宠物模式 · 缺的零件 · 发条钥匙（windkey）
- 网页：双环发条钥匙；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：只有 kinds.js 用，现在没有被调用；网页源码：proto/run/site/props.js:79
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-425 宠物模式 · 缺的零件 · 唱针（needle）
- 网页：钢针加铜座；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：只有 kinds.js 用，现在没有被调用；网页源码：proto/run/site/props.js:80
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看

## L5-426 宠物模式 · 缺的零件 · 旧硬币（coin）
- 网页：铜钱，中间方块；头顶上转着给你看、托盘圆钮 64、背包格子里都是它
- 什么时候：样例主题没用到；别的路线表用；网页源码：proto/run/site/props.js:81
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:160 图、名字、托盘里的圆钮都有（图只在 tools/run-assets 里核到，线上图床连不上没核），但举在头顶时是一张静图，不像网页那样转着给你看
