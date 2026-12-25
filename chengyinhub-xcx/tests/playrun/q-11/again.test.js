'use strict'
// 12-24 真机：退出去再进来，选字的匾只剩一张白纸。什么都没做的，第 2、3 次要和第 1 次一样；抹过、填过的要还在。照真外壳开三次，同一场
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), X = path.join(__dirname, '../../..')
const mats = require(path.join(X, 'pages/playrun/components/q-spell/mat.js')), M0 = mats.Mat; let m = null, swept = 0
mats.Mat = (...a) => { m = M0(...a); swept = 0; const l = m.line; m.line = (...b) => { swept += 1; return l(...b) }; return m }
const { phone } = require('../feel/phone.js')
const DRY = ['stardust', 'paper', 'survival'], LOOKS = [...DRY, 'cyber'], open = () => (m.co.length ? m.co.filter((c) => c.t0 >= 0).length : m.R.reduce((n, v) => n + (v > 0.5), 0))
let nth = 0
async function same(name, look, more, act) {
  const id = `again${nth += 1}`   // 一次测试一场，三次开的是同一场
  const P = phone(16), mt = P.env.mount; P.env.mount = (a, p, h) => { p.data.kit.sessionId = P.kit.sessionId = id; return mt(a, p, h) }; const got = []
  try { for (let n = 0; n < 3; n += 1) { P.open(name, null, look, more); for (let i = 0; i < 80 && !P.s.data.kind; i += 1) await P.go(50); P.take(); await P.go(name === 'spell' ? 5000 : 12000); got.push(await act(P, n)); P.s.setProps({ show: false }); await P.go(2500) } return got } finally { P.free() }
}
const NO = { run: { enabled: false, judges: {} } }
for (const look of LOOKS) for (const [say, more] of [['开了掷骰', {}], ['没开掷骰', NO]]) test(`选字 ${look} ${say}：看一眼就退，第 2、3 次和第 1 次一样抹开、一样示范`, async () => {
  const g = await same('spell', look, more, async (P) => ({ sweep: swept, open: open(), left: P.kid().play.state().G.demo ? 1 : 0 }))
  assert.ok(g[0].sweep > 10, '第 1 次没抹'); if (look !== 'cyber') assert.ok(g[0].open > 0, '第 1 次就没抹开'); for (const k of [1, 2]) { assert.ok(Math.abs(g[k].open - g[0].open) <= g[0].open * 0.01, `第 ${k + 1} 次抹开 ${g[k].open}，第 1 次 ${g[0].open}`); assert.ok(Math.abs(g[k].sweep - g[0].sweep) <= 2) }
})
for (const look of DRY) test(`选字 ${look} 减少动态：匾上的字一进来就看得见`, async () => { const g = await same('spell', look, { reduced: true }, async () => open()); assert.ok(g.every((n) => n > 0 && n === g[0]), g.join()) })
for (const look of DRY) test(`选字 ${look}：抹过、填过的，退出再进还在；填了没抹开的不会自己交`, async () => {
  const g = await same('spell', look, {}, async (P, n) => {
    const y = P.kid().play, { B } = y.state(), was = open()
    if (n === 0) { const at = (k) => [B.x + B.W * (0.12 + 0.76 * k), B.y + B.H * 0.72]; P.down(at(0)); for (let k = 0.1; k <= 1; k += 0.1) { P.move(at(k)); await P.go(32) } P.up(at(1)); await P.go(4000); return { open: open(), picks: {} } }
    if (n === 1) { y.tiles.tap(0); await P.go(1200); return { was, open: open(), picks: y.snapshot().picks } }
    return { was, picks: y.snapshot().picks, asked: P.asked() }
  })
  assert.ok(Math.abs(g[1].was - g[0].open) <= g[0].open * 0.12, `抹到 ${g[0].open}，回来 ${g[1].was}`); assert.ok(Object.keys(g[1].picks).length === 1); assert.deepEqual(g[2].picks, g[1].picks); assert.ok(Math.abs(g[2].was - g[1].open) <= g[1].open * 0.12, `填后 ${g[1].open}，回来 ${g[2].was}`); assert.equal(g[2].asked, undefined)
})
for (const name of ['choice', 'choice-dot', 'image', 'match', 'sorting', 'order', 'table', 'story']) test(`${name}：什么都没做，再进来画的和第 1 次一样`, async () => {
  const g = await same(name, 'stardust', {}, async (P) => P.take().length); for (const k of [1, 2]) assert.ok(Math.abs(g[k] - g[0]) <= g[0] * 0.02, g.join())
})
