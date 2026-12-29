'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('./lib/host.js')
const root = require('node:path').resolve(__dirname, '../../..')
const mode = 'pages/playrun/components/run-pet-mode'

for (const [w, h, height] of [[320, 568, 210], [390, 844, 275]]) {
  test('L5-318 键盘抬起时，问候气泡在距离条下面 ' + w, async t => {
    const env = createEnv({ root, size: { w, h } })
    const { props } = require(root + '/' + mode + '/demo.js').make({ base: '' }).远
    props.data.inStory = true
    const inst = env.make(mode + '/index', { ...props, pet: 'peng', look: 'stardust' })
    t.after(() => { inst.destroy(); assert.deepEqual(env.errors, []) })
    const page = inst.self
    const input = () => inst.find(n => n.at['data-id'] === 'chat')[0]
    await env.clock.wait(1450)
    inst.tap(input())
    page[input().at.bindkeyboardheightchange]({ detail: { height } })
    assert.ok(page.data.sink > 0 && page.data.way)
    for (let i = 0; i < 9; i++) {
      await env.clock.wait(40)
      const ground = page.selectComponent('#pet')
      const css = ground.data.say
      assert.ok(ground.data.line)
      const px = key => Number(css.match(new RegExp(key + ':([-.0-9]+)px'))[1])
      const top = h - px('bottom') - px('min-height') - page.data.sink
      assert.ok(top >= page.data.top + 44, JSON.stringify({ top, bar: page.data.top + 44, css }))
    }
    page[input().at.bindkeyboardheightchange]({ detail: { height: 0 } })
    await env.clock.wait(300)
    assert.equal(page.data.sink, 0)
  })
}
