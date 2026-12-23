# 故事页怎么接 `<q-shell>`

**哪一处**：`pages/play/index.wxml` 里放 `<cy-playkit>` 的两处（故事流里那块、整屏那块）。掷不掷骰都一样：只要 `contract.kindOf(playKit.kit, look)` 不是空串，就不出 `cy-playkit`，在页面根上放一个 `<q-shell>`；别的照旧。

**传什么**
- `show` `look` `pal` `pet`（`run.pet`，还没定就用玩家选中的）`reduced` `run`（`check/run/state` 回的整份，不掷骰的主题也要：开题前带 `nodeId` 问一次。没问到就不传，外壳退回整份交）。
- `data.kit`：`playKit.kit` 原样给，照旧按路径更新。`data.stop`：第几站，从 1 数，掷骰的局才给。`data.node`：这道题的 `nodeId`，不掷骰的局必给。
- `data.stem`：站点题干。作者没在题里写题目时用它顶上。
- `data.hintOn`：还有没看的提示。`data.hints`：看过的提示原文，新的放最后。`data.name` 站名。
- `data.checkFail`、`data.checkErr`：`check` 或 `side` 没交成就把 `checkFail` 加一，同一次 `setData` 里把收到的那份回应原样放进 `checkErr`（要有 `errorCode`、`code` 或 `upstreamCode`、`msg`、`data.wait`；断网给 `{}`）。外壳自己分：
  - 没有 `errorCode` 的 404、`DR_OFF`、`DR_BAD_REQUEST`：这道题改成整份交。
  - `DR_WAIT`：作答等够秒数自己再发；「重新来过」在按钮上数秒，到点能按。
  - 限流（429、`RATE_LIMITED`）：3 秒后自己再发。
  - `DR_ENDED`：收题。别的错误码：说 `msg` 那句话，题还能动，能返回。
  - 其余（断网、5xx、`slow`）：出「再交一次」。
- 收题以后按钮是哪一个看 `kit`：`check` 回 `DR_ENDED`，或者回来的 `judges[nodeId].left` 是 0，页面都重新取一次 `kit`。限时到点也要重取。`terminal` 和 `canRetry` 都是真，按钮是「重新来过」；否则是「继续」。3 秒没取到当「继续」。
- `kit.limitSeconds`：有就出「限时 Ns」，题能动了开始走。剧情选择、问答现在就有；别的题要出，kit 里也得带上。
- `data.from`：打开那一刻屏幕上正在读的几段，`[{text,x,y,w,z 字号,lh 行高,weight,col,a}]`，px。没有就不演进场。
- `data.home`（可不给）：成品图在故事里的位置 `{x,y,w}`，收到 `done` 后量好再给。

**收到什么做什么**
| 事件 | 做什么 |
|---|---|
| `act kitaction` | `payload` 就是现有 `e.detail`，交给 `onPlayKitAction({detail: payload})`。逐项判全对以后也会来一次，没交上外壳自己悄悄再发。`action:'retry'` 是收题以后点了「重新来过」，照现有 `case 'retry'` 走；新的 `kit`（`sessionId` 变了）给进来就重新开始，`show` 别关 |
| `act check` | `payload` 是 `{stop 或 nodeId, payload}`，照样交给 `check/run/check`，新的 `run` 传回来就行。里面那份 `payload` 是 `{again:true}` 时就是「重新来过」，也这样交 |
| `act up` | 题出来了：可以把旧画面收掉 |
| `act fallback` | 题组件 2.5 秒没出来：`show=false`，换回 `cy-playkit`，这一站别再换过来。外壳自己都没挂上时不会有这两个信号，所以故事页从 `show=true` 起也数 2.5 秒，没等到 `up` 就当 `fallback` |
| `act side` | `api.side(payload)` |
| `act hint` | 开现有提示；文字回来放进 `data.hints` |
| `act close` | `show=false`，故事显出来。作答清空，判过的进度在 `run.judges` 里 |
| `feel` | 查震动表 |
| `done` | 把 `image` 摆进故事、故事淡入、量好位置给 `data.home`；`said` 存给回声和结局。随后 `show=false`，外壳自己飞完 0.6 秒才拆 |

`show=true` 时把故事里的字藏起来（`opacity:0`），不滚动；外壳是透明底，主题背景留着。

**支线**：同一个外壳，`data.stop=0`，`data.kit = contract.sideKit(run)`（`q-shell/contract.js`），`run` 每次回来再过一遍。
