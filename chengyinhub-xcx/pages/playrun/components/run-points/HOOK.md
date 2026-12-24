# run-points 怎么接

```xml
<run-points id="run-points" show look pal pet reduced run="{{run}}" geo="{{geo}}" bind:act bind:cue bind:feel bind:done />
```
- `run.phase === 'POINTS'` 时放上来，`geo` 用这一刻的 `run-duel.geo()`（镜头可能已经被 run-open 退过）。默认分法用 `run.suggest`，上限用 `run.caps`。
- `data`：`go hp sta luck` 换掉默认的字，可不给。`hp` 不给、或者给的是服务器补的「生命」「生命值」，都写 HP。
- `act`：`points {hp, sta, luck}`；8 秒没回来再发一次 `refresh {}`。
- 没交成以后按钮写「再试一次」。
- **没交成要告诉它**：`selectComponent('#run-points').fail(why)`，马上能再点，分好的不丢。不叫也会在 8 秒后自己放开。
- 交成了：把新的一局放进 `run`（`stat` 有了、`phase` 变了），它收场，260 毫秒后 `done {hp, sta, luck}`（服务器记下的那份）。
- `cue`：`cam.to({dz: 1.2, dx: 0})`；`die.heat(1)`，130 毫秒后 `die.smash()`；`rival.vanish(毫秒)`；`pet` 的 `place act hop say`。进来不管输赢都是 `cheer` 930 毫秒接 `talk` 1300 毫秒，跳一下；手放下来（930 毫秒）才说 `core/pet-words.js` 的 `deal`（`data.deal` 给了就用给的），再过 2.8 秒收。点「出发」当场收话、`poke`、跳一下，不等服务器。
- **`die.smash()`、`rival.vanish(ms)` 要 run-duel 认**：前一个是玩家那颗当场没了（连影子、脚边的光一起，扬一点尘），碎开的光由这里画；后一个是它那颗在 ms 里缩没，0 就是立刻。run-duel 不认就什么都不发生，骰子会留在台上。
- `feel`：`slam`（碎）、`tick`（每蹦出一颗，共三下）、`drag`、`press`。
- z-index 47。三颗图形和条画在自己一块二维画布上（下半屏），哪一样变了只擦、只画哪一样；画几倍从 `core/canvas.js` 取，跟不上自动降。停稳了只剩三颗自己轻轻动，减弱动态完全不动。400 毫秒还拿不到就用普通视图画同样的东西（同一叠图层写成 SVG，动作也一样），晚到了再换上。数字是普通视图。四套材质都在 `engine/solid.js` 的 `MAKE`（不描边），节奏都在 `engine/dust.js` 的 `T`，三颗怎么动在 `LIVE`。用了 `../run-open/engine/` 里的几个文件，两个目录要一起带。
- 1 秒左右全停稳就能拖，把手同向晃一次（到 1.6 秒完），没碰过隔 4 秒再晃一次，一共两次；能拖以后 0.32 秒「出发」才出来，在那以前那块地方是空的；`fail()`、返回、`kept` 都照旧。
- 按返回：`data.back` 为真，先发一次 `act keep {part:'points', state}`（拨到哪），再往下退掉。总控存着，再打开时放进 `data.kept`；不是同一局、同一掷就不认。
- 拖动：两根把手各是一张画好的图，和三个数字、箭头一起由渲染层挪（Skyline `sky.js` 的 worklet，普通页面 `drag.wxs`），`setData` 只在拿起、放下时各一次。算法以 `engine/deal.js` 为准，另外两份由 `test/drag.test.js` 逐点对拍；手指位置每下仍报给逻辑层，只用来算数和给画布换格子的颜色。
- 「出发」：按下就陷下去、轻震；0.6 秒没回才慢慢明暗呼吸，8 秒没回写「再试一次」。等 `utils/act.js` 到了，换的是 `engine/flow.js` 的 `send()` 和 `again()`。
