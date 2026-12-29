'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { ready } = require('./phone')

for (const [kind, look] of [['choice', 'paper'], ['choice', 'cyber'], ['choice-dot', 'stardust'], ['choice-dot', 'survival'], ['image', 'paper']]) {
  test(kind + ' ' + look + ' 抬起才报位移不选中，下一次轻点仍能确认一次', async t => {
    const p = await ready(kind, look, 16, { modern: true })
    t.after(() => p.free())
    const c = p.kid(), q = p.keys()[0], x = q.w ? q.x : 195
    const hand = p.env.find(c, n => n.on?.touchstart && n.on?.touchend)[0].n
    const touch = (event, dx, timeStamp) => {
      const pt = { identifier: 1, clientX: x + dx, clientY: q.y }
      c[hand.on[event].fn]({ timeStamp, changedTouches: [pt], touches: event === 'touchend' ? [] : [pt] })
    }
    const button = () => p.env.find(p.s, n => n.on?.tap?.fn === 'onGo')[0].n
    touch('touchstart', 0, 10)
    touch('touchmove', 1, 20)
    touch('touchend', 90, 40)
    await p.go(600)
    assert.equal(button().at['aria-disabled'], true)
    assert.equal((c.save()?.on || []).length, 0)
    touch('touchstart', 0, 700)
    touch('touchend', 1, 740)
    await p.go(600)
    assert.equal(button().at['aria-disabled'], false)
    const go = button()
    p.env.tap(p.s, n => n === go)
    p.env.tap(p.s, n => n.on?.tap?.fn === 'onGo')
    await p.go(1500)
    assert.equal(p.acts.filter(([, a]) => a.type === 'check' || a.type === 'kitaction').length, 1)
  })
}

test('边缘滑走后补来的 tap 不能选中，读屏单点仍可用', async t => {
  const p = await ready('choice-dot', 'stardust', 16, { modern: true })
  t.after(() => p.free())
  const c = p.kid(), q = p.keys()[0]
  const hand = p.env.find(c, n => n.on?.touchstart && n.on?.touchend)[0].n
  for (const [event, x] of [['touchstart', 8], ['touchend', q.x]]) {
    const pt = { identifier: 1, clientX: x, clientY: q.y }
    c[hand.on[event].fn]({ timeStamp: x, changedTouches: [pt], touches: event === 'touchend' ? [] : [pt] })
  }
  const tap = timeStamp => c[q.n.on.tap.fn]({ timeStamp, currentTarget: { dataset: q.data } })
  tap(120)
  await p.go(500)
  assert.equal(p.s.data.go, '')
  tap(640)
  await p.go(500)
  assert.equal(p.s.data.go, '确认')
})

for (const kind of ['spell', 'sorting']) test(kind + ' 只在松手报告滑走不填字、不换边，下次轻点有效', async t => {
  const p = await ready(kind, 'paper', 16, { modern: true })
  t.after(() => p.free())
  const c = p.kid(), tile = kind === 'spell'
  const node = p.env.find(c, n => n.on?.touchstart && n.on?.touchend && (tile ? n.on.tap?.fn === 'onTile' : true))[0].n
  const point = () => {
    if (tile) return [60, 600]
    const row = c._e.model.G.L.rows[1]
    return [92, (row.y0 + row.y1) / 2]
  }
  const touch = (event, dx) => {
    const [x, y] = point(), pt = { identifier: 1, clientX: x + dx, clientY: y }
    c[node.on[event].fn]({ currentTarget: { dataset: node.data }, changedTouches: [pt], touches: event === 'touchend' ? [] : [pt] })
  }
  const edits = () => Object.keys(tile ? c.save().picks : c.save().lines[0]).length
  touch('touchstart', 0)
  touch('touchend', 120)
  await p.go(800)
  assert.equal(edits(), 0)
  touch('touchstart', 0)
  touch('touchend', 0)
  await p.go(800)
  assert.equal(edits(), 1)
  assert.equal(p.asked(), undefined)
})
