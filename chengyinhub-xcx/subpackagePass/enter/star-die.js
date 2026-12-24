'use strict'
// 星尘进场的两颗骰子：直接从掷骰那一屏的画布上裁，不另开画布去烤。那一屏挂好、画好、停着就行（run-duel 的 park）。
// fromStage({ gl, W, H, draw }) → star-back.js 要的 o.die。draw() 让那一屏当场画一次：画完马上读，晚一格画布就空了。
// 两颗在画布上挨着，中间横着切开，各自立在自己那么远的地方；落地时严丝合缝拼回原样，和真的那一屏一样。
const L = require('./star-lens.js')
const SIDE = 24, SOFT = 10     // 左右边上收这么宽，免得远的时候看见一条直边；切口上下各化开这么多

function fromStage({ gl, W, H, draw, at }) {
  const G = L.place(W, H, at), dist = (y) => 9.6 * G.F / Math.max(8, y - G.HZ), Y = (v) => 200 + (H - 350) * v
  const far = dist(Y(0.40)) - 5, near = G.DIE, tall = (r, d) => r * G.F / d, on = (r, d) => G.HZ + (9.6 - r * 0.78) * G.F / d
  const top0 = on(2.05 * 1.34, far) - tall(2.05 * 1.34, far) * 1.9, cut = (on(2.05 * 1.34, far) + tall(2.05 * 1.34, far) + on(2.05, near) - tall(2.05, near)) / 2
  const k = gl.drawingBufferHeight / H, w = gl.drawingBufferWidth, y0 = Math.max(0, Math.floor(top0 * k)), h = gl.drawingBufferHeight - y0, data = new Uint8Array(w * h * 4)
  draw()
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)     // 从下往上读，最上面一行是 y0；颜色已经乘过透明度
  const edge = Math.max(1, Math.round(SIDE * k))
  for (let y = 0; y < h; y++) for (let x = 0; x < edge; x++) {
    const m = (x + 0.5) / edge, a = (y * w + x) * 4, b = (y * w + w - 1 - x) * 4
    for (let c = 0; c < 4; c++) { data[a + c] *= m; data[b + c] *= m }
  }
  const src = { data, w, h }, all = h / k, v = (y) => 1 - (y - y0 / k) / all, a = cut - SOFT, b = cut + SOFT
  const part = (d, p, q, win) => ({ src, box: { d, x: 0, y: p, w: W, h: q - p }, uv: [0, v(p), 1, v(q)], win })
  // win 按贴图的上下算，这张是倒着的：小的一头在下
  return [part(far, y0 / k, b, [v(b), v(a), 2, 3]), part(near, a, H, [-2, -1, v(b), v(a)])]
}
module.exports = { fromStage }
