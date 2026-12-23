'use strict'
// 心、闪电、星（星只给 run-feel 用）：24×24 的图，中线在 (12, MID)。点从曲线上等距取，和原型的 getPointAtLength 一样。
const MID = { hp: 13.4, sta: 12, luck: 11.6 }
const CMD = {
  hp: [['M', 12, 20.5], ['C', 12, 20.5, 4.5, 15.9, 4.5, 10.3], ['C', 4.569, 8.55, 5.692, 7.016, 7.34, 6.423], ['C', 8.988, 5.829, 10.831, 6.295, 12, 7.6], ['C', 13.169, 6.295, 15.012, 5.829, 16.66, 6.423], ['C', 18.308, 7.016, 19.431, 8.55, 19.5, 10.3], ['C', 19.5, 15.9, 12, 20.5, 12, 20.5], ['Z']],
  luck: [['M', 12, 3], ['L', 14.4, 8.6], ['L', 20.5, 9.2], ['L', 15.9, 13.2], ['L', 17.3, 19.2], ['L', 12, 16], ['L', 6.7, 19.2], ['L', 8.1, 13.2], ['L', 3.5, 9.2], ['L', 9.6, 8.6], ['Z']],
  sta: [['M', 13.5, 2.5], ['L', 5, 13.5], ['L', 10.5, 13.5], ['L', 9.5, 21.5], ['L', 19, 10], ['L', 13, 10], ['Z']],
}
const TAU = Math.PI * 2
/** 不带状态的小随机：同一个 i 永远同一个数（原型同式） */
const seed = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5; return v - Math.floor(v) }

function flat(cmd) {
  const out = []; let x = 0, y = 0, s = null
  cmd.forEach((c) => {
    if (c[0] === 'M') { x = c[1]; y = c[2]; s = [x, y]; out.push([x, y]) }
    else if (c[0] === 'L') { x = c[1]; y = c[2]; out.push([x, y]) }
    else if (c[0] === 'Z') { if (x !== s[0] || y !== s[1]) out.push(s.slice()) }
    else {
      for (let i = 1; i <= 40; i++) {
        const t = i / 40, m = 1 - t, a = m * m * m, b = 3 * m * m * t, d = 3 * m * t * t, e = t * t * t
        out.push([a * x + b * c[1] + d * c[3] + e * c[5], a * y + b * c[2] + d * c[4] + e * c[6]])
      }
      x = c[5]; y = c[6]
    }
  })
  return out
}
function even(p, n) {
  const at = [0]; for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
  const L = at[at.length - 1], out = []; let j = 1
  for (let i = 0; i <= n; i++) {
    const d = L * i / n; while (j < at.length - 1 && at[j] < d) j++
    const u = (d - at[j - 1]) / ((at[j] - at[j - 1]) || 1)
    out.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * u, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * u])
  }
  return out
}
function inside(p, x, y) {
  let r = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r
  return r
}
/* 撒点要像随手一把：seed 相邻两个数有关联，会结块，这里用一串散得开的（同一个形状每次一样） */
const scatter = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const cache = {}
/** {line: 121 个描边点, fill: 240 个填充点（按高低排好，低的在前）, trace(c)}，点都以中线为原点 */
function shape(k) {
  if (cache[k]) return cache[k]
  const mid = MID[k], line = even(flat(CMD[k]), 120), fill = [], rnd = scatter(7)
  for (let i = 0; fill.length < 240 && i < 4000; i++) {
    const x = rnd() * 24, y = rnd() * 24
    if (inside(line, x, y)) fill.push({ x: x - 12, y: y - mid, a: rnd() * TAU, r: 0.7 + rnd() * 1.6, w: rnd() * 9, v: 30 + 180 * rnd() })
  }
  fill.sort((a, b) => b.y - a.y)
  const trace = (c) => {
    c.beginPath()
    CMD[k].forEach((q) => { if (q[0] === 'M') c.moveTo(q[1], q[2]); else if (q[0] === 'L') c.lineTo(q[1], q[2]); else if (q[0] === 'C') c.bezierCurveTo(q[1], q[2], q[3], q[4], q[5], q[6]); else c.closePath() })
  }
  return (cache[k] = { mid, low: Math.max(...line.map((q) => q[1])) - mid, line: line.map((q) => [q[0] - 12, q[1] - mid]), fill, trace })
}
module.exports = { shape, seed, MID, TAU }
