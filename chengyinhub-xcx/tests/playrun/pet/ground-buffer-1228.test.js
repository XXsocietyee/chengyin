'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('./lib/host.js')
const root = require('node:path').resolve(__dirname, '../../..')
const mode = 'pages/playrun/components/run-pet-mode'

for (const [w, h, r] of [[320, 568, 2], [390, 844, 3]]) {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    test('宠物换动作的离屏图不超过实屏 ' + look + w, async t => {
      const env = createEnv({ root, size: { w, h } }), info = env.wx.getWindowInfo
      env.wx.getWindowInfo = env.wx.getSystemInfoSync = () => ({ ...info(), pixelRatio: r })
      const { props } = require(root + '/' + mode + '/demo.js').make({ base: 'x' }).玩_dice
      const inst = env.make(mode + '/index', { ...props, pet: 'peng', look })
      t.after(() => { inst.destroy(); assert.deepEqual(env.errors, []) })
      await env.clock.wait(1450)
      const tap = key => assert.ok(inst.tap(inst.find(n => n.at.bindtap === key)[0]))
      tap('tapPart')
      await env.clock.wait(400)
      tap('tapBtn')
      assert.notEqual(await env.clock.until(() => inst.self.gs?.st === 'show', 9000), -1)
      await env.clock.wait(520)
      const large = env.canvases.filter(c => c.off && c.width >= w)
      assert.ok(large.length)
      for (const c of large) assert.ok(c.width <= w * r && c.height <= h * r, c.width + '×' + c.height)
    })
  }
}
