# run-points 怎么接

```xml
<run-points id="run-points" show look pal pet reduced run="{{run}}" geo="{{geo}}" bind:act bind:cue bind:feel bind:done />
```
- `run.phase === 'POINTS'` 时放上来，`geo` 用这一刻的 `run-duel.geo()`（镜头可能已经被 run-open 退过）。默认分法用 `run.suggest`，上限用 `run.caps`。
- `data`：`go hp sta luck` 换掉默认的字，可不给。
- `act`：`points {hp, sta, luck}`；8 秒没回来再发一次 `refresh {}`。
- **没交成要告诉它**：`selectComponent('#run-points').fail(why)`，马上能再点，分好的不丢。不叫也会在 8 秒后自己放开。
- 交成了：把新的一局放进 `run`（`stat` 有了、`phase` 变了），它收场，260 毫秒后 `done {hp, sta, luck}`（服务器记下的那份）。
- `cue`：`cam.to({dz, dx})`（从镜头原来的地方算，不是在现在的上面加）；`die` 的 `glow heat luck turn`；`pet` 的 `act hop`。`feel`：`tick drag press`；接折纸时还有一下 `clue`。
- z-index 47，没有画布。用了 `../run-open/engine/` 里的几个文件，两个目录要一起带。
- 按返回：`data.back` 为真，先发一次 `act keep {part:'points', state}`（拨到哪），再往下退掉。总控存着，再打开时放进 `data.kept`；不是同一局、同一掷就不认。
