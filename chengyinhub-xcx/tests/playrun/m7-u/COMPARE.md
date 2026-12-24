# M7-u 对照表

网页路径都在 `proto/run/src/`。图在 `shots/`，上网页下小程序，同一个假时钟。

| 编号 | 元素 | 网页出处 | 小程序文件 | 状态 | 差在哪 |
|---|---|---|---|---|---|
| 进题 | 纸本过场的正文和飞出来那个字 | `site/q.js:109` | `story/quiz.js`、`story/host.js` | 做到 | 改前在截图工具里已经是手写体，所以图看不出前后差别；真机没验 |
| L2-012 | 听读停 0.9 秒展开 | `stage.js:135` | `story/page-edges.js`、`story/host.js` | 做到 | 收起后停在右边、被宠物挡住，网页在左边（没改，见 PR） |
| L2-013 | 宠物的话压到听读就让开 | `stage.js:125`、`stage.css:21` | `story/hand.js`、`story/host.js` | 做到 | 每 240 毫秒看一眼，网页是监听变化 |
| L2-014 | 气泡在宠物左边 | `stage.css:20` | 宠物组 | 跳过 | `dice/pet-integ` 和本分支里都已改好 |
| L2-020 | 「已完成」一半透明 | `echo.css:51` | `story-echo/index.wxss` | 做到 | |
| L2-021 | 圆记号按整局 | `dot.js:7,15` | `story/place.js`、`story-echo/dot.js` | 有差别 | 弧长的分母：任务书写做完的站，网页是全部有题的站 |
| L2-022 | 写过的话是毛笔字 | `echo.css:10` | `story/host.js`、`pages/play/index.wxml` | 做到 | 本机没有当时的字号记录时用 26，会比网页大一点 |
| L2-024 | 支线的线和箭头 | `echo.css:14-23` | `story-side/` | 做到 | 末世白色配色的线用墨色，网页是白线，浅底上看不见 |
| L2-107 | 「第一章」、纸本章名楷体不加粗 | `base.html:4683,2190` | `utils/dice-run.js`、`index.wxss` | 做到 | |
| L2-112 | 左右滑换故事和宠物 | `base.html:4836-4837` | `story/hand.js`、`story/host.js` | 做到 | 屏边 32 像素内起手不接，留给系统返回；没有网页图 |
| L2-114 | 纸本红印 | `base.html:4829,4871`、`stage.css:16-18` | `story/seals.js` | 做到 | 印文用文楷出的图；罗盘下的字小程序这时没有 |
| L2-116 | 章首清单直接写在纸上 | `run.css:75` | `index.wxss` | 做到 | |
