'use strict'
/* 场地：按原型 390×844 的样子铺到任意屏幕。世界单位是「设计像素」，k 是一个单位等于多少 css 像素。
   画布只盖住会动的那一块（最上面的返回键和标题不盖）。 */
const { fitScale } = require('../../../core/canvas.js'), { fill, big } = require('../../../core/lines.js')
const TOP = 108, R = 15, GAP = 18   // GAP：两样一起时，中间空几个 css 像素
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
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

/** opt：{pet: 宠物的盒子, from: {x, y} 球从哪儿掉下来, names: {hp, sta} 叫什么}，都是 css 像素。rows 是顶上那几颗加数字摆在哪（css 像素），num 是大数字的中心，how 是「摇一摇手机」的中线 */
function layout(W, H, dpr, job, opt) {
  const { pet: petBox, from, names = {} } = opt || {}
  const k = Math.min(W / 390, H / 720), w = W / k, h = H / k, Y0 = 172, Y1 = h - 28, X0 = 16, X1 = w - 16
  // 最多五格用大图形。两种一起恢复时按总宽压缩，飞行和空格共用圆心。
  const cells = job.parts.reduce((n, p) => n + p.cap, 0)
  const gap = GAP * (job.parts.length - 1)
  const size = Math.min(cells > 5 ? 32 : 52, Math.floor((W - 32 - gap) / cells))
  let x = (W - cells * size - gap) / 2
  const row = job.parts.map(p => {
    const name = names[p.k] || (p.k === 'hp' ? 'HP' : '体力')
    const r = { k: p.k, name, max: p.cap, n: p.have, left: x, top: 140 * k - size / 2,
      size, w: p.cap * size, cells: Array.from({ length: p.cap }, (_, i) => i) }
    x += r.w + GAP
    return r
  })
  const start = from && Number.isFinite(from.x) && Number.isFinite(from.y) ? { x: clamp(from.x / k, X0 + R, X1 - R), y: clamp(from.y / k, Y0 + R, Y1 - R) } : { x: w / 2 + 35, y: Y0 + 18 }
  const num = { x: w / 2, y: Math.round(Y0 + (Y1 - Y0) * (h < 780 ? 0.26 : 0.4)) }, ch = H - TOP * k, scale = fitScale(W, ch, dpr)
  const how = num.y + (h < 780 ? 106 : 112)
  return {
    W, H, k, w, h, R, pet: petAt(petBox, k, w, h), start, X0, X1, Y0, Y1, rows: row, num, how,
    keep: [{ x: num.x, y: num.y, w: 196, h: 128 }, { x: num.x, y: how, w: 210 / k, h: 48 / k }, { x: 104 / k, y: h - 84 / k, w: 184 / k, h: 128 / k }],
    slots: row.map(r => ({ k: r.k, x: (r.left + size * (Math.min(r.n, r.max - 1) + .5)) / k, y: 140, cell: size / 23 / k })),
    canvas: { top: TOP * k, width: W, height: ch, pw: Math.floor(W * scale), ph: Math.floor(ch * scale), y: TOP },
  }
}
module.exports = { layout, petAt, talkAt, TOP }
