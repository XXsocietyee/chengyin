'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const { ready } = require('../feel/phone')
const names = ['choice', 'choice-dot', 'table', 'image', 'order', 'sorting', 'spell', 'match', 'story']
for (const name of names) for (const reduced of [false, true]) {
  test(name + ' 未完成时不交、退场释放，减弱动态=' + reduced, async () => {
    const p = await ready(name, name === 'choice-dot' ? 'stardust' : 'paper', 16, { modern: true, reduced })
    try {
      const go = () => p.env.find(p.s, n => n.on?.tap?.fn === 'onGo')
      const submit = () => p.env.tap(p.s, n => n.on?.tap?.fn === 'onGo')
      assert.equal(p.s.data.kind, name)
      assert.equal(p.s.data.phase, 'play')
      assert.equal(go().length, ['story', 'table'].includes(name) ? 0 : 1)
      if (go().length) {
        assert.equal(go()[0].n.at['aria-disabled'], true)
        submit()
        submit()
      }
      await p.go(700)
      assert.equal(p.asked(), undefined)
      assert.equal(p.st.run.stat.hp, 5)
      assert.equal(p.s.data.phase, 'play')
      if (name === 'table') {
        p.env.tap(p.kid(), n => n.on?.tap?.fn === 'onPick')
        await p.go(400)
        assert.equal(go().length, 1)
        assert.equal(p.asked(), undefined)
        submit()
        submit()
        await p.go(1000)
        assert.equal(p.acts.filter(([,a]) => ['check','kitaction'].includes(a.type)).length, 1)
      }
      p.s.detach()
      await p.go(60)
      assert.deepEqual([p.live.size, p.gpu.size, p.wait()], [0, 0, 0])
    } finally { p.free() }
  })
}
