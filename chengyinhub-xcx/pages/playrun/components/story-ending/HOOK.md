# story-ending 接线（故事页，M0-a）
由总控 `run-stage` 挂，同一个实例先 `part="solo"` 再 `part="last"`；两段之间可以卸掉再挂。都是盖满屏幕的浮层，底色透明，让故事页的背景透出来，所以演的时候正文、顶栏、宠物要先收起（opacity 0）。
不带 `part`：两屏连着演。`data` 不给，给 `run` 和 `page`。

`page = { name, closing, inks, font, resumed }`
- 底下那颗按钮是「收下纪念」，和护照的「盖章」同一份样式（`skins/cta.wxss`），颜色跟主题；`closing` 原结局最后一段，`run.ending.lines` 为空时用，用了它故事流里就别再放这一段。
- `inks` 本机记下的笔迹 `{ 站号: {text,fs,lines,dwell} }`，可不给，`story/host.js` 已经写进 `page.ending.inks`；`font` 手写字体加载后的名字，可不给。
- `resumed` 进页面第一次读状态时结局就已经有了：给 true，直接是最后的样子，不用先演 solo。

| 事件 | 页面做什么 |
|---|---|
| `overflow {text, lines}` | 演那句话时就发。`text` 作为一段正文，接在原结局后面；重挂会再发同一段，页面要认得，别放两遍。`replace=true` 时也要给它一段路读，不能从 solo 直接跳 last |
| `act {type:'drift'}` | 那句话已经淡完，和 `done` 同一刻：故事流、顶栏、宠物放回来 |
| `done` | 每段各一次。solo：那句话已让开。last：演完了，可以预备护照 |
| `feel {name:'press'}` | 震一下（原型 12ms） |
| `act {type:'memento'}` | 打开护照，一次演出只发一次 |

空样子：`ending` 为空、或 `run.end.final` 不为真 → 什么都不显示、不发事件。没写过话 → 没有第一屏，`part="solo"` 会马上发 `done`。版本为空或 `plain` → 居中、没有骰子、不残。
最后一屏让开顶栏两行（胶囊下面 97 像素），顶栏可以留着；右下角宠物也可以在，矮屏字多时请收起。
演那句话时网页的顶栏、罗盘、宠物全是收着的，走掉 330 像素（约 1.3 秒）才回来，这个要页面做。
时刻表在 `flow.js` 开头：900 落笔、写 字数×190（1500–5200）、停 2400、1496 走完。玩家碰过、或者开了减弱动态，就停在那里，最晚 27 秒自己让开（总控等 30 秒就当坏了）。
手写字没给 `font` 就用 `CyMaShan`。
