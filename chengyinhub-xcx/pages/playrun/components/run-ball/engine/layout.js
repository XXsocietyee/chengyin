'use strict'
/* 场地：按原型 390×844 的样子铺到任意屏幕。世界单位是「设计像素」，k 是一个单位等于多少 css 像素。
   画布只盖住会动的那一块（最上面的返回键和标题不盖），任何一边不超过 1365 实际像素。 */
const { MAX_SIDE, fitScale } = require('../../../core/canvas.js'), { fill, big } = require('../../../core/lines.js')
const TOP = 108, R = 15
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const POS = [[], [[190, 350]], [[112, 310], [272, 455]], [[94, 290], [292, 350], [128, 505]], [[90, 280], [292, 292], [104, 480], [282, 500]], [[82, 270], [306, 280], [194, 385], [84, 515], [300, 520]]]
/** 两样一起归零、每样又要撞回很多颗：最多十颗，错开摆，缝都比球宽 */
function spread(n) {
  if (n < POS.length) return POS[n]
  const row = n === 6 ? [2, 2, 2] : n === 7 ? [2, 3, 2] : n === 8 ? [3, 2, 3] : n === 9 ? [2, 3, 2, 2] : [3, 2, 3, 2], out = [], h = row.length === 3 ? 122 : 82
  row.forEach((m, i) => { const xs = m === 3 ? [76, 195, 314] : i % 2 && row[i - 1] === 2 ? [76, 314] : [135, 255]; xs.forEach((x) => out.push([x, 262 + i * h])) })
  return out
}

/** 宠物站哪、多大。box 是 run-pet 的 box()（{x 中线, top, bottom, w, h}），也认 run-duel 的 {x, t, b, w, h}；没有就按原型的位置。
    box 是身子那一块（格子 160 宽时高 108），原型的碰撞圆在格子里：离脚 61、半径 54 */
function petAt(box, k, w, h) {
  if (!box || !(box.w > 0)) return { x: w - 88, y: h - 92, r: 54, given: false }
  const t = box.top == null ? box.t : box.top, tall = box.h || box.w
  return { x: Math.round(box.x / k), y: Math.round((t + tall * 0.432) / k), r: Math.round(clamp(tall * 0.5 / k, 30, 80)), top: t / k, tall: tall / k, given: true }
}
/** 气泡放哪（设计像素的边界，另带 css 像素的 right、bottom、max）。照原型：右边比宠物中线多 46，底边高出头顶 37，最宽 246 */
function talkAt(lay, text) {
  const { k, w, h, pet: p } = lay, right = Math.min(w - 12 / k, p.given ? p.x + 46 : w - 32), low = clamp((780 - h) / 3, 0, 20), foot = (p.given ? p.top - 37.3 : h - 176) + low   // 矮屏：气泡贴近头顶一点，给空心让地方
  const max = Math.min(246 * big(), (right - 12 / k) * k), f = fill(text, 16, { max, high: 400, px: 18, py: 13, lh: 1.5 })   // 大小是量出来的，微信里字调大了跟着大
  return { lines: f.lines, size: f.size, px: 18, wide: f.w, high: f.h, text: f.text, rest: f.rest, l: right - f.w / k, r: right, t: foot - f.h / k, b: foot, right: (w - right) * k, bottom: (h - foot) * k, max }
}

/** opt：{pet: 宠物的盒子, from: {x, y} 球从哪儿掉下来}，都是 css 像素 */
function layout(W, H, dpr, job, opt) {
  const { pet: petBox, from } = opt || {}
  const k = Math.min(W / 390, H / 720), w = W / k, h = H / k, ox = (w - 390) / 2
  const rows = job.parts.length, Y0 = rows > 1 ? 192 : 172, Y1 = h - 28
  const n = job.parts.reduce((a, p) => a + p.n, 0), s = n < 3 ? 5.1 : n < 4 ? 4.4 : n < 6 ? 3.6 : n < 9 ? 2.9 : 2.5
  const pet = petAt(petBox, k, w, h), at = spread(n)
  // 两排图标时往上收一点；画布盖在气泡前面，所以最低那颗空心也要在气泡上面
  const talk = talkAt({ k, w, h, pet }, rows > 1 ? '字'.repeat(10) + '\n' + '字'.repeat(8) : '字'.repeat(12)), low = Math.max(...at.map((p) => p[1])) - 172
  const f = Math.min((Y1 - Y0 - (rows > 1 ? 20 : 0)) / 644, Math.max(0.6, (talk.t - 6 - s * 9 - Y0) / low))
  const targets = [], slots = []
  let i = 0
  job.parts.forEach((p, j) => {
    const many = p.cap > 5, size = many ? 20 : 24, step = many ? 26 : 33, x0 = w / 2 - (p.cap - 1) * step / 2
    const y = 140 + (rows > 1 ? j * 32 - 2 : 0) - (many ? 2 : 0)
    for (let q = 0; q < p.cap; q++) slots.push({ k: p.k, x: x0 + q * step, y, size, on: q < p.have })
    for (let q = 0; q < p.n; q++, i++) targets.push({ k: p.k, x: at[i][0] + ox, y: Y0 + (at[i][1] - 172) * f })
  })
  const X0 = 16, X1 = w - 16
  const start = from && Number.isFinite(from.x) && Number.isFinite(from.y) ? { x: clamp(from.x / k, X0 + R, X1 - R), y: clamp(from.y / k, Y0 + R, Y1 - R) } : { x: w / 2 + 35, y: Y0 + 18 }
  const ch = H - TOP * k, scale = fitScale(W, ch, dpr)
  return {
    W, H, k, w, h, R, s, targets, slots, pet, start, X0, X1, Y0, Y1,
    canvas: { top: TOP * k, width: W, height: ch, pw: Math.min(MAX_SIDE, Math.floor(W * scale)), ph: Math.min(MAX_SIDE, Math.floor(ch * scale)), y: TOP },
  }
}
module.exports = { layout, petAt, talkAt, spread, MAX: MAX_SIDE, TOP }
