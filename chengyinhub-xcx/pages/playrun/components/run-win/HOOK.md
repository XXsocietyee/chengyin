# run-win 怎么接

**总控不用挂它。** `run-duel` 直接用 `engine/win.js`，画在同一块掷骰画布上。

```js
const { prepareWin, playWin } = require('../run-win/engine/win.js');
const warm = prepareWin({ scene, look, pal });          // 进场时调一次，先把着色器编好；收场时 warm.free()
const w = playWin({ scene, die, rival, pet, clock, look, pal, kind, ok, n, total, need, crit, lucky, luck, again, landed, feel, lens, org: [0, -130] });
await w.promise;                                        // 演完，画面停着
await w.leave();                                        // 300 毫秒收灯（再掷之前、开局后面那两屏之前）；要立刻收用 w.free()
```

- 后面还要递线索：多传 `next`（那一段多少毫秒）和 `onHand()`。到了交接的时候叫一次 `onHand`，之后不再碰宠物，灯照样演完；落定到交接加上 `next` 不超过 4000。快进时没叫过的马上叫。
- `pet.drawn()` 给宠物这一刻真正画出来的 `{name, frame, flip, prev, mix}`，光就按那张的轮廓让开；没有这个方法就照 `run-pet/actor.js` 的规矩自己数。
- 开演以后天空那块盖得严实（地平线以上、宠物身边除外），后面那一页的标题看不见。
- 只演不判断：输赢、二十、幸运都照服务器给的。`landed` 是落定那一刻的 `clock.now()`，它据此把落定到能点压在 4000 毫秒里。
- `pet.place({x, d})` 是世界坐标，`d` 是 -z。`lens({z, x, y, up})` 要把地面和骰子两块画布一起放大。`org` 是 `run-ground` 砖缝的起点。
- `feel`：赢 `win`，大胜和掷出 20 `big`，险胜 `close`，幸运 `luck`，没过 `lose`；过程里 `tick last hit burn bounce slam gain`。
- `groundOf(look, pal)`（`engine/skin.js`）给地面没受光时的颜色，`run-duel` 用它算骰子脚下那摊光。

组件外壳 `<run-win>` 给单独演这一段用：先 `attach({scene, die, rival, pet, clock, lens, org})`，再把 `show` 置真；`done {at, n, total, ok, again}`。
