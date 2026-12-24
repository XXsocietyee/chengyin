# 整屏对照（M7-n）

> 这张表是 12-23 晚上拍的，之后故事页改过很多轮，差别以新拍的为准。只搬了工具和表，72 张图在 PR #639 里。

图用 `node shoot.js` 现拍（放 `shots/`），左网页、右小程序真的 `pages/play`，390 × 844。

拍的是 `story-real` f22dcd746 + `feat/dice-run` 9f07f5667 + `questions-integ` 3c418148c + `pet-integ` 35f39a865 + `dice-integ` 109dec1e1，在临时目录合好再拍（`node shoot.js --with all`），没有推这份合并。
拍完以后 `story-real` 到了 47cfa222e，抽拍末世四张（01、10、11、14）：除了总表第 7 条已经改好，别的都还在。
不带 `--with` 拍到的是 `story-real` 自己：`run-duel/parts.js` 和 `run-duel/index.json` 还接着 `./stub/`，所以骰子是平面的、宠物是橙色方块。

## 第一张图的四样

| 问题 | 原因 | 现在 |
|---|---|---|
| 骰子走平面退路 | 不是浏览器拿不到 WebGL。`story-real` 的 `run-duel` 接的是替身，替身的场景 `gl` 写死是空的 | 合上 `dice-integ` 就是立体的 |
| 宠物是方块 | 同上，`run-duel/stub/ground` 画的就是方块。图从原型的 `site/pet` 缩出来，按图床地址映射 | 真图，只有阿蓬一只 |
| 没有底图 | 掷骰时 `run-duel` 的 `.dz` 铺了一层不透明的底，盖住了故事页。`dice-integ` 里去掉了 | 星点、雨丝、纸的暗角、城市照片都露出来了。星云、纸纹、雷暴的天色仍然没有，见下面第 1 条，是产品没画 |
| 没有顶栏 | 页面有，被同一层底盖住了 | 有了 |

## 截图画不出，别当成差别

- 手机状态栏、右上角胶囊：微信自己画的。每张图下面也写了。
- 地图、视频、相机、弹层（`page-container`、`root-portal`）：截图里是空的。
- 图床和线上字体连不上：宠物图、毛笔字、文楷用原型目录里的同一份。宠物只有阿蓬，另外四只没拍。
- 浏览器画的，不是 Skyline。

## 每一张都有的差别

| # | 元素 | 网页出处 | 小程序文件 | 差在哪 | 归谁 |
|---|---|---|---|---|---|
| 1 | 主题底图 | `site/index.html` 的 `canvas.world` | `pages/play/index.wxml:249`、`utils/play-look.js:87` | 星云、纸纹、雷暴的蓝天都没有。`worldBg` 永远是空的：烘底图的代码 12-20 当没人用删掉了，只剩星点、雨丝和暗角 | 故事页 |
| 2 | 城市底图 | 同上 | `utils/play-look.js` `_syncCityFrame` | 小程序铺路线自己的章节图，网页铺夜城。样例的章节图是格子画，所以右边是黄格子。这是写明的规则，不是坏了；要不要跟网页一样由组长定 | 故事页 |
| 3 | 纸本的圆按钮 | `site/index.html` `.tophd .cb` | `pages/play/look-tokens.wxss:55` | 默认纸本是深色纸，按钮却是浅底浅字，箭头和背包看不清。网页是深底 | 故事页 |
| 4 | 顶栏右边 | `site/index.html:646` `.hud2` | `pages/play/index.wxml` 顶栏 | 少阿蓬头像那一颗；罗盘下面少「本章走完」和纸本的三枚章 | 故事页 |
| 5 | 站数「3/8」 | 同上 | 同上 | 网页是无衬线粗体，右边出的是衬线（纸本、末世是等宽）字。浏览器没有那款字体时的退路，**以真机为准** | 截图 |
| 6 | 写过的话 | `src/echo.js` `INK` | `pages/play/index.wxml` 里的 `story-echo`、`story-side`；`run-stage` 的 `story-ending`、`run-card` | 网页是毛笔字，右边是普通黑体，字还挤在一起。这几个组件要页面传 `font`，没人传 | 故事页、run-stage |

| 7 | 末世的强调色 | `src/skin.js` | `pages/play` 样式变量 | 站数底下那条进度右边是紫的，网页是橙的。**拍完以后 #650 合进来，已经是橙的**，图还是合之前的 | 已改 |

## 逐张

| 图 | 差在哪 | 小程序文件 | 归谁 |
|---|---|---|---|
| 01 开局等着掷 | 网页掷骰时收起罗盘、站数、背包这一行（`src/run.css:29`），右边还在，和气泡挤在一起 | `pages/play/index.wxml` 顶栏 | 故事页 |
| | 两行大字高 34，压到骰子下沿：右边多让了手机底部的横条，网页那边没有横条 | `run-open/index.wxss:6` | run-open |
| | 标题右边多「· 最后一夜」，网页开局只写主题名 | `pages/play/index.wxml` 顶栏 | 故事页 |
| 02 开局掷出来 | 那一行没有全收起，只变淡；骰子停的位置两边不同，网页每套主题自己也不同，不算差别 | 同上 | 故事页 |
| 03 领线索 | 纸条和按钮高 34，原因同 01。骰子停的位置同 02，不算差别 | `run-open` | run-open |
| 04 分点 | 数字、横条、按钮高 34。阿蓬被切掉左半边，网页完整 | `run-points`、`run-duel` | run-points、run-duel |
| 05 读正文带角落宠物 | 做完的站网页写站名「渡口」「末班船」，右边只有「已完成」 | `story-echo/index.wxml` | story-echo |
| | 圆记号网页挂在字的左外侧，右边占了字的位置 | `story-echo/index.wxss` | story-echo |
| | 正文下面多一块「轻点 · 去下一站 登记簿上的四个人」，被阿蓬压住一角。网页没有这块，下滑就到下一章 | `pages/play/index.wxml:366` | 故事页 |
| 06 路上骰子等着掷 | 气泡盖住站数和背包，原因同 01 | `pages/play/index.wxml` 顶栏 | 故事页 |
| | 加成少了两样一起做成的事。假服务器这一局没有记 `deeds`，**是样例的差别**；但图标也没人传（`data.icons`），有了也只会出爪印 | `run-stage/index.js` 的 `page.icons` | 故事页 |
| 07 掷骰整屏 | 顶栏那一行变淡没收起。光的样子不同是因为不是同一刻，要比动作得看连续几张，这里没拍 | 同 01 | 故事页 |
| 08 掷完回正文 | 网页背包上有「1」，提示拿到了线索，右边没有 | `pages/play/index.wxml` 顶栏 | 故事页 |
| | 点数 22 和 20 不同，是带的东西不同，**样例的差别** | | |
| 09 支线入口 | 网页下面接着露出「第二章 簿子上的名字」，右边是「轻点 · 去下一站」那一块。`story-side` 会画下一章的名字，页面没传 | `pages/play/index.wxml` 的 `story-side` | 故事页 |
| **10 支线题开着** | **正文、骰子、顶栏全没藏，和题叠在一起，看不清题。** `q-shell/HOOK.md:34` 要求故事页藏字。藏字的开关只认站点的题（`quiz.veil && playKit.quiz`），支线题走 `run-stage`，`story/host.js:17` 的 `VEIL` 里没有 `quiz` | `pages/playrun/story/host.js`、`pages/play/index.wxml:251` | 故事页 |
| | 返回键叠了两个 | 同上 | 故事页 |
| 11 支线做完 | 写过的话不是毛笔字，见总表 6；末世那张多一条白底 | 同总表 6 | 故事页 |
| 12 结尾骰子 | 气泡两边的话不同：这一刻网页已经换到下一句。支线的图标网页是信封，右边是爪印，没人传 `data.icons` | `run-stage/index.js` 的 `page.icons` | 故事页 |
| 13 结局 | 网页整屏只剩那句话，右边顶栏还在 | `pages/play/index.wxml` 顶栏 | 故事页 |
| | 那句话写完只停约 0.65 秒就走，网页约 2.4 秒，来不及看 | `story-ending/flow.js` `timeline` 的 `hold` | story-ending |
| 14 纪念卡正面 | 上面少「通关」「收下最后一张签」，卡片顶到了顶栏里。组件认 `kicker`、`take`，页面没传 | `pages/play/utils/dice-run.js:34` 的 `page.card` | 故事页 |
| | 卡上少地名、结局名：组件认 `place`、`endingName`，页面没传。日期带了钟点，网页是「2026.12.23」。三颗点数不同是**样例的差别** | `pages/play/utils/dice-run.js:34`、`run-stage/engine/dress.js` | 故事页、run-stage |
| | 按钮「分享」「这一趟的记录」，网页是「生成分享卡 · 发朋友圈」「看这一趟的记录」 | `run-card` | run-card |
| 15 宠物模式 | 没有返回键和「阿蓬」标题，左上角换成「故事 / 阿蓬」两段的开关；没有罗盘、站数、背包、设置 | `run-pet-mode/index.wxml` | run-pet-mode |
| | 下面没有麦克风、打字框、发送，换成四颗现成的话 | `run-pet-mode/index.wxml` | run-pet-mode |
| 16 结局最后一屏 | 网页这一屏还在正文里，下面有「边走边听」和阿蓬；右边是单独一屏，有「收下」 | `story-ending` | story-ending |
| 17 没掷的骰子跟到后面的章 | 网页没有这个情况，只有右边。骰子接在第二章、下一站前面那一段的末尾，阿蓬照样开口，对 | | |
| 18 没掷过的结局整段换掉 | 整段换成遗憾版，没有空屏，对。顶栏标题还是上一章「对岸的灯」，网页换成了结局名 | `pages/play/utils/dice-run.js` | 故事页 |

另外：章节封面翻开那块画布高 1688，过了微信单边 1365（`pages/playkit/components/chapter-flip`）。只在重进落到下一章封面时出现，没有放图。
