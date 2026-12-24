# 故事页带来的新样式，为什么不分 Skyline

`node scripts/skyline-webview-equiv.js --base origin/r16-z25` 报 138 处（合进来时 153 处）。这份只写理由，没有接进检查，也没有加进任何清单，那一条测试会一直红，等组长定。

所有选择器都带着只有开掷骰才挂的类（`look-dice`、`is-dice`、`pb--星尘等`）或者是新加的元素，没开掷骰的局一条都不生效。要是只写给 Skyline，开着掷骰的 WebView 就会和网页不一样。

## 已经删掉、并掉的 15 处

- `.dice-veil, .dice-air` 改回原来的 `.dice-veil`，天气层两个类都挂，少 7 处。
- 前面更早的规则已经给了一样的值：`.pb--stardust .pb-x` 的底色、`.pb--cyber` 主按钮的字色、`.pb--paper` 主按钮的底色、`.theme-gpill` 的圆角。四套主题的背包、线索、任务、证据卡都打开，拿掉再比算出来的样式，没有变；纸本那条是按先后和轻重推出来的。
- 只差不到 0.13 像素：`.pb-st__bar` 的高和圆角、`.theme-gpill` 的左右和字号，用原来那条的数。
- 清单里 `.theme-gpill` 的 `font-family: sans-serif` 已经没用上，删了那一条。没有加新的。

## 改到老类名的（52 条规则，117 处）

| 选择器 | 声明 | 文件 | 碰到的老类名 | 理由 |
|---|---|---|---|---|
| `.is-dice.shw` | `transition-duration` | `components/proto-pop/sheet/index.wxss` | `.shw` | 掷骰局的弹层暗幕，收起那一下也走 0.35 秒（网页的数）。两种引擎都要这个时长；`is-dice` 只有开着掷骰才挂。 |
| `.is-dice.shw.is-on` | `transition-delay` | `components/proto-pop/sheet/index.wxss` | `.shw`、`.is-on` | 暗幕晚 30 毫秒才起，和网页同一拍。时长类的数两边一样，不是绕 Skyline 的坑。 |
| `.is-dice .sh.shm > .sh__g, .is-dice .sh.shm > .sh__b` | `filter`、`opacity`、`transition` | `components/proto-pop/sheet/index.wxss` | `.sh`、`.shm`、`.sh__g`、`.sh__b` | 卡先整张摆好、内容再清出来，起手要不糊、不透明。只管 `is-ready` 之前那一段，两边的开法是同一份 morph.wxs。 |
| `.is-dice .sh.shm > .sh__g` | `opacity` | `components/proto-pop/sheet/index.wxss` | `.sh`、`.shm`、`.sh__g` | 上一条把抓手也设成不透明，抓手本来是 0.18，写回来。跟着上一条走，不能单分一边。 |
| `.is-dice .sh.is-ready > .sh__g, .is-dice .sh.is-ready > .sh__b` | `filter`、`opacity` | `components/proto-pop/sheet/index.wxss` | `.sh`、`.is-ready`、`.sh__g`、`.sh__b` | 内容从糊的、看不见的开始清出来，网页是 6 像素糊。两边同一个动作。 |
| `.is-dice .sh.is-ready.shm-in > .sh__g, .is-dice .sh.is-ready.shm-in > .sh__b` | `filter`、`opacity` | `components/proto-pop/sheet/index.wxss` | `.sh`、`.is-ready`、`.shm-in`、`.sh__g`、`.sh__b` | 清完的样子。和上一条是一对，分一边就停在糊的上面。 |
| `.look-dice .sh__in` | `padding-bottom` | `components/proto-pop/sheet/index.wxss` | `.sh__in` | 卡底留 30 像素（网页 `.sh__b`）。原来那条会再加一遍安全区，两边都会多出一截。 |
| `.sh.look-dice.sh--paper` | `background-size`、`background-repeat`、`box-shadow` | `components/proto-pop/sheet/index.wxss` | `.sh`、`.sh--paper` | 纸本的毛边画成一张背景图铺满，影子由卡自己投。Skyline 不认遮罩才改的画法，但 WebView 用同一张图，不留两套。 |
| `.sh.look-dice.sh--paper::before` | `left`、`top`、`right`、`bottom`、`background-color`、`-webkit-mask`、`mask` | `components/proto-pop/sheet/index.wxss` | `.sh`、`.sh--paper` | 纸纹往里收 3 像素，不盖住毛边；原来的遮罩要关掉。画法换了，两边都得跟着换，不然 WebView 会把毛边裁两次。 |
| `.sh.look-dice.sh--paper::after` | `display` | `components/proto-pop/sheet/index.wxss` | `.sh`、`.sh--paper` | 原来那层影子换成卡自己投，旧的要收掉。留在 WebView 会有两层影子。 |
| `.sh.look-dice.sh--cyber` | `background` | `components/proto-pop/sheet/index.wxss` | `.sh`、`.sh--cyber` | 城市的卡底，网页就是这个渐变。颜色两边一样。 |
| `.look-dice .ls-sub` | `margin-bottom` | `pages/play/components/list-sheet/index.wxss` | `.ls-sub` | 同上，叠掉的边距。 |
| `.look-dice.ls--paper .ls-go--pri` | `background-color`、`background-size`、`font-weight` | `pages/play/components/list-sheet/index.wxss` | `.ls--paper`、`.ls-go--pri` | 纸本的主按钮是撕边、漏墨的一张图，底色要让开。图两边同一张。 |
| `.rd-back.look-dice` | `transition` | `pages/play/index.wxss` | `.rd-back` | 面板开着时返回钮让到暗幕底下，收起时等暗幕淡完再换回来。让开写在行内、两边都用，这里只是那一下的时刻。 |
| `.rd-low.is-on` | `opacity`、`transition` | `pages/play/index.wxss` | `.is-on` | 同上，面板开着时露出来。 |
| `.play.look-dice.look--paper .look-tex` | `opacity`、`filter`、`mix-blend-mode`、`background` | `pages/play/index.wxss` | `.play`、`.look--paper`、`.look-tex` | 纸纹、朱丝栏已经烘进底图，这一层只剩斜光。旧的纸纹还留着就会叠两遍，两边都一样。`opacity`、`filter`、`mix-blend-mode` 是盖掉轻、重两档纸纹。 |
| `.play.look-dice.look--paper.look-palette--blue .look-tex, .play.look-dice.look--paper.look-palette--red .look-tex, .play.look-dice.look--paper.look-palette--yellow .look-tex, .play.look-dice.look--paper.look-palette--white .look-tex` | `background` | `pages/play/index.wxss` | `.play`、`.look--paper`、`.look-palette--blue`、`.look-tex`、`.look-palette--red`、`.look-palette--yellow`、`.look-palette--white` | 浅纸四色的斜光比乌金笺白一点，网页的数。 |
| `.play.look-dice .pw-glass` | `display` | `pages/play/index.wxss` | `.play`、`.pw-glass` | 网页末世没有这层玻璃，两边都收掉。 |
| `.cyb.look-dice.look--paper.look-palette--default` | `--cyb-bg` | `pages/play/index.wxss` | `.cyb`、`.look--paper`、`.look-palette--default` | 乌金笺是深纸，返回钮的底跟着深。返回钮在 `.play` 外面，要单写一条。 |
| `.play.look-dice .chfull.is-proto .compass__dist` | `margin-top`、`padding`、`background` | `pages/play/index.wxss` | `.play`、`.chfull`、`.is-proto`、`.compass__dist` | 罗盘下的字没有底托，带着会把罗盘顶偏、挤到红印。两边排版一样。 |
| `.play.look-dice .chfull.is-proto .theme-gpill` | `clip-path`、`font-family`、`line-height` | `pages/play/index.wxss` | `.play`、`.chfull`、`.is-proto`、`.theme-gpill` | 网页四套都是同一颗：不切角、界面字。高、左右、字号、圆角已经并进上面 `.is-proto` 那条。 |
| `.play.look-dice.look--paper .chfull.is-air .look-tex` | `background` | `pages/play/index.wxss` | `.play`、`.look--paper`、`.chfull`、`.look-tex` | 会动的天自己带光，斜光收掉，不叠两层。 |
| `.look-dice .tb-group.is-none` | `display` | `pages/play/theme-backpack.wxss` | `.tb-group`、`.is-none` | 空的一组也占着下边距，收掉。`is-none` 是新加的。 |
| `.look-dice .pb-clue > .tb-clue-copy` | `margin-top`、`font-weight`、`color` | `pages/play/theme-backpack.wxss` | `.pb-clue`、`.tb-clue-copy` | 线索那行字的粗细和颜色跟弹层走，上下各 9 像素，网页的数。 |
| `.pb.look-dice` | `--pb-ink`、`--pb-ink-rgb`、`--pb-mute` | `pages/playkit/components/proto-bag/index.wxss` | `.pb` | 背包里的字色改跟弹层材质那一组。变量两边都要，分开写两边颜色就不同了。 |
| `.look-dice .pb-top` | `margin-bottom` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-top` | 标题下面留 8 像素，网页的数。 |
| `.look-dice .pb-st__fill` | `background`、`border-radius` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-st__fill` | 数值条的颜色跟这一格的字走，两头圆。颜色两边一样。 |
| `.look-dice .pb-k` | `letter-spacing` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-k` | 小标题的字距，网页 .16em。 |
| `.look-dice .pb-task .pb-row__s` | `margin-top`、`line-height` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-row__s` | 任务那两行合起来高 61，和网页的行高对上。 |
| `.pb--stardust .pb-x` | `box-shadow` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-x` | 关闭钮的彩边。底色已经并回原来那条。 |
| `.pb--stardust .pb-sbtn, .pb--stardust .pb-btn` | `box-shadow` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-sbtn`、`.pb-btn` | 按钮的彩边，网页的数。阴影两种引擎都认。 |
| `.pb--stardust .pb-sbtn.pri, .pb--stardust .pb-btn--pri` | `box-shadow` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-sbtn`、`.pri` | 主按钮的彩边和落影，网页的数。 |
| `.tok__disc.is-dice::before` | `content`、`position`、`left`、`top`、`right`、`bottom`、`border-radius`、`background` | `pages/playkit/components/proto-bag/index.wxss` | `.tok__disc` | 徽章外圈的虹彩。旧的那条写在 `@supports` 里只给 WebView；这一条两边都画，配下一条盖住中间。`is-dice` 只有开着掷骰才挂。 |
| `.look-dice .tok__pic` | `box-shadow` | `pages/playkit/components/proto-bag/index.wxss` | `.tok__pic` | 图外面多一圈实色，盖住彩圆的中间，只露最外一道边。和上一条是一对。 |
| `.look-dice .tok__n` | `font-size` | `pages/playkit/components/proto-bag/index.wxss` | `.tok__n` | 11.5 像素，七个字正好放不下、截成省略号，和网页同一处截断。 |
| `.pb--paper .pb-k` | `letter-spacing`、`font-family` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-k` | 纸本小标题用宋体、字距 .3em。 |
| `.pb--paper .pb-x` | `background` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-x` | 纸本关闭钮的底，网页 8%。 |
| `.pb--paper .pb-sbtn, .pb--paper .pb-btn` | `border-radius`、`background-color`、`background-size`、`background-repeat`、`font-family`、`font-weight`、`letter-spacing` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-sbtn`、`.pb-btn` | 纸本按钮是印上去的字块，形状和墨色在行内那张图里，这里让开底色、换宋体。图两边同一张。 |
| `.pb--paper .pb-btn` | `letter-spacing` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-btn` | 小按钮的字小，字距跟着小。 |
| `.pb--paper .pb-sbtn.pri, .pb--paper .pb-btn--pri` | `color` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-sbtn`、`.pri` | 主按钮上的字色跟那张图配，五种纸不一样，不能借原来那条。 |
| `.look-dice .pst` | `background`、`filter` | `pages/playkit/components/proto-bag/index.wxss` | `.pst` | 邮票的齿孔画成一张图。原来靠遮罩抠，Skyline 抠不出；两边用同一张，不留两套。`filter` 是关掉原来的落影。 |
| `.look-dice .pst__b` | `flex`、`padding-top`、`margin-top`、`font-size` | `pages/playkit/components/proto-bag/index.wxss` | `.pst__b` | 邮票上的名字 7.5 像素，网页的数。上下各让一点，字头不被裁。 |
| `.look-dice .pst__ft` | `flex`、`font-size`、`letter-spacing`、`overflow` | `pages/playkit/components/proto-bag/index.wxss` | `.pst__ft` | 邮票上的城市和编号 5.5 像素，不裁。 |
| `.pb--survival .pb-ind` | `background` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-ind` | 选中页签的白底，网页的数。 |
| `.pb--survival .pb-x` | `background` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-x` | 关闭钮的底，网页 16%。 |
| `.pb--survival .pb-sbtn, .pb--survival .pb-btn` | `background`、`box-shadow` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-sbtn`、`.pb-btn` | 按钮的底和彩边，网页的数。 |
| `.pb--survival .pb-sbtn.pri, .pb--survival .pb-btn--pri` | `background`、`color`、`box-shadow` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-sbtn`、`.pri` | 主按钮的底、字、影，跟弹层材质那一组走。 |
| `.pb--cyber .pb-k` | `letter-spacing`、`color`、`font-family` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-k` | 城市小标题用等宽字、主色。 |
| `.pb--cyber .pb-x` | `border-radius`、`background` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-x` | 关闭钮是小圆角方块，网页的数。 |
| `.pb--cyber .pb-sbtn, .pb--cyber .pb-btn` | `border-radius`、`background`、`letter-spacing` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-sbtn`、`.pb-btn` | 按钮是小圆角方块，网页的数。 |
| `.pb--cyber .pb-sbtn.pri, .pb--cyber .pb-btn--pri` | `background` | `pages/playkit/components/proto-bag/index.wxss` | `.pb-sbtn`、`.pri` | 主按钮的主色底。字色已经并回原来那条。 |
| `.look-dice .tkt__c::after` | `content`、`position`、`left`、`top`、`width`、`height`、`margin`、`border-radius`、`background` | `pages/playkit/components/proto-bag/index.wxss` | `.tkt__c` | 票上打的孔用一个实心圆画。旧的遮罩那条只给 WebView；两边都这么画，位置一样。 |

## 只管新类名、新变量的（9 条规则，21 处）

| 选择器 | 声明 | 文件 | 碰到的老类名 | 理由 |
|---|---|---|---|---|
| `.look-dice .ls-grid` | `margin` | `pages/play/components/list-sheet/index.wxss` | 没有 | 网页这里的上下边距是叠掉的，小程序用 flex 不叠，两种引擎都一样不叠。 |
| `.look-dice .ls-slot` | `position` | `pages/play/components/list-sheet/index.wxss` | 没有 | 给下一条的照片当定位的底。 |
| `.look-dice .ls-slot__img` | `position`、`left`、`top`、`width`、`height` | `pages/play/components/list-sheet/index.wxss` | 没有 | 照片按 3:4 铺，下边被格子裁掉，和网页一样。两边排版一样。 |
| `.rd-low` | `position`、`z-index`、`opacity`、`transition`、`pointer-events` | `pages/play/index.wxss` | 没有 | 顶栏里接替返回钮的那一颗，新加的元素，两边都要画。 |
| `.dice-air` | `z-index` | `pages/play/index.wxss` | 没有 | 新加的天气层，压在正文后面。别的定位借 `.dice-veil`，只剩这一句。 |
| `.pb--stardust` | `--pb-bg`、`--pb-acc`、`--pb-on-acc` | `pages/playkit/components/proto-bag/index.wxss` | 没有 | 星尘背包自己的三个颜色变量。`pb--*` 只有开着掷骰才挂上（`dice` 有值），没开的局没有这个类。 |
| `.pb--survival` | `--pb-bg` | `pages/playkit/components/proto-bag/index.wxss` | 没有 | 末世背包选中页签的字色。`pb--*` 只有开着掷骰才挂上。 |
| `.pb--cyber` | `--pb-bg` | `pages/playkit/components/proto-bag/index.wxss` | 没有 | 城市背包的底色变量。`pb--*` 只有开着掷骰才挂上。 |
| `page` | `--cy-ease-gain`、`--cy-ease-stop-card`、`--cy-ease-star-fly` | `style/tokens.wxss` | 没有 | 三条曲线的名字，只是变量，没人用就没有任何变化。两边共用一份。`--cy-ease-gain` 是 feat 自己带来的，不是这一支加的。 |
