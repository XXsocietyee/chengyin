'use strict'
// 分类：四样都划完、手松开，0.7 秒后自己裂开交上去，不用再拉一下（真机：划完画面一动不动，像卡死）。没开掷骰的照旧等人拉。
const test = require('node:test'), A = require('node:assert/strict'), path = require('node:path')
const C = path.resolve(process.env.XCX || path.join(__dirname, '../../..'), 'pages/playrun/components'), { createModel } = require(path.join(C, 'q-sorting/model.js'))
const W = 390, AREA = { w: W, h: 844, top: 185, bottom: 786 }
function open(dice, look = 'paper', reduced = false) {
  const got = [], c = { t: 0 }
  const m = createModel({ data: { step: true, bins: [{ id: 'a', label: '纸' }, { id: 'b', label: '铁' }], items: ['车票', '钥匙', '信封', '发卡'].map((label, i) => ({ id: `i${i}`, label })), done: {} }, area: AREA, look, face: 'x', dice, reduced, measure: (f, s) => s.length * 17, now: () => c.t, emit: (n, d) => { if (n === 'answer') got.push(d) } })
  const go = (s) => { for (let k = Math.round(s * 60); k > 0; k -= 1) { c.t += 1 / 60; m.step(1 / 60, c.t) } }, to = (p, q) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6); for (let i = 1; i <= n; i += 1) { m.move([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n]); go(1 / 60) } return q }
  go(1)
  const draw = (sides) => { const R = m.G.L.rows; let p = m.G.tip.slice(); m.down(p); sides.forEach((sd, i) => { p = to(p, [W / 2 + sd * (W / 2 - 60), R[i].y0 - 4]); p = to(p, [p[0], (R[i].y0 + R[i].y1) / 2]) }); return sides.length < R.length ? p : to(p, [p[0], R[R.length - 1].y1 + 14]) }
  return { m, got, go, to, draw }
}
for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const rm of [false, true]) test(`${look}${rm ? ' 减弱动态' : ''}：划完松手自己交`, () => {
  const g = open(true, look, rm); g.draw([1, -1, 1, -1]); A.ok(g.m.G.L.rows.every((r) => r.side), '没划完'); g.go(1); A.equal(g.got.length, 0, '手还按着就交了'); g.m.up(); g.go(0.5); A.equal(g.got.length, 0, '太急'); g.go(0.5); A.equal(g.got.length, 1, '没自己交'); g.go(2); A.equal(g.got.length, 1, '交了两次')
})
test('松手后 0.7 秒里又按下来改：这一次不交，改完再交', () => {
  const g = open(true); const p = g.draw([1, -1, 1, -1]); g.m.up(); g.go(0.4); g.m.down(g.m.G.tip.slice()); g.go(1.5); A.equal(g.got.length, 0); g.m.up(); void p
})
test('被系统打断不算划完', () => { const g = open(true); g.draw([1, -1, 1, -1]); g.m.up(true); g.go(1.2); A.equal(g.got.length, 0) })
test('只划了三样：不交', () => { const g = open(true); g.draw([1, -1, 1]); g.m.up(); g.go(1.4); A.equal(g.got.length, 0) })
test('没开掷骰的照旧：等人拉', () => { const g = open(false); g.draw([1, -1, 1, -1]); g.m.up(); g.go(1.4); A.equal(g.got.length, 0) })
