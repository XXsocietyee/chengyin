# q-still：选完以后一个像素都不许晃
业主真机上提的，必做：选完以后东西左右晃，句号晃，竹简也晃，每种选择题都这样。
先读 规矩.md。从 origin/dice/q-last 的最新头切 dice/q-still，把 origin/dice/q-sizes 并进来；q-last 后面再推了新的，也并进来。只往 dice/q-still 推。
能动：playrun/components 下各题自己的目录（q-choice、q-dot、q-image、q-spell、q-order、q-match、q-sorting、q-story 等，名字以实际为准）、core/quake.js、题目里用到整屏晃的那一处、它们的测试。不动 q-shell/index.js、q-shell/index.wxml、story/quiz.js、core/assets.js、core/fonts.js、q-shell/layout.js、pages/play（别的代理在改）。非动不可先在 PR 正文写明哪几行、为什么。

## 原因（已查到，先核对行号再改）
- 等服务器回话时故意抖：q-choice/engine/model.js:204 `Math.sin(t*90)*0.006`，multi.js:136 `Math.sin(t*90+q.i)*0.03`；q-dot/engine/model.js:308 `Math.sin(g.now*70)*0.012`，many.js:124。网页一瞬间就回，看不见；手机要等 0.3 秒到几秒，就一直抖。
- 弹簧太松，落下来还来回摆：q-dot model.js:281、282、295、318（阻尼比约 0.26 到 0.4）；q-choice model.js:232、multi.js:164 的 `exp(-6.5t)·cos(13t)`。
- 答错时 core/quake.js 整屏左右晃。

## 改成
- 等的时候完全不抖：选中的那个稳稳按住（缩一点、亮一点）。0.6 秒还没回，再用一个缓慢的明暗呼吸，不挪位置。
- 落定一次到位：阻尼比不低于 0.9，过冲不超过 2%，0.35 秒内停死，停了以后一个像素都不动。
- 答错不左右晃：靠墨散开、裂、红边和心说话。整屏晃在题目里去掉，四套外观都去掉，末世也不例外。骰子和别处用到整屏晃的不动。
- 示范动作（还没碰以前）最多两次；碰过、选过就再也不出。
- 句号、竹简、选图、选字、排序、连线、分类、剧情、多选，四套外观都照这个查一遍，不只上面列的那几行。
- 规则、判分、什么算选中，都不改。

## 证明
- 每种题 × 四套外观，选完后录 3 秒，服务器回得快（0.1 秒）和慢（3 秒）各一次，逐帧量选中的东西和整屏的横向位置：落定后横向变化是 0。答错那次也量。出一张表。
- 加一条会红的测试：把其中一处抖加回去，测试要红。
- 截图拼条，逐张看过，放 docs/dice-audit/q-still/，合计不超过 6 MB。
- 开草稿 PR 到 feat/dice-run，不派整套 20 片（看 规矩.md 最后一条），红的逐条写。真机没验就写没验。

## 网页
同一套改法改网页总稿：从 origin/finale/web-final 切 finale/web-still，只动选择、句号、多选和整屏晃这几处，另开一个草稿 PR 到 finale/web-final。

## 真机量到的（12-24 04:02，红米，逐帧量，手机像素）
- 真机选完要等服务器 2 到 3 秒，等多久就抖多久。
- 句号：大圆左边来回移 29 像素，约 2 秒一个来回，上面叠着细颤（峰峰约 10 像素，每秒约 11 次）。慢的那个来回网页没有，是小程序自己加的（q-dot/engine/model.js:308 末尾 `0.05 * (1 - Math.cos(T * 3))` 那一项），也要去掉。
- 竹简：横向没动，是上下两卷竖着颤，峰峰约 3 像素，每秒约 14 次。所以竖向也要量，落定后竖向变化也是 0。
- 网页那半改从 origin/dice/web-order 切 finale/web-still，不开 PR，推好就行，在小程序那个 PR 正文写上提交号，由别组统一合。
