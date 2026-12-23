# story-ending 接线（故事页，M0-a）
放两处，同一份 `run`、`page`、`look`、`pal`、`pet`、`petName`、`reduced`：
1. `part="solo"`：结局章打开、`run.ending` 不为空时，放在故事流上面一层，`show=true`。组件底色透明：这时故事流、顶栏、宠物先收起（opacity 0）。
2. `part="last"`：结局章故事流的最后一块，占一屏高，`show` 等第 1 处发 `done` 以后再给 true；滑到露出来自己开始。

结局章没有别的字要讲时（`replace=true` 且没收到 `overflow`），也可以只放一个不带 `part` 的，两屏连着演。

`page = { name, take, closing, inks, font, resumed }`
- `take` 收下那行字，没有就用「收下《name》的纪念」；`closing` 原结局最后一段，`run.ending.lines` 为空时用，用了它故事流里就别再放这一段。
- `inks` 本机记下的笔迹 `{ 站号: {text,fs,lines,dwell} }`，可不给；`font` 手写字体加载后的名字，可不给。
- `resumed` 进页面第一次读状态时结局就已经有了：给 true，直接是最后的样子；第 1 处不用放。

| 事件 | 页面做什么 |
|---|---|
| `overflow {text, lines}`（第 2 处，排版时就发） | `text` 作为一段正文，放在第 2 处前面 |
| `act {type:'drift'}` | 那句话开始让开：故事流、顶栏、宠物放回来 |
| `done` | 第 1 处：给第 2 处 `show=true`。第 2 处：演完了，可以预备纪念卡 |
| `feel {name:'take'}` | 震一下（原型 12ms） |
| `act {type:'memento'}` | 打开纪念卡，一次演出只发一次 |

空样子：`ending` 为空、或 `run.end.final` 不为真 → 什么都不显示、不发事件。没写过话 → 没有第一屏（第 1 处不会发 `done`，直接给第 2 处 `show=true`）。版本为空或 `plain` → 居中、没有骰子、不残。
右下角约 27% 屏高留给宠物；矮屏字多时「收下」会往下让，宠物请收起。
换掉替身：只改 `deps.js` 里 ink、die 两行，删 `_stub-*.js`。`ink.js`、`die-mini.js` 已按 b、d 两个分支上的版本试接过。
