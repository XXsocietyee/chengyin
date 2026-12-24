'use strict'
// 手机上（Skyline）开局回来那几笔隔开写：正在开题、玩法接手、换成题、收掉等待；WebView 照旧一口气
const test = require('node:test'), assert = require('node:assert/strict'), K = require('../story-gate/kit.js')
for (const sky of [true, false]) test(sky ? 'Skyline：四笔不挤在一拍，题照样开' : 'WebView：照旧', { timeout: 30000 }, async (t) => {
  const w = await K.start(t, { look: { style: 'STARDUST', palette: 'DEFAULT' }, lookClass: 'look--stardust look-dice', at: 'lat' }), p = w.page, at = {}; let t0 = 0
  p.data.sky = sky; await K.sleep(300)
  const wrap = p.setData; p.setData = function (d, cb) {
    if (!t0 && d['dice.opening']) t0 = Date.now()
    const say = (k) => { if (t0 && at[k] == null) at[k] = Date.now() - t0 }
    if (d.advancedPlay && d.advancedPlay.show) say('go'); if (d.playKit && d.playKit.quiz) say('kit'); if ('dice.going' in d && d['dice.going'] == null) say('going')
    return wrap.call(this, d, cb)
  }
  p.goStop(9001); await w.until(w.can, '题', 20000); await K.sleep(400)
  t.diagnostic(JSON.stringify(at))
  if (sky) { assert.ok(at.go >= 10 && at.kit >= 34 && at.kit > at.go && at.going >= 110, JSON.stringify(at)) } else assert.ok(at.go < 8, JSON.stringify(at))
  assert.equal(p.data.dice.going == null, true); assert.equal(p.data.playKit.quiz, 'on')
})
