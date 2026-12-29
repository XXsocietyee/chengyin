'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('../pet/lib/host')
const path = require('node:path')

function open(t) {
  const env = createEnv({ root: path.resolve(__dirname, '../../..') })
  const kit = { type: 'estimate', title: '估一估', min: 0, max: 100 }
  const shell = env.make('pages/playkit/components/playkit/index', { show: true, modern: true, reduced: true, dice: true, kit })
  t.after(() => shell.destroy())
  const c = [...shell.kids.values()].find(x => x.tag === 'cy-playkit-estimate')
  const node = name => c.find(n => n.at.bindtap === name)[0]
  const fire = (type, x) => c.fire(c.find(n => n.at['aria-role'] === 'slider')[0], 'touch' + type, { x })
  const read = () => [c.find(n => n.at['aria-role'] === 'slider')[0].at['aria-valuenow'], node('onSubmit').at['aria-disabled']]
  return { c, fire, read, node, wait: () => env.clock.wait(80), sent: () => shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit').length }
}

for (const delayed of [false, true]) test('估数滑条被系统取消，确认仍不可点，量尺' + (delayed ? '迟到' : '已到'), async t => {
  const a = open(t)
  assert.deepEqual(a.read(), ['', true])
  a.fire('start', 180)
  a.fire('move', 95)
  if (!delayed) { await a.wait(); assert.equal(a.read()[1], false) }
  a.fire('cancel', 78)
  await a.wait()
  a.c.tap(a.node('onSubmit'))
  assert.deepEqual(a.read(), ['', true])
  assert.equal(a.sent(), 0)
})

test('估数取消第二次拖动保留选好的数字，连点确认只提交一次', async t => {
  const a = open(t)
  a.fire('start', 210)
  a.fire('end', 140)
  await a.wait()
  const first = a.read()
  assert.equal(first[1], false)
  a.fire('start', 190)
  a.fire('move', 280)
  assert.notEqual(a.read()[0], first[0])
  a.fire('cancel', 310)
  assert.deepEqual(a.read(), first)
  a.c.tap(a.node('onSubmit'))
  a.c.tap(a.node('onSubmit'))
  assert.equal(a.sent(), 1)
})
