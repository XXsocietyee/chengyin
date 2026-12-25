# parts：零件转着看、两种小游戏的声音（19 条）

先读 `common.md` 全文。你的支：`dice/w100-parts`，从 `dice/base-11` 的 4186999af 切。

**归你改的文件**（在 chengyinhub-xcx/pages/playrun/ 或写明的路径下）：components/run-pet-mode/{sprites,parts,toy}.js、games/**、core/sound.js 只往 SOUNDS 里加行；index.* 里只动画头顶那件东西的几行。别的文件要动，写进交付单的「要别人接的」，不自己动。

十七样零件是同一个原因，只改一处；拍一张十七样都在的总图，加一样零件四套各 6 格的连拍，不要十七套图。声音：`games/_kit.js` 的 `tone` 是空函数，接上它，音高和时长照网页 `sfx.js` 和那两种小游戏的源码，归「音频」开关管。

## L5-482 小游戏 · 拍 · 数值
- 网页：它乱摆七种样子（嗅、垂头、背走、侧走、睡、说话、斜背），每次换之后一半机会突然举手看镜头 0.95／0.7／0.52 秒，会响一声
- 什么时候：样例主题没用到；legs.js 里别的路线表用；网页源码：proto/run/site/play3d.js:200-203
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/games/pose.js:4 数值一致，但网页有提示音，小程序里 tone 是空函数，不出声（任务书改动表里没有这一条）

## L5-497 小游戏 · 跳 · 数值
- 网页：从 1 步开始每轮多一步，到 4／5／7 步；它跳的节奏 420／340／270 毫秒；四块各一个音
- 什么时候：样例主题第 5 站；网页源码：proto/run/site/play3d.js:161-167
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/games/hop.js:7 数值一致，但网页有提示音，小程序里 tone 是空函数，不出声（任务书改动表里没有这一条）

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
