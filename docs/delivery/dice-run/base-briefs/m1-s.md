# M1-s 外观 skins  分支 `dice/m1-s`
只能写：`chengyinhub-xcx/pages/playrun/skins/`（`assets-manifest.js` 除外，归 m1-c）、`chengyinhub-xcx/tests/unit/playrun-skins.test.js`。
骨架已在。**`skin()`、`skinVars()`、`lum contrast mix rgb` 的名字、参数、已有字段不许改**，只能加。
1. 核对四主题 × 五配色和原型 `proto/run/src/base.html`、`skin.js` 一项不差。同一个变量在网页里后面又被改过的，以最后生效的为准（例如纸本蓝的底色和字色），用无头浏览器读真实的 `getComputedStyle` 核对，别只看源码。
2. 骰子颜色的算法从 `skin.js` 搬成纯函数：掷完变绿变红、底子看不清就翻白（`res`）；没亮时数字对那一面至少 3:1（`look` 里的循环）；幸运 1～4 颗由暗到暖、满 5 颗才是金；四主题各自的光。
3. 公用材质：字体名和退路、圆角、纸纹、按钮样子、气泡样子、主按钮上的字色。写成 `skins/base.wxss`，组件 `@import` 就能用；只用 Skyline 支持的样式，不用 clip-path 和混合模式，毛玻璃一次一种。
4. 选择题两种样子（圆形句号、竹简）要的颜色和材质也给齐，见 `proto/kinds/choice/`。
完成：测试全过；二十套颜色对照表（网页值、小程序值、对比度）附在 PR；出一张 4×5 色板图。
