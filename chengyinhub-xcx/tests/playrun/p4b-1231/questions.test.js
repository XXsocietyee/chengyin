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
      if (name !== 'story') {
        if (name === 'table') p.env.tap(p.kid(), n => n.on?.tap?.fn === 'onPick')
        else await fill(p, name)
        await p.go(550)
        assert.equal(go().length, 1)
        assert.equal(p.asked(), undefined)
        submit()
        submit()
        await p.go(1000)
        assert.equal(p.acts.filter(([, a]) => ['check', 'kitaction'].includes(a.type)).length, 1)
        assert.equal(p.s.data.phase, 'judging')
        assert.equal(p.st.run.stat.hp, 5)
      } else {
        await fill(p, name)
        await p.go(550)
        assert.equal(p.acts.filter(([, a]) => a.type === 'kitaction').length, 1)
      }
      p.s.detach()
      await p.go(60)
      assert.deepEqual([p.live.size, p.gpu.size, p.wait()], [0, 0, 0])
    } finally { p.free() }
  })
}

async function fill(p, name) {
  const c = p.kid()
  if (name === 'spell') {
    for (const _ of c.play.model.vs) {
      const i = c.play.model.tiles.findIndex(t => !t.v)
      c.onTile({ currentTarget: { dataset: { k: i } } })
      await p.go(900)
    }
  } else if (name === 'order') {
    const [a,b] = c.data.keys
    p.down([195, a.y + a.h / 2])
    for (let i = 1; i <= 10; i++) {
      p.move([195, a.y + a.h / 2 + (b.y - a.y) * i / 10])
      await p.go(32)
    }
    p.up([195, b.y + b.h / 2])
  } else if (name === 'match') {
    c.setData({ reader: true })
    const n = c.data.keys.filter(x => x.left).length
    for (let i = 0; i < n; i++) {
      p.tap(n + i)
      p.tap(i)
      await p.go(900)
    }
  } else if (name === 'sorting') {
    const rows = c._e.model.G.L.rows
    for (let i = 0; i < rows.length; i++) {
      const xy = [i % 2 ? 280 : 110, (rows[i].y0 + rows[i].y1) / 2]
      p.down(xy)
      p.up(xy)
      await p.go(700)
    }
  } else await require('../q-quick/hands').SEND[name](p)
}
