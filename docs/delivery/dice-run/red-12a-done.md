# red-12a 交付

结论：第 2 条改完。第 1 条除两处以外都绿，那两处各在一个不许动的文件里。第 6 条没有找到要改回去的样式，但这份测试本身还是红，要定新的比较起点。

## 第 1 条：静态门

| 红 | 原因 | 改了哪里 | 跑了什么 | 结果 |
| --- | --- | --- | --- | --- |
| 硬编码颜色、字号 | 刻意的原型值没写行内说明；门每个文件每类只报前三处，全列出来是 33 行 | `play/utils/dice-map.js`；`run-map/{board,land-cyber,land-survival}.js`；`run-duel`、`run-ground`、`run-pet-mode`、`story-die`、`story-echo`、`story-next` 的 `index.wxss`；`story-next/look.js`；任务书没列的 `subpackagePass/run-passport/sticker.js`。照同目录写法在行尾加 `ds-ok` 和理由，色值和字号没改 | `ds-hardcode-gate.sh --ci` | 绿 |
| 单位没兜底 | 插值后面直接跟单位 | `run-duel/index.wxml`、`subpackageMember/signup/index.wxml` | `ui-theme-unit-lint.js --units` | 绿 |
| 跨分包引图 | 票夹那份 `store.js` 副本里带着玩法分包的图片路径 | `still` 从 `run-pet/store.js` 搬到新文件 `run-pet/still.js`，`run-ground`、`run-pet` 改从那里取；副本按脚本重新生成 | `component-path-resolve-lint.js`、`gen-shared-copies.js --check` | 绿 |
| 没人读的字段（U4） | `setData` 了但画面不用，或只给读屏用 | `run-ball`、`run-pet-mode`、`run-map`；截图壳 `tests/playrun/{fly-film,map-seam}/page/index.js` | `setdata-dead-field-lint.js`、`ui-validity-gates.js` | 绿 |
| 动态 `setData`（U4） | 用了展开、变量，静态查不了 | `run-ball`、`run-duel`、`scene-pic`、`route-fly`、线索页，字段逐项写明 | `ui-integrity.js` | 11 处剩 1 处 |

行为上有变化的三处：

- `run-ball`：页面藏起来时，手机示意图的动画现在会停。停的样式早就写了，页面一直没挂上那个类名。还没开始计数时，读屏的状态那句会念「怎么补」。
- `run-map`：读屏念的那句从最外层挪到画布上，画布标成图片。
- `run-pet-mode`：宠物名字改从固定的名字表取；没人用的 `dots` 删了。

测试改动只有一处：`tests/unit/playrun-pet-store.test.js` 里 `still` 的引入路径跟着新文件走，断言没动。

**还红的两处**

- `story-next/index.js:41` 用变量 `setData`，门要求逐项写明。这个文件不许动。
- `pages/play/index.wxml:212` 的 `onNextTap` 点击区没有可读名字，也没有按压反馈。这个文件归另一支。

## 第 2 条：列表的键

`panel-items/book/model.js` 给念头、人物、代价每条加了不重复的 `id`，`index.wxml` 三处改用它；代价从纯文字改成带 `id` 的条目。`tests/playrun/clue-book` 全过。

## 第 6 条：和旧版逐条比样式

红的是 `tests/unit/r17-l17-journey.test.js` 里和 `origin/r16-z25` 比的那条；`skyline-webview-equiv.test.js` 自己 6 条全过。拿到那个分支后复现：302 个文件里 232 个有差异，19304 处。没有这个分支时，那条测试会跳过。

**减包的提交：没有发现画面变化，没有要改回去的。** 从那个起点以来有 15 个减包提交动过样式。我写了一个临时的只读脚本，把每个提交前后的样式连同引入的文件展开，比三样：同一选择器最后生效的值、简写和分写的先后、同一元素上两个选择器谁压过谁。故意改一处边距，它能报出来。

| 提交做的事 | 结果 |
| --- | --- |
| 合并重复声明、抽共用样式、删被盖住的声明 | 生效的值和先后都没变 |
| 删没用的类、插画、变量 | 报出来的规则逐条查过，页面上没有元素或组件在用 |
| 五块半屏、陪伴角色、圣诞站卡搬分包 | 内容一致；陪伴角色多了两条「隐藏时不接点击」，看不见 |

这是静态比较，没有截图，也没上真机。

**按文件分（232 个）**

- 161 个只被减包提交动过，按上面的结论算等价。
- 71 个还被别的功能提交动过。这些是后来有意改的样式，我没有逐个判断该不该改，也没有退回。

测试仍是红的：它的起点是 4000 多个提交以前，功能改动也会算成差异。没有改脚本，也没有加放行清单。需要定一个新的比较起点。

## 受影响的测试

- 不用浏览器的 156 份：1638 条过，11 条没过。
- 那 11 条在起点 `dice/base-11` 的代码上跑，也是同样 11 条没过，不是这次带来的：
  - `press-feedback-coverage-contract` 4 条、`tap-feedback` 1 条：看到的原因都指向上面 `index.wxml:212` 那一处。
  - `playrun-loop-hidden-contract` 2 条：宠物模式那三个点已经改成只闪三次，登记里还写着一直循环。
  - `motion-property-ratchet` 1 条：动画 102 组，上限 100。
  - `m7-u2/story`、`dice-run-try`、`playrun-dice-wait` 各 1 条，没有查原因。
- 用到浏览器的 `dg-petmode`、`fly-film/map`、`m7-b/component`：全过。
- `tests/playrun/map-seam` 三份：9 条全过。

## 整套静态门

最后跑了一次 `ci/xcx-check.sh`：未通过，只剩两个子门禁红，就是第 1 条末尾那两处：可点元素要有可读名称（`index.wxml:212`）、UI-GATE-0（`story-next/index.js:41`）。其余子门禁都绿。

`ci.yml` 里另外几步：RequestBody、危险动作确认、发布契约在起点上就是绿的；ESLint 那步没有跑。
