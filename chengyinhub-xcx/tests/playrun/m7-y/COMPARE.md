# M7-y 网页对照表 · 章底、换章、还差一站

网页出处在 `proto/dice-run` 的 `proto/run/src/`。小程序是浏览器里画的真 `pages/play`，不是真机。
截图：`node tests/playrun/m7-y/shoot.js --tool <m7-n 的 tests/playrun/m7-n>`。

| 元素 | 网页出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|
| 章底两行字：「第二章 · 路线名」、下一章的名字 | `echo.js:77` | `playrun/story/way.js` `_way`，`pages/play/index.wxml:366` | 做到 | 四套主题并排看过，位置差约 2px |
| 序号写「第二章」 | `base.html:4683` | `way.js` chapterNo，`index.wxml:2116` plim.no | 做到 | 骰子主题里章名、前几章的章名一起换；没开的还是「第 2 章」。网页第十一章起写数字，这里写「第十一章」 |
| 名字跟着手指升上来 | `echo.js:81`、`echo.css:26` | `story-side` | 有差别 | 网页每帧算，这里 21 档加 120ms 过渡（M7-b 就是这样） |
| 到底停稳 170ms 自己进，滑回去不进，只进一次 | `echo.js:81` | `story-side/model.js` arrival | 做到 | |
| 直接点名字也进 | `echo.js:77` | `way.js` `_wayGo` | 做到 | |
| 弹层、题开着不进 | `echo.js:80` | `way.js` covered | 做到 | |
| 章底后面不留白 | `echo.css:25` | `index.wxml:367` | 做到 | 结尾那颗骰子后面也去掉了：原来滑到底它被顶到顶栏下面，点不到 |
| 走的时候震一下 | `echo.js:81` | `story-side` feel | 做到 | 轻重归震动表；没上真机 |
| 不停在地图、封面上，不散字 | `run.js:71` | `way.js` `_wayGo` | 做到 | 骑行、第几章完成、章节门、章首入场、散字都不放 |
| 名字走到新标题，760ms，(.5,0,.15,1) | `echo.js:84` | `way.js` `_wayLand`，`story-side` sd__fly | 有差别 | 起飞前名字在原地多停约 0.1 秒，等新标题落定。只拍了星尘三帧 |
| 新标题的位置 | `base.html:4807` | `index.wxml:254` chapter-cur | 有差别 | 网页新开一页，标题在屏幕偏中（离顶约 354px）；小程序前几章接在上面，停那么低会露出上一章的字，所以停在顶栏渐隐下面（约 214px），飞的路更长 |
| 新一章的正文 | `base.html:7990` | 原有显形 | 有差别 | 小程序第一段和站点清单先出来，名字飞过时会叠一下；网页也叠，叠的字少一些 |
| 减弱动态：直接换 | `echo.js:84` quick | `way.js` | 做到 | |
| 路上那颗没掷：不自己进 | 网页没有 | `way.js` hold | 任务书加的 | 名字还在，点它能走 |
| 后面没有正文的章也停在章底 | `base.html:4824` | `way.js` `_wayHold` | 做到 | 原来一做完就自动换章 |
| 「还有一站没到：站名」 | `run.js:72` | `way.js` `_wayMiss` `_wayTell` | 做到 | 并排看过 |
| 它的入口：最后一章尽头的骰子 | `echo.js:76` | `index.wxml:364` | 有差别 | 只在最后一章讲到底、这条路还没走完时提前露出。「轻点 · 去下一站」留在它上面，不然没有路去那一站 |
| 尽头的骰子滑到底自己掷 | `echo.js:81` | 无 | 没做 | 任务书没写；`story-die` 的 `arrive()` 有，页面没调，现在要点 |
| 写的那句飞进故事 | `echo.js:72` | 无 | 不归这份 | 组长在 `dice/m7-flow` 做 |
| 读屏：进入下一章 | `echo.js:77` | `story-side` | 做到 | 飞着的那两行不念 |
| 没有下一章 | `echo.js:76` | `way.js` `_way` | 做到 | 不画、不发 |
