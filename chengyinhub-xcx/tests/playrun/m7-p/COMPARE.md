# M7-p 对照表

网页出处都在 `proto/run/src`。

| 元素 | 网页出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|
| 支线那一行按下去 | base.html:994、1316 | story-side/index.wxss `.sd__go.is-down` | 有差别 | 网页写了缩到 .985，被 1316 行盖掉，按住看不出变化（图里量过）。小程序那行变淡，是 feat 里原有的，留着 |
| 下一章名字、骰子按下去 | 没有 `:active` | story-side `.sd__next.is-down`、story-die `.sd__hit.is-down` | 有差别 | 网页没有反应。小程序名字变淡、骰子后面亮一圈，feat 里原有 |
| 支线做完震一下 | run.js:65 `[20,40,60]` | story-side/index.js，名字 `cheer` | 做到 | 手机只有三档轻重，换成中、重两下。重进不震 |
| 走到了震一下 | base.html:8333 `[30,60,30]` | utils/dice-run.js `ping`、index.js `onComplete`，名字 `arrive` | 有差别 | 网页是自动走路那一屏到头时震；小程序是到站接口回成功时震。原来到站那一轻一重不再叠上去 |
| 手写的字 | echo.js `INK` | story-echo/ink.js | 没动 | 名字对。装好以后重画是 #706 做的 |
| 做完的站点一下 | echo.css:3 `pointer-events:none` | story-echo/index.wxml | 做到 | 网页点不了，小程序也不接 |
| 再走一条线 | base.html:8044 | story/again.js、dice-run.js `again` | 修好 | 网页直接回到选路线；小程序照现有的重玩，服务器准了才开同一条路线的新一局 |
| 骰子露出来 700 毫秒宠物才说话 | run.js:54 | story-die/index.js `_seen` | 做到 | 网页点了、掷完就不说，一样 |
| 恢复球进出时正文安静 | — | — | 没做 | #727 已做 `quiet` |
| 写那句话时顶栏收起 | echo.css:32 `ec-quiet` | — | 没做 | 在结局那一屏，结局有人在重做 |
| 换到普通页面演 | 网页没有 | story/dice-visit.js | 做到 | 只在模拟器的 Skyline 会走；真机默认在故事页 |
| 纸本正文楷体 | base.html「CY WenKai」 | utils/paper-font.js | 有差别 | 只给开了掷骰的纸本。没开的不变 |
