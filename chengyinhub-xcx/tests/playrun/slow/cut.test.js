'use strict'
// 只给真机对照：split 拆三笔、late 晚收 going、cut 两样都做；空着照原样。题都开得出来
const test = require('node:test'), assert = require('node:assert/strict'), K = require('../story-gate/kit.js')
for (const off of ['', 'split', 'late', 'cut']) test('「' + off + '」', { timeout: 60000 }, async (t) => {
  const w = await K.start(t, { look: { style: 'STARDUST', palette: 'DEFAULT' }, lookClass: 'look--stardust look-dice', at: 'lat' }), p = w.page, at = {}; let t0 = 0
  p.data.sky = true; getApp().globalData.diceOff = off; getApp().globalData.slowPlan = null; getApp().globalData.offHit = {}; await K.sleep(300)
  const wrap = p.setData; p.setData = function (d, cb) {
    if (!t0 && d['dice.opening']) t0 = Date.now()
    const say = (k) => { if (t0 && at[k] == null) at[k] = Date.now() - t0 }
    if (d.advancedPlay && d.advancedPlay.show) say('go'); if (d.playKit && d.playKit.quiz) say('kit'); if ('dice.going' in d && d['dice.going'] == null) say('going')
    return wrap.call(this, d, cb)
  }
  p.goStop(9001); await w.until(w.can, '题', 20000); await K.sleep(400)
  t.diagnostic((off || '原样') + ' ' + JSON.stringify(at) + ' ' + JSON.stringify(getApp().globalData.offHit))
  const on = (k) => off === k || off === 'cut'
  assert.equal(at.go >= 10, on('split')); if (on('split')) assert.ok(at.kit >= 34 && at.go < at.kit); if (on('late')) assert.ok(at.going >= 110); assert.equal(p.data.dice.going == null, true)
})
