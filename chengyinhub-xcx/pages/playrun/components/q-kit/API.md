# 题组公用底子怎么用

全是普通函数，`require` 就能用；不碰 `wx` 的部分 node 里也能跑。每个文件开头有参数说明，这里只写接起来的样子和容易踩的地方。

```js
const { Clock } = require('../q-kit/clock.js');
const { stage } = require('../q-kit/stage.js');
const { colors } = require('../q-kit/colors.js');

const st = stage(canvasNode, { w, h, dpr });            // st.ctx 已经按 st.dpr 放大好，照页面像素画
const clock = Clock({ canvas: canvasNode, reduced });   // 截图时换成 Clock({ clock: env.clock })
const C = colors(look, pal);
clock.kick((dt, now) => { draw(st.ctx, C, now); return moving; });   // 秒；返回 true 才有下一帧
clock.after(0.7, say);                                               // 返回取消函数
// detached：clock.stop(); mat.free(); unpack(S); Z.free(); st.free();
```

| 文件 | 给什么 |
|---|---|
| `u.js` | `clamp mix smooth lum hex mixHex spring noise fb wn`，`ease.{seg,out,in,io,back}` |
| `clock.js` | `Clock()` → `kick after stop adv now reduced` |
| `stage.js` | `stage()` → `ctx gl w h dpr make2d image resize free` |
| `gl.js` | `program quad tex uniforms`，WebGL 1，没有高精度自动退 |
| `colors.js` | `colors(look, pal)` → `mat pal bg ink k acc gold lt face neon veil` |
| `touch.js` | `point(e, rect)` → `[x, y]`；`edge(methods, [按下, 拖, 松手, 被打断], [点])`：题里的手势都从这里过，一次只认一根手指，第二根落下就叫「被打断」；从左边 24 以内起手的只算点 |
| `mat.js` | `Mat glyph tube blur`，四种材料 |
| `pack.js` | `pack fit text shape line path at cut worn unpack`，四种画风 |
| `entry.js` | `enter gait chars fromText`，八种进题 |

## 容易踩的
- `st.dpr` 可能比你给的小（单边不超过 1365），画的时候一律用 `st.dpr`。
- `Mat` 的画布用 `dpr: 2`，着色器里的粗细是按两倍图写的。`st.gl` 是 `null` 就退成二维画法，`Mat` 会回 `null`。
- 先开 `stage`，再用 `glyph`、`fit`、`worn`：在浏览器里截图时，离屏画布要靠它找到网页。
- `glyph` 每个字读两次像素，打开题时全做完（选字题连候选字一起），别留到手动着的时候。
- `glyph` 默认用手写体 `CyMaShan`。画布里写手写体一律走 `pen.js`，见下面「手写字」。
- `pack` 的 `text` 会记下小字的位置给 `worn` 躲开，所以每帧先画字再 `worn`。
- `enter` 回 1 时题就该出来了，回 2 再把进题那块画布拿掉；中途离开调 `Z.free()`。
- `choice-dot` 回 1 以后不再画底色，由 `q-dot` 画，颜色取 `entry.ground(pack(C, look, dpr)).b`，不然会闪一下。把每个圆的中心放进 `gait` 的 `holes`，字会掉进去。
- 选字题把候选字放进 `gait` 的 `avoid`，飞出去的字就不会剧透。

## 和原型并排
```sh
git worktree add ../proto origin/proto/dice-run
node chengyinhub-xcx/tests/playrun/m5-10/side.js chengyinhub-xcx/pages/playrun/components/q-order --scene wrong --at 1800 --out a.jpg
```
原型那边走到哪一步写在 `demo.js` 的 `proto` 里，写法见 `side.js` 开头。

## 手写字（pen.js）
真机的画布认不到装进来的字体，直接读字体文件的轮廓来描。字体没到或没有这个字，自动用系统字。
- `pen.load('CyMaShan', url)`：下 TTF（不认 woff2），一个地址只下一次；`pen.add(名字, ArrayBuffer)` 直接放。
- `pen.fill(ctx, 字, x, y, font)`、`pen.stroke(…)`、`pen.width(ctx, 字, font)`：代替 `fillText`、`strokeText`、`measureText().width`。`font` 照 `ctx.font` 的写法给，对齐和基线照旧看 `ctx.textAlign`、`ctx.textBaseline`。
