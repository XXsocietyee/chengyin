'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open } = require('./browser')
const { buildPage } = require('../../../scripts/dice-shot/page')
const { contrast } = require('../../../pages/playrun/skins')

test('末世点选题：橙底上未选时确认清晰，点选后能读出选中项，确认才提交', async t => {
  const p = await open(t)
  await p.setContent(buildPage(__dirname).html)
  const q = await p.evaluate(async () => {
    await SHOT.open({ scene: 'dot', look: 'survival', pal: 'default', reduced: true, w: 320, h: 568 })
    await SHOT.to(800)
    const P = SHOT.live, child = P.kid()
    const attr = (i, name) => P.env.find(i, n => n.at.class?.split(' ').includes(name))[0].n.at
    const px = s => s.match(/[\d.]+/g).map(Number)
    const blend = ([r, g, b, a = 1], bg) => [r, g, b].map((c, i) => Math.round(a * c + (1 - a) * bg[i]))
    const hex = c => '#' + c.map(x => x.toString(16).padStart(2, '0')).join('')
    const s = getComputedStyle(document.querySelector('.qs__go'))
    const bg = blend(px(s.backgroundColor), px(getComputedStyle(document.querySelector('.qd')).backgroundColor))
    const before = { ink: hex(blend(px(s.color), bg)), bg: hex(bg), disabled: attr(P.s, 'qs__go')['aria-disabled'] }
    const submit = () => P.env.tap(P.s, 'qs__go')
    const count = () => P.acts.filter(e => e.type === 'kitaction' || e.type === 'check').length
    submit()
    const tapped = P.env.tap(child, 'qd__key')
    await SHOT.to(1400)
    const after = { disabled: attr(P.s, 'qs__go')['aria-disabled'], selected: attr(child, 'qd__key')['aria-pressed'], count: count() }
    submit()
    submit()
    await SHOT.to(2600)
    return { tapped, before, after, sent: count() }
  })
  assert.ok(q.tapped)
  assert.equal(q.before.disabled, true)
  assert.ok(contrast(q.before.ink, q.before.bg) >= 4.5, JSON.stringify(q))
  assert.deepEqual(q.after, { disabled: false, selected: true, count: 0 })
  assert.equal(q.sent, 1)
})
