'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { component } = require('../story-page/mount.js')
const draw = require('../story-page/film-draw.js')
const { cards } = require('../../../pages/play/utils/dice-lead.js')
const stop = require.resolve('../../../pages/playrun/components/story-stop/index.js').slice(0, -3)
const anchor = c => draw.tree(stop, c.data, () => null)[0]

function route(on) {
  const node = { nodeId: 1, chapterId: 1, name: '1', done: false }
  const next = { ...node, nodeId: 2, name: '2' }
  const data = { modern: true, topicId: 1, carol: false, dice: { on }, nodes: [node, next], nextNode: node,
    chapter: { id: 1 }, chapterParas: [{ kind: 'stopdone', nodeId: 1 }] }
  const page = { data, _quizLaid: { id: '1' } }
  const pending = cards(page)[1]
  node.done = true
  data.nextNode = next
  data.chapterParas.push({ kind: 'text' }, { kind: 'game', nodeId: 2 })
  const fresh = cards(page)
  assert.ok(fresh[1].fold && fresh[1].doneLabel)
  assert.equal(fresh[2].done, false)
  page._quizLaid = null
  return { pending, fresh: fresh[1], resumed: cards(page)[1] }
}

function mount(t, data, reduced = false) {
  const c = component(stop, { data, show: true, reduced })
  c.up()
  t.after(() => c.gone())
  return c
}

for (const on of [false, true]) test((on ? '掷骰' : '普通') + '：回执到达后原地收成续玩同一行，刷新不重播', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { pending, fresh, resumed } = route(on)
  const c = mount(t, pending)
  t.mock.timers.tick(600)
  assert.equal(pending.doneLabel, undefined)
  assert.doesNotMatch(anchor(c)[2].class, /stop-line/)
  c.setData({ data: fresh })
  const start = anchor(c)[2].style
  t.mock.timers.tick(30)
  const shrinking = anchor(c)[2].style
  assert.match(shrinking, /transition:height/)
  assert.ok(parseFloat(shrinking.split(':')[1]) < parseFloat(start.split(':')[1]))
  c.setData({ data: { ...fresh } })
  assert.equal(anchor(c)[2].style, shrinking)
  t.mock.timers.tick(550)
  const final = anchor(c), again = anchor(mount(t, resumed))
  assert.match(final[2].class, /stop-line/)
  assert.deepEqual(final, again)
  assert.equal(final[3][0][3][0][2], fresh.name)
  assert.equal(final[3][1][3][0][2], fresh.doneLabel)
  assert.deepEqual(c.sent, [])
})

test('减弱动态直接收行，换站后旧计时不能收新卡，成品与回看保留', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { fresh, resumed } = route(true)
  assert.deepEqual(anchor(mount(t, fresh, true)), anchor(mount(t, resumed, true)))
  const c = mount(t, fresh)
  t.mock.timers.tick(30)
  c.setData({ data: { ...fresh, id: 2, done: false, fold: false, doneLabel: '' } })
  const next = anchor(c)
  t.mock.timers.tick(600)
  assert.deepEqual(anchor(c), next)
  assert.doesNotMatch(next[2].class, /stop-line/)
  for (const key of ['img', 'review', 'type', 'told']) {
    c.setData({ data: { ...fresh, bits: [fresh.name], [key]: key === 'told' ? [{}] : true } })
    t.mock.timers.tick(600)
    assert.doesNotMatch(anchor(c)[2].class, /stop-line/, key)
  }
})

for (const prior of [false, true]) test('退出重进：无图材料与说明留在紧凑行 ' + (prior ? '往章' : '本章'), t => {
  const node = { nodeId: 1, chapterId: 1, name: '1', done: true }
  const item = { kind: 'stopdone', nodeId: 1 }
  const data = { dice: { on: true }, nodes: [node], chapter: { id: prior ? 2 : 1 },
    chapterParas: prior ? [] : [item], chapterPrior: prior ? [{ id: 1, items: [item] }] : [] }
  const summary = String(node.nodeId + 1)
  const content = row => row[3].map(n => n[3][0][2])
  for (const source of ['mine', 'echo', 'addr']) {
    item.mine = source === 'mine' ? summary : ''
    item.echo = source === 'echo' ? { answer: summary } : null
    node.address = source === 'addr' ? summary : ''
    const m = cards({ data })[1]
    assert.equal(m.fold, false)
    assert.equal(m.img, undefined)
    const row = anchor(mount(t, m))
    assert.match(row[2].class, /stop-line/)
    assert.ok(!row[2].style)
    assert.deepEqual(content(row), [node.name, summary, m.doneLabel].filter(Boolean))
  }
})
