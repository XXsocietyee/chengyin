'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('./lib/host.js')
const root = require('node:path').resolve(__dirname, '../../..')
const mode = 'pages/playrun/components/run-pet-mode'

for (const [screen, height, inset] of [[844, 800, 34], [844, 844, 34], [667, 647, 0]]) {
  test('iPhone 输入框保留底部安全区，键盘弹出时不重复相加 ' + screen + '/' + height, async t => {
    const env = createEnv({ root, size: { w: 390, h: height } })
    const info = env.wx.getWindowInfo()
    env.wx.getWindowInfo = () => ({
      ...info, screenHeight: screen, safeArea: { ...info.safeArea, bottom: screen - inset }
    })
    const { props } = require(root + '/' + mode + '/demo.js').make({ base: '' }).远
    props.data.inStory = true
    const inst = env.make(mode + '/index', { ...props, pet: 'peng', look: 'stardust' })
    t.after(() => { inst.destroy(); assert.deepEqual(env.errors, []) })
    await env.clock.wait(1450)
    const input = () => inst.find(n => n.at['data-id'] === 'chat')[0]
    const bar = () => inst.find(n => /\brm__type\b/.test(n.at.class))[0].at.style
    const keys = height => inst.self[input().at.bindkeyboardheightchange]({ detail: { height } })
    inst.tap(input())
    assert.equal(bar(), 'transform:translateY(-' + (20 + inset) + 'px)')
    keys(310)
    assert.equal(bar(), 'transform:translateY(-318px)')
    keys(0)
    await env.clock.wait(100)
    keys(285)
    await env.clock.wait(260)
    assert.equal(bar(), 'transform:translateY(-293px)')
    keys(0)
    await env.clock.wait(260)
    assert.equal(inst.self.data.typing, false)
  })
}
