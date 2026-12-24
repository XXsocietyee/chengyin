'use strict'
// 只给真机对照：slow 真的把 start 回来那一拍错开，题照样开得出来。真时间
const test = require('node:test'), assert = require('node:assert/strict'), K = require('../story-gate/kit.js')
for (const [off, plan] of [['', null], ['slow', null], ['slow', { opening: 0, panel: 0, quizkit: 0, scroll: 0, still: 0, cover: 300, seat: 300, kit: 300, guard: 300, stage: 600, going: 900 }]]) test('错开「' + off + (plan ? ' 自填' : '') + '」', { timeout: 60000 }, async (t) => {
  const w = await K.start(t, { look: { style: 'STARDUST', palette: 'DEFAULT' }, lookClass: 'look--stardust look-dice', at: 'lat' }), p = w.page, L = []; let t0 = 0
  getApp().globalData.diceOff = off; getApp().globalData.slowPlan = plan; await K.sleep(400)
  const wrap = p.setData; p.setData = function (d, cb) { const k = Object.keys(d); if (!t0 && k.includes(off ? 'dice.opening' : 'dice.opening')) t0 = Date.now() - (off && !plan ? 400 : 0); L.push([t0 ? Date.now() - t0 : -1, k.join() + (k.length < 3 ? JSON.stringify(k.map((x) => (typeof d[x] === 'object' ? 0 : d[x]))) : '')]); return wrap.call(this, d, cb) }
  p.goStop(9001); await w.until(w.can, '题', 20000); await K.sleep(700)
  console.log(off || '原样', JSON.stringify(getApp().globalData.offHit || {})); L.filter((x) => /opening|advancedPlay|quiz|dice\.(lock|going)|diag|playKit|act\./.test(x[1])).forEach((x) => console.log('  ', x[0], x[1].slice(0, 110)))
  console.log(JSON.stringify(getApp().globalData.slowAt))
  if (off) assert.equal((getApp().globalData.offHit || {}).slow, 1)
})
