'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { looks, open, screens, show, targets } = require('./layout')
const K = require('../../../subpackagePass/run-passport/kit')

test('护照重开，返回、保存和分享热区不小于 44px，两排互不挤压且让开书和安全区', async t => {
  const p = await open(t), bad = []
  for (const screen of screens) for (const look of looks) for (const pair of [true, false]) {
    const [w, h] = screen
    const acts = [{ type: 'share', text: '分享' }, { type: 'route', text: '回到路线' }]
    await show(p, screen, 'subpackagePass/run-passport/index', { on: true, ready: true, seen: true,
      barTop: 20, barH: 44, pair, data: { column: true }, acts, look }, pair ? 'pair' : 'route', look)
    const [back, ...buttons] = await targets(p, '.rp__back--on,.rp__act')
    assert.equal(buttons.length, pair ? 3 : 2)
    const Z = K.measure(w, h), F = K.fit(Z, K.FOOT), P = K.pose(1, 0, Z)
    const low = Math.max(...[-1, 1].map(k => P.go([k * (Z.W / 2 + Z.E), Z.H + Z.E, -13], F.s)[1])) + h / 2 + F.open[1]
    for (const r of [back, ...buttons]) {
      if (Math.min(r.height, r.width) < 44 || r.x < 0 || r.right > w || !r.hit || r.overflow ||
        r.bottom > h - (w === 430 ? 34 : 0) || (r !== back && r.y < low)) bad.push([screen, look, r])
    }
    assert.ok(buttons[0].bottom <= buttons.at(-1).y)
    if (pair) assert.ok(buttons[0].right <= buttons[1].x)
  }
  assert.deepEqual(bad.slice(0, 3), [])
})
