'use strict'
// 只给真机对照：nogo、nohelp 让按钮收样子、提示面板那两笔等到 start 回来 1.5 秒以后；空着、不是手机、过了时候都照旧
const test = require('node:test'), assert = require('node:assert/strict'), g = {}; global.getApp = () => ({ globalData: g })
const M = require('../../../pages/play/utils/start-wait.js').methods, S = require('../../../pages/play/utils/dice-seat.js').methods
test('晚写', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 })
  const make = (off, sky) => { g.diceOff = off; g.offHit = {}; const w = [], p = Object.assign({}, M, S, { _going: { id: '1' }, _backAt: Date.now(), data: { sky, dice: { on: true } }, _diceSet(d) { w.push(d) } }); return { p, w } }
  const a = make('nogo,nohelp', true); a.p._goEnd(); assert.equal(a.w.length, 0); assert.equal(a.p._going, null); t.mock.timers.tick(1499); assert.equal(a.w.length, 0); t.mock.timers.tick(2); assert.deepEqual(a.w, [{ going: null }]); assert.equal(g.offHit.nogo, 1)
  let n = 0; const b = make('nohelp', true); assert.equal(b.p._lateWrite('nohelp', () => { n += 1 }), true); t.mock.timers.tick(1600); assert.equal(n, 1); assert.equal(b.p._lateWrite('nohelp', () => {}), false)
  for (const [off, sky] of [['', true], ['nogo', false]]) { const c = make(off, sky); c.p._goEnd(); assert.equal(c.w.length, 1) }
  const d = make('nogo', true); d.p._goEnd(); d.p._going = { id: '2' }; t.mock.timers.tick(1600); assert.equal(d.w.length, 0)
})
