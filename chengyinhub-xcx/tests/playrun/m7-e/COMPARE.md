# M7-e 网页对照表 · story-die

网页出处都在 `proto/dice-run` 分支的 `proto/run/src/`；小程序文件都在 `pages/playrun/components/story-die/`。

| 元素 | 网页出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|
| 骰子挂在指定那一段、段数不够就挂最后一段 | `run.js:50` | `model.js` lineIndex | 做到 | 由页面取段落 |
| 段尾句号换成骰子 | `run.js:52` | `model.js` dropStop | 有差别 | 网页重进页面时没过的那种句号会回来、骰子跟在句号后；这里一直是换掉的，不重排 |
| 句尾是引号、叹号时骰子跟在后面 | `run.js:52` | `model.js` layout | 做到 | |
| 入口骰子 34px，四主题五配色 | `run.js:53`、`run.css:19`、`run.css:22`、`skin.js:15` | `draw.js`、`index.wxss` | 有差别 | 网页会把那一行撑高；任务书要求不撑，这里骰子浮在行里 |
| 骰子不单独掉到下一行 | 网页没保证 | `model.js`、`index.wxml` | 做到 | 新加：和前一个字绑成一格 |
| 点按区向外扩 9px（52px） | `run.css:19` | `index.wxss` .sd__hit | 做到 | 104rpx，320 宽也有 44.4px |
| 歪一下：-16°、12°、-5°、0 | `run.css:19` | `model.js` HINT、`index.js` _wag | 有差别 | 角度和每段时长一样；间隔从 3.4 秒一轮改成露出来 0.6 秒一次、之后每 5 秒一次，一碰就停（业主追加） |
| 减弱动态不歪 | `run.css:24` | `model.js` hintAt | 做到 | 静态主次：那一段里只有它是有颜色的实心物 |
| 露出来宠物说一句，只一次 | `run.js:54` | `index.js` _seen | 做到 | 发 `mid-seen`；延后 700ms 和说话由页面做 |
| 露出来的范围：上 130、下 220 以内 | `run.js:54` | `index.js` _watch | 做到 | |
| 点一下：锁住、变淡 55%、停下不歪 | `run.js:55`、`run.css:20` | `index.js` _open、`index.wxss` | 有差别 | 只在页面改成 opening 之前变淡；opening 时藏住、位置留着（和 dice 组的约定） |
| 点一下震 10ms | `run.js:55` | `index.js` fireFeel | 做到 | 发 `feel tap`，轻重归震动表 |
| 点一下停止朗读 | `run.js:55` | 无 | 没做 | 朗读归故事页，页面收到 `open-roll` 时停 |
| 大骰子从它的位置长出来 | `run.js:56` | `index.js` _open | 做到 | 给 `from`；飞出、飞回由 `run-duel` 画。网页按 390 宽折算，这里给屏幕像素 |
| 掷完原位留下点数，40px | `run.js:46`、`run.js:56`、`run.css:21` | `index.wxml`、`index.wxss` | 做到 | |
| 赢绿、输红；骰子本身红绿就翻白 | `run.css:22`、`run.css:67`、`skin.js:13` | `draw.js` | 有差别 | 对比度不到 3:1 的数字往亮或往暗推了一点；全部 120 处里最低 3.02:1 |
| 幸运金色 | `echo.css:55` | `draw.js` | 有差别 | 网页中间那面是棕色，深字看不清（2.87:1）；换成浅金面，和 M7-d 同一套 |
| 没过：后面接一句，升上来 14px、520ms、延后 250ms | `run.js:56`、`run.js:58` | `index.wxml` .sd__miss | 做到 | |
| 过了：放出支线 | `run.js:56` | `index.js` _tell | 做到 | 发 `side-ready`，支线由 M7-b 画 |
| 重进页面，没过的直接是点数 | `run.js:51` | `model.js` fromRun | 有差别 | 网页重进时不带那句没过的话；这里带着，故事不断 |
| 重进页面，过了的 | `run.js:51` | `model.js` fromRun | 有差别 | 网页只剩支线、没有骰子；任务书要求留点数，这里留 |
| 开局赢来线索又没有支线：没有骰子 | `run.js:51` | `model.js` fromRun | 做到 | 看服务器的 `canRoll` |
| 问要不要重掷时关掉再进来 | 网页没有 | `model.js` fromRun | 做到 | 新加：位置留着、不露点数 |
| 最后一章尽头的骰子 46px，居中 | `echo.js:77`、`echo.css:29` | `index.wxml` .sd-end | 做到 | |
| 尽头那段路 720px，骰子离底 392px | `echo.css:25` | `index.wxss` .sd-end | 做到 | |
| 跟着手指从左边滚进来：-150px、-480°、25% 到 100% | `echo.css:29`、`echo.js:81` | `model.js` rolled、`index.js` _roll | 有差别 | 网页每帧算；这里分 21 档、档间 120ms 过渡，少占主线程。起步 390 宽 -148px，窄屏按比例缩，滚着转的时候离屏边都留够 8 |
| 滑到底停稳 170ms 自动进 | `echo.js:80`、`echo.js:81` | `index.js` arrive | 有差别 | 页面判断「手指滑到底」再调 `arrive()`；组件不自己开，免得重进页面误开 |
| 点了藏住 | `run.js:75` | `index.wxss` .is-hole | 做到 | |
| 尽头骰子的示范 | 网页没有 | `index.js` _plan | 做到 | 新加：停稳以后歪一下，五秒一次 |
| 还有站没到时的提示 | `run.js:72` | 无 | 有差别 | 没轮到就没有入口，点不出那句提示 |
| 结局最后一行后面的骰子 | `echo.css:38` | 无 | 没做 | 归 M7-c `story-ending` |
| 纪念卡、结算上的三颗骰子 | `run.css:23` | 无 | 没做 | 归 M7-d `run-card` |
| 读屏：入口 | `run.js:53`、`echo.js:77` | `index.wxml` | 做到 | 念宠物那句；尽头也念那句，没有就念「进入结局」 |
| 读屏：点数「掷出 N」 | `run.js:46` | `index.wxml` | 做到 | 整段正文另有一份给读屏念，不会一个字一个字念 |
| 键盘能选中的描边 | 浏览器自带 | 无 | 没做 | 手机上没有键盘焦点 |
| 空状态：没轮到、没开掷骰 | `run.js:49` | `index.js` _sync | 做到 | 就是普通正文，句号还在 |
| 等待状态 | `run.css:20` | `index.wxss` | 做到 | 见「点一下」那行 |
