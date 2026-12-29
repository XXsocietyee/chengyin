'use strict'
/* 支线题开着，底下的故事要真的收起来：Skyline 只认共享变量，收放由它自己淡（12-28 真机：掷过一次以后点支线，故事透在题下面）。 */
const test = require('node:test'), A = require('node:assert'), path = require('node:path')
const X = path.join(__dirname, '../..')
global.wx = Object.assign(global.wx || {}, { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), getStorageSync: () => '', setStorageSync() {},
  worklet: { shared: (v) => ({ value: v }), timing: (to, o) => ({ to, ms: o.duration }), Easing: { linear: 'linear' } } })
const { fallUpdater } = require(path.join(X, 'pages/play/utils/page-fall.js'))
const src = require('node:fs').readFileSync(path.join(X, 'pages/play/utils/dice-run.js'), 'utf8')
const body = src.match(/  _diceVeilSky\(\) \{([\s\S]*?)\n  \},/)[1]
const run = new Function(body)
const page = (dice, on = 0) => ({ data: { reducedMotion: false, dice }, _diceG: { v: { value: on }, on } })

test('支线题打开：共享变量淡到收起；收回去：淡回来', () => {
  const p = page({ veil: true, fold: 'in', scene: 'quiz' }); run.call(p)
  A.deepEqual(p._diceG.v.value, { to: 1, ms: 300 })
  p.data.dice = { veil: true, fold: 'out', scene: 'quiz' }; p._diceG.v.value = 1; run.call(p)
  A.equal(p._diceG.v.value, 1, '还收着：不重来')
  p.data.dice = { veil: false, fold: 'out', scene: 'quiz' }; run.call(p)
  A.deepEqual(p._diceG.v.value, { to: 0, ms: 300 })
})
test('别的收起是一下子；减少动态时支线题也是一下子', () => {
  const p = page({ veil: true, fold: '', scene: 'passport' }); run.call(p); A.equal(p._diceG.v.value, 1)
  const q = page({ veil: true, fold: 'in', scene: 'quiz' }); q.data.reducedMotion = true; run.call(q); A.equal(q._diceG.v.value, 1)
})
test('倒下立起过以后，画出来的透明度跟着收起多少走', () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const g = { p: { value: 0 }, H: { value: 844 }, hz: { value: 249 }, f: { value: 603 }, v: { value: 0 } }, f = fallUpdater(g, look)
    A.equal(f().opacity, 1); g.v.value = 0.5; A.equal(f().opacity, 0.5); g.v.value = 1; A.equal(f().opacity, 0)
    g.p.value = 0.1; A.equal(f().opacity, 0)
  }
})
test('写 dice 时一定走这一条', () => A.match(src, /diff\['dice\.fold'\] !== undefined\)\) this\._diceVeilSky\(\)/))
