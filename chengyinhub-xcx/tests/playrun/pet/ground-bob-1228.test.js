'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('./lib/host.js')
const { EYE } = require('../../../pages/playrun/components/run-ground/lens.js')
const root = require('node:path').resolve(__dirname, '../../..')

for (const look of ['stardust', 'paper', 'cyber', 'survival']) {
  test('L5-310/314 ' + look + ' 地面镜头与减弱动态', async t => {
    const env = createEnv({ root, size: { w: 390, h: 844 } })
    const inst = env.make('pages/playrun/components/run-pet-mode/index',
      { show: true, pet: 'peng', look, data: { inStory: true, leg: null } })
    t.after(() => { inst.destroy(); assert.deepEqual(env.errors, []) })
    await env.clock.wait(1600)
    const pet = inst.self.selectComponent('#pet')
    // 只记绕地平线的变换，忽略精灵自身的缩放。
    const seen = [], times = [], ctx = pet._ctx
    let horizon = false
    pet._ctx = new Proxy(ctx, {
      get(target, key) {
        if (key === 'translate') return (x, y) => {
          horizon = x === 0 && y === pet._s.view.hor
          target.translate(x, y)
        }
        if (key === 'scale') return (x, y) => {
          if (horizon && x === 1) { seen.push((y - 1) * EYE); times.push(env.clock.now) }
          horizon = false
          target.scale(x, y)
        }
        return target[key]
      }
    })
    const walk = () => inst.tap(inst.find(n => n.at.bindtouchstart === 'onDown')[0], { x: 335, y: 353 })
    walk()
    await env.clock.wait(1600)
    assert.ok(seen.length > 6)
    if (look === 'stardust') {
      seen.forEach((value, i) => assert.ok(Math.abs(value - .25 * Math.sin(times[i] / 1900)) < .0001))
      assert.ok(Math.max(...seen) <= .25001)
    } else {
      assert.ok(Math.min(...seen) >= 0 && Math.max(...seen) <= .16001)
      assert.ok(Math.max(...seen) > .15)
    }
    inst.props({ reduced: true })
    seen.length = 0
    walk()
    await env.clock.wait(600)
    assert.equal(seen.length, 0)
  })
}
