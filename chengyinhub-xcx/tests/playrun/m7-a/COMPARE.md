# M7-a 网页对照表 · story-pic

出处都在 `proto/run/src/`。「组件」指 `chengyinhub-xcx/pages/playrun/components/story-pic/`。截图见 `shots/`(上排原型,下排组件)。

| 元素 | 网页出处 | 小程序文件 | 结果 | 差在哪 |
|---|---|---|---|---|
| 图片框(4:3、不动、不缩放、不倾斜) | `run.css:33-34`、`base.html:988` | `index.wxss .sp`、`index.js` box | 做到 | 用底内距撑 4:3(Skyline 不认 aspect-ratio);给了 `h` 用 `h` |
| 框圆角 18px | `base.html:2231` | `index.wxss .sp` | 有差别 | 用现有变量 `--cy-radius-lg`,现值 16px |
| 图左右出血到屏边 | `base.html:987` | — | 没做 | 版式归故事页,组件占满父容器 |
| 图铺满裁切、高 132% | `run.css:35`、`base.html:988` | `index.wxss .sp__im`、`aspectFill` | 做到 | |
| 下沿渐隐(72% 起) | `run.css:33` | WebView `.sp` 静态遮罩;Skyline `.sp__fd` | 有差别 | Skyline 抠不出渐变遮罩(仓库实测),改盖一条底色渐变 |
| 纸本图的旧纸色 | `base.html:989` | `index.wxss .sp--paper` | 做到 | Skyline 真机没验 |
| 进度:框顶 84% 开始、48% 揭满 | `scroll.js:23` | `model.js reveal` | 做到 | |
| 进度只增不减 | `scroll.js:23` | `reveal.wxs`、`sky.js` | 做到 | |
| 进度追着手指(每帧 20%) | `scroll.js:23` | — | 有差别 | 任务书要求直接按滚动位置,不追;快甩时一下到位 |
| 星尘:渐显,35% 宽的软边 | `scroll.js:10` | `draw.js` soft | 有差别 | 边的位置和浓淡逐点相同;盖的是单色,不是露出背景 |
| 纸本:平推 | `scroll.js:11` | `draw.js` flat | 有差别 | 同上 |
| 末世:化霜,波浪边(clip-path) | `scroll.js:8、12` | `draw.js` melt | 有差别 | 波形和高度逐点相同;改成一张 SVG 底图平移。末世背景是渐变加雨,单色盖层在揭的那一小段会看出一块 |
| 城市:百叶,九条错开 | `scroll.js:13` | `draw.js` slats | 有差别 | 九条的开合逐点相同;盖的是单色 |
| 图在框里慢一点(±11%) | `run.css:36`、`scroll.js:22` | WebView `this.animate` 滚动时间线;Skyline `driftUpdater` | 做到 | 揭完以后仍会慢(和网页一样),只改位移。真机没验 |
| 揭满:拆遮罩、不再重画 | `scroll.js:23-24` | `index.js _onFull` | 做到 | 盖层节点整个移除 |
| 看过的直接揭开 | `scroll.js:16、23-24` | `data.seen` | 做到 | 记录由页面存,换了页面也在 |
| 离屏 80px 外不算 | `scroll.js:21` | `index.js _watch` | 有差别 | 放宽到 300px,提前接好 |
| 尺寸变了重算 | `scroll.js:30` | `relink()` | 做到 | 由页面叫 |
| 减弱动态:直接整张、不挪 | `scroll.js:22-23`、`run.css:37` | `index.js _sync` | 做到 | |
| 加载失败 | 网页没专门处理,只剩空框 | `index.js onError` | 做到 | 盖层收起、框留着、报 `pic-fail` |
| 图没到(等待) | 网页是空框 | 盖层在,框高已定 | 做到 | 正文照读,不加示范 |
| 点图看大图 | `base.html:4876、4878` | 页面现有 `openHeroPic` | 没做 | 归故事页,接法在 `HOOK.md`;组件不拦点击 |
| 读屏:图说 + 「点开看大图」 | `base.html:4876` | `index.wxml`、`reveal.wxs label` | 有差别 | 组件读图说;「点开看大图」由外层按钮读 |
| 震动、声音 | 网页这一处没有 | — | 不涉及 | |
