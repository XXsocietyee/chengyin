# games：十几种小游戏的公用部分、声音、震动（11 条）

先读 `common.md` 全文。你的支：`dice/w100-games`，从 `dice/base-11` 的 4186999af 切。

**归你改的文件**（在 chengyinhub-xcx/pages/playrun/ 或写明的路径下）：components/run-pet-mode/games/**（ask.js 除外）、core/sound.js 只往 SOUNDS 里加行、core/haptic.js。别的文件要动，写进交付单的「要别人接的」，不自己动。

三种小游戏（接、拍、跳）现在 `games/_kit.js` 的 `tone` 是空函数，先把它接上：声音走 `core/sound.js`，照网页 `sfx.js` 的音高和时长，归现在那一个「音频」开关管。

## L5-439 小游戏 · 公共 · 进度圆点
- 网页：一排 12 像素圆点，没得 25% 透明，得了变实，0.25 秒；比大小时左边你、右边它（橙 #ff8a2b）
- 什么时候：除「摇」以外的玩法；网页源码：proto/run/site/pet.js:140、proto/run/site/hands.css:138、proto/run/site/hands.css:140、proto/run/site/hands.css:155
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.wxss:71 12 像素圆点、25% 透明、0.25 秒、它那排橙色都对；二十面骰、数秒、问三种没有进度圆点

## L5-444 小游戏 · 公共 · 拍照中途退出，取景框留在屏幕上
- 网页：四个白角一直在，进别的玩法也还在，要等下一局玩完才没
- 什么时候：「拍」玩到一半点叉；网页源码：proto/run/site/pet.js:136、proto/run/site/pet.js:142、proto/run/site/play3d.js:201、proto/run/site/hands.css:157
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:413 清单写的是网页四个白角留在屏上的毛病；小程序退出就收（按「不要照抄」做的）
- **定了**：同上，先不动。

## L5-446 小游戏 · 公共 · 盖章
- 网页：随身的纸从 12 处放大飞到面前，0.55 秒；第 0.85 秒「啪」盖上第几站的红章，震 60，身子一压，纸往后顿一下；然后才出奖励和按钮
- 什么时候：赢了（「拍」除外）；网页源码：proto/run/site/play3d.js:157、proto/run/site/props.js:26
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:430 0.55 秒飞来、0.85 秒盖章、身子一压都有；盖章那下是中震，网页 60 毫秒（重震档）

## L5-475 小游戏 · 接 · 输
- 网页：被水滴砸：垂头 0.7 秒不能动，少一张，震 60，溅蓝水花；不够七成就输
- 什么时候：没达到；网页源码：proto/run/site/play3d.js:187-193
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/games/catch.js:19 晕 0.7 秒、少一张、重震都有；溅起来的是地面尘色，不是蓝水花

## L5-482 小游戏 · 拍 · 数值
- 网页：它乱摆七种样子（嗅、垂头、背走、侧走、睡、说话、斜背），每次换之后一半机会突然举手看镜头 0.95／0.7／0.52 秒，会响一声
- 什么时候：样例主题没用到；legs.js 里别的路线表用；网页源码：proto/run/site/play3d.js:200-203
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/games/pose.js:4 数值一致，但网页有提示音，小程序里 tone 是空函数，不出声（任务书改动表里没有这一条）

## L5-497 小游戏 · 跳 · 数值
- 网页：从 1 步开始每轮多一步，到 4／5／7 步；它跳的节奏 420／340／270 毫秒；四块各一个音
- 什么时候：样例主题第 5 站；网页源码：proto/run/site/play3d.js:161-167
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/games/hop.js:7 数值一致，但网页有提示音，小程序里 tone 是空函数，不出声（任务书改动表里没有这一条）

## L5-522 小游戏 · 二十面骰 · 数值
- 网页：要 8／11／14 以上（表里可改）；骰子从空中落下，滚 1.7 秒对准那个数
- 什么时候：样例主题没用到；legs.js 里别的路线表用；网页源码：proto/run/site/play3d.js:228-231
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/games/d20.js:4 8/11/14（可配 dc）对得上，也换成了 run-die 的立体二十面骰并跟主题色；「滚1.7秒」由物理决定，读代码量不出

## L5-528 小游戏 · 摇 · 没有能转的地方时
- 网页：东西一动不动，只有它在跳、进度条在长；示范圈画在东西正中
- 什么时候：样例第 8 站大门；网页源码：proto/run/site/play3d.js:149、proto/run/site/play3d.js:171-173、proto/run/src/mock.js:28、proto/run/site/kinds.js:19
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/games/turn.js:27 没有能转的地方时，把手里那块零件摆上去转；网页是东西不动、只有宠物跳
- **定了**：照网页：没有能转的地方时东西不动，只有它在跳、进度条在长。

## L5-530 小游戏 · 投 · 正中盯着看的那张
- 网页：纸在手边上下轻浮，被抓住时跟着手左右
- 什么时候：投的时候；网页源码：proto/run/site/play3d.js:209、proto/run/site/play3d.js:211
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/games/toss.js:32 纸跟手左右有；手边静止不动，只有示范时弹一下，没有上下轻浮

## L5-568 震动 · 盖章
- 网页：[60] 毫秒
- 什么时候：盖章；网页源码：proto/run/site/play3d.js:157
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:430 网页盖章 60 毫秒（重）；小程序 hit 中震

## L5-844 五个宠物可换 · 写死的地方 · 掉的毛是橙色
- 网页：摸它飘的毛 #ff9a3c，比分里它的点 #ff8a2b
- 什么时候：摸、比大小；网页源码：proto/run/site/play3d.js:96、proto/run/site/hands.css:138
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.wxss:3 飘毛颜色按只换了（run-pet/pets.js FUR）；比大小里它那排点固定橙色 #ff8a2b（index.wxss --him），不随宠物换
