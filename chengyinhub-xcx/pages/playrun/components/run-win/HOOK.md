# run-win 怎么接

**总控不用挂它。** `run-duel` 直接用 `engine/win.js`，画在同一块掷骰画布上。

```js
const { prepareWin, playWin } = require('../run-win/engine/win.js');
const warm = prepareWin({ scene, look, pal });          // 进场时调一次，先把着色器编好；收场时 warm.free()
const w = playWin({ scene, die, rival, pet, clock, look, pal, kind, ok, n, total, need, crit, lucky, luck, again, landed, feel, lens, org: [0, -130] });
await w.promise;                                        // 演完，画面停着
await w.leave();                                        // 300 毫秒收灯（再掷之前、开局后面那两屏之前）；要立刻收用 w.free()
```

- 后面还要递线索：多传 `next`（那一段多少毫秒）和 `onHand()`。到了交接的时候叫一次 `onHand`，之后不再碰宠物，灯照样演完；这时叫 `leave()` 只收灯，不跳到终点；落定到交接加上 `next` 不超过 4000。快进时没叫过的马上叫。
- 开演以后天空那块盖得严实（地平线以上、宠物身边除外），后面那一页的标题看不见。
- 只演不判断：输赢、二十、幸运都照服务器给的。`landed` 是落定那一刻的 `clock.now()`，它据此把落定到能点压在 4000 毫秒里。
- `pet.place({x, d})` 是世界坐标，`d` 是 -z。`lens({z, x, y, up})` 要把地面和骰子两块画布一起放大。`org` 是 `run-ground` 砖缝的起点。
- `pet.drawn()` 可给可不给：这一刻真画出来的 `{name, frame, flip, im, squash, lean, tall}`，再给 `canvas2d(w, h)` 就照那一格补亮；都没有就用 `mask.js` 里缩好的几格，换动作时会露边。`under: {c, a}` 是骰子脚下那摊地被调成的颜色。`at` 是该开演的那一刻，比现在早不到一格。
- `pet.gain` 为真时，`pet.shade` 多带一个 `gain`：它身上比原图还亮的那一份，几成、从哪到哪，由画它的那一层自己叠；没有就这边加一点，最亮只到原图。
- `feel`：赢 `win`，大胜和掷出 20 `big`，险胜 `close`，幸运 `luck`，没过 `lose`；过程里 `tick last hit burn bounce slam gain`。
- `groundOf(look, pal)`（`engine/skin.js`）给地面没受光时的颜色，`run-duel` 用它算骰子脚下那摊光。

组件外壳 `<run-win>` 给单独演这一段用：先 `attach({scene, die, rival, pet, clock, lens, org})`，再把 `show` 置真；`done {at, n, total, ok, again}`。

## 输赢大字和宠物的话
- `engine/word.js` 管写什么、多大、放哪、什么颜色；时刻在 `run-duel/engine/beat.js` 的 `BIG`。进来 340、停够 1200、退 200 毫秒，输了 420 毫秒时宠物张手说话，点了快进至少停 600。退干净了 `run-duel` 才往下走（按钮、`done`），所以 `run-open` 的下一句、纸条都排在后面。
- **总控要接一句**：`run-duel` 的 `data` 里多给 `prize: true`，意思是「这一次赢了真会拿到东西」（开局是线索，路上是支线）。给了才说「赢了有大奖励」「再赢我一次……」；不给，开局只说「掷到 N 就算你赢！」，路上照服务器那句。
- 现在的合同里没有这个字段：`clue`、`side` 都是赢了以后才下发。要后端在掷之前就给「有没有线索、有没有支线」两个真假值，不带内容。

## 赢了的那一圈光
光放开以后，一圈贴着地漫开，约 0.9 秒到画面边，掷出 20 走两圈金的。时刻在 `timeline.js` 的 `RING`、`ringAt`，画在 `shaders.js` 的 `RING`，没有 WebGL 时 `flat/field.js` 画同一圈。颜色是 `skin.js` 里 `LIGHT` 的 `r`。那一圈碰到什么由 `shaders.js` 的 `MATTER` 管：星尘推开一圈尘，纸本一层层剪开，末世掀起一道雪，城市一块块石板亮。星尘 900 粒尘、末世 620 团雪跟着飞起来（`DUST_VS`，不发光）；掷出 20 是二十片，0.62 秒再推一把（`FAN_VS`、`timeline.js` 的 `beams glo`）。这几样只有 WebGL 那条路有，`flat/` 还是原来那一圈。

## 两颗之间那条光
一整条，不分格，照网页 `win.js` 的 `STEP_VS`、`STEP_FS`。走到哪里亮到哪里，没走到的是一根细线，输了差的那截变红；半宽最多 10 像素，不跟远近变。路在 `win.js` 的 `road()`，立体画在 `shaders.js`，没有 WebGL 时 `flat/beam.js` 画同一条，走多远、什么时候都看 `timeline.js` 的 `head tot bk ember bright op`。

## 暗场和宠物
暗场最多把宠物压暗 `DUSK`（18%）。它的轮廓从真画的那一格取；大图没到、先画包里那张单格的 `still` 时照单格切；切出来是空的就用 `mask.js` 里缩好的几格。

## 输赢大字的材质
`engine/letter.js` 照网页 `letter.js` 画：纸本、末世、城市各一样，星尘照旧用字。`run-duel` 打开后 0.7 秒开始画，赢、输各一张，存成临时文件先取好；出来那一刻没好就用白字，中途不换。字还在，只是透明，读屏照旧。
