# 故事页怎么接 `<q-shell>`

**哪一处**：`pages/play/index.wxml` 里放 `<cy-playkit>` 的两处（故事流里那块、整屏那块）。`contract.kindOf(playKit.kit, look)` 不是空串、并且这一局开了掷骰，就不出 `cy-playkit`，在页面根上放一个 `<q-shell>`；是空串照旧。

**传什么**
- `show` `look` `pal` `pet`（`run.pet`，没定下来用玩家选中的）`reduced` `run`（只看 `stat.hp`）。
- `data.kit`：`playKit.kit` 原样给，照旧按路径更新。
- `data.hintOn`：还有没看的提示。`data.hints`：已经看过的提示原文，新的放最后。`data.name` 站名，`data.word` 通过以后才有。
- `data.from`：打开那一刻屏幕上正在读的几行，`[{text,x,y,w,z 字号,lh 行高,weight,col,a}]`，px。没有就不演进场。
- `data.home`（可不给）：成品图在故事里的位置 `{x,y,w}`，收到 `done` 后量好再给。

**收到什么做什么**
| 事件 | 做什么 |
|---|---|
| `act kitaction` | `payload` 就是现有 `e.detail`，交给 `onPlayKitAction({detail: payload})` |
| `act hint` | 开现有提示；文字回来放进 `data.hints` |
| `act close` | `show=false`，故事显出来。作答清空，冷却还算数 |
| `feel` | 查震动表 |
| `done` | 把 `image` 摆进故事、故事淡入、量好位置给 `data.home`；`said` 存给回声和结局。随后 `show=false`，外壳自己飞完 0.6 秒才拆 |

`show=true` 时把故事里的字藏起来（`opacity:0`），不滚动；外壳是透明底，主题背景留着。

**逐项判**：`kit.stepJudge=true` 时 `detail` 会带 `step`，要去问 `dice-run/check`（合同第 9 节）：连线取 `pairs` 最后一对；分类取这一箱和还没分的条。回来写 `kit.judged={seq,ok,wrong}`，错了 `attempts+1`；不算冷却的，`mistakeCooldownSec` 给 0。整份那一次照旧交现有接口。没送到就 `failureSeq+1`。

**支线**：同一个外壳，`data.kit = sideKit(run.side, pickPlayKit)`（`q-shell/side.js`）。`kitaction` 改交 `dice-run/side`，`payload` 传 `detail`，`seq` 传 `side.tries`；回来的整份状态再过一遍 `sideKit`。没送到就给这个 `kit` 的 `failureSeq+1`。
