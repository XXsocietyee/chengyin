# run-duel 怎么接

```xml
<run-duel id="duel" show="{{on}}" look="{{look}}" pal="{{pal}}" pet="{{run.pet}}" reduced="{{reduced}}" run="{{run}}" result="{{result}}" data="{{duel}}" bind:act bind:done bind:feel />
```
- `data`：`{kind:'first'|'mid'|'end', from:{x,y,w}, icons:{deed:{站号:图}, clue, side}}`。`kind` 不给就按 `run` 自己认；`from` 是正文里小骰子的位置；没给图用爪印，线索没给图就用 `run.clue` 的字缩成小纸条。
- `act`：`start {}`、`roll {at}`、`reroll {at}`、`accept {at}`、`refresh {}`。拿到新的一局状态就放进 `run` 或 `result`，两个都放也只演一次。
- **没成要告诉它**：`selectComponent('#duel').fail(why)`，或者把 `{errorCode}` 放进 `result`。`core/run-api.js` 的 `ok:false` 直接传 `why`。它自己也数 8 秒。
- `done`：`{kind, n, total, need, ok, crit, lucky, rerolled, extra, base}`。另有 `off`（没开掷骰）、`blocked`（现在掷不了，照 `run` 重新决定演哪个）、`resumed`（回来接着分点）。
- 路上、结尾：`done` 以后自己淡掉，路上那颗在 420 毫秒里飞回 `from`；请等 460 毫秒再拆组件。开局：`done` 以后画面留着给 run-open / run-points，`show` 变 false 才收。
- 盖在上面的组件：`geo()` 给 `{die, rival, pet}`；`cue(who, what, args)` 让骰子和宠物做事，`throw / land / abort / free` 不许从外面叫。

## 合并时换零件
`parts.js` 开头写了：骰子换 `run-die`，输赢换 `run-win`；`index.json` 的 `run-ground` 换成 `../run-ground/index`。换完删 `stub/`。
