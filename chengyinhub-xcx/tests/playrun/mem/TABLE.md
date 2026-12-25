# 每一处占内存的东西：谁拿着、什么时候放

行号按这一支写的那天。「走」= 组件或页面拆掉；「后台」= 切到后台。
标「改」的是这一支修的，后面写原来什么时候放不掉。没标的是核对过、原来就放得掉的。

## 掷骰（pages/playrun）

| 文件:行 | 是什么 | 谁拿着 | 什么时候放 | 原来放不掉的情形 |
|---|---|---|---|---|
| core/assets.js:45 | 骰子的大图 `createImage` | run-die-film/engine/art.js | 挤掉、放掉、收场、没取到，都清空 `src` | 改：四种情形都只从表里去掉，图一直占着 |
| run-die/engine/scene.js:11 | 掷骰那块 WebGL 画笔 | run-duel、宠物模式的骰子 | 贴图、缓冲、程序逐个删，画笔 `loseContext`，画布 1×1 | 改：画笔不还，一局留三支。换主题重用同一块画布时故意留着 |
| run-die/engine/scene.js:62,63,79 | 缓冲、贴图 | 同上 | 收场逐个删 | |
| run-die/engine/scene.js:93 | 写数字的小画布 128×160 | 同上 | 收场 | 改：从来不还 |
| run-duel/index.js 的画布 | 整屏，约 30 MB | run-duel | 走；后台先缩掉，回来当场补画 | 改：后台一直占着 |
| run-win/engine/gl.js:14,16,28、flat/kit.js、win.js:35 | 输赢的贴图、小图 | run-duel | 输赢演完或收场 | |
| run-die-film/engine/art.js:64,98 | 抠好的一格，最多 14 张 | run-duel | 超了挤掉，收场全放 | |
| run-ground/ground.js:27、paper.js | 地面、远处的城、草稿 | run-ground | 走、换外观、换场面，一块地手上的一起还 | 改：草稿只缩宽不缩高；铺到一半就走，半成品不还 |
| run-ground/scene.js:146,148,155、fx.js、things.js | 宠物描边、光点、东西的图（最多 24 张） | run-ground | 走；宠物图后台就放 | |
| run-ground/index.js:41 | `wx.onMemoryWarning` | run-ground | 走时 `off` 同一个函数 | |
| run-ground/backdrop/bake.js、story/backdrop.js | 烘整屏底图 | 只在烘的时候 | 导完就缩；走了没导完的也缩 | |
| run-pet/index.js:87 | 头顶那张纸的图 | run-pet | 换一张、走 | 改：都不清 |
| run-pet/sheets.js、turns.js、tint.js、painter.js | 宠物序列帧、转身拼图、描边、换动作的小画布 | run-pet、run-ground | 换动作就放上一张；走、后台全放 | |
| run-pet-mode/sprites.js、words.js、index.js:367 | 影子、相片、立体字、小游戏的骰子 | run-pet-mode | 关掉宠物模式 | |
| run-points/index.js、engine/dust.js:68 | 光点画布、三张小图 | run-points | 走、分完 | 改：小图不还 |
| run-ball/index.js:90 | 预先画好的球 | run-ball | 走、恢复完 | 改：不还 |
| run-ball/engine/sense.js、index.js:194 | 倾斜、摇晃监听 | run-ball | 暂停、走 | |
| run-stage/engine/ready.js:92,103,127 | 提前备骰子的小画布、编着色器的画布、宠物图 | run-stage | 编完就还；离开那一段全放 | |
| run-stage/index.js:248,249 | `onError`、`onNetworkStatusChange` | run-stage | `stop()`、走 | |
| q-kit/stage.js:11,43,74 | 题的画布、离屏画布、图、WebGL 画笔 | 九种题 | 关题缩掉；组件拆了画笔也还 | 改：图不清 `src`；每开一道 WebGL 题留一支画笔 |
| q-kit/gl.js:55,76 | 缓冲、贴图 | 选择、选图、连线、分类、拼字、故事题 | 关题逐个删 | |
| q-image/engine/pics.js:14 | 选图的原图 | q-image | 裁成贴图就清；取图时退出也清 | 改：一道题留四张原图，每张按 960×762 算约 2.8 MB |
| q-kit/mat.js、shot.js、q-spell/mat.js、q-sorting/draw.js:111,200 | 字形、成品图 | 当场 | 用完就缩 | |
| q-shell/index.js:183 | 进场那块画布 | q-shell | 进场演完、走 | |
| story-echo/index.js:90 | 写字的画布 | story-echo | 存成图就缩 | 改：存图那一刻换人、离开，留着 |
| story-echo/ink.js:296,485 | 取字形、垫底的离屏画布 | 当场 | 用完就缩 | 改：不还，末世、星尘每写一次一块 |
| story-ending/index.js:182 | 结尾手写、骰子两块画布 | story-ending | 收下、走 | 改：不还，一局约 2 MB |
| run-trio/index.js、run-passport/share.js | 三颗骰子、护照分享图 | 当场 | 存完就缩；存失败、取图超时也缩 | 改：失败时不还；垫照片那块从来不还 |

## 故事页（pages/play）

| 文件:行 | 是什么 | 谁拿着 | 什么时候放 | 原来放不掉的情形 |
|---|---|---|---|---|
| index.js:10366,10573 | 通关卡、路线缩略图的画布，最大 1500×2000 | 页面 | 导完就缩 | 改：只等节点被摘掉 |
| index.js:10448 | 路线卡 `_routeCv` | 页面 | `_flyFree()`，离开时 | |
| index.js:2318 | 店员人形画布 | 页面 | 离开时缩 | 改：只停循环 |
| index.js:2069,2607,4620,4654,4684,9539,10653、cast-play.js:499、story-narration.js:41 | 声音 | 页面 | 停掉、离开时 `destroy` | |
| index.js:2209,4147,4186,10800、theme-backpack.js、play-hud-overlays.js、count-roll.js | 定时 | 页面 | 离开时清 | |
| index.js:4169,6239、play-look.js、play-help-panel.js、play-topbar.js、tilt.js | 传感器、定位监听 | 页面 | 后台、离开时 `off` 同一个函数 | |
| play-fly.js:154,407、proto-world.js:73、dice-bar.js:43 | 出发页底图、雷达底图、天、取色 | 当场或页面 | 烘完就缩；雷达那张离开时放 | |
| components/cy/dot-qr（会员分包有同一份） | 入场码 | 组件 | 取样完、走 | 改：图还在取就走，留一张图一块画布；上屏那块也不缩 |
| advanced-game:703 | 声音 | 组件 | 走时 `destroy` | |
| story-sky.js、page-fall.js、pack-tear-sky.js | 共享变量、观察器 | 页面 | 跟着节点走；观察器 `disconnect` | |

## 玩法（pages/playkit）

| 文件:行 | 是什么 | 谁拿着 | 什么时候放 | 原来放不掉的情形 |
|---|---|---|---|---|
| chapter-flip/index.js:208 起 | 章节翻页的封面、印、雾、粉尘 | 组件 | 走时全部；草稿用完就还 | 改：雾那层整屏、印、草稿不还；图在路上走，到了也不还 |
| run-map/index.js 的 `_lay`、`_close` | 路线图的 WebGL 画布、画笔，站图、底图、宠物图 | 组件 | 收拢、走；大骰子的画布还了（`die-canvas-freed`）才建 | 改：最后一颗停住就建，和骰子叠着；画笔从来不还 |
| run-map/film.js 的 `stay` | 原图、走路的宠物贴图、站牌草稿，约 40 MB | 组件 | 走完停在看全程那一刻；迟到的用完就还 | 改：留到收拢完，和底下备着的护照叠着，星尘到 152 |
| carol-item/model.js | 物件的 WebGL 模型 | 组件 | 关掉删东西、缩画布；拆掉还画笔 | 改：画布和画笔都不还 |
| playkit-objectcard/index.js | 识物的画布、相机原图 | 组件 | 演完清图；走时缩画布 | 改：画布不缩；没取全、超时那张不清 |
| scratch、utils/d20-renderer.js（骰子、硬币）、utils/dither-wave.js | 刮层、骰子、点阵波 | 组件 | 走时缩；点阵波放完就缩 | 改：都不缩 |
| proto-sheets/poster.js、playkit-dailysign、carol-end、xmas-finale、dark-frame.js、flat-map.js、fly-street.js | 海报、签到、合集、通关卡、快检、平面图 | 当场 | 导完就缩、清图 | |
| 其余 `setInterval`、罗盘、摇一摇、声音 | | 各组件 | `scripts/play-leak-audit.js` 逐处配对过，走时都清 | |
| album-glass、weather-live.js | | 没有人用 | 不随包，没动 | |

## 模块顶层留着的

没有一样拿着画布、图或 WebGL 的东西。

| 在哪 | 留什么 | 上限 |
|---|---|---|
| story-echo/press.js | 写好的字的文件路径 | 24 条 |
| run-ground/backdrop/bake.js | 后备页底图的文件路径 | 四套外观 × 五种配色 |
| run-pet/store.js、q-kit/pen.js、core/assets.js | 下过的宠物图路径、字体名 | 清单里有几张就几条 |
| run-stage/engine/ready.js | 画好的数字，二十个 | 离开那一段就清 |
| q-shell/index.js `KEPT` | 做到一半的题 | 12 道 |
| run-die/engine/body.js、digits.js、run-win/engine/mask.js、story-echo/ink.js | 骰子形状、宠物轮廓、字的中线 | 固定几份；中线 240 个字 |
