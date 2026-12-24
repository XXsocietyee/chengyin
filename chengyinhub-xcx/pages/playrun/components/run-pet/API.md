# 阿蓬的接口（pet 组定，2026-12-23 第 3 版：加了 `pet`、`put`、`shade`，掷骰的地平线和原型对齐）

改接口只由 pet 组长改；要加东西在自己的 PR 里写一句，或者找 pet 组长。

## 用哪一个
| 场合 | 用什么 | 画布 |
|---|---|---|
| 掷骰、分点数、输赢、宠物模式 | `<run-ground id="pet">`：地面和阿蓬画在**同一块**画布里 | 1 块（骰子再占 1 块，正好两块） |
| 做题、故事角落 | `<run-pet id="pet">`：只有阿蓬，没有地面 | 1 小块 |

两个组件的方法一模一样，都用 `this.selectComponent('#pet')` 拿到再调。同一屏只放其中一个。

## 属性
`show` `look` `pal` `reduced` 照 RULES 第 3 节。另外：
- `pet`：哪一个宠物，`peng` 阿蓬（默认）、`douya` 豆芽、`gudu` 咕嘟、`mashu` 麻薯、`mian` 绵绵。动作表、格子大小、脚底位置五个一样。图按 `<pet>/<动作>@<档>.webp` 取。一局开始时由外面定下，中途不换。代码和句子里都不写死名字，句子里用 `{pet}`。
- `mode`：`run-pet` 用 `corner`（故事右下角）或 `quiz`（做题）；`run-ground` 用 `duel`（掷骰）、`free`（宠物模式）、`arrive`（到站）。
- `data`：`{pos:{x,near}, tucked}` 一开始站哪、是不是收起来。

## 位置和远近
`{x, near}`。`x`：-1 左边缘，0 正中，1 右边缘。`near`：0 地平线，1 最近。大小跟着 `near` 走，不单独设。
要换成屏幕像素用 `run-pet/space.js` 的 `toScreen` / `toGround`，骰子和东西也用它，才站在同一块地上。

## 动作名（13 个，`run-pet/clips.js`）
`idle` 待机、`talk` 说话、`cheer` 欢呼、`sad` 难过、`sniff` 嗅、`poke` 被戳、`sleep` 睡，
`walkf` 朝你走来、`walkb` 背着走远、`walks` 侧着走、`walkq` 斜着走远、`walk` 斜着走近（左）、`walkr` 斜着走近（右）。
走路的朝向由 `to()` 自己选，别的组不用管。

## 方法
| 方法 | 做什么 |
|---|---|
| `act(name, ms)` | 做一个动作，`ms` 后回到待机；不写 `ms` 就一直做 |
| `pose(name, frame, {flip})` | 定在某一帧不动，给输赢那种一拍一拍的表演用。下一次 `act` 解除 |
| `to({x, near}, {run})` → Promise | 走过去，到了才 resolve。被新的 `to` 打断时 resolve(false) |
| `put({x, near})` | 直接到位，不走路、不换动作，可以每帧调。掷骰时来回倒脚、慢慢走近用它，走路的动作自己用 `act('walkf')` 等配 |
| `shade({dark, rim, color})` | 压暗身子（0～1）、描一圈边（0～1，颜色 `color`），输赢那一下用；都传 0 就恢复 |
| `at()` | 现在的 `{x, near}` |
| `box()` | 身子在组件里的矩形 `{x, top, bottom, w, h}`，`x` 是中线，css px。骰子避让、气泡定位都用它 |
| `say(text, {ms, tap})` | 说一句。气泡不盖住脸。`tap:true` 时气泡能点，点了发 `act {type:'pet.say.tap'}` |
| `hush()` | 收起气泡 |
| `carry(地址)` | 头上顶一张纸，插在头后面；不给就拿掉。故事角落和宠物模式都有，做题时不画。地址就是宠物模式那张：`run-pet-mode/art.js` 的 `src(art, 'c:' + leg.carry, 'pic')` |
| `hop(n)` `squash(v)` `lean(v)` | 跳一下；压扁（负）或拉长（正）；歪一下。数值和原型一样 |
| `enter({from})` / `leave({to})` → Promise | 进场、退场，`left` `right` `bottom` |
| `tuck(on)` | 收到边上 / 叫出来，只在 `corner` 有用 |
| `good({first, line, by, right, bottom, at, slow, late, frames, turns, then, bub})` → Promise | 做题答对。`first` 一次答对：跑进来、欢呼、跳两下；不是一次：走进来点点头。后面几个见下面 |
| `bad({nth, hp, hint, line, by, right, bottom, wait, slide, tug, bub})` → Promise | 做题答错：从底下探出来垂着头，再缩回去。`hint:true` 时留下来，点它发 `act {type:'pet.hint'}` |
| `gone()` | 立刻收场，题关掉时调 |
| `stop()` | 停钟、放掉图。页面隐藏和卸载时组件自己会调 |

`by` 是大小（0.5～0.92），`right` `bottom` 是离右边和底边多少 px，`line` 是这一句说什么。各种题的句子和站位由出题的组传进来；不传就用默认的。

## 做题：每种题自己的演法
都可以不传，不传就是网页公用的那一套。
- `at`：从调用那一刻算，过多少毫秒才说话、跳。走进来照旧马上走，到了站着等。
- `slow`：走进来用多少毫秒，不写是 620。
- `late`：叫它的时候已经晚了多少毫秒（外壳量回复要一两帧）。屏幕外面那一截就省掉这么多，露出来的时刻不变。
- `bub.even`：气泡折行时几行尽量一样长（网页 `text-wrap: balance`）。
- `frames`：`{ms, list:[[时刻 0～1, 横, 竖, 往上几像素, 快慢], …]}`，盖掉第一下跳；快慢写 `'linear'` `'in'` `'out'`，不写是匀速。第二下小跳照旧。只在 `first` 时有用。
- `turns`：`{at, ms, acts, cw}`，欢呼到一半原地转一圈。`at` 从开口算，不写是 1250；`ms` 每格多久，不写是 105；`cw` 玩家顺时针画的写 true。图没取齐就不转。
- `then`：`{act, ms}`，走到就做这个动作，做完待着，不欢呼不点头。`line` 传空字符串就不说话。
- `slide`（`bad`）：`{up, down, ms, ease}`，露头时比站位低多少（46）、藏着时低多少（170）、多久（500）；`ease` 写 `'up'` 会弹一下，`'glide'` 不弹。写了 `x` 就改成从右边 x 像素外进来（不写 `down` 就不上下动），0.45 秒退回右边。
- `tug`（`bad`）：`{x:[0,9,1,11,-3,0], turn, ms, delay}`，左右拽。`x` 按没缩的格子算，同时歪 `x*turn` 度；整段先慢后快再慢。只动身子，气泡不动；减弱动态时不拽。
- `line` 传空字符串就不说话（`good` `bad` 都是）。
- `bub`：气泡，照网页 `pet.css` 的数字原样传：`{right 或 left, bottom, max, size, lh, pad:[上下, 左右]}`。离的是宠物那个 150×159 的格子，`max` 含内边距，都跟着 `by` 一起缩；网页另外把整个气泡放大过的（选字）写 `zoom` 几倍，只管弹起来沉下去那 8 像素。不写是 118、66、190、15、1.4、[11, 15]。脚下那一条（`by` 小于 .7）不看它。

## 事件
`act`：`{type:'pet.tap'}`、`{type:'pet.say.tap'}`、`{type:'pet.hint'}`。`feel`：`{pet}`。`done`：进场退场完。

## 规矩
- 掷骰时它是对手，不帮腔；做题时它是朋友。
- 不生成话。只说传进来的句子和写好的默认句子。
- 同时在用的切图不超过两张。换动作叠化 140 毫秒；掷骰那一场（`duel`）和网页一样直接换。新图没到就停在旧动作，不闪空。
- `reduced`：每个动作只放一张不动的图，`to` 直接到位，Promise 照样 resolve。
