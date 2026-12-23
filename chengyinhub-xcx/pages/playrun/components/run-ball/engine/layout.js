'use strict'
/* 场地：按原型 390×844 的样子铺到任意屏幕。世界单位是「设计像素」，k 是一个单位等于多少 css 像素。
   画布只盖住会动的那一块（最上面的返回键和标题不盖），任何一边不超过 1365 实际像素。 */
const MAX = 1365, TOP = 108, R = 15
const POS = [[], [[190, 350]], [[112, 310], [272, 455]], [[94, 290], [292, 350], [128, 505]], [[90, 280], [292, 292], [104, 480], [282, 500]], [[82, 270], [306, 280], [194, 385], [84, 515], [300, 520]]]
/** 两样一起归零、每样又要撞回很多颗：最多十颗，错开摆，缝都比球宽 */
function spread(n) {
  if (n < POS.length) return POS[n]
  const row = n === 6 ? [2, 2, 2] : n === 7 ? [2, 3, 2] : n === 8 ? [3, 2, 3] : n === 9 ? [2, 3, 2, 2] : [3, 2, 3, 2], out = [], h = row.length === 3 ? 122 : 82
  row.forEach((m, i) => { const xs = m === 3 ? [76, 195, 314] : i % 2 && row[i - 1] === 2 ? [76, 314] : [135, 255]; xs.forEach((x) => out.push([x, 262 + i * h])) })
  return out
}

function layout(W, H, dpr, job, petBox) {
  const k = Math.min(W / 390, H / 720), w = W / k, h = H / k, ox = (w - 390) / 2
  const rows = job.parts.length, Y0 = rows > 1 ? 192 : 172, Y1 = h - 28, f = (Y1 - Y0 - (rows > 1 ? 20 : 0)) / 644   // 两排图标时再往上收一点，气泡不压最下面那排
  const n = job.parts.reduce((a, p) => a + p.n, 0), s = n < 3 ? 5.1 : n < 4 ? 4.4 : n < 6 ? 3.6 : n < 9 ? 2.9 : 2.5
  const at = spread(n), targets = [], slots = []
  let i = 0
  job.parts.forEach((p, j) => {
    const many = p.cap > 5, size = many ? 20 : 24, step = many ? 26 : 33, x0 = w / 2 - (p.cap - 1) * step / 2
    const y = 140 + (rows > 1 ? j * 32 - 2 : 0) - (many ? 2 : 0)
    for (let q = 0; q < p.cap; q++) slots.push({ k: p.k, x: x0 + q * step, y, size, on: q < p.have })
    for (let q = 0; q < p.n; q++, i++) targets.push({ k: p.k, x: at[i][0] + ox, y: Y0 + (at[i][1] - 172) * f, slot: slots.length - p.cap + p.have + q })
  })
  const pet = petBox && petBox.w > 0
    ? { x: petBox.x / k, y: (petBox.t + (petBox.h || petBox.w) * 0.55) / k, r: Math.max(30, Math.min(80, petBox.w * 0.4 / k)) }
    : { x: w - 78, y: h - 92, r: 54 }
  const ch = H - TOP * k, scale = Math.min(dpr || 1, MAX / W, MAX / ch)
  return {
    W, H, k, w, h, R, s, targets, slots, pet, X0: 16, X1: w - 16, Y0, Y1,
    canvas: { top: TOP * k, width: W, height: ch, pw: Math.min(MAX, Math.floor(W * scale)), ph: Math.min(MAX, Math.floor(ch * scale)), y: TOP },
  }
}
module.exports = { layout, spread, MAX, TOP }
