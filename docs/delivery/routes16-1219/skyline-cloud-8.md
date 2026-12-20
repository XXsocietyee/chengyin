# Skyline 车道 cloud-8:玩法组件 mixer … walk(22 个)

分支 `fix/skyline-cloud-8`(自 `origin/r16-z25`)。范围只动 `chengyinhub-xcx/pages/playkit/components/playkit-{mixer,musiccorner,note,objectcard,photocheck,predict,pricepair,profile,qa,quiethold,random,reaction,scan,shout,silentorder,slowtask,sort,steps,stopwatch,timewindow,typein,walk}`,外加为改动同步的单测。WXS 行全部跳过(归 WXS 车道)。

## 依据

本会话的网络策略不放行 `developers.weixin.qq.com`(DNS 解析失败),官方页没能在线重读。以下按对这几页的既有了解执行,与仓库 `scripts/skyline-inventory.js` 头部(2026-12-20 读)引用的同一组页面一致:

- Skyline 概览 / 迁移指南 `…/framework/runtime/skyline/introduction.html`、`…/skyline/migration/`:页面级 `renderer: skyline` + glass-easel;组件 `this.renderer` 可判渲染器。
- WXSS 支持表 `…/skyline/wxss.html`:display 只有 none / flex / block(inline-block 只在 text 嵌套里);无 em;无 currentColor;`:not` 要 8.0.49、`:nth-child` 要 8.0.50;box-shadow 不支持多个叠加;filter / backdrop-filter 不支持多个函数;不支持多张背景图;mask 只认 `mask-image` 等展开属性;overflow 不能单独设轴、不能滚动;animation-fill-mode 一律表现为 forwards;position:sticky 不支持;表里没有 aspect-ratio / mask-composite / -webkit-line-clamp。
- 组件支持 `…/skyline/component.html`:没有 inline 布局,内联文字只能在 `text`(嵌套 text / span)里;`text` 有 Skyline 专用的 `max-lines` / `overflow`(WebView 忽略)。
- glass-easel:未声明的属性会报 `"xxx" is not a valid property`;`wx:for` 不能喂 undefined。

## 先说结论

1. **扫描器的「view 内裸文字与子元素混排」规则有误报**:正则里 `([^<]*\S[^<]*)` 的 `\S` 能吃掉一个 `<`,于是 `<view>文字</view>` 后面紧跟兄弟 `<view>` 就会命中,而真正的混排 `<view><view/>文字</view>` 反而漏报。本车道 162 条全是这种误报。我改用一个按 WXML 树判断「同一元素的直接子节点里同时有非空文字和元素」的检测(已写进新测试 `tests/unit/skyline-cloud-8-kits.test.js`),真混排只有 3 处(mixer 播放钮、predict 选项名 + 附注、qa 题干 + 「多选」),全部修了;另修了 typein 终端输入行(三段 text 并排,Skyline 下会一段一行)。**建议扫描器车道把 `\S` 改成 `[^<\s]`。**
2. **扫描器漏报的几处,本车道顺手修了**:星尘外观的虹彩发丝边 / 答对行彩虹边(conic-gradient + mask-composite,Skyline 下铺成整块彩虹,即业主看到的「彩虹装饰层」之一);图片选项与猜图方块的 `aspect-ratio`(Skyline 下没有高度,成空白块);`mask:` 简写(Skyline 只认 `mask-image`);中间夹了尺寸 / 位置的八段多背景(`.oc__c` / `.pc__c` 四角括号,其实是死规则,已删)。
3. glass-easel:宿主 `playkit/index.wxml` → 这 22 个组件、以及它们 → 子组件(play-stage / gk-mark / cy-icon …)的全部属性逐个对过声明,**没有未声明属性**;`wx:for` 全部有数组初值(嵌套的 `item.options` / `row.keys` / `item.cells` 在 JS 里都用 `|| []` 或固定构造保证是数组)。控制台的这两类报错不出自本车道组件。唯一例外见「没改」第 6 条。
4. WebView 逐像素不变的做法(按优先级):① 等价写法(em → rpx、currentColor → 元素自己的字色变量、`:not` / `:nth-child` → 正向类且特异性不变、inset 描边阴影 → 同宽 border + border-box、aspect-ratio → 按包含块宽度算的底内距);② 级联兜底(先写一条 Skyline 认的单层写法,再写原多层写法:WebView 取后一条,Skyline 不认后一条就留前一条,认也只取第一层,两种情况结果一样);③ 只在 Skyline 挂的类(组件自己判 `this.renderer === 'skyline'`):qa、random、musiccorner 三个。

## 前后计数(`node scripts/skyline-inventory.js --json`,本车道范围,不含 WXS)

| 组件 | 扫描总数 前→后 | 非文字硬项 前→后 | 软项 前→后 | 「裸文字」前→后(误报) |
|---|---|---|---|---|
| playkit-mixer | 9 → 7 | 2 → 0 | 0 → 0 | 7 → 7 |
| playkit-musiccorner | 18 → 11 | 8 → 2 | 4 → 3 | 6 → 6 |
| playkit-note | 4 → 4 | 0 → 0 | 0 → 0 | 4 → 4 |
| playkit-objectcard | 19 → 18 | 1 → 0 | 2 → 2 | 16 → 16 |
| playkit-photocheck | 29 → 10 | 2 → 1 | 19 → 1 | 8 → 8 |
| playkit-predict | 8 → 5 | 0 → 0 | 3 → 0 | 5 → 5 |
| playkit-pricepair | 6 → 5 | 0 → 0 | 1 → 0 | 5 → 5 |
| playkit-profile | 5 → 5 | 0 → 0 | 0 → 0 | 5 → 5 |
| playkit-qa | 44 → 40 | 9 → 7 | 6 → 4 | 29 → 29 |
| playkit-quiethold | 13 → 8 | 5 → 0 | 1 → 1 | 7 → 7 |
| playkit-random | 18 → 17 | 7 → 6 | 5 → 5 | 6 → 6 |
| playkit-reaction | 8 → 4 | 5 → 1 | 0 → 0 | 3 → 3 |
| playkit-scan | 15 → 14 | 2 → 1 | 1 → 1 | 12 → 12 |
| playkit-shout | 11 → 7 | 4 → 0 | 0 → 0 | 7 → 7 |
| playkit-silentorder | 5 → 5 | 0 → 0 | 0 → 0 | 5 → 5 |
| playkit-slowtask | 9 → 9 | 1 → 1 | 0 → 0 | 8 → 8 |
| playkit-sort | 8 → 6 | 1 → 0 | 1 → 0 | 6 → 6 |
| playkit-steps | 10 → 5 | 5 → 0 | 0 → 0 | 5 → 5 |
| playkit-stopwatch | 10 → 4 | 6 → 0 | 0 → 0 | 4 → 4 |
| playkit-timewindow | 4 → 4 | 0 → 0 | 0 → 0 | 4 → 4 |
| playkit-typein | 16 → 9 | 9 → 2 | 1 → 1 | 6 → 6 |
| playkit-walk | 7 → 4 | 3 → 0 | 0 → 0 | 4 → 4 |
| **合计** | **276 → 201** | **70 → 21** | **44 → 18** | **162 → 162** |

按 WXML 树的真实混排检测:**3 → 0**(mixer / predict / qa 各 1),另有 typein 终端输入行三段 text 并排 1 → 0。

剩下 21 条硬项都已处理,只是扫描器按文本匹配仍会看到留给 WebView 的那条声明:

| 位置 | 扫描项 | 处理 |
|---|---|---|
| musiccorner:49 | display:inline(城市眉标方点 inline-flex) | Skyline 挂 `mc--sky`:眉标改 flex 行、方点改块 |
| musiccorner:53 | 多个 box-shadow | 误报(只有一层,逗号在 rgba 里) |
| photocheck:42 | filter 多个函数 | 级联兜底 `blur(14px)` |
| qa:202–205 | filter 多个函数(烧穿关键帧) | 每帧先写单函数兜底(提亮 / blur) |
| qa:354 | 多个 box-shadow(快门) | 级联兜底:外圈光环一层 |
| qa:25 / typein:164 | display:inline-block | 已在 text 嵌套里(官方允许);typein 光标由 inline-flex 改 inline-block,空盒基线相同 |
| random:58 / 71、60 / 61 / 73 / 74 | var() 兜底里的多层阴影 / blur+saturate | var() 里没法可靠级联兜底 → Skyline 挂 `rd--sky`:投影一层 + 单个 blur |
| reaction:53 | em(`gap: .27em`,继承字号取决于宿主) | 级联兜底:先 `gap: 12rpx`,WebView 仍按 em |
| scan:27、slowtask:90 | 多个 box-shadow(判对绿闪) | 级联兜底:绿圈一层 |
| qa:312 | position:sticky | 没改,见下 |
| typein:158 | overflow:auto | 没改,见下 |

## 逐组件改动

- **mixer**:播放钮三角 / 静音键描边的 currentColor → `var(--gk-ink)`(两者 color 本来就是 --gk-ink);「播放这一段」包进 text。
- **musiccorner**:`:not(.mc--look)` → 无外观时挂 `mc--nolook`(同 diyname 现成写法);三角 / 暂停条 currentColor → `var(--mc-on)`;眉标 / 题目 em → rpx;外观卡在 Skyline 下多挂 `mc--sky`(拼在 gkLook 里,半屏无外观不挂):不画虹彩发丝边、城市眉标方点改 flex。
- **objectcard**:em → rpx;删死规则 `.oc__c` 四角括号(八段多背景,模板早已不画)、`.oc__req--why` 第一条(被后面同名规则整条覆盖)、`.oc__again` / `.oc--press`(全仓无引用)。
- **photocheck**:13 处 `.pc:not(.pc--inline)` → 根节点挂 `pc--full`,写成 `.pc.pc--full`(特异性同为 0,2,0);`:not(.pc--passed)` → `pc--np`;`.pc__verdict:not(.pc__verdict--no)` 拆成「全部白字 + 判错那条 4 类名回红」;filter 级联兜底;em → rpx;删死规则 `.pc__c`(业主 12-11 起模板不画)。
- **predict**:`:nth-child(2..4)` 逐行晚 50ms → wx:for 序号类 `pd__o1..3`(`.pd--in .opt.pd__oN`,特异性同);选项名 + 附注包进一个外层 text。
- **pricepair**:`aspect-ratio: 1` → `height:0; padding-bottom: calc(49.99% - 7.5rpx)`(百分比内距按包含块宽度算 = 自身宽),图 / 色块改绝对定位铺满。
- **qa**:题干 + 「多选」包进外层 text;`.qa__opt:not(.is-right)` → 全收后 `.qa__opt.is-right { display:flex }` 放回;图片选项 `aspect-ratio: 1/1.1` → 底内距;烧穿关键帧 / 快门阴影级联兜底;em → rpx;Skyline 挂 `qa--sky`(`attached` 里判 `this.renderer`):答对行不画彩虹边。
- **quiethold / shout / steps / walk / typein / stopwatch / reaction**:`overflow-y: var(--pk-col-overflow, auto)` → `overflow:`(WebView 等价:另一轴 visible 时按规范算成 auto;内嵌时本来就是 visible);em → rpx;`mask:` 简写 → `mask-image:`;结果行去掉 `animation-fill-mode: backwards`(pk-in 末帧 = 基础态,淡出在外层 `__fade`;reaction / stopwatch 的淡出与 pk-in 同节点,`__res--fade` 同时 `animation: none`,Skyline 的 forwards 末帧不再压住淡出)。
- **typein**:终端输入行三段 text 包进外层 text;光标 inline-flex → inline-block;键帽 inset 描边 → `border` + `box-sizing:border-box`(盒子尺寸、像素不变),阴影只留一层。
- **stopwatch**:另删首条 `.swt` 里被后面同名规则覆盖的 font-family / letter-spacing。
- **random**:Skyline 挂 `rd--sky`:牌面投影一层 + 单个 blur;任务字包进 `text max-lines="6" overflow="ellipsis"`(Skyline 不认 -webkit-line-clamp;WebView 忽略这两个属性)。3D 翻面不改:两面本来就有透明度交叉,渲染层压平 3D 时也不会背面盖正面、不会镜像。
- **scan**:暂停条两层 inset 阴影 → 左右 6rpx border(border-box);判对绿闪级联兜底。
- **slowtask**:判对绿闪级联兜底(兜底写成前一条同名规则,原规则正文不动,`feedback-1210-c` 钉的写法照旧)。
- **sort**:删 `.so__label` 的两行截断(后面同名规则是 display:block / overflow:visible,从未生效);em → rpx。
- **note / profile / silentorder / timewindow**:扫描器只报了误报的「裸文字」,没有要改的。

## 没改 / 改不了(原因)

1. **qa:312 `position: sticky`(证据表最右「选」列横滑时贴边)**:Skyline 的 sticky 只有纵向列表的 sticky-header / sticky-section,横向贴边要拆表结构(选列放到 scroll-view 外),属于版式重排,不是最小改动。Skyline 下退化为跟着横滑(内容都在,只是要滑到最右)。
2. **typein:158 终端屏 `overflow:auto`**:Skyline 只有 scroll-view 能滚;换 scroll-view 会改 WebView 的滚动实现。终端皮肤是旧答题皮肤,内容一般一屏放得下。建议后续若要保留该皮肤,整体改 `scroll-view type="list"`。
3. **共享变量里的值**(归共享样式车道,`pages/playkit/style/gk-looks.wxss` / `gk-kit.wxss`):`--gk-rd-seal-ls: .3em / .35em`、`--gk-num-ls / --gk-k-ls: .12em`(em)、`--gki-bd` / `--gki-sh`(可能多函数 / 多层)、`--gk-clip` / `--lk-cut`(clip-path)、`.gk--flash` / `.gk--inl::after`(同样的多层阴影、conic + mask-composite 发丝边)、`.sbtn2` 的 clip-path。本车道组件吃这些变量,但值不在本范围,建议共享车道按本报告同样的「级联兜底 / Skyline 类」处理。
4. **软项保留**:z-index(只对兄弟节点生效:本范围覆盖层都是兄弟关系,未见压错层)、quiethold `background-clip: padding-box`(Skyline 下环底色多叠一层盘面色,星尘外观盘面即页面底色,看不出差别)、clip-path(值来自共享变量)、qa 内嵌判对后 `.qa__fb-t` 的两行截断(Skyline 下不截,只在内嵌收起态出现)、random 的 perspective / transform-style / backface-visibility(见上,已有兜底)、objectcard canvas(信息项,真机验)。
5. **Skyline 是否认 `repeating-linear-gradient` 作为 mask-image**:不确定;不认时分段电平条显示为一整条(与改前 Skyline 表现相同),需真机看。
6. **playkit-scan/ar(xr-frame 渲染器)收到未声明的 `width` / `height`**:这是 xr-frame 组件按官方写法用来定画布像素尺寸的属性,由 xr-frame 渲染器消费,不是 glass-easel 组件;没改。

## 单测改动(为改动同步,不是放宽)

- 新增 `tests/unit/skyline-cloud-8-kits.test.js`(7 项):22 个组件模板无真实混排;样式不再出现 em / currentColor / :nth-child / :not / aspect-ratio / 单轴 overflow / mask 简写 / backwards;级联兜底与 border 等价写法都在;方块底内距;`this.renderer === 'skyline'` 才 setData 挂类(WebView 零次 setData),musiccorner 半屏不挂;正向类真的挂在模板上;同节点淡出摘掉 pk-in。
- `proto-kitsa-1208-interact5`:`:nth-child(2)` 断言改认 `.pd--in .opt.pd__o1` 并核模板挂了 `pd__o{{index}}`。
- `pop-cam-1210-camera-geometry`:`.pc:not(.pc--inline) .pc__shutter` 改认 `.pc.pc--full .pc__shutter`;四角括号几何断言改成「两处都不再留 `.x__c` 规则」(模板早不画;八段渐变是 Skyline 不支持的多背景)。
- `feedback-1210-d`:本车道 6 个结果行不再要求 `backwards`,改为断言不写 fill-mode,并要求 reaction / stopwatch 的 `__res--fade` 带 `animation: none`;其余车道的组件照旧要求 backwards。
- `feedback-1210-shared`:「同节点 pk-in + --fade 必须 backwards」放宽为「backwards,或淡出类自己 `animation: none`」(后者在 Skyline 也成立)。
- `games-polish-1121-review`:翻卡正文断言改认外面多包的一层 `text max-lines="6" overflow="ellipsis"`。

## 体积

`scripts/lib/package-graph.js` estimate:pages/playkit **1254244 → 1253440(−804B)**,全部包合计 18935515 → 18934711,未动任何基线。增加的(三个组件判渲染器、兜底声明、Skyline 类)由删掉的死规则支付(两处八段四角括号、被覆盖的同名声明、无引用类、从未生效的 line-clamp、去掉的 6 条 backwards)。

## 测试

`node ../ci/prepare-mini-artifacts.js && node --test 'tests/unit/**/*.test.js'`:**21325 项,通过 21322,失败 1,跳过 2**(改前 21318 项 / 失败 1;新增 7 项全过),**0 条新增失败**。基线(origin/r16-z25)本身有 1 条失败:`P1-7 镜头朝向夹在 ±90°:开场与章间都不会把烘图街名转到倒立`,与本车道无关。

## 需要真机 / DevTools 再看的

- 三个 Skyline 类(qa / random / musiccorner)确认挂上(DevTools Skyline 下 WXML 面板看根节点类名)。
- 级联兜底在 Skyline 上确实留了前一条(看 scan / slowtask 判对绿圈、qa 快门外圈、拍照等判时的糊)。
- 猜图 / 图片选项方块有高度、图铺满;翻卡长任务字截 6 行。
