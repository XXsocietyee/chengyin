# Skyline cloud-7:20 个玩法组件(accusation … match)兼容修复

车道 cloud-7,分支 `fix/skyline-cloud-7`(基于 `origin/r16-z25`)。范围只限 `chengyinhub-xcx/pages/playkit/components/playkit-{accusation,album,ballshake,barter,bingo,blindtaste,branch,classify,coinflip,compare,compass,countdown,dailysign,diceroll,diyname,estimate,hangman,hidden,journey-check,match}`;WXS 行全部跳过(另一车道)。

## 依据(官方文档)

本会话的网络策略拒绝访问 `developers.weixin.qq.com`(代理 403),无法现场重读。以下按已知的官方页面内容与 `scripts/skyline-inventory.js` 里引用的同一组链接执行:

- WXSS 样式支持 `framework/runtime/skyline/wxss.html`:display 只有 none / flex / block(inline-block 仅在 text 嵌套里);不支持 em、currentColor、多张背景、多个 box-shadow 叠加;`overflow` 不能单写 x / y、scroll 只能用 scroll-view;`animation-fill-mode` 暂未支持,表现均为 forwards;属性表未列 aspect-ratio / clip-path / perspective / backface-visibility。
- 组件支持 `framework/runtime/skyline/component.html`:没有 inline 布局,内联文字只能放进 `<text>`(与图混排用 span)。
- 迁移指南 / 概览 `framework/runtime/skyline/migration/`、`introduction.html`;glass-easel:组件只接收已声明的 properties,wx:for 列表不能是 undefined。

## 做法

1. **WebView 逐像素不变的等价改写**(两种渲染器同一份):
   - em → 同字号 token × 系数(如 `.04em` → `calc(var(--cy-type-label) * .04)`;`2.8em` → `var(--cy-type-section-title) * 2.8`)。只在该规则 / 该状态的字号确定时改,hangman `.hm__q` 两种字号各写一份。
   - flex 子项上的 `display:inline-flex` → `flex`(本来就被父 flex 块级化):classify `.cf__chip`、barter `.bt__arrow`(连同无效的 vertical-align)、hangman `.hm__again`。
   - hangman 候选字 `.lp__row { display: contents }` → 行改成 `<block wx:for>`(不出节点,与 contents 同效),删两条 `.hm .lp__row` 样式。
   - 裸文字 + 子元素混排(真实混排 8 处 → 0):整段包进一个 `<text>`(嵌套 text 在 WebView 同一行内联;原先跨行的空白收成一个空格,与原折叠结果相同)——diceroll 4 处、journey-check 2 处、barter 目标名、accusation 弹窗头像首字。
   - currentColor → 写明颜色:ballshake 方向三角取方向键字色 `var(--gk-ink, var(--pk-embed-ink, var(--ink)))`;barter 线条图标 `var(--gk-ink)`,「换不了」条目另写 `var(--gk-mute)`;diceroll 画布 outline 去掉 currentColor 兜底(都没有时整条失效 → outline-color 初值仍是字色,渲染器读不到也退回墨色,`d20-renderer.js` 已有此兜底)。
2. **按渲染器分支**:组件在 `attached` 里 `if (this.renderer === 'skyline') this.setData({ sky: 'is-sky' })`,根节点 class 末尾挂 `{{sky}}`(WebView 下 sky 未定义 → 空串,不改任何样式);Skyline 写法全在 `.is-sky` 下:
   - aspect-ratio:album 照片框(下内距 133.333% + 图绝对铺满)、bingo 格子(`height:0` + 下内距 `calc(33.33% - 10rpx)`,字绝对居中)。
   - 多背景 / 多阴影:coinflip 静态银币(conic + radial 三层 → 单层线性渐变)、收卡绿圈(coinflip / compass / diceroll / journey-check / diyname 只留实线一圈)、hidden 圈(去掉 999px 外扩压暗)、dailysign 打印机(机身 / 出纸槽 / 小票只留主阴影,拉丝层与锯齿撕口不画,纸头改一道白边,螺丝去阴影)。
   - animation-fill-mode backwards(会被当 forwards,入场终态压住 `--fade` 淡出):ballshake / barter / countdown / hangman / journey-check 结果行 `animation: none`,diceroll 用 `animation-name: none`(该组件有「不出现 animation:」门禁)。
   - accusation:错句胶囊(`inline-flex` 的 text)改由父级 flex 居中;证词区 `overflow-y:auto` 在 Skyline 改 `overflow:hidden`(不再溢出压住圆点 / 箭头)。
   - barter「目标：A、B」行内文字流 → Skyline 下 flex 换行行。
3. **glass-easel**:宿主传给 20 个组件的属性、组件传给子组件(cy-play-stage / cy-gk-mark / cy-icon / cy-btn / cy-sheet …)的属性逐一对照 properties(含 behaviors),69 处标签 0 处未声明。wx:for 数据源逐一核对初始 data / 属性默认值:accusation 的嫌疑人证词在组件内再 `toList` 一次,不依赖上游归一。
4. **包体积(只许变小)**:用 `scripts/lib/package-graph.js` 的 estimate 口径量 20 个组件目录:**329477 → 329408 B(-69 B)**。偿付来源:同文件同选择器后写覆盖的死声明(accusation / blindtaste / branch / classify / diceroll / diyname / hangman / match,被测试钉住原文的已保留)、wxml / js 里没有节点的死类(barter `.bt__wrong .bt__meta .bt-ic--glyph`,branch `.br__k .br__end`,classify `.is-back .is-back2 .cf__card-n .cf__foot`,compass `.cp__btns .cp__btn--off .cp__btn--press .cp__tri*`,hangman `.hm__won-a`,journey-check `.jc__verdict--big`)、不覆盖任何东西的 `clip-path: none`、accusation `.ac__end-btn` 被 `.ac__vb .ac__end-btn` 全量覆盖的旧值。基线文件未改。

## 扫描器计数(`node scripts/skyline-inventory.js --json`,只计本车道 20 组件、不含 WXS)

| 组件 | 合计 前→后 | 必改 前→后 | soft 前→后 | 裸文字(扫描器) 前→后 | info |
|---|---|---|---|---|---|
| accusation | 42→30 | 10→7 | 14→5 | 18→18 | 0 |
| album | 9→9 | 0→0 | 2→2 | 7→7 | 0 |
| ballshake | 17→11 | 8→2 | 0→0 | 9→9 | 0 |
| barter | 14→8 | 7→2 | 2→1 | 5→5 | 0 |
| bingo | 6→6 | 0→0 | 1→1 | 5→5 | 0 |
| blindtaste | 9→8 | 1→0 | 1→1 | 7→7 | 0 |
| branch | 6→3 | 3→0 | 0→0 | 3→3 | 0 |
| classify | 7→4 | 3→0 | 0→0 | 4→4 | 0 |
| coinflip | 9→8 | 3→2 | 0→0 | 5→5 | 1 |
| compare | 6→6 | 0→0 | 0→0 | 6→6 | 0 |
| compass | 12→10 | 3→1 | 0→0 | 9→9 | 0 |
| countdown | 8→6 | 4→2 | 0→0 | 4→4 | 0 |
| dailysign | 17→17 | 5→5 | 1→1 | 11→11 | 0 |
| diceroll | 32→27 | 13→8 | 0→0 | 16→16 | 3 |
| diyname | 9→8 | 2→1 | 2→2 | 5→5 | 0 |
| estimate | 7→6 | 1→0 | 0→0 | 6→6 | 0 |
| hangman | 16→10 | 7→3 | 3→1 | 6→6 | 0 |
| hidden | 6→6 | 2→2 | 0→0 | 4→4 | 0 |
| journey-check | 23→21 | 7→5 | 1→1 | 14→14 | 1 |
| match | 10→9 | 1→0 | 1→1 | 8→8 | 0 |
| **合计** | 265→213 | 80→40 | 28→16 | 152→152 | 5 |

说明:
- **扫描器看不到分支**:WebView 那条声明必须原样保留(逐像素不变),Skyline 的替代写在 `.is-sky` 下,所以 coinflip / compass / dailysign / hidden / diyname 的多阴影多背景、各组件的 backwards 等仍计入「必改」,实际已处理。
- **扫描器误报**:「裸文字」规则的正则 `([^<]*\S[^<]*)` 里 `\S` 能匹配 `<`,于是「一个只有文字的 view 后面紧跟兄弟 view」也算一条(152 条几乎全是这种)。按真实规则(非 text 节点的直接子节点同时有非空文字和元素,block 透明)重扫:**8 → 0**。建议 scanner 车道把 `\S` 改成 `[^\s<]`。hangman:93 / 160、diceroll:111 的「多个 box-shadow」是单个阴影里 `rgba(var(--x, 1, 2, 3), .4)` 的逗号误报。
- canvas(info,5 处)官方完全支持,但 DevTools 的 Skyline 不能调 canvas → 真机核对。

## 没修 / 需要别的车道

| 项 | 原因 / 建议 |
|---|---|
| 整屏档列滚动:ballshake `.bl-sc`、countdown `.oc-sc` 的 `overflow-y: var(--pk-col-overflow, auto)`,accusation `.ac--full`、diceroll `.d20`、journey-check `.jc` 的 `overflow-y:auto`,journey-check `.jc__fit` 的 `--kit-fit-ov` | Skyline 只能用 scroll-view 滚动;pages/play 1806 行的整屏宿主(非 inline)会用到。要在共享的 play-stage 列容器(另一车道)里换 `<scroll-view type="list" scroll-y>`,或由页面壳给 Skyline 一个不需要滚的高度;在组件里单独包 scroll-view 会改 WebView 结构。内嵌档(故事流)不受影响。 |
| accusation `.ac-cf__panel` `overflow-y:auto` | 同规则前面已有 `overflow:hidden`,Skyline 忽略 overflow-y 后仍裁切;弹窗内容超高时 Skyline 不能滚,需 scroll-view(同上)。 |
| diceroll `.dz__retry / .d20__retry`、accusation `.ac__err-t` 的 `inline-flex` | 是嵌套在 text 里的 text,WebView 靠它撑 44px 点按区,不能改;Skyline 下忽略(accusation 已由父级 flex 居中)。 |
| clip-path(accusation / barter / diyname / hangman 的 `var(--gk-clip, none)`、`var(--lk-cut, none)`)、perspective / backface-visibility(accusation 翻页卡)、z-index | Skyline 不认 → 自动退回圆角 / 平面翻转,无乱象,WebView 保留;z-index 都在兄弟节点之间。 |
| dailysign 螺丝、各组件单层 radial-gradient | 扫描器未标;官方支持单层渐变,未改。 |
| 图标画成实心方块 / 过大、彩虹装饰层 | 本车道唯一的 mask 图标是 barter `.bt-ic`(已写明宽高 56 / 36rpx、mask-size contain、颜色);cy-icon、gk-badge、gk-kit、play-stage 属共享组件(别的车道)。 |
| 两条测试基线 | `playkit-typography-baseline.json` 去掉死类 `.br__k / .br__end` 两处,计数 77 → 75(沿用该门禁注释里「死样式删除,再去掉 N 处」的做法);`routes16-1219-kits` 的 `.cf__stack` 断言改成 calc 写法(语义相同)。 |

## 测试

`node ../ci/prepare-mini-artifacts.js && node --test 'tests/unit/**/*.test.js'`:见下方结果。新增 `tests/unit/skyline-cloud-7-1220.test.js`(7 条:20 组件不再有 em / currentColor / contents / grid / table / inline-block;真实混排为 0;is-sky 由组件 `this.renderer` 置位且根节点挂类;实例 skyline / webview 两种 renderer 的 data;各 Skyline 替代写法;WebView 等价改写;证词 toList)。

结果:**21325 tests,21322 pass,1 fail,2 skipped**。唯一失败 `P1-7 镜头朝向夹在 ±90°`(play 页,与本车道无关)在干净的 `origin/r16-z25` 上同样失败(21318 tests / 1 fail)。
