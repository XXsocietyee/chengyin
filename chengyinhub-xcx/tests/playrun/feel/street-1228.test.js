'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../pet/lib/host')

for (const reduced of [true, false]) test('方向按住记步，划走后不落步，轻微晃动仍可完成，减弱动态 ' + reduced, async t => {
  const root = path.resolve(__dirname, '../../..'), env = createEnv({ root })
  let compass
  env.wx.onCompassChange = cb => { compass = cb }
  env.wx.startCompass = () => {}
  const kit = { type: 'streetseq', mode: 'heading', directions: 4, length: 1, holdSeconds: 1, sensorFallback: 'tap' }
  const shell = env.make('pages/playkit/components/playkit/index', { show: true, modern: true, reduced, dice: true, kit })
  t.after(() => shell.destroy())
  const c = [...shell.kids.values()].find(x => x.tag === 'cy-playkit-streetseq')
  // 测试宿主只装入 behavior 的属性和方法，这里补父链与首次属性观察。
  c.self.selectOwnerComponent = () => shell.self
  env.require(root + '/pages/playkit/utils/deduce-kit.js').observers['show, kit'].call(c.self, true, kit)
  const tap = name => c.tap(c.find(n => n.at.bindtap === name)[0])
  tap('onCompass')
  compass({ direction: 90 })
  const hold = () => c.find(n => n.at.bindtouchstart === 'onHold')[0]
  const finger = (type, y) => c.fire(hold(), 'touch' + type, { x: 150, y })
  finger('start', 500)
  assert.ok(hold().at.class.includes('sbtn2--off'))
  finger('move', 360)
  await env.clock.wait(1100)
  assert.ok(hold(), '滑出按钮不能记下一步')
  assert.equal(c.self.data.trail.length, 0)
  finger('start', 500)
  finger('move', 503)
  await env.clock.wait(1001)
  assert.equal(c.self.data.trail.length, 1)
  tap('onConfirm')
  tap('onConfirm')
  assert.equal(shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit').length, 1)
})
