# run-points 怎么接

```xml
<run-points id="run-points" show look pal pet reduced run="{{run}}" geo="{{geo}}" bind:act bind:cue bind:feel bind:done />
```
- `run.phase === 'POINTS'` 时放上来，`geo` 用这一刻的 `run-duel.geo()`（镜头可能已经被 run-open 退过）。默认分法用 `run.suggest`，上限用 `run.caps`。
- `data`：`go hp sta luck` 换掉默认的字，可不给。
- `act`：`points {hp, sta, luck}`；8 秒没回来再发一次 `refresh {}`。
- **没交成要告诉它**：`selectComponent('#run-points').fail(why)`，马上能再点，分好的不丢。不叫也会在 8 秒后自己放开。
- 交成了：把新的一局放进 `run`（`stat` 有了、`phase` 变了），它收场，260 毫秒后 `done {hp, sta, luck}`（服务器记下的那份）。
- `cue`：`cam.to({dz: 1.2, dx: 0})`；`die.heat(1)`，130 毫秒后 `die.smash()`；`rival.vanish(毫秒)`；`pet` 的 `place act squash hop say`。
- **`die.smash()`、`rival.vanish(ms)` 要 run-duel 认**：前一个是玩家那颗当场没了（连影子、脚边的光一起，扬一点尘），光点由这里画；后一个是它那颗在 ms 里缩没，0 就是立刻。run-duel 不认就什么都不发生，骰子会留在台上。
- `feel`：`slam`（碎）、`tick`（每拼好一个）、`drag`、`press`。
- z-index 47。光点有自己一块二维画布（下半屏，两倍像素）；400 毫秒还拿不到就用普通视图摆出图形，晚到了再换上。用了 `../run-open/engine/` 里的几个文件，两个目录要一起带。
- 光点全落定、数字停住 0.32 秒以后「出发」才出来，在那以前那块地方是空的；`fail()`、返回、`kept` 都照旧。
- 按返回：`data.back` 为真，先发一次 `act keep {part:'points', state}`（拨到哪），再往下退掉。总控存着，再打开时放进 `data.kept`；不是同一局、同一掷就不认。
- 拖动：把手由渲染层挪（普通页面 `drag.wxs`，Skyline `sky.js`），`setData` 只在拿起、过线、放下时有。算法以 `engine/deal.js` 为准，另外两份由 `test/drag.test.js` 逐点对拍；手指位置仍每下报给逻辑层，只给光点让路和算数用。
