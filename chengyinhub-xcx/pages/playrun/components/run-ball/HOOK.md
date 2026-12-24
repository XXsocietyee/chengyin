# run-ball 怎么接

```xml
<run-pet id="pet" mode="corner" … />
<run-ball id="run-ball" show look pal pet reduced run="{{run}}" data="{{ {from, marks} }}" geo="{{ {pet: pet.box()} }}" bind:act bind:cue bind:feel bind:done />
```
- `run.zero` 不空就放上来。走到终点站不会归零，不用管。
- `data.from`：`{x, y}`，屏幕像素，球从这儿掉（段尾那个字、骰子的位置），停在宠物脚边。不给就从场地上边中间掉。**要在 `show` 之前给好。**
- `data.marks`：`{bad: 答错几次}`，球上就缺几口，可不给。`bad = run.tally.wrong`。`ok` 传了也不画。
- `data.hpName`：作者给 HP 起的名字，可不给。顶上写「HP 0/5」，用 `run-hp`。
- `geo.pet`：`run-pet` 的 `box()` 原样给，晚一点到也行。气泡自己画，跟着宠物的头顶走，不用再接 `say`；球从气泡后面过，不会停在底下。
- `data.what`：两样都没的时候先补哪一样；掷骰那边点「去摇球」来的给 `'sta'`，体力没到 0 也开。
- `act`：数到 0 发 `heal {what:'hp'|'sta', seq, ball}`（`ball:1` 摇出来的，`ball:2` 这台手机收不到晃动、直接补）；`healTo.ball` 不在就是旧后端，照旧写法（`what` 可为 `all`，不带 `ball`）。一场只补 1 点。没等到、`DR_TOO_SOON` 都是自己隔一会儿用同一个 `seq` 再交；没成叫一声 `fail()`，不叫 8 秒后自己来。
- `cue`：`pet` 的 `act hop`；`page.quiet(true|false)` 让正文、题目的字先退下去、再回来（球开始淡出的同时就发 `false`，比 `done` 早 0.4 秒）。
- `feel`：`wall hit heal gain press`。`done {what, stat}`：`stat` 是服务器最后给的数。
- **宠物站位**：网页这一场宠物 160 宽、没有收起按钮。`run-pet` 的 `mode="ball"` 和总控、故事页怎么接，补丁在 `docs/delivery/dice-run/status/r5-ball.patch`。
- **怎么玩**：只能摇手机，手指碰不动球。球碰一下屏幕边数一下，60 数到 0；两次至少隔 0.12 秒；不摇就慢慢停，停着不数。答错过的，场上有一个「小心」，撞上不数、抵掉 2 下，会挪位；气泡、数字、提示那几块它不去。
- 一块画布，z-index 45，比 `run-pet` 高。加速度计和故事里共用一份计数，自己开自己关。没授权、机器没有、收不到读数：写清原因，直接补 1 点。
- 按返回：`data.back` 为真，先发一次 `act keep {part:'ball', state:{at:'场次:哪样:号', left:还剩几下}}`，马上 `page.quiet(false)`，球缩回掉下来的地方。总控存着，再打开时放进 `data.kept`，号对得上就接着数；已经数到 0 的直接再交，号不变，不会多补。
