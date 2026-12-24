# run-open 怎么接

```xml
<run-open show look pal pet reduced run="{{run}}" data="{{ {step} }}" geo="{{geo}}" bind:cue bind:feel bind:done />
```
| | |
|---|---|
| `data.step` | `lead` 请你掷（两行大字）→ `roll` 骰子出手，字退下去 → `after` run-duel 的 `done` 来了，演后面的。三步按先后给 |
| `data` 其他 | `hasClue:false` 这条线本来就没线索；`lead give keep none share clue` 换掉默认的字，名字写 `{pet}`。都可不给 |
| `geo` | `run-duel.geo()` 原样给，`step` 变成 `after` 以后也要接着更新：每次 `cue` 之后再给一次（总控已经这样做）。它晚一格才取，不用抢在前面 |
| `cue {who, do, args}` | 交给 `run-duel.cue(who, do, args)`。用到：`cam.to({dz, dx})`；`pet` 的 `act place pose squash lean hop say`；`rival.heat`；`die.face / heat` |
| `feel` | `clue`（递过来、收起来、塞回去）、`tick`（分点） |
| `done {clue}` | 可以换成 run-points 了。没有 `act` |

- `done` 是纸条收完（掉下去 300 毫秒）、折纸塞完坐扁以后才发的，拿到就换成 run-points。宠物走到哪、坐扁扬起的尘散到第几成，由 `engine/handoff.js` 交过去。
- 两行大字 run-duel 里现在也画了一份（`dz__lead`），**只能留一份**：建议留这里的（矮屏会让骰子避开、字一个个长出来的样子和原型一样）。run-duel 不改的话，就别给 `lead`、`roll`，只在 `after` 时放它。
- `run-duel` 在 `dice/r3-c` 里已经认 `cam` 了。
- 盖在 run-duel（46）上面，z-index 47。没有画布。切后台自己停住，回来接着演。
- 出图：`node run-open/test/kit/film.js`（左网页右整套真组件，用法在文件头），`film-sheet.py` 拼图。`shot.js` 是老的单独出图，宠物和骰子是替身。
- 按返回：`data.back` 为真，600 毫秒里大字、按钮往下退，纸条缩回它脚边，不发任何事件。
- 两行大字出齐再留 1.2 秒就自己退掉，发一声 `cue {who:'guide', do:'open'}`，`run-duel` 在同一个位置接着出「摇一摇手机」。总控照旧转交就行；这时候 `step` 还是 `lead`，不会再出第二遍。
