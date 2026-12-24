# run-ball 怎么接

```xml
<run-pet id="pet" mode="corner" … />
<run-ball id="run-ball" show look pal pet reduced run="{{run}}" data="{{ {from, marks} }}" geo="{{ {pet: pet.box()} }}" bind:act bind:cue bind:feel bind:done />
```
- `run.zero` 不空就放上来。走到终点站不会归零，不用管。
- `data.from`：`{x, y}`，屏幕像素，球从这儿掉（段尾那个字、骰子的位置）。不给就从场地上边中间掉。**要在 `show` 之前给好。**
- `data.marks`：`{bad: 答错几次, ok: 一次答对的比例 0～1}`，画在球上，可不给。用 `run.tally` 算：`bad = tally.wrong`，`ok = tally.first ÷ 做过的有对错的题数`。
- `geo.pet`：`run-pet` 的 `box()` 原样给，晚一点到也行。气泡自己画，跟着宠物的头顶走，不用再接 `say`；球从气泡后面过，不会停在底下。
- `act`：撞够了马上发 `heal {what:'hp'|'sta'|'all', seq}`，不等心飞上去（还有 0.7 秒），回执先到也等落位才欢呼；没等到时 `refresh {}`。没成就叫 `fail()`，球回到中间等人点；不叫 8 秒后自己来。
- `cue`：`pet` 的 `act hop`；`page.quiet(true|false)` 让正文、题目的字先退下去、再回来（球开始淡出的同时就发 `false`，比 `done` 早 0.4 秒）。
  `page.shake({ms, x, y, at})`：撞上一下发一次，球这层自己已经在抖，宠物跟着抖同一下：第几格挪 `at × (x, y)` 像素，匀速走完 `ms`。
  `page.lean({x, y, pet})`：按住晃时场景跟着手挪到哪，css 像素，最多各 30。直接写成那一层的 `transform`，不加过渡；松手、收场会发 `{0, 0, 0}`。每秒最多 30 次，变化不到半像素不发。
  **谁跟着挪、跟着抖**：只有场景。抖的是球场和宠物，底图只挪不抖。底图 `translate(x px, y px)`，同时放大 `1 + 2 × max(|x| ÷ 宽, |y| ÷ 高)`，边不露出来；宠物 `translate(pet px, y px)`，往右最多 6，手不被屏边切掉。**时间、返回、胶囊、顶上的条不动。** `run-ball` 自己的球场和气泡已经挪了，别把它包进去；抖和挪要分两层。减弱动态 `shake`、`lean` 都不发。
- `feel`：`wall hit heal kick gain press`。`done {what, stat}`：`stat` 是服务器最后给的数。
- **宠物站位**：网页这一场宠物 160 宽、没有收起按钮。`run-pet` 的 `mode="ball"` 和总控、故事页怎么接，补丁在 `docs/delivery/dice-run/status/r5-ball.patch`。
- 一块画布，z-index 45，比 `run-pet` 高。感应自己开自己关；没有感应、玩家拒绝，用手指按住晃或点都能玩完。
- 按返回：`data.back` 为真，先发一次 `act keep {part:'ball', state}`（每颗撞了几下），马上 `page.quiet(false)`，球缩回掉下来的地方。总控存着，再打开时放进 `data.kept`；已经撞满的直接再交，号不变，不会多补。
