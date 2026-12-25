# win：输赢（8 条）

先读 `common.md` 全文。你的支：`dice/w100-win`，从 `dice/base-11` 的 4186999af 切。

**归你改的文件**（在 chengyinhub-xcx/pages/playrun/ 或写明的路径下）：components/run-win/**。别的文件要动，写进交付单的「要别人接的」，不自己动。

## L1-084 输赢 · 光沿着地面，从你那颗往它那颗走，要几格就几格
- 网页：掷出几点亮几格
- 什么时候：—；网页源码：proto/run/src/win.js:4-7,149-162,185
- 四套：{"stardust": "圆光点", "paper": "六角纸片", "survival": "圆火点", "cyber": "扁方格"}
- 小程序上一遍看到的：pages/playrun/components/run-win/engine/shaders.js:96 网页按格亮、四套光点形状（圆点/六角纸片/火点/方格）；小程序是一整条光不分格，四套一个样（代码注释说照网页 win.js 的一整条，清单和代码对不上，请业主认一下）
- **定了**：最新网页 win.js 里就是一格一格的（web-order win.js:94、162）。照它做，四套四种光点。

## L1-095 输赢 · 光从你那颗放开，照到它、照到地、照到整个画面
- 网页：620 毫秒走到天边
- 什么时候：—；网页源码：proto/run/src/win.js:26,240-245
- 四套：{"stardust": "推开一圈尘", "paper": "一层层剪开的纸", "survival": "掀起来的雪", "cyber": "一块块亮起来的石板"}
- 小程序上一遍看到的：pages/playrun/components/run-win/engine/shaders.js:6 光 620 毫秒走开有；四套里只有城市石板（和末世的颗粒噪点）有样子，没有推开尘圈、层层剪纸、掀雪

## L1-097 输赢 · 掷出 20：二十个面，一面一片光推出去
- 网页：0.62 秒再推一次，震 30
- 什么时候：—；网页源码：proto/run/src/win.js:75-85,248
- 四套：{"stardust": "碎星", "paper": "三角纸片带影子", "survival": "雾一样的边", "cyber": "亮线"}
- 小程序上一遍看到的：pages/playrun/components/run-win/engine/timeline.js:21 网页二十个面一面一片光、0.62 秒再推、四套碎星/纸片/雾/亮线；小程序是两圈圆光（隔 0.42 秒），没有二十片

## L1-103 输赢 · 你输，它得意：装没事、憋着抖、憋不住欢呼
- 网页：还能再掷时只演到装没事
- 什么时候：—；网页源码：proto/run/src/win.js:212-218
- 小程序上一遍看到的：pages/playrun/components/run-win/engine/timeline.js:81 网页：装没事→憋笑发抖→憋不住欢呼；小程序：不能再掷时开口说一句身子一顿一顿，没有憋笑和欢呼
- **定了**：照网页三段：装没事、憋着抖、憋不住欢呼。业主「选完不许晃」只管题，不管这里；但身子抖动要小而快，不是左右摇摆。

## L1-104 输赢 · 结尾输了：它收住，走过来，把自己那点光分你
- 网页：1.29 秒开始走，1.72 秒到，两颗骰子挨近不压着，震 8
- 什么时候：—；网页源码：proto/run/src/win.js:216-221,253-255
- 小程序上一遍看到的：pages/playrun/components/run-win/engine/timeline.js:81 走过来分光有（1.29/1.72 秒按剩余时间可缩）；到了那一下网页震 8（轻），小程序发 gain 是中震

## L1-105 输赢 · 差几格就留几格红点在地上，不写字
- 网页：红 #ff4a32
- 什么时候：—；网页源码：proto/run/src/win.js:6,160,253
- 小程序上一遍看到的：pages/playrun/components/run-win/engine/shaders.js:96 网页差几格就留几格红点；小程序是一段连着的红线（颜色 #ff4a32 一致）

## L1-108 输赢 · 减弱动态：直接是结果，留 1.3 秒看清
- 网页：
- 什么时候：—；网页源码：proto/run/src/win.js:24,189-190
- 小程序上一遍看到的：pages/playrun/components/run-win/engine/timeline.js:18 网页减弱动态停 1.3 秒；小程序 1.7 秒

## L1-110 输赢 · 画布补一层底色，地上才没有黑弧
- 网页：
- 什么时候：—；网页源码：proto/run/src/win.js:121-123
- 小程序上一遍看到的： 要不要垫底色、有没有黑弧是画面问题，读代码定不了，没有出图核
