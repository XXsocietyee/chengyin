'use strict'
/* 二维画布。心、闪电是分点那屏同一叠实心材质，球是同一叠换成圆的；都在开场前画成小图，动的时候只贴图；大数字换了才重画。
   坐标是设计像素，和 layout 一样，颜色从外面传。 */
const { seed, TAU } = require('./shape.js')
const { TOP } = require('./layout.js')
const { BOX, LONG, stamp, layers, mix, print } = require('../../run-points/engine/solid.js')
const { SHAPE, trace } = require('../../run-points/engine/glyph.js')
const ez = (t) => 1 - Math.pow(1 - t, 3), clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill() }

const TRAIL = {
  stardust(c, q, ink) { c.fillStyle = ink; q.forEach((p, i) => { c.globalAlpha = i / q.length * 0.55; dot(c, p[0] + (seed(i + p[2]) - 0.5) * 12, p[1] + (seed(i + 9 + p[2]) - 0.5) * 12, 1 + i / q.length) }) },
  paper(c, q, ink) { c.fillStyle = ink; q.forEach((p, i) => { if ((p[2] + 40) % 3) return; c.globalAlpha = i / q.length * 0.28; dot(c, p[0], p[1], 2 + 5 * i / q.length) }) },
  survival(c, q, ink) { c.strokeStyle = ink; c.lineCap = 'round'; for (let i = 1; i < q.length; i++) { c.globalAlpha = i / q.length * 0.5; c.lineWidth = 0.6 + 2 * i / q.length; c.beginPath(); c.moveTo(q[i - 1][0], q[i - 1][1] + (seed(q[i][2]) - 0.5) * 5); c.lineTo(q[i][0], q[i][1]); c.stroke() } },
  cyber(c, q, ink, px) { c.lineCap = 'round'; c.shadowColor = ink; c.shadowBlur = 8 * px; c.strokeStyle = ink; for (let i = 1; i < q.length; i++) { c.globalAlpha = i / q.length * 0.6; c.lineWidth = 1 + 5 * i / q.length; c.beginPath(); c.moveTo(q[i - 1][0], q[i - 1][1]); c.lineTo(q[i][0], q[i][1]); c.stroke() } },
}

/* 圆的轮廓、左上的亮面：给那叠材质用，半径 LONG / 2 */
const O = LONG / 2, Q = O * 0.5523
const ROUND = { x: 0, y: 0, fit: 1, fx: 1, d: [['M', 0, -O], ['C', Q, -O, O, -Q, O, 0], ['C', O, Q, Q, O, 0, O], ['C', -Q, O, -O, Q, -O, 0], ['C', -O, -Q, -Q, -O, 0, -O], ['Z']], spec: [['M', -5, -1.6], ['C', -4.6, -4.2, -2.4, -5.6, 0.4, -5.3], ['C', 1.6, -5, 1.2, -3.9, 0, -3.8], ['C', -2, -3.6, -3.2, -2.6, -3.7, -1], ['C', -4.1, -0.1, -5.1, -0.5, -5, -1.6], ['Z']] }
/** 球：和心同一叠材质，颜色用这一套的字色。bad 答错几次就缺几口 */
function face(make, skin, bad, px) {
  const cv = print(make, ROUND, layers(skin.ink, skin.light ? mix(skin.ink, '#ffffff', 0.25) : '#ffffff', skin.look, skin.light), px, px, px / BOX), g = cv.getContext('2d') /* ds-ok 亮处 */
  g.setTransform(px / BOX, 0, 0, px / BOX, px / 2, px / 2); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < bad; i++) { const a = i * 2.4 - 0.7; dot(g, Math.cos(a) * O * 1.02, Math.sin(a) * O * 1.02, O * 0.3) }
  g.globalCompositeOperation = 'source-over'; return cv
}

/** makeCanvas(w, h) 给一块离屏画布；没有就画成一整块纯色。画完记得 draw.free() */
function createPainter({ ctx, lay, skin, marks, makeCanvas }) {
  const L = TRAIL[skin.look] ? skin.look : 'stardust', { R } = lay, kept = [], pic = {}
  const make = (w, h) => { const cv = makeCanvas(Math.ceil(w), Math.ceil(h)); kept.push(cv); return cv }, bad = clamp(Math.floor((marks || {}).bad) || 0, 0, 9)
  const free = () => { kept.forEach((cv) => { cv.width = cv.height = 1 }); kept.length = 0 }
  const z = R / O * BOX, S0 = 40 / LONG, S1 = 150 / LONG, px0 = lay.canvas.pw / lay.w, ks = lay.slots.map((o) => o.k)   // 场上的小心多大、飞上去那颗多大
  let num = null, had = -1
  try {
    if (makeCanvas) { ks.forEach((k) => { pic[k] = [stamp(make, k, L, skin.light, Math.ceil(BOX * S0 * px0)), stamp(make, k, L, skin.light, Math.ceil(Math.min(640, BOX * S1 * px0)))] }); pic.ball = face(make, skin, bad, Math.ceil(z * 3)); num = make(300 * px0, 180 * px0) }
  } catch (e) { free(); pic.ball = num = null; ks.forEach((k) => { pic[k] = null }) }

  function one(c, k, x, y, m, a) {
    c.save(); c.globalAlpha = a; c.translate(x, y); const p = pic[k], w = BOX * m
    if (p) c.drawImage(p[m > S0 * 1.4 ? 1 : 0], -w / 2, -w / 2, w, w)
    else { const S = SHAPE[k]; c.scale(m * LONG / 15, m * LONG / 15); c.translate(-S.x, -S.y); trace(c, S.d); c.fillStyle = skin.col[k]; c.fill() }
    c.restore()
  }
  const digits = (c, n) => { c.font = '800 132px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = skin.light ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.55)'; c.shadowBlur = 24 * px0; c.fillStyle = skin.ink; c.fillText(String(n), 0, 6) }   /* ds-ok 字底下垫一层 */
  /** 大数字：换了才重画一次小图，每帧只贴 */
  function count(c, V) {
    const s = (1 + 0.05 * V.pop + 0.16 * V.big) * (V.still ? 1 / (1 + 0.05 * V.pop + 0.16 * V.big) : 1); c.save(); c.globalAlpha = ez(V.show); c.translate(lay.num.x, lay.num.y); c.scale(s, s)
    if (!num) digits(c, V.num)
    else { if (had !== V.num) { had = V.num; const g = num.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, num.width, num.height); g.setTransform(px0, 0, 0, px0, num.width / 2, num.height / 2); digits(g, V.num) } c.drawImage(num, -150, -90, 300, 180) }
    c.restore()
  }
  /** V = game.view()。大数字垫在最下面，球从它上面过 */
  function draw(V) {
    const c = ctx, px = lay.canvas.pw / lay.w
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, lay.canvas.pw, lay.canvas.ph)
    c.setTransform(px, 0, 0, px, 0, -TOP * px)
    if (V.num > 0 && V.show > 0) count(c, V)
    V.bits.forEach((q, i) => {
      const k = ks[i % ks.length], e = ez(clamp((V.now - q.born) / 260, 0, 1)), u = q.at ? (V.now - q.at) / 320 : 1
      if (e > 0) one(c, k, q.x, q.y + (V.still ? 0 : Math.sin(V.now / 420 + q.x) * 2), S0 * (0.5 + 0.5 * e), e)
      if (u < 1) one(c, k, q.px, q.py, S0 * (1 + 0.7 * ez(u)) * 0.82, 1 - u)
    })
    if (V.fly >= 0 && !V.still) { const u = V.fly * V.fly * (3 - 2 * V.fly); lay.slots.forEach((o, i) => { const x0 = lay.num.x + (lay.slots.length > 1 ? (i ? 80 : -80) : 0); one(c, o.k, x0 + (o.x - x0) * u, lay.num.y + (o.y - lay.num.y) * u, S1 + (o.cell - S1) * u, Math.min(1, V.fly * 6)) }) }
    if (V.trail.length > 1) { c.save(); TRAIL[L](c, V.trail, skin.ink, px); c.restore() }
    V.rings.forEach((r) => { c.save(); c.globalAlpha = (1 - r.t) * 0.7 * Math.min(1, 0.4 + r.v); c.strokeStyle = skin.ink; c.lineWidth = 2.4 * (1 - r.t); c.beginPath(); c.arc(r.x, r.y, 8 + (22 + 46 * r.v) * ez(r.t), 0, TAU); c.stroke(); c.restore() })
    const b = V.b, v = Math.hypot(b.vx, b.vy), st = Math.min(0.22, v / 6500)
    c.save(); c.translate(b.x, b.y); if (V.size < 1) c.scale(Math.max(0.001, V.size), Math.max(0.001, V.size))
    if (b.sq > 0.02) { c.rotate(b.sa); c.scale(1 - b.sq, 1 + b.sq * 0.7); c.rotate(-b.sa) } else if (st > 0.03) { const a = Math.atan2(b.vy, b.vx); c.rotate(a); c.scale(1 + st, 1 - st * 0.7); c.rotate(-a) }
    if (V.wait > 600) c.globalAlpha = 1 - 0.15 * (1 - Math.cos((V.wait - 600) / 2400 * TAU))   // 等久了只慢慢明暗
    if (bad) c.rotate(b.r)   // 光总从左上来，只有缺了口的才看得出在滚
    if (pic.ball) c.drawImage(pic.ball, -z / 2, -z / 2, z, z); else { c.fillStyle = skin.ink; dot(c, 0, 0, R) } c.restore()
  }
  draw.free = free; return draw
}
module.exports = { createPainter, TRAIL, face }
