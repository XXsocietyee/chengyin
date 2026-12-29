'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('../pet/lib/host')
const { root } = require('./browser')
const { load } = require('../story-page/film-draw')

// 题面在画布上，选项另有带名字的无障碍节点。画布不能成为第二个朗读目标。
for (const kind of ['q-order', 'q-match', 'q-image', 'q-choice', 'q-story']) {
  test(kind + ' 画布不重复读，操作保留名称', () => {
    const nodes = []
    function walk(tree) {
      for (const n of tree) {
        if (n.tag === 'canvas' || n.attrs?.['aria-role'] === 'button') nodes.push(n)
        if (n.kids) walk(n.kids)
      }
    }
    walk(load(root + '/pages/playrun/components/' + kind + '/index').tree)
    const buttons = nodes.filter(n => n.tag !== 'canvas')
    assert.ok(buttons.length && nodes.length > buttons.length)
    for (const n of nodes) {
      if (n.tag === 'canvas') assert.equal(n.attrs['aria-hidden'], 'true')
      else assert.ok(n.attrs['aria-label'])
    }
  })
}

test('剧情选择退回文字后，读到选项名、已选和等待状态，连点仍只交一次', async t => {
  t.mock.method(require('../pet/lib/canvas').FakeCanvas.prototype, 'getContext', () => null)
  const env = createEnv({ root })
  const c = env.make('pages/playrun/components/q-story/index', { show: true, dice: true, look: 'paper', pal: 'default',
    area: { w: 320, h: 568, top: 90, bottom: 510 }, reduced: true,
    data: { modern: true, stepId: '1', q: '选一个', options: [{ label: '左边' }, { label: '右边' }] } })
  t.after(() => c.destroy())
  await env.clock.wait(1000)
  const options = () => c.find(n => n.at.bindtap === 'onPick')
  assert.equal(options().length, 2)
  assert.equal(options()[1].at['aria-label'], '右边')
  c.tap(options()[1])
  c.tap(options()[0])
  assert.equal(options()[1].at['aria-pressed'], true)
  assert.equal(options()[0].at['aria-pressed'], false)
  assert.ok(options().every(n => n.at['aria-disabled']))
  assert.equal(c.events.filter(e => e.n === 'answer').length, 1)
})
