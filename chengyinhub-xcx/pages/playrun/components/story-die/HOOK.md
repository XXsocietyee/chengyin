# story-die 接线（故事页）

1. 登记 `"story-die": "/pages/playrun/components/story-die/index"`，占位 `"story-die": "view"`。没开掷骰的主题一个都不渲染。
2. **路上**：第 `run.place.afterStop` 站后面的几段正文里，取 `model.lineIndex(段数, run.place.afterLine)` 那一段。
   `const d = fromRun(run, { kind: 'mid', text: 那一段 })`。`d` 为 null：照旧画普通正文。
   不为 null：在原来那个 `.chfull__para` **里面**，用下面这个替掉正文文字（外层留着，字体、字号、颜色都从它继承；逐字特效这一段不做）：
   `<story-die show look="{{look}}" pal="{{pal}}" pet="{{run.pet || pet}}" reduced="{{reducedMotion}}" data="{{d}}" bind:act bind:done bind:feel />`
3. **尽头**：最后一章末尾放一个 `fromRun(run, { kind: 'end' })` 的，左右不留边距。它自带 1440rpx 高的一段路，别再放 M7-b `story-side` 的 `way.kind='end'`。
   手指滑到底、停稳 170ms、没有弹层时，调它的 `arrive()`；和点一下共用一把锁，只发一次。重进页面自动滚回来的不要调。
4. `run` 每次变都重算 `d` 整个传进来，不要按路径改里面的字段。

| 收到 | 做什么 |
|---|---|
| `act open-roll {kind, from:{x,y,w}}` | **先**把这一份 `d.state` 改成 `opening`，锁住滚动，再开 `run-duel`，`from` 原样给它（屏幕像素；量不到是 null，从屏幕中间出）。`run.zero` 不为空先进恢复球 |
| `act mid-seen` | 700ms 后还没掷，就让宠物说 `run.say.mid` |
| `act side-ready` | 在这一段后面放 `story-side`（`run.side` 为 null 就不放）。重进页面也会发 |
| `done {kind}` | 可以往下走。`end` 的收到 `run-duel` 的 done 后直接进结局就行，不必等它 |
| `feel {name:'tap'}` | 轻震一下（原型 10ms） |

- `run-duel` 演完、大骰子飞回 `from` 以后，才用新的 `run` 重算 `d`（这时是 `done`）。
- 掷失败或玩家退出：把 `state` 改回 `idle`。只有 `opening → idle` 会解锁，所以上面那个「先」不能省。
- `phase=ASK` 时重进页面：`fromRun` 给的是 `opening`（位置留着、不露点数），页面要直接打开 `run-duel` 问重掷。
- 换替身：`run-card/die-mini.js` 合进来后，`draw.js` 里那句 require 改成 `../run-card/die-mini.js`，删 `_stub-die-mini.js`。
