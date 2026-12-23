# M7-c 结局 · 网页对照表

网页源码在 `origin/proto/dice-run` 的 `proto/run/src/`。小程序文件都在 `components/story-ending/`。

| 元素 | 网页出处 | 小程序 | 结果 | 差在哪 |
|---|---|---|---|---|
| 玩家写过的最后一句（只认主线，不认支线） | echo.js:55 | model.js fromRun | 做到 | 来源换成服务器的 run.echo |
| 那句话单独占一屏 | echo.js:91、echo.css:31 | index.wxml se__solo | 做到 | 浮在故事流上面，不在流里 |
| 手写笔迹，四种材料 | echo.js:11-52 | draw.js + deps.js | 有差别 | 画法归 M7-b。仓库里现在是替身（只有字，没有材料）；截图用的是 dice/m7-b 分支上的真笔 |
| 字号自己撑大 | echo.js:92 | model.js soloBox、draw.js | 做到 | 下限从 24 放到 15，长句子不越屏 |
| 当着你的面再写一遍 | echo.js:42、96 | flow.js ink、index.js _startInk | 有差别 | 原型 1.5～5.2 秒，这里 0.6～1.4 秒，为了 4 秒内能点 |
| 停顿按当时的来 | echo.js:42 | said.dwell 传给 ink.js | 做到 | 停顿的画法归 M7-b |
| 遗憾：最后几个字没写成 | echo.js:37、92 | draw.js cut | 做到 |  |
| 开写前先静 0.9 秒 | echo.js:96 | flow.js lead | 有差别 | 压到 0.12 秒 |
| 写完停一下，自己带到下面 | echo.js:95 | flow.js hold、drift | 有差别 | 原型停 2.4 秒、滚 2.6 秒；这里停 0.65 秒、让开 0.6 秒 |
| 玩家先动手就不再自己带 | echo.js:93 | flow.js touch | 做到 |  |
| 那句话跟着滚动慢走、变淡 | echo.js:93 | index.wxss se__solo | 有差别 | 同样上移三成多并变淡，但是一次过渡，不逐帧跟手：省掉每帧 setData |
| 往回滑能再看到那句话 | echo.js:91（在流里） | flow.js swipe | 有差别 | 不带 part 时最后一屏往下拉就回来；分两段演时回不去，故事里那一站还有这句 |
| 那一屏收起顶栏、罗盘等 | echo.js:91、echo.css:32 | HOOK.md act drift | 没做 | 归页面，组件只报时机 |
| 断句，一句一行 | echo.js:87 | model.js split | 做到 | 和原型逐字比过 |
| 最多四句、九十六字，多的回正文 | echo.js:90 | model.js last、overflow 事件 | 有差别 | 原型只拆最后一段；这里几段一起拆，所以遗憾那版会多出前面几句 |
| 长短均匀的换行 | echo.css:35 text-wrap | model.js wrap | 做到 | 小程序没有 balance，自己算 |
| 字号 21 / 27，长文 18.5 / 23，遗憾 21 / 19 | echo.css:35、37 | model.js stack | 做到 | 放不下才缩，最小 15 |
| 圆满收在中间 | echo.css:36 | index.wxss se__body | 做到 |  |
| 遗憾靠左，越散越远 | echo.css:37、53 | model.js stack mt | 做到 |  |
| 最后几行和入口在同一屏 | echo.css:53 | model.js last | 做到 | 五种屏都不滚动 |
| 每一行出来的样子 | base.html 正文显形 | index.wxss se__p | 有差别 | 原型按主题逐字显形；这里四主题都是逐句淡入上移，为了 4 秒 |
| 结尾那颗骰子跟在最后一句后面 | echo.js:90、run.js:46 | index.wxml se-die、draw.js | 做到 | 画法归 M7-d，现在是替身 |
| 骰子颜色：赢、输、幸运 | run.css:22、echo.css:55 | deps.die | 做到 | 只认服务器给的 ok / lucky |
| 没掷过：没有骰子 | echo.js:90、run.js:79 | model.js normalize | 做到 | 合同里的 plain 掷过也不放 |
| 收下纪念那一行字 | echo.js:77 | index.wxml se__take | 做到 | 点按区高 56 |
| 那行字升上来变亮 | echo.js:81、echo.css:26 | index.wxss se__take | 有差别 | 原型跟着滚动，这里到点自己升上来 |
| 到底以后再推一下也算收下 | echo.js:79-81 | flow.js swipe | 做到 | 到底停 0.6 秒以后才算 |
| 按下去震一下 12ms | echo.js:81 | feel press | 做到 | 组件只报名字 |
| 那行字自己走到纪念卡标题的位置 | echo.js:84、run.js:73 | — | 没做 | 要纪念卡页配合接住位置，两个组件之间的事，得由页面或 M7-d 定接法 |
| 五秒没动再示范 | 网页没有（RULES 第 8 节第 3 条） | flow.js HINT_MS | 做到 | 一碰就停，重新数五秒 |
| 点一下快进 | 网页只加快写字（echo.js:93） | flow.js tap | 做到 | 直接到最后的样子 |
| 减弱动态 | echo.js:94、echo.css:33 | flow.js timeline reduced | 有差别 | 那句话直接写好，停 1.8 秒换到最后一屏，不动、不示范；没有直接跳过那句话 |
| 关掉再回来 | echo.js:119 resume | data.still、page.resumed | 做到 | 直接最后的样子 |
| 没写过话 | echo.js:91 | index.js _lay | 做到 | 没有第一屏 |
| 笔借不到时用普通字 | echo.js:94、96 | index.wxml se__plain | 做到 |  |
| 等待状态 | 网页没有 | — | 做到 | 没有结局数据时不显示，等页面给 |
| 读屏：你写的那句 | echo.js:91 | se__solo aria-label | 做到 |  |
| 读屏：骰子点数、收下按钮 | run.js:46、echo.js:77 | se__p、se__take aria-label | 做到 | 点数并在最后一句里念 |
| 宠物站在右下角 | pet.js | — | 没做 | 归 M4，位置已留出 |
| 结局的图和标题 | base.html、echo.css:32 .chh | — | 没做 | 归故事流原有版式 |
