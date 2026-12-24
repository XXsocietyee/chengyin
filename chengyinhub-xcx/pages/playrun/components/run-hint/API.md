# run-hint：现在该做什么

东西能自己动的，先用 `core/nudge.js` 让东西自己动；演不了的才加手势。它不收触摸，不发事件，不占画布。

```html
<run-hint id="hint" show="{{step === 'pick'}}" kind="drag" from="{{a}}" to="{{b}}" look="{{look}}" pal="{{pal}}" reduced="{{reduced}}" />
```

- 放在画面那一层里，父节点要有定位。`from`、`to` 是 `{x, y}`，px，和 `core/touch.js` 给的坐标一样；没有 `from` 就不画。
- `kind`：`tap hold`（只要 `from`），`drag link swipe throw`（`from` 到 `to`），`tilt shake`（`from` 是手机画在哪）。
- `show` 变 true 就示范，五秒没动再来一次。按下时调 `touch()`，这一步做完调 `done()` 或把 `show` 改成 false。
- 读屏有默认的一句，要说得更准就传 `label`。画面上不显示。
- 要和东西一起动：写 `driven`，自己的 nudge 里顺手调 `hint.play(p)`、`hint.still(on)`。

## 三个接法
```js
const hint = this.selectComponent('#hint');
// 骰子：骰子自己先晃，手势跟着。<run-hint id="hint" driven show kind="throw" from to />
this.nudge = createNudge({ clock, reduced, length: 1500, play: (p) => { die.sway(p); hint.play(p); }, still: (on) => hint.still(on) });
// 排序：kind="drag"，from 是第一张卡，to 是空位
createTouch({ start: () => hint.touch(), end: () => placed && hint.done() });
// 连线：kind="link"，from、to 是两边的圆点。to 只取这一侧的第一个，不许取正确答案
this.setData({ from: left[0], to: right[0], show: true });
```

`touch()` 放在 `bindtouchstart` 里，别等拖动开始；`bindtouchmove`、`bindtouchend` 里也调，不然按住超过五秒，示范会在手底下冒出来。

## 主次 `focus.wxss`
`@import "../run-hint/focus.wxss";`，根节点 `style` 写 `skinVars(look, pal)`，减弱动态加 `rf--reduced`。

| 类 | 什么时候 |
|---|---|
| `rf-main` | 当前要点的，一屏只有一个。停手时组件挂 `rf-main--up` 鼓一下，0.48 秒后摘掉 |
| `rf-side` / `rf-off` | 能点但不急 / 不能点 |
| `rf-pick` → `rf-wait` → `rf-ok` 或 `rf-no` | 选了 → 交了等结果 → 对、错 |
| `rf-wait--far` | 等结果时每 1.1 秒切一次，条子来回走；页面藏起来就不切 |
| `rf-no--l` / `rf-no--r` | 错了左右晃：轮着挂，每 0.08 秒换一次，两个来回后摘掉 |
| `rf-steps` 里放 `rf-step`，加 `--done`、`--now` | 进度 |
