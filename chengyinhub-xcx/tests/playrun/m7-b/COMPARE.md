# M7-b 网页对照表 · story-echo、story-side

网页出处都在 `proto/dice-run` 分支的 `proto/run/src/`；小程序文件都在 `pages/playrun/components/` 下的 `story-echo/`、`story-side/`。
截图在 `shots/`：`L2-*.jpg`、`对比度-已完成.jpg` 是总账逐条的对照，`echo-*`、`side-*`、`way-*`、`ink-*` 是每套主题的全貌。

## 做完的站（story-echo）

| 元素 | 网页出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|
| 行首圆记号：同一个圆，四种材料（L2-021） | `dot.js:8`、`echo.js:66` | `dot.js` | 做到 | 同一套画法，5 种情况逐一并排看过 |
| 错几次缺几个口，最多九个 | `dot.js:7`、`dot.js:8` | `dot.js`、`model.js` missesOf | 有差别 | 网页拿全局答错数给每一站画同样的缺口；这里按这一站自己的 `misses`。合同没有逐站的数，没给就是素圆 |
| 一次答对画一整圈 | `dot.js:7`、`dot.js:8` | `dot.js`、`model.js` cleanOf | 有差别 | 网页按全局比例画一段弧；这里这一站一次答对画整圈，不是就不画。同样缺合同字段 |
| 记号位置：行首外 20px，大小 14.85px | `echo.css:6` | `index.wxss` .ec__m .ec__face | 做到 | |
| 记号没画好时 | `echo.js:66` | `index.wxss` .ec__dot | 有差别 | 网页空着；这里先放一个素圆 |
| 玩家的答案，16px 粗 | `echo.css:7`、`echo.js:62` | `index.wxml` .ec__a | 有差别 | 字一样；网页从题里推出答案，这里只认页面传进来的。纸本跟故事页正文用 35rpx |
| 选图题：132×88 的小图，圆角按主题 | `echo.css:8`、`echo.js:63` | `index.wxss` .ec__pic | 做到 | |
| 选图题：「已完成」在图下面，缩进 8px（L2-020） | `echo.css:8`、`echo.css:51` | `index.wxss` .ec__line--pic | 做到 | |
| 「已完成」12px，跟在答案后面 | `echo.css:51`、`echo.js:69` | `index.wxss` .ec__k | 有差别 | 网页透明度 50%，对比度不够；这里 72%，纸本 blue 94%，二十套最低 4.8:1 |
| 没有答案：只剩记号和「已完成」 | `echo.js:64`、`echo.js:69` | `model.js` view | 做到 | |
| 写过的那几句，每句后面接正文 | `echo.js:65`、`echo.js:68` | `index.wxml` .ec__ink .ec__p | 做到 | |
| 断行：在逗号、句号后面换，写满才硬断（L2-022） | `echo.js:15` | `ink.js` wrap | 有差别 | 样例几句断法一样。网页有分词，小程序没有：硬断时可能断在词中间；换来的是能在逗号断的一定在逗号断 |
| 英文字距（L2-022） | `echo.js:13`、`echo.js:11` | `ink.js` measurer | 做到 | 格子按正文字体量。网页第二行开头会多一个空格，这里去掉 |
| 当时怎么断的就怎么断 | `echo.js:19` | `ink.js` layout | 做到 | 放不下才重排 |
| 四种材料：粉笔、墨、撕纸、灯管 | `echo.js:26` | `ink.js` MAT | 有差别 | 网页是 WebGL，这里是二维画布重画：星尘写完后身后那圈淡雾、城市墙上的砖光没有，换成一圈柔光 |
| 星尘写到一半：水雾、亮边、字慢慢显出来（L2-022） | `echo.js:42` | `ink.js` fog damp | 有差别 | 网页写完还要 1.8 秒才干；这里 `p` 到 1 时正好散完，不拖长。没有水面波纹 |
| 停过的地方更浓 | `echo.js:20`、`echo.js:42` | `ink.js` dwell | 做到 | |
| 没写成：最后几个字是印刷体 | `echo.js:37` | `ink.js` cutAt | 做到 | |
| 放得下的最大字号 | `echo.js:23` | `ink.js` fit | 做到 | |
| 画一次存成静态图，换主题重画 | `echo.js:39` | `press.js`、`index.js` _shot | 做到 | |
| 画不出来：显示普通文字 | `echo.js:65` | `index.wxml` .ec__plain | 做到 | |
| 从题里回来，只带走写的那一句 | `echo.js:72` | 无 | 没做 | 要题和故事页一起动，落点算法用 `story-side/carry.js`，接线归页面 |
| 翻回来的章节，做完的站还在 | `echo.js:113` | `HOOK.md` | 没做 | 归故事页接，组件给了数据就能画 |
| 读屏：你写的那一句 | `echo.js:65` | `index.wxml` | 做到 | |
| 读屏：站名、已完成 | `echo.js:67` | `model.js` label | 做到 | |

## 支线、下一章（story-side）

| 元素 | 网页出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|
| 支线几段正文 | `run.js:60`、`run.js:61` | `index.wxml` .sd__p | 做到 | |
| 刚赢来：一句一句浮上来 | `run.js:61` | `index.wxss` .is-on | 做到 | |
| 入口：一行 17px 粗字 | `echo.css:17`、`run.js:63` | `index.wxss` .sd__t | 做到 | |
| 底下那道活的线，四种 | `echo.css:18`、`echo.css:20`、`echo.css:21`、`echo.css:22`、`echo.css:23` | `index.wxss` .sd__ui | 有差别 | 不许新增关键帧，改成过渡来回走，2.6 秒一次。任务书要的「五秒一次、一碰就停」还没改，验收第 13 条没过 |
| 箭头往前探 | `echo.css:19` | `index.wxss` .sd__chev | 有差别 | 同上，跟着线一起动 |
| 点了打开题，只开一次 | `run.js:65` | `index.js` open | 做到 | 发 `open-question`，题由 `q-story` 画 |
| 做完：入口换成回声，后面接一句 | `run.js:60`、`echo.js:67` | `index.wxml` | 做到 | |
| 一章的尽头：名字从底下升上来 | `echo.css:26`、`echo.js:80` | `index.js` _watch、`model.js` rise | 有差别 | 网页每帧算；这里分 21 档、档间 120ms 过渡 |
| 「第 N 章」那一行的颜色：强调色，末世是橙（L2-029） | `base.html:986`、`echo.js:77` | `model.js` eyebrow | 有差别 | 取 `skins` 的 `acc`。纸本 blue（2.71）、末世 white（3.33）看不清，往墨色靠到 4.5 以上，其余十八套原样 |
| 章名 24px 粗 | `echo.js:77` | `index.wxss` .sd__title | 做到 | |
| 滑到底停稳 170ms 就走，一次到底只走一次 | `echo.js:81` | `model.js` arrival | 做到 | |
| 直接点也走 | `echo.js:76` | `index.js` go | 做到 | |
| 走的时候震一下 | `echo.js:81` | `index.js` fireFeel | 做到 | 发 `feel press`，轻重归震动表 |
| 名字走到下一章标题的位置，760ms | `echo.js:84` | `carry.js` | 有差别 | 算法做了，搬字由故事页接 |
| 最后一章尽头的骰子（L2-030） | `echo.js:77`、`echo.css:29` | `story-die` 的 end | 不涉及 | 归 M7-e。这里原来那颗白线骰子去掉了，传 `end` 也不画、不发 |
| 「收下…」：24px 粗，正中在 844 屏的 630（L2-087） | `echo.css:28`、`echo.css:32`、`echo.js:77` | `model.js` takeAt | 做到 | 网页四套主题停稳后都是 630。纸本也不用楷体。字号、折行取 `story-ending` 的算法；`story-ending` 自己那一行现在在 588，高 42px，归 M7-c 改，写在 `HOOK.md` |
| 收下：到底以后再滑一下才走 | `echo.js:81` | `index.js` _settle | 有差别 | 网页要到底 0.6 秒后再动一下手；这里停稳就走 |
| 减弱动态：直接是最后的样子 | `echo.css:33` | `index.wxss` .is-still、`index.js` | 做到 | 事件一个不少 |
| 读屏：支线、进入下一章 | `run.js:63`、`echo.js:77` | `index.wxml` | 有差别 | 收下那一行网页念「查看纪念」，这里念看得见的字 |
| 键盘能选中的描边 | `echo.css:26` | 无 | 没做 | 手机上没有键盘焦点 |
| 等待状态：题打开着不能再点 | `run.js:65` | `index.wxml` .is-gone | 做到 | 箭头收掉，线还在 |
| 空状态：没有支线、没有下一章 | `run.js:49`、`echo.js:76` | `model.js` view | 做到 | 什么都不画、不发 |
