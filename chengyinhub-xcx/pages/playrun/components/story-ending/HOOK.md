# story-ending 接线（故事页，M0-a）
由总控 `run-stage` 挂，同一个实例先 `part="solo"` 再 `part="last"`；两段之间可以卸掉再挂。都是盖满屏幕的浮层，底色透明，让故事页的背景透出来，所以演的时候正文、顶栏、宠物要先收起（opacity 0）。
不带 `part`：两屏连着演。`data` 不给，给 `run` 和 `page`。

`page = { name, take, closing, inks, font, resumed }`
- `take` 收下那行字，没有就用「收下《name》的纪念」；`closing` 原结局最后一段，`run.ending.lines` 为空时用，用了它故事流里就别再放这一段。
- `inks` 本机记下的笔迹 `{ 站号: {text,fs,lines,dwell} }`，可不给；`font` 手写字体加载后的名字，可不给。
- `resumed` 进页面第一次读状态时结局就已经有了：给 true，直接是最后的样子，不用先演 solo。

| 事件 | 页面做什么 |
|---|---|
| `overflow {text, lines}` | 演那句话时就发。`text` 作为一段正文，接在原结局后面；重挂会再发同一段，页面要认得，别放两遍。`replace=true` 时也要给它一段路读，不能从 solo 直接跳 last |
| `act {type:'drift'}` | 那句话开始让开：故事流、顶栏、宠物放回来 |
| `done` | 每段各一次。solo：那句话已让开。last：演完了，可以预备纪念卡 |
| `feel {name:'press'}` | 震一下（原型 12ms） |
| `act {type:'memento'}` | 打开纪念卡，一次演出只发一次 |

空样子：`ending` 为空、或 `run.end.final` 不为真 → 什么都不显示、不发事件。没写过话 → 没有第一屏，`part="solo"` 会马上发 `done`。版本为空或 `plain` → 居中、没有骰子、不残。
右下角约 27% 屏高留给宠物；矮屏字多时「收下」会往下让，宠物请收起。
换掉替身：只改 `deps.js` 里 ink、die 两行，删 `_stub-*.js`。`ink.js`、`die-mini.js` 已按 b、d 两个分支上的版本试接过。
