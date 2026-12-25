# 聊天和气泡去掉描边

## 八条在哪
1. 去描边、发光、小图：`pages/playrun/skins/bubble.wxss:5`（`bub--plain` 原几行没动，只把原来写在 `.bub` 上的那句投影挪成单独一行给它）
2. 颜色：同上 `:5` 起四行，玩家说的 / 可以说的话 `:14`
3. 圆角、间距、收角、输入框：`pages/playrun/components/run-pet-mode/index.wxss:19`
4. 能点的只留箭头：`skins/bubble.wxss:12`
5. 地上不画、脸朝玩家：`run-pet-mode/index.js:28`、`run-ground/scene.js:241`、`games/ask.js:20`
6. 星尘星空：`run-ground/themes.js:48`
7. 故事页：淡的是 `dice.edge.bottom`（按宠物顶上量的），`story-veil` 和 WebView 遮罩都照它。现在故事页底下按 0 算（`story-veil/index.js:27`、`play/index.wxml:239`、`story/look.js:41`），垫多高没变
8. 四套截图：`shots/quiz.jpg` `ball.jpg` `next.jpg`

第 1、2、4 条改的是同几行样式，合成一个提交。包体：改到的源文件压缩前共少 1577 字节。

## 改了哪些旧测试
- `bubble/bubble.test.js`：原来钉渐变底、亮边、小图；改成整块底色、没有描边。删了“底或边和后面差 2 倍”那条。
- `run-pet-mode/test/play-fit.test.js`、`base-fix/bar.test.js`、`dg-scene/scene.test.js`：星尘宠物模式按星空算。

## 跑了什么
- 相关 74 个测试文件 `node --test --test-concurrency=3`：`# tests 791 / # pass 791 / # fail 0`。整套没跑。
- 截图：`shots.js`（本目录，借 `bubble/shots.js` 的台子）；故事页用 `story-scroll/shots.js --state 停住 --pal default`。故事页那台子用的 `dice/m7-n` 工具不认 `relations`，拍时本地临时放过，没提交。

## 没跑、没看
- 真机、Skyline 没看。320×568、390×867、弹键盘没拍（`chat-shot.js` 现在跑不起来：缺 `utils/canvas-scale.js`）。
- 纸本、末世、城市宠物模式的场景图在云端取不到，聊天图里背景是纯色。

## 要问的
- 样图里聊天下面常驻麦克风和输入框，现在的代码没有，这次没加。要不要做？
