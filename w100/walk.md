# walk：走路、到站、球、挖土（14 条）

先读 `common.md` 全文。你的支：`dice/w100-walk`，从 `dice/base-11` 的 4186999af 切。

**归你改的文件**（在 chengyinhub-xcx/pages/playrun/ 或写明的路径下）：components/run-pet-mode/{cam,leg,ball,words,pluck,reward}.js、index.* 里走路、到站、底下一排、挖土那几段。别的文件要动，写进交付单的「要别人接的」，不自己动。

## L5-254 宠物模式 · 底下一排 · 球
- 网页：52 圆；扔出去时按钮淡出 0.2 秒，叼回来再出现
- 什么时候：没在玩小游戏时；网页源码：proto/run/site/pet.js:133、proto/run/site/hands.css:105-107、proto/run/site/hands.css:128-129、proto/run/site/hands.css:183-184
- 四套：{"stardust": "红白皮球，不发光", "paper": "米白纸团色球，有投影", "survival": "雪球，灰蓝投影", "cyber": "粉色霓虹球，外发光 18 像素"}
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.wxml:22 四套各用自己的球图、52 圆；扔出去时球直接拿掉，没有 0.2 秒淡出（发光在不在图里没看到）

## L5-256 宠物模式 · 底下一排 · 球在空中和落地
- 网页：抛物线，落地弹起一半，扬起一小团；太空里重力只有三分之一
- 什么时候：抛出后；网页源码：proto/run/site/play3d.js:138
- 四套：{"stardust": "飘得久，没有影子", "paper": "正常重力，有影子", "survival": "正常重力，有影子", "cyber": "正常重力，有影子"}
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/ball.js:3 抛物线、弹起、太空重力三分之一都有；网页星尘没有影子，小程序场景图上有影子

## L5-264 宠物模式 · 底下一排 · 到站后圆钮跳动
- 网页：每 1.5 秒：跳 9 像素歪 −7 度，再跳 4 像素歪 5 度；外圈 3 像素强调色
- 什么时候：到站、还没玩；网页源码：proto/run/site/hands.css:152-153
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.wxss:56 网页每 1.5 秒重复跳 9 像素歪 −7 度再跳 4 像素歪 5 度；小程序 0.9 秒、只跳两次、只上移 9 像素、不歪（外圈有）

## L5-312 宠物模式 · 地面 · 立体字
- 网页：14 层叠出厚度，正面和侧面两色，笔画有受光边；雪地里字顶有积雪
- 什么时候：数字、没有模型的名字；网页源码：proto/run/site/play3d.js:17-25
- 四套：{"stardust": "#f6f3e6 侧 #7d83ad", "paper": "#2a1d12 侧 #8d6c45，马善政体加粗描边", "survival": "#17263b 侧 #4f6a87，顶上积雪", "cyber": "#f5f7fb 侧 #73839d"}
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/words.js:11 厚度、颜色、积雪都有；纸本字体是 CyWenKai／楷体，网页是马善政
- **定了**：字体：网页纸本是马善政。看 core/fonts.js 有没有；没有就量加它要几 KB（只收用到的字），写进「要问的」，先不加。

## L5-314 宠物模式 · 地面 · 减弱动态
- 网页：飘的东西不动、镜头不起伏、字直接立好、身子不压不跳；但走路的位移、星空转、点地圆圈、手势示范仍在动
- 什么时候：减弱动态；网页源码：proto/run/site/play3d.js:70、proto/run/site/play3d.js:74、proto/run/site/play3d.js:123、proto/run/site/play3d.js:127、proto/run/site/play3d.js:134
- 小程序上一遍看到的：pages/playrun/components/run-ground/scene.js:235 飘物停、字直接立好、身子不弹；但网页减弱动态下点地圆圈仍在，小程序 halo 直接不画，走路也瞬移

## L5-317 宠物模式 · 远近 · 远处发雾
- 网页：70 以外开始融进天色；写着名字的牌子远了会淡
- 什么时候：没到站；网页源码：proto/run/site/play3d.js:34、proto/run/site/play3d.js:122
- 小程序上一遍看到的：pages/playrun/components/run-ground/fx.js:8 东西 70 以外发雾有；写着名字的立体字牌（words.js）远了不淡

## L5-318 宠物模式 · 远近 · 它离你多远
- 网页：平时：地平线在 20%、脚在 99%、身高 232、居中；聊天：44%、150、靠左 30%；到站：身高 186、靠左 29%；小游戏另算。中间都缓动
- 什么时候：换状态；网页源码：proto/run/site/play3d.js:54、proto/run/site/play3d.js:120
- 小程序上一遍看到的：pages/playrun/components/run-pet/space.js:22 到站靠左 29%、身高基数 232/186 对得上；地平线和脚的位置改成按底下按钮算（不是 20% 和 99%），聊天态 44%/150 没有单独的站法

## L5-320 宠物模式 · 远近 · 到站
- 网页：东西一下拉近到面前 27 处，它欢呼 1.5 秒；零件还没挖就先去挖；东西脚下每 1.5 秒扩一圈，直到开玩
- 什么时候：剩 20 米；网页源码：proto/run/site/play3d.js:63、proto/run/site/play3d.js:66、proto/run/site/play3d.js:157、proto/run/site/pet.js:170
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:197 拉近到 27、先挖再欢呼有；欢呼是 2.8 秒不是 1.5 秒，东西脚下每 1.5 秒扩一圈没有

## L5-323 宠物模式 · 远近 · 到站后点东西不能开始
- 网页：到站时画面处在「到站」状态，点东西的代码第一句就退出，只能按右下那颗零件圆钮。写好的「点东西就开始」走不到
- 什么时候：到站；网页源码：proto/run/site/play3d.js:101、proto/run/site/pet.js:127、proto/run/site/pet.js:129、proto/run/site/pet.js:134
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:308 网页到站后点东西开始不了、只能按圆钮；小程序点东西和点圆钮都能开始（像是修了网页的毛病）
- **定了**：现在点东西和点圆钮都能开始。总负责还没定，先不动，写进「要问的」。

## L5-340 宠物模式 · 挖土 · 拿走零件
- 网页：点它或按住它都算拿：零件 0.55 秒打着转飞向右下，震 15-25，两声
- 什么时候：举着时点它；网页源码：proto/run/site/play3d.js:67、proto/run/site/play3d.js:93、proto/run/site/play3d.js:97、proto/run/site/play3d.js:139
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:204 点或按住能拿、0.55 秒打转飞走；飞向右上（目标高度是屏高 17%），网页飞向右下；只震一次、没有两声

## L5-341 宠物模式 · 挖土 · 得到零件的卡
- 网页：右上滑出「获得 零件名 / 第 N 站用 · 已装进背包」，2.6 秒；背包满（6 格）写「背包满了，先放在待领取」
- 什么时候：拿到零件；网页源码：proto/run/site/pet.js:137、proto/run/src/base.html:8459-8460
- 小程序上一遍看到的：pages/play/utils/dice-pet.js:127 「获得」提示只有「第 N 站用」，没有「· 已装进背包」，背包满也不写「先放在待领取」

## L5-343 宠物模式 · 挖土 · 挖到一半被打断
- 网页：挖的时候点地面、来回蹭它、拎它、抛球、喂饼干或它突然要嗅要说话（轻点一下不算），这次挖土取消而且不会再来；到站后没有零件、没有开始按钮，这一站的小游戏玩不了，只能回故事
- 什么时候：挖土时碰它；网页源码：proto/run/site/play3d.js:64、proto/run/site/play3d.js:71、proto/run/site/play3d.js:81、proto/run/site/play3d.js:93、proto/run/site/play3d.js:96、proto/run/site/play3d.js:101、proto/run/site/play3d.js:154-156、proto/run/site/pet.js:134
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:204 网页挖到一半被打断就取消且玩不了（清单记「不要照抄」）；小程序点它、拎它、扔球不打断
- **定了**：同上，先不动。

## L5-550 震动 · 抛出球
- 网页：8 毫秒
- 什么时候：抛出球；网页源码：proto/run/site/pet.js:133
- 小程序上一遍看到的： 只在手指按上球时震一下（tick），甩出去那一下没有单独的震

## L5-556 震动 · 拿走零件
- 网页：[15, 30, 25] 毫秒
- 什么时候：拿走零件；网页源码：proto/run/site/play3d.js:67
- 小程序上一遍看到的：pages/playrun/components/run-pet-mode/index.js:217 网页 [15,30,25] 两下；小程序一下中震
