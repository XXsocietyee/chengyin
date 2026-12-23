'use strict'
/* 二维画布。四套主题四种材料：星尘一粒粒落进去，纸本从底下推上来一张纸，末世一道道划满，城市一截截亮起来。
   坐标是设计像素，和 layout 一样；算法照原型 ball.js、dot.js，颜色从外面传。 */
const { shape, seed, TAU } = require('./shape.js')
const { TOP } = require('./layout.js')
const ez = (t) => 1 - Math.pow(1 - t, 3), clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const poly = (c, L, s, jit) => { c.beginPath(); L.forEach((q, i) => { const j = jit ? jit(i) : [0, 0], x = q[0] * s + j[0], y = q[1] * s + j[1]; if (i) c.lineTo(x, y); else c.moveTo(x, y) }) }
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill() }

/** px：画布实际像素 / 设计像素。shadowBlur 不跟着缩放走，要自己乘 */
const FILL = {
  stardust(c, t, S, s, K, px) {
    c.fillStyle = K.ink
    S.line.forEach((q, i) => { if (i % 2) return; c.globalAlpha = 0.55 + 0.3 * Math.sin(t.t * 2 + i); dot(c, q[0] * s, q[1] * s, 1.15) })
    const n = Math.round(S.fill.length * t.u), k = t.p * 26; c.fillStyle = K.c
    for (let i = 0; i < n; i++) { const q = S.fill[i]; c.globalAlpha = 0.7 + 0.3 * Math.sin(q.w + t.t * 5); dot(c, q.x * s + Math.cos(q.a) * k * seed(i), q.y * s + Math.sin(q.a) * k * seed(i + 7), q.r * 1.25) }
  },
  paper(c, t, S, s, K, px, amp) {
    if (t.u > 0.01) {
      c.save(); c.scale(s, s); c.translate(-12, -S.mid); S.trace(c); c.clip()
      const y = 22 - 19.5 * t.u, edge = (d, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(0, 26); for (let i = 0; i <= 16; i++) c.lineTo(i * 1.5, y + d + (seed(i + 3) - 0.5) * 1.3 + Math.sin(i + t.t * 3) * 0.25 * t.p); c.lineTo(24, 26); c.closePath(); c.fill() }
      edge(-0.75, K.edge); edge(0, K.c); c.restore()
    }
    c.globalAlpha = amp * 0.9; c.strokeStyle = K.ink; c.lineWidth = 2.4; c.lineJoin = 'round'
    poly(c, S.line, s, (i) => [(seed(i) - 0.5) * 1.3, (seed(i + 50) - 0.5) * 1.3]); c.closePath(); c.stroke()
  },
  survival(c, t, S, s, K) {
    c.lineCap = c.lineJoin = 'round'
    if (t.u > 0.01) {
      c.save(); c.scale(s, s); c.translate(-12, -S.mid); S.trace(c); c.clip(); c.strokeStyle = K.c
      for (let i = 0; i < 30 * t.u; i++) { const y = 23 - i * 0.78, w = (seed(i * 3) - 0.5) * 1.6; c.globalAlpha = 0.62 + 0.38 * seed(i + 5); c.lineWidth = 0.62 + 0.34 * seed(i); c.beginPath(); c.moveTo(1, y + 1.6 + w); c.lineTo(23, y - 2.4 + w * 0.4); c.stroke() }
      c.restore()
    }
    c.strokeStyle = K.ink
    for (let p = 0; p < 3; p++) { const m = 3 + p * 2.4; c.globalAlpha = 0.75 - p * 0.2; c.lineWidth = 2.2 - p * 0.5; poly(c, S.line, s, (i) => [(seed(i * 2 + p * 91) - 0.5) * m, (seed(i * 2 + 1 + p * 91) - 0.5) * m]); c.closePath(); c.stroke() }
  },
  cyber(c, t, S, s, K, px) {
    const L = S.line, n = L.length - 1, path = (a, b) => { c.beginPath(); for (let i = a; i <= b; i++) { const q = L[((i % n) + n) % n]; if (i > a) c.lineTo(q[0] * s, q[1] * s); else c.moveTo(q[0] * s, q[1] * s) } }
    c.lineCap = c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = K.tube; path(0, n); c.stroke(); if (t.u < 0.01) return
    const m = Math.round(n * t.u / 2); c.globalAlpha = t.p > 0.35 && Math.floor(t.t * 22) % 3 === 0 ? 0.25 : 1
    c.shadowColor = K.c; c.shadowBlur = 12 * px; c.strokeStyle = K.c; path(-m, m); c.stroke(); c.shadowBlur = 0; c.lineWidth = 2.2; c.strokeStyle = K.core; c.stroke()
    if (t.u > 0.98) { c.globalAlpha = 0.16; c.fillStyle = K.c; path(0, n); c.fill() }
  },
}
const TRAIL = {
  stardust(c, q, ink) { c.fillStyle = ink; q.forEach((p, i) => { c.globalAlpha = i / q.length * 0.55; dot(c, p[0] + (seed(i + p[2]) - 0.5) * 12, p[1] + (seed(i + 9 + p[2]) - 0.5) * 12, 1 + i / q.length) }) },
  paper(c, q, ink) { c.fillStyle = ink; q.forEach((p, i) => { if ((p[2] + 40) % 3) return; c.globalAlpha = i / q.length * 0.28; dot(c, p[0], p[1], 2 + 5 * i / q.length) }) },
  survival(c, q, ink) { c.strokeStyle = ink; c.lineCap = 'round'; for (let i = 1; i < q.length; i++) { c.globalAlpha = i / q.length * 0.5; c.lineWidth = 0.6 + 2 * i / q.length; c.beginPath(); c.moveTo(q[i - 1][0], q[i - 1][1] + (seed(q[i][2]) - 0.5) * 5); c.lineTo(q[i][0], q[i][1]); c.stroke() } },
  cyber(c, q, ink, px) { c.lineCap = 'round'; c.shadowColor = ink; c.shadowBlur = 8 * px; c.strokeStyle = ink; for (let i = 1; i < q.length; i++) { c.globalAlpha = i / q.length * 0.6; c.lineWidth = 1 + 5 * i / q.length; c.beginPath(); c.moveTo(q[i - 1][0], q[i - 1][1]); c.lineTo(q[i][0], q[i][1]); c.stroke() } },
}

/** 球的样子（原型 DOT.face）。marks = {bad 答错几次就缺几口, ok 一次答对的比例画成一圈} */
function face(g, look, r, ink, marks, px) {
  const m = marks || {}, bad = clamp(Math.floor(m.bad) || 0, 0, 9), ok = clamp(+m.ok || 0, 0, 1)
  g.fillStyle = g.strokeStyle = ink
  if (look === 'stardust') {
    const n = Math.round(60 + r * r * 0.5)
    for (let i = 0; i < n; i++) { const a = seed(i) * TAU, d = Math.pow(seed(i + 500), 0.62) * r; g.globalAlpha = 0.45 + 0.55 * seed(i + 900); dot(g, Math.cos(a) * d, Math.sin(a) * d, 0.5 + seed(i + 70) * 0.9) }
    g.globalAlpha = 0.28; dot(g, 0, 0, r * 0.92)
  } else if (look === 'survival') {
    g.lineWidth = Math.max(1.1, r * 0.11); g.lineCap = 'round'; g.globalAlpha = 0.9
    for (let i = 0; i < 5; i++) { g.beginPath(); for (let j = 0; j <= 40; j++) { const a = j / 40 * TAU * 1.08 + i, d = r * (0.97 - i * 0.2) + (seed(i * 41 + j) - 0.5) * r * 0.16; g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d) } g.stroke() }
  } else if (look === 'cyber') {
    g.shadowColor = ink; g.shadowBlur = r * 1.1 * px / 3; g.lineWidth = Math.max(2, r * 0.2); g.beginPath(); g.arc(0, 0, r * 0.82, 0, TAU); g.stroke(); dot(g, 0, 0, r * 0.34); g.shadowBlur = 0
  } else {
    g.beginPath(); for (let j = 0; j <= 60; j++) { const a = j / 60 * TAU, d = r * (0.95 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7)); g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d) } g.fill()
  }
  g.globalAlpha = 1
  if (bad) { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < bad; i++) { const a = i * 2.4 - 0.7; dot(g, Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, r * 0.3) } g.globalCompositeOperation = 'source-over' }
  if (ok) { g.lineWidth = Math.max(1.2, r * 0.075); g.lineCap = look === 'paper' ? 'butt' : 'round'; if (look === 'stardust') g.setLineDash([0.1, r * 0.16]); g.beginPath(); g.arc(0, 0, r * 1.4, -TAU / 4, -TAU / 4 + TAU * ok); g.stroke(); if (look === 'stardust') g.setLineDash([]) }
}

/** makeCanvas(w, h) 给一块离屏画布，用来只画一次球；没有就每帧直接画 */
function createPainter({ ctx, lay, skin, marks, makeCanvas }) {
  const L = FILL[skin.look] ? skin.look : 'stardust', px = lay.canvas.pw / lay.w, { s, R } = lay, K = (k) => ({ c: skin.col[k], ink: skin.ink, tube: skin.tube, core: skin.core, edge: skin.edge })
  const col = { hp: K('hp'), sta: K('sta') }
  // 黄的画在米色纸上看不见：和底色太接近时，外框改用字的颜色
  const lum = (h) => { const v = [1, 3, 5].map((i) => { const q = parseInt(h.slice(i, i + 2), 16) / 255; return q <= 0.04 ? q / 12.92 : Math.pow((q + 0.055) / 1.055, 2.4) }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }
  const near = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) < 2.2 }
  Object.keys(col).forEach((k) => { col[k].line = near(skin.col[k], skin.bg) ? skin.ink : skin.col[k] })
  const z = R * 3.3; let ball = null
  try {
    const cv = makeCanvas && makeCanvas(Math.ceil(z * 3), Math.ceil(z * 3)), g = cv && cv.getContext('2d')
    if (g) { g.scale(3, 3); g.translate(z / 2, z / 2); face(g, L, R, skin.ink, marks, 3); ball = cv }
  } catch (e) { ball = null }

  function slot(c, q, v) {
    const S = shape(q.k), a = q.size / 24; let m = 1
    if (v.pop != null && v.pop < 340) { const t = v.pop / 340; m = t < 0.6 ? 2 - 1.15 * ez(t / 0.6) : 0.85 + 0.15 * ez((t - 0.6) / 0.4) }
    c.save(); c.translate(q.x, q.y + (S.mid - 12) * a); c.scale(a * m, a * m); c.translate(-12, -S.mid)
    c.globalAlpha = v.on ? 1 : 0.4; c.strokeStyle = col[q.k].line; c.fillStyle = col[q.k].c; c.lineWidth = 1.5; c.lineJoin = 'round'; S.trace(c); if (v.on) c.fill(); c.stroke(); c.restore()
  }
  /** 还差几下：空心底下一排小点，撞一下亮一颗 */
  function pips(c, q, hits, e) { if (hits < 2 || q.full) return; const g = 8, y = shape(q.k).low * s + 11; for (let i = 0; i < hits; i++) { const on = i < q.n; c.fillStyle = on ? col[q.k].line : skin.ink; c.globalAlpha = e * (on ? 1 : 0.35); dot(c, (i - (hits - 1) / 2) * g, y, on ? 2.7 : 2) } }

  /** V = {T, b, trail, rings, now, hits, off:[x,y], slots:[{on,pop}], hint: 第几颗被指着, call: 球在等人点, still} */
  return function draw(V) {
    const c = ctx, off = V.off || [0, 0]
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, lay.canvas.pw, lay.canvas.ph)
    c.setTransform(px, 0, 0, px, off[0] * px, (off[1] - TOP) * px)
    lay.slots.forEach((q, i) => slot(c, q, V.slots[i]))
    V.T.forEach((q, i) => {
      if (q.gone) return
      const e = V.still ? 1 : ez(clamp((V.now - q.born) / 420, 0, 1)); if (e <= 0) return
      const S = shape(q.k); let { x, y } = q, m = s
      if (q.f) { const u = q.f * q.f * (3 - 2 * q.f), o = lay.slots[q.slot], a = o.size / 24; x += (o.x - x) * u; y += (o.y + (S.mid - 12) * a - y) * u; m += (a - m) * u }
      c.save(); c.translate(x, y)
      if (i === V.hint) { c.save(); c.globalAlpha = 0.85; c.strokeStyle = col[q.k].c; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, s * 13.2, 0, TAU); c.stroke(); c.restore() }
      const kk = (1 + q.p * 0.12) * (0.6 + 0.4 * e) * (V.still || q.f || q.n ? 1 : 1 + 0.025 * Math.sin(q.t * 3.4)); c.scale(kk, kk); c.globalAlpha = e
      if (q.f > 0.25) { c.scale(m, m); c.translate(-12, -S.mid); c.fillStyle = col[q.k].c; S.trace(c); c.fill() } else { c.save(); FILL[L](c, q, S, m, col[q.k], px, e); c.restore(); pips(c, q, V.hits, e) }
      c.restore()
    })
    if (!V.still) { if (V.trail.length > 1) { c.save(); TRAIL[L](c, V.trail, skin.ink, px); c.restore() } }
    V.rings.forEach((r) => { c.save(); c.globalAlpha = (1 - r.t) * 0.7 * Math.min(1, 0.4 + r.v); c.strokeStyle = skin.ink; c.lineWidth = 2.4 * (1 - r.t); c.beginPath(); c.arc(r.x, r.y, 8 + (22 + 46 * r.v) * ez(r.t), 0, TAU); c.stroke(); c.restore() })
    const b = V.b, v = Math.hypot(b.vx, b.vy), st = Math.min(0.22, v / 6500)
    if (V.call != null) { const t = V.still ? 0.35 : (V.call / 1300) % 1; c.save(); c.globalAlpha = (1 - t) * 0.8; c.strokeStyle = skin.ink; c.lineWidth = 2.4; c.beginPath(); c.arc(b.x, b.y, 30 + 34 * ez(t), 0, TAU); c.stroke(); c.restore() }
    c.save(); c.translate(b.x, b.y); if (V.call != null) c.scale(1.7, 1.7)
    if (b.sq > 0.02) { c.rotate(b.sa); c.scale(1 - b.sq, 1 + b.sq * 0.7); c.rotate(-b.sa) } else if (st > 0.03) { const a = Math.atan2(b.vy, b.vx); c.rotate(a); c.scale(1 + st, 1 - st * 0.7); c.rotate(-a) }
    c.rotate(b.r); if (ball) c.drawImage(ball, -z / 2, -z / 2, z, z); else face(c, L, R, skin.ink, marks, px); c.restore()
  }
}
module.exports = { createPainter, FILL, TRAIL, face }
