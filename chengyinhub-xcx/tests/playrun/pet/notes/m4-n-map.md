# M4-n 网页对照表：路上那一段

连续图在 `../shots/m4-n-*.jpg`，上网页、下小程序，同一串动作、同样的毫秒。两边都套假时钟，米数用网页那一串喂给小程序；都用网页自带的阿蓬图，另外四只没看。
网页出处在 `proto/run/site`，小程序在 `run-pet-mode/`。

| 网页元素 | 出处 | 小程序 | 原来 | 现在 | 图 |
|---|---|---|---|---|---|
| 进来打招呼 | pet.js `face`、play3d.js `mount` | index.js `open`（没改） | 一样 | 一样：网页也是站着打招呼，没有走进来。整屏淡入那 0.3 秒不归这里，没比 | enter |
| 走近了东西由小变大 | play3d.js `road` | leg.js `update` | 每来一次定位挪一点，它一直原地踏步 | 攒够 8 格才挪一截，挪的时刻一样；90、50、24 米、到站四处大小位置一样（20 米就算到了，所以取 24） | far、step |
| 镜头往前挪时它怎么追 | play3d.js `brain`、`go` | run-ground/scene.js（**不归我**） | 落在后头 3.5 秒 | **还差**：网页是跑到镜头前头、0.7 秒就站住。补丁见下 | step、step-patched |
| 快到了闻一闻 | pet.js 168 行 | index.js `react` | 走着就被盖掉 | 站好了闻 2.2 秒，再说「好大一口钟」。网页不说这句，而且常被走路盖掉；验收 5.4 要有，留着 | near |
| 到站站到左边 | play3d.js `arrive` | index.js `road`、`react` | 直接放过去 | 走过去，停的地方差 0.1 格以内。网页斜着走，这边先横后直（同上，镜头那一段在 scene.js） | arrive |
| 到站欢呼 | play3d.js `pend` | index.js `react` | 边走边做 | 站好了欢呼 2.8 秒。网页只闪一下就被走路盖掉，任务书要欢呼，没照抄 | arrive |
| 东西脚下的光圈 | play3d.js `road` | 没改 | 一样 | 一样 | arrive |
| 走到旁边刨 | play3d.js `dig` | index.js `dig` | 位置差半格，走得慢，低头被走路盖掉 | 站的地方一样，低头刨 1.3 秒、扬七次土 | dig、soil |
| 举过头顶、说一句、走回来 | play3d.js `held` | index.js `dig`、`stage` | 先举手再走 | 跳一下就往回走，差 1.6 格停住举手；高低大小一样，整段晚 0.2 秒左右 | dig |
| 点一下收下 | play3d.js `take` | index.js `take`、`stage` | 平着转，落点高 | 竖着打转、先大后小、0.55 秒，和网页一样。**方向不一样**：网页飞去右上角的背包，这里照任务书飞进托盘 | take |
| 甩球 | pet.js `thrower`、play3d.js `throw` | index.js `dragUp`、ball.js | 慢一成多，滚得近 | 快慢、弹、滚一样，全程差不到一格 | ball |
| 追球、叼回来 | play3d.js `fetch`、`back` | index.js `throwBall` | 等 350 毫秒，先算好落点直接去 | 马上追，球到哪儿追到哪儿；叼着的球在肚子上缘，跑回来放下再欢呼 | ball、carry |
| 没捡到 | 网页没有「捡不到」；追到一半拎起来，球就一直丢在远处，按钮也不回来 | index.js `throwBall` | 戳一下球就没了 | 戳一下照样叼回来；拎起来、摸着它，球回到托盘。网页那是毛病，没照抄 | drop |
| 喂饼干 | play3d.js `eat` | index.js `eat`、`stage` | 平着转，偏高 | 翻跟头、升、落、变小都对上了，晚 30 毫秒左右；饼干没有侧面的厚度，只是厚一点的扁圆 | eat |
| 第四块说饱了 | 网页吃完按钮就没了 | index.js `eat`（没改） | 有 | 有，由 comp.test.js 查。网页没有这一步，没法并排 | — |
| 点地走过去、改道 | play3d.js `tap`、`go` | index.js `tapGround` | 圈画在它身上面，大小固定 | 圈贴在地上，近大远小；走的路、转身、脚印、改道一样，差不到半格 | walk、walk-snow、walk-city、walk-space |
| 点远处那样东西 | play3d.js `tap` | index.js `tapGround` | 只说一句 | 说一句，照样朝它走过去 | far-tap |
| 减弱动态 | play3d.js `RM` | 同上 | 球闪一下到远处 | 每件都直接有结果。网页减弱动态时照样走，这边直接到，是全组的约定 | reduced |

## 要别人改的
1. **`run-ground/scene.js` 的 `road()`**：网页里宠物是朝「镜头要去的地方」跑，所以会先跑到前头，再等镜头跟上。现在是镜头挪多少它才欠多少。改法在 `m4-n-scene.patch`（四处，各一行）。我只在拷贝上试过：走一截和网页差不到半格（step-patched），`scene.test.js`、`carry.test.js` 都过。打上以后，到站欢呼会晚一点，等镜头停稳才做；一次跳几十米时它会跑得比网页远。
2. `index.wxml` 的 `rm__ping`、`index.wxss` 的 `.rm__ping`、`index.js` 里 `ping`、`pingGo` 两个字段没人用了，可以删。
3. 走快了扬的土：网页每个脚印一团，scene.js 是按概率出，少一些。

## 没验
- 另外四只；真机；到站以后才刨的那一种（只有代码照抄，没并排看）。
- 三种地面只比了走路。
