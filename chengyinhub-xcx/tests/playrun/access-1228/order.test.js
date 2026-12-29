'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open } = require('./browser')
const { buildPage } = require('../../../scripts/dice-shot/page')

test('q-order 读屏可以拿起、放下再确认，手拖后的 tap 不选中，旧玩法保留原提交键', async t => {
  const page = await open(t)
  const { html } = buildPage(__dirname)
  for (const scene of ['sort', 'drag', 'classic']) {
    await page.setContent(html)
    const result = await page.evaluate(async scene => {
      await SHOT.open({ scene, look: 'paper', pal: 'default', reduced: true, w: 320, h: 568 })
      await SHOT.to(2000)
      const P = SHOT.live, child = P.kid()
      const keys = () => P.env.find(child, n => n.at.bindtap === 'onKey').map(h => h.n.at['aria-label'])
      const tap = slot => P.env.tap(child, n => n.at.bindtap === 'onKey' && +n.at['data-slot'] === slot)
      const count = () => P.acts.filter(e => ['kitaction', 'check'].includes(e.type)).length
      const tool = !!document.querySelector('.q-order__tool')
      const before = keys()
      tap(0)
      await SHOT.to(2300)
      const selected = keys()
      tap(1)
      await SHOT.to(2900)
      const moved = keys(), prior = count()
      if (scene === 'sort') {
        P.env.tap(P.s, 'qs__go')
        P.env.tap(P.s, 'qs__go')
        await SHOT.to(5500)
      }
      return { tool, before, selected, moved, prior, sent: count() }
    }, scene)
    assert.equal(result.prior, 0)
    assert.ok(result.before.length >= 2)
    if (scene === 'drag') assert.deepEqual(result.selected, result.before)
    else {
      assert.match(result.selected[0], /已拿起/)
      assert.ok(result.moved[1].endsWith(result.before[0].split('：')[1]))
    }
    assert.equal(result.tool, scene === 'classic')
    assert.equal(result.sent, scene === 'sort' ? 1 : 0)
  }
})
