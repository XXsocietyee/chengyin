# run-feel 怎么接

```xml
<run-feel show look pal reduced data="{{ {event, over, tint, bg, duel} }}" bind:feel bind:stage bind:done />
```
- `event`：`{id, type, k, from, to, at}`。`type`：`lose` 掉、`gain` 得、`last` 只剩一颗（重进时用）、`nova` 掷出 20。`k`：`hp luck sta`。`from`、`to` 照抄服务器前后两份的数；`at` 屏幕像素，可不给。同一个 `id` 只演一次，接连给会排队。
- `over: true`：这道题做完了，剩一颗的那颗不再跳。
- `tint`、`bg`（`#rrggbb`）：题目自己换了字色时给 `tint`，心和星直接用它；`bg` 只用来算二十道光。圆形句号那种选择题要给。
- **掷骰画面里别给 `nova`**：那二十道光归 run-win。怕误发就给 `duel: true`，会直接回 `done`，不画也不震。
- HP 那一排是 `run-hp`：一颗心加「HP 4/5」。上限取 `run.caps.hp`；作者起的名字给 `hpName`。
- `stage {type:'shake', ms}` 题目自己抖一下；`{type:'dim', ms}` 题目的字先让开。组件碰不到题目，要接。
- `feel`：`loss`、`crack`（心裂开）、`last`、`gain`、`crit`。`done {id}`。
- 平时只开一块画布，演完就还。`event` 给 null 可以先挂着：剩一颗的那颗要一直跳，挂到这道题做完。
- `quiz: true`：那一排长在题里，题抖它也抖。`under: true`：恢复球盖上来了，那一排跟着题退下去。
- z-index 60，自己不挡点击。
- 用了 `../run-ball/engine/shape.js`、`../run-open/engine/hold.js`、`../run-hp`（它又用 `../run-points/engine`），要一起带。
