# run-die · 场景和骰子怎么用

形状照 `docs/delivery/dice-run/dice-iface.md` 第 2～4 节；下面只写那里没有、或者要小心的。

## 场景 `engine/scene.js`
- `createScene({canvas, W, H, dpr, look, pal, reduced, clock, canvas2d, onLost})`。`canvas2d(w, h)` 给一块画字用的二维小画布。`scene.pen` 是画字的笔，建不出来是 `null`：纸本的字自带（`engine/digits.js`，霞鹜文楷 0～9 的轮廓），别的主题也用它顶上，数字一定有；`run-duel` 见到 `null` 会换平面骰子。`onLost` 在显卡上下文丢掉时叫一次，收掉重建就行。
- 没有 WebGL 时 `scene.gl` 是 `null`：不画，但 `step` 照走，`land` 照样回结果，不会卡住。自己的 `draw` 不会被叫。
- `add(layer)`：`z` 小的先画。地上的影子 -2，骰子 0，要压在骰子上面就用正数。`step(dt, t)` 单位是**秒**；`tick(ms)` 是毫秒，一大步会拆成小步。
- `program(vs, fs)` → `.use().set({uniform 名: 数 | 数组 | texture})`；同样的源码只编一次。`mesh({attrs: {名: [数组, 每点几个]}, index?, mode?, dynamic?})` → `.draw(program, 几个?)`、`.data(名, Float32Array)`。`texture({w, h, data, gray, source})` → `.sub(x, y, w, h, data)`。都有 `.free()`；忘了收，`scene.free()` 会一起收。
- 每次 `draw` 开头先叫 `scene.state('mix'|'pre'|'add'|'none', 看不看深度, 写不写深度)`，别人留下的状态不算数。
- `view.matrix(out16?)` 是投影乘镜头，直接给 `uniform mat4`；`view.Y(比例)` 是原型的 `X.Y`；`view.dz / dx` 随时能改。`view.ground(d, x)` 从**当前镜头**量起，和原型 `ahead` 一样。
- `scene.skin` 是当前配色，`scene.deriv` 说有没有求导扩展（着色器第一行要自己写 `#extension GL_OES_standard_derivatives : enable`）。
- `resize(w, h, dpr)`；`size` 看还剩几个 layer、几个显卡对象。

## 骰子 `engine/die.js`
- `makeDie(scene, {luck, hidden, d?, random?})`；`restDie(scene, {n, x, d, scale, off?})`。原型里的位置：玩家那颗 `d = view.dist(view.Y(.93))`（默认），对手那颗 `F = view.dist(view.Y(.40)); d = F - 5; x = W * d / f * .25; scale = 1.34`。
- `throw(v, {tense})`，`v = [横, 竖]` 像素/毫秒，不给就是点一下。`land(n, {tense})`：紧不紧张要知道点数才算得出，所以这里也收。
- `land` 没扔过就先替你扔；同一把叫两次回同一个 Promise。`free()` 以后没回的 Promise 不再回。
- `abort()`：点数已经到了就不收，回 `land` 的那个 Promise；没到才弹回手里。
- `skip()`：点数没到时先记着，一到就直接停好。
- `hint(p)`：自己抬一下、往前送一下，`p` 0～1 是走到哪了，0 是原位；什么时候走、几秒一次由 `core/nudge.js` 数。减弱动态用 `wait(true)`：不动，亮着等。
- `carry({x, y}, dt)` 每帧叫；不给 `dt` 就只记手指位置，骰子自己每帧跟。
- `die.r` 是中心离地多高（世界单位），`at().r` 是屏幕上多大（像素）。`die.size` 是现在画成几倍：手里小，停稳是 1；`at()` 已经算进去，`pos` 不算。
- 对手那颗另有：`dark(0~1)` 压灭（数字和棱一起暗，0 还原）、`place({x, d})` 挪到地上另一处（世界坐标，`d` 是 -z）、`glow('off')`。

## 骰子一路上发的事（两种骰子一样，和网页 die.js 顶上那段同名）
`on((k, d) => …)`：`throw {power, up}` 出手 · `top` 到最高点 · `hit {i, k, wall, x, z, v}` 磕地（`i` 从 0 数，`k` 0～1 这一下多重、只会越来越小，`x z` 世界坐标，`v` 撞上去的速度）· `reach {ms}` 宠物该伸手了，`ms` 以后碰到 · `flick` 碰到了、又抛起来（之后的 `hit` 重新从 0 数）· `spin` 立着转 · `slow {near}` · `settle {n}`。原来的 `bounce {i, v}` 没有了，换成 `hit`。`spin` 只有 WebGL 那种有。

## 两颗一起掷 `engine/pair.js`
`pair(S, 主, 副)`：两颗都由 `makeDie`（或 `makeFilm`、`flatDie`）做好再接上。以后只跟主的说话，`land(n, {other})` 的 `other` 是副的点数，不给就只剩一颗。主的 `free()` 连副的一起收。立体的两颗从松手到停死一起往后算好再放，中间真的会碰；放图的、平面的不走物理，一左一右贴着走。
`tip()`：掷出 1，磕一下歪倒、暗下去，`reset`、`grab`、`turn` 就正。
