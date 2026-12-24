'use strict'
/* 二维画布。心、闪电是分点那屏同一叠实心材质，球是同一叠换成圆的；都在开场前画成小图，动的时候只贴图。
   坐标是设计像素，和 layout 一样，颜色从外面传。 */
const { seed, TAU } = require('./shape.js')
const { TOP } = require('./layout.js')
const { BOX, LONG, stamp, layers, mix, print } = require('../../run-points/engine/solid.js')
const { SHAPE, trace } = require('../../run-points/engine/glyph.js')
const CELL = 15 / LONG, DIM = 0.3   // 材质一格合轮廓几格；没点亮时几成亮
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

/* 同一个轮廓压黑 */
function dark(cv) { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-in'; g.fillStyle = '#05060a'; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'source-over'; return cv } /* ds-ok 垫在底下的黑 */
/** makeCanvas(w, h) 给一块离屏画布；没有就画成一整块纯色。画完记得 draw.free() */
function createPainter({ ctx, lay, skin, marks, makeCanvas }) {
  const L = TRAIL[skin.look] ? skin.look : 'stardust', { s, R } = lay, kept = [], pic = {}
  const make = (w, h) => { const cv = makeCanvas(Math.ceil(w), Math.ceil(h)); kept.push(cv); return cv }, bad = clamp(Math.floor((marks || {}).bad) || 0, 0, 9)
  const free = () => { kept.forEach((cv) => { cv.width = cv.height = 1 }); kept.length = 0 }
  const z = R / O * BOX, cell = s * CELL
  try {
    if (makeCanvas) { const w = Math.ceil(BOX * cell * lay.canvas.pw / lay.w); lay.rows.forEach((q) => { pic[q.k] = [stamp(make, q.k, L, skin.light, w), stamp(make, q.k, 'lit', skin.light, w), skin.light ? null : dark(stamp(make, q.k, L, false, w))] }); pic.ball = face(make, skin, bad, Math.ceil(z * 3)) }
  } catch (e) { free(); pic.ball = null; lay.rows.forEach((q) => { pic[q.k] = null }) }

  /** 一颗：m 一格几像素，a 几成亮，lit 撞上那一下再亮几成，under 底下垫的那层黑多实：没点亮也是实心的，不透出场景图里的灯 */
  function one(c, k, m, a, lit, under) {
    const p = pic[k], w = BOX * m
    if (!p) { const S = SHAPE[k]; c.globalAlpha = a; c.scale(m / CELL, m / CELL); c.translate(-S.x, -S.y); trace(c, S.d); c.fillStyle = skin.col[k]; c.fill(); return }
    if (p[2] && under > 0.02) { c.globalAlpha = under; c.drawImage(p[2], -w / 2, -w / 2, w, w) }
    c.globalAlpha = a; c.drawImage(p[0], -w / 2, -w / 2, w, w)
    if (lit > 0.02) { c.globalAlpha = lit; c.drawImage(p[1], -w / 2, -w / 2, w, w) }
  }
  /** V = {T, b, trail, rings, now, off:[x,y] 球场挪了多少, call: 球在等人点, wait: 交上去多久了还没回} */
  function draw(V) {
    const c = ctx, off = V.off || [0, 0], px = lay.canvas.pw / lay.w
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, lay.canvas.pw, lay.canvas.ph)
    c.setTransform(px, 0, 0, px, off[0] * px, (off[1] - TOP) * px)
    V.T.forEach((q) => {
      if (q.gone) return
      const e = ez(clamp((V.now - q.born) / 420, 0, 1)); if (e <= 0) return
      let { x, y } = q, m = cell
      if (q.f) { const u = q.f * q.f * (3 - 2 * q.f), o = lay.slots[q.slot]; x += (o.x - off[0] - x) * u; y += (o.y - off[1] - y) * u; m += (o.cell - m) * u }   // 飞到顶上那一颗：同一个地方、一样大
      c.save(); c.translate(x, y); const kk = (1 + q.p * 0.2) * (0.6 + 0.4 * e); c.scale(kk, kk)
      one(c, q.k, m, Math.max(q.p, e * (DIM + (1 - DIM) * q.u)), q.p * 0.5, e * (1 - q.u) * 0.85); c.restore()
    })
    if (V.trail.length > 1) { c.save(); TRAIL[L](c, V.trail, skin.ink, px); c.restore() }
    V.rings.forEach((r) => { c.save(); c.globalAlpha = (1 - r.t) * 0.7 * Math.min(1, 0.4 + r.v); c.strokeStyle = skin.ink; c.lineWidth = 2.4 * (1 - r.t); c.beginPath(); c.arc(r.x, r.y, 8 + (22 + 46 * r.v) * ez(r.t), 0, TAU); c.stroke(); c.restore() })
    const b = V.b, v = Math.hypot(b.vx, b.vy), st = Math.min(0.22, v / 6500)
    if (V.call != null) { const t = V.call < 2600 ? (V.call / 1300) % 1 : 0.4; c.save(); c.globalAlpha = (1 - t) * 0.8; c.strokeStyle = skin.ink; c.lineWidth = 2.4; c.beginPath(); c.arc(b.x, b.y, 30 + 34 * ez(t), 0, TAU); c.stroke(); c.restore() }
    c.save(); c.translate(b.x, b.y); if (V.call != null) c.scale(1.7, 1.7); if (V.size < 1) c.scale(Math.max(0.001, V.size), Math.max(0.001, V.size))
    if (b.sq > 0.02) { c.rotate(b.sa); c.scale(1 - b.sq, 1 + b.sq * 0.7); c.rotate(-b.sa) } else if (st > 0.03) { const a = Math.atan2(b.vy, b.vx); c.rotate(a); c.scale(1 + st, 1 - st * 0.7); c.rotate(-a) }
    if (V.wait > 600) c.globalAlpha = 1 - 0.15 * (1 - Math.cos((V.wait - 600) / 2400 * TAU))   // 等久了只慢慢明暗
    if (bad) c.rotate(b.r)   // 光总从左上来，只有缺了口的才看得出在滚
    if (pic.ball) c.drawImage(pic.ball, -z / 2, -z / 2, z, z); else { c.fillStyle = skin.ink; dot(c, 0, 0, R) } c.restore()
  }
  draw.free = free; return draw
}
module.exports = { createPainter, TRAIL, face }
