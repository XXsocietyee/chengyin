# run-ball 怎么接

```xml
<run-pet id="pet" mode="corner" … />
<run-ball id="run-ball" show look pal pet reduced run="{{run}}" data="{{ {from, marks} }}" geo="{{ {pet: pet.box()} }}" bind:act bind:cue bind:feel bind:done />
```
- `run.zero` 不空就放上来。走到终点站不会归零，不用管。
- `data.from`：`{x, y}`，屏幕像素，球从这儿掉（段尾那个字、骰子的位置）。不给就从场地上边中间掉。**要在 `show` 之前给好。**
- `data.marks`：`{bad: 答错几次, ok: 一次答对的比例 0～1}`，画在球上，可不给。用 `run.tally` 算：`bad = tally.wrong`，`ok = tally.first ÷ 做过的有对错的题数`。
- `geo.pet`：`run-pet` 的 `box()` 原样给，晚一点到也行。气泡自己画，跟着宠物的头顶走，不用再接 `say`；球从气泡后面过，不会停在底下。
- `act`：`heal {what:'hp'|'sta'|'all', seq}`；没等到时 `refresh {}`。没成就叫 `fail()`，球回到中间等人点；不叫 8 秒后自己来。
- `cue`：`pet` 的 `act hop`；`page.quiet(true|false)` 让正文、题目的字先退下去、再回来。
  `page.shake({ms, x, y, at})`：撞上一下发一次，球这层自己已经在抖，后面的字、页面和宠物跟着抖同一下：第几格挪 `at × (x, y)` 像素，匀速走完 `ms`。减弱动态不发。
- `feel`：`wall hit heal kick gain press`。`done {what, stat}`：`stat` 是服务器最后给的数。
- **宠物站位**：网页这一场宠物 160 宽、没有收起按钮。`run-pet` 的 `mode="ball"` 和总控、故事页怎么接，补丁在 `docs/delivery/dice-run/status/r5-ball.patch`。
- 一块画布，z-index 45，比 `run-pet` 高。感应自己开自己关；没有感应、玩家拒绝，用手指按住晃或点都能玩完。
