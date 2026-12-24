# M7-aa 网页对照表

网页源码在 `origin/proto/dice-run` 的 `proto/`。图在 `shots/`：每张左网页、右小程序，一行一帧，每格 390×844；网页状态栏、胶囊是网页自己画的。小程序那边是真的故事页走 WebView 那一路，**Skyline 没有拍到**。

| 元素 | 网页出处 | 小程序 | 状态 | 差在哪 |
|---|---|---|---|---|
| 支线题打开，正文淡掉 | `kit/core.js` open（`R.style.transition='opacity .3s'`） | `story/host.js` fold、`index.wxml` 251 | 做到 | 题真的画出来才开始淡，比网页晚一两拍，免得题起不来时一片空 |
| 顶栏那几样淡掉，只留返回 | `kit/core.css:3` `#ph.jn-hd` 0.22 秒 | `index.wxml` 173、2110 | 做到 | 返回按钮换成题外壳自己的，和网页同高；故事页自己那枚原来就高约 6 像素 |
| 关掉、点继续，正文淡回来 | `kit/core.js` leave、done | `story/host.js` fold | 做到 | |
| 写的那句飞回正文 | `kit/core.js` done、`run/src/echo.js` landed | `q-shell/index.js` _fly、`story/reading.js` _sideHome | 有差别 | 网页飞到以后下面先有一份小字的重影，落定时字变小、换字体；小程序飞着时正文先空着，落在同一处、字号不变 |
| 只带走写的那句 | `run/src/echo.js` landed（`_crop`） | `q-story/index.js` at.crop | 做到 | 写了几步的带走整张，网页也是 |
| 飞完，得到的那一行浮上来 | `run/src/run.js` side、grow | `story-side/index.wxss` .sd__gift | 做到 | |
| 落定以后那句的字体 | `run/src/echo.js` INK | `story-echo` | 有差别 | 正文里不是手写体：故事页没把字体名传下去，全部做完的站都这样，#706 已经在改，这里没动 |
| 回复前面的小标题「写上名字」 | `run/src/mock.js` 剧情的段名 | — | 没做 | 接口只回一句回复，没有段名 |
| 翻回前一章，支线、手写、回复、得到的那行都在 | `run/src/run.js` mid、side；`echo.js` settle | `story/place.js` pastAt、`index.wxml` 254 | 做到 | 小程序的前几章铺在上面往上滑，网页是另开那一章；骰子也留着点数 |
| 退出重进还在 | `run/src/echo.js` snap、resume | 同上，字和回复从服务器来 | 做到 | 换了手机没有本机笔迹，按默认断行 |
| 题里返回回到原来那一行 | `kit/core.js` leave | `story/reading.js` _sideBack、`play-look.js` openLeaveConfirm | 做到 | 网页退出后要重做；这里按任务书，走过的步数留着（服务器记着第几步）。写到一半没写完的那一句不留 |
| 重进从章首开始、章名再出场 | `run/src/echo.js` resume → openChapter | `dice-cover.js` _diceTop | 做到 | 小程序仍出一句「从第 N 站继续」的轻提示 |
| 没做完的题不自己弹 | 网页一直要点「我已到达」 | `dice-cover.js` _diceTop | 有差别 | 只有重进时手上那一站要点；后面的站照旧读到就开（L2-019，不在这次里） |
| 点图第一下就开 | `run/src/base.html:4876` hero | `index.js` onStoryTap | 做到 | |
| 图从原位长大 | `base.html:4878` lightbox，spring2(230, 20) | WebView 原来就有；Skyline 是 `story/reading.js` _heroGrow | 做到（WebView）；没验（Skyline） | 四套各帧位置和网页差 0～2 像素 |
| 念到哪段划线 | `base.html:1924` .reading | `index.wxss` 末行、`index.wxml` 258 | 做到 | 逐字出的段原来不划线，补上了 |
| 页面跟到念的那段，停在 38% | `base.html:8252` readAloud | `story/reading.js` _narrFollow、_readTo | 做到 | |
| 念到没做完的站停住 | `base.html:8252`（`card … return`） | 后面的正文本来没铺 | 做到 | |
| 玩家滑过先不跟 | 网页没有这条 | `story/reading.js` _narrHand | 按任务书 | 停 3 秒、正念的那段还在眼前才接着跟 |
| 章首第一段按主题出字 | `base.html:7954` openChapter → revealText | `story/reading.js` _firstFx、_firstGo | 做到 | 和章名同一刻开始；快慢按网页的一倍速 |
| 纸本一段写完再写下一段 | `base.html:5879` paperWrite（PEN_FREE） | `story/reading.js` _penBusy | 做到 | 网页最多等 2.5 秒，长段会叠着写；这里按任务书一直等到写完 |
| 点一下全部写完 | `base.html:5913` | `play-look.js` skipReveal、`story/reading.js` _penSkip | 做到 | |
| Skyline 后面几段的出字 | 同上 | — | 没做 | Skyline 上正文原来就直接是写好的（列表行回收后会空，见 `index.js` 4533 的说明），只补了章首第一段 |
| 减弱动态 | `base.html` RM | 各处都看 `reducedMotion` | 做到 | 有测试；没有出图 |

其它看得见、不归这七条的差别：背景的雾和雨比网页淡，纸本「本章要走」有灰底框，每章多一张「开始阅读」封面，罗盘下没有米数。
