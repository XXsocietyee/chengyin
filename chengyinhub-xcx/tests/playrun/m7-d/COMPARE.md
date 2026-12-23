# 网页对照表 · M7-d 纪念卡

出处都在 `proto/dice-run` 分支。`src/` 指 `proto/run/src/`；小程序文件都在 `pages/playrun/components/run-card/`。
状态：做到 / 有差别 / 没做。真机和开发者工具都没验。

| 元素 | 网页出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|
| 「通关」小字 | `src/base.html:8045`、`:1337` | `index.wxml`、`index.wxss` | 做到 | 文字由 `data.kicker` 传入 |
| 「收下…」大字 | `src/base.html:8045`、`:1338` | `index.wxml`、`index.wxss` | 做到 | 由 `data.take` 传入 |
| 标题淡入 | `src/base.html:1336` | `index.wxss` | 有差别 | 不许新增关键帧，改成 0.9 秒透明度过渡 |
| 卡面底色：星尘、纸本、城市 | `src/base.html:1363`、`:1365`、`:1371`、`src/echo.css:55` | `face.js`、`draw.js` | 做到 | 颜色量自跑起来的原型 |
| 卡面底色：末世毛玻璃 | `src/base.html:1369` | `face.js`、`draw.js` | 有差别 | 毛玻璃进不了分享图，换成同位置的结果色；字不够清楚的几套把卡面压深一点 |
| 圆角 22 / 6 / 22 / 14 | `src/base.html:1343`、`:1365`、`:1371` | `face.js` | 做到 | |
| 卡影 | `src/base.html:2279` | `index.wxss` | 做到 | |
| 主题图，下半截渐隐 | `src/echo.css:40`、`src/base.html:8032` | `index.wxml`、`draw.js` | 做到 | |
| 图没有、没下来 | 网页没有处理 | `draw.js`、`index.js` | 做到 | 新加：顶上一层强调色 |
| 写过的话，四种材料 | `src/echo.js:105`、`src/echo.css:41` | `draw.js` | 有差别 | 笔迹用 M7-b 的 `ink.js`；它没合进来以前仓库里是没有材料的替身，截图用的是 `dice/m7-b` 那份真的。最大字号约小 2px，给骰子让出不压字的缝 |
| 没写过话用结局最后一句 | `src/echo.js:106`、`src/echo.css:41` | `draw.js`、`model.js` | 有差别 | 哪一句由页面给，组件不拆结局。纸本网页用霞鹜文楷，这里用系统宋体 |
| 没有骰子时字更大 | `src/echo.js:107`、`src/echo.css:44` | `draw.js` | 做到 | 字号减一点能少一行时少一行 |
| 骰子落点和角度 `place` | `src/echo.js:99` | `draw.js` | 做到 | 公式逐字照搬 |
| 三颗骰子，最险的最大 | `src/echo.js:101`、`src/echo.css:49` | `draw.js`、`die-mini.js` | 做到 | |
| 骰子的面、棱、外框、数字发光 | `src/dice.js:14`、`src/echo.js:100`、`src/echo.css:48`、`:55` | `die-mini.js` | 做到 | |
| 赢绿、输红，随主题和配色变 | `src/skin.js:13`、`:15` | `die-mini.js`、`face.js` | 做到 | 正文里那颗有几套数字不够 3:1，自动加深到 3:1 |
| 幸运金色 | `src/echo.css:55` | `die-mini.js` | 有差别 | 网页是浅黄字压金底，约 1.5:1；改成金底深字 |
| 主题名 | `src/base.html:8033`、`src/echo.css:43` | `draw.js` | 做到 | 太长收成省略号 |
| 结局名 | `src/base.html:8033`、`src/echo.css:43` | `draw.js` | 做到 | 同上，最多占 128px |
| 地点 · 日期 | `src/base.html:8033`、`src/echo.css:43` | `draw.js` | 做到 | 地名太长只收地名，日期留全 |
| 编号 | `src/base.html:8035`、`src/echo.css:43` | `draw.js` | 做到 | 由 `data.serial` 传入，不自己算 |
| 站数、公里、分钟、答对数 | `src/echo.js:104` 里移除 | — | 做到 | 网页最终就没有这一行 |
| 闪膜 | `src/base.html:1361`、`:2277` | — | 做到 | 网页最终透明度是 0，不画 |
| 高光 | `src/base.html:1362`、`:2278` | `index.wxss`、`turn.wxs` | 有差别 | Skyline 没有混合模式，改成一层很淡的白；WebView 里跟着倾斜走，不跟手指；Skyline 里不动 |
| 选中的宠物 | 网页没有 | `draw.js`、`model.js`、`index.wxml` | 做到 | 任务书追加；图按 `skins/assets-manifest.js` 取。这个环境连不上图床，另外四只没看到真图 |
| 进场：落下来 | `src/base.html:1339`、`:8048` | `index.wxss` | 做到 | |
| 进场：转一圈半 | `src/base.html:8047`、`:8051` | `turn.wxs`、`sky.js` | 做到 | 弹簧数值相同 |
| 手指拖着转 | `src/base.html:8061` | `turn.wxs`、`sky.js` | 做到 | |
| 松手吸到最近一面 | `src/base.html:8064` | `turn.wxs`、`sky.js` | 做到 | 停住 90 毫秒以上再松手不甩 |
| 轻点翻面 | `src/base.html:8063` | `turn.wxs`、`sky.js`、`index.js` | 做到 | |
| 上下拖时卡微微俯仰 | `src/base.html:8053` | `turn.wxs`、`sky.js` | 做到 | |
| 跟着手机倾斜 | `src/base.html:8052` | `turn.wxs`、`sky.js`、`index.js` | 做到 | 前后最多 7°，靠近的快慢和网页相同；数据由页面的 `tilt` 喂，组件不自己监听 |
| 「左右拖动」提示字 | `src/base.html:8043` | `model.js`、`turn.wxs`、`sky.js` | 有差别 | 按任务书去掉，换成示范：落稳后一次，五秒没碰再一次，一碰就停 |
| 背面：路线图 | `src/base.html:8037`、`:8038` | `index.wxml` | 有差别 | 组件不画地图，由页面把画好的路线图以 `data.back.map` 传入；截图里传的是原型 `drawFlat` 画的那张 |
| 背面：章节 | `src/base.html:8039`、`:1355` | `index.wxml`、`model.js` | 做到 | 超过六章分两列 |
| 背面：拍过的照片 | `src/base.html:8040`、`:1358` | `index.wxml` | 做到 | |
| 背面：原来那句记录 | `src/base.html:8040`、`:1359` | `index.wxml` | 做到 | |
| 背面：支线写过的那句 | `src/echo.js:108`、`src/echo.css:45` | `index.js` | 做到 | |
| 分享按钮 | `src/base.html:8044`、`:597` | `index.wxml` | 做到 | |
| 再走一条线 | `src/base.html:8044`、`:598` | `index.wxml` | 做到 | |
| 看这一趟的记录 | `src/base.html:8781` | `index.wxml` | 做到 | |
| 三个按钮竖排 | `src/base.html:596`、`:1374` | `model.js`、`index.wxss` | 有差别 | 高屏一样；矮屏把两个次要的并成一排，卡才不会太小 |
| 分享图就是卡的正面 | `src/echo.js:110`、`src/echo.css:46` | `share.js`、`draw.js` | 有差别 | 网页在面板里摆一张 240×336；这里直接出 900×1260 的图交给页面 |
| 分享面板、二维码、保存图片 | `src/base.html:7660` | `HOOK.md` | 没做 | 面板和保存归页面；二维码那块原型换成卡面时已经没有了 |
| 画图等待、画坏再点 | 网页没有 | `index.js`、`index.wxss` | 做到 | 任务书追加 |
| 进场震动 | `src/base.html:8066` | `index.js` | 做到 | 发 `feel card-in`；同样在 0.9 秒发，轻重和拍子由震动表定 |
| 翻面、吸住震动 | `src/base.html:8063`、`:8064` | `index.js` | 做到 | `card-flip`、`card-snap` |
| 通关声音 | `src/base.html:8066` | — | 没做 | 业主说声音先不做 |
| 读屏：手写那句 | `src/echo.js:105` | `index.wxml` | 做到 | |
| 读屏：骰子点数 | `src/run.js:46` | `die-mini.js`、`index.wxml` | 做到 | |
| 减弱动态 | `src/echo.js:4`（只管手写字） | `index.js`、`index.wxss` | 做到 | 网页这张卡照样转；这里直接停在正面，`done` 照发 |
| 结算面板里三颗骰子 | `src/run.js:80`、`src/run.css:23` | `trio/` | 有差别 | 网页是三颗一样大排成一行；按任务书和 `keep` 用卡上那套落点 |
| 不带卡片的一份 `keep` | `src/echo.js:103`、`src/echo.css:50` | `trio/` | 做到 | |
| 背景的天空、雨、纸纹 | `src/base.html:8026` | `HOOK.md` | 没做 | 归页面画，组件不铺底 |
