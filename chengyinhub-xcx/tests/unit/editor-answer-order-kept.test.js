'use strict'
/* 排序、连线题:条目存的顺序和答案不一样时,编辑后保存要保持答案对应。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const cfg = require('../../pages/publish/utils/publish/advanced-game-config.js')

const row = (id) => ({ id, label: '条目' + id })
const SORT = { enabled: true, prompt: '哪件在前？', items: ['b', 'c', 'a'].map(row), answerOrder: ['a', 'b', 'c'] }
const MATCH = { enabled: true, prompt: '谁的？', left: ['l1', 'l2', 'l3'].map(row), right: ['r3', 'r1', 'r2'].map(row), pairs: [['l2', 'r2'], ['l1', 'r1'], ['l3', 'r3']] }
const raw = (sections) => JSON.stringify(Object.assign({ schemaVersion: 1 }, sections))
function edit(source, change) {
  const model = cfg.parse(source).value
  change(model)
  return JSON.parse(cfg.serializeChanges(model, source))
}
const answers = (match) => Object.fromEntries(match.pairs)
const RIGHT = { l1: 'r1', l2: 'r2', l3: 'r3' }

test('打开不改直接存,一个字不变', () => {
  for (const source of [raw({ sort: SORT }), raw({ match: MATCH }), raw({ sort: SORT, match: MATCH })]) {
    assert.equal(cfg.serializeChanges(cfg.parse(source).value, source), source)
  }
})

test('排序:只改题目,答案和条目都不变', () => {
  const out = edit(raw({ sort: SORT }), (m) => { m.sort.prompt = '先后？' }).sort
  assert.deepEqual(out, Object.assign({}, SORT, { prompt: '先后？' }))
})

test('排序:打开时从上到下就是答案,换了先后答案跟着变', () => {
  const model = cfg.parse(raw({ sort: SORT })).value
  assert.deepEqual(model.sort.items.map((x) => x.id), ['a', 'b', 'c'])
  const out = edit(raw({ sort: SORT }), (m) => { m.sort.items.unshift(m.sort.items.pop()) }).sort
  assert.deepEqual(out.answerOrder, ['c', 'a', 'b'])
})

test('连线:只改题目,每一对都还对得上', () => {
  const out = edit(raw({ match: MATCH }), (m) => { m.match.prompt = '是谁的？' }).match
  assert.deepEqual(answers(out), RIGHT)
  assert.deepEqual(out.right, MATCH.right)
})

test('连线:换了左边的先后,右边一起换,每一对不变;只换右边,答案跟着变', () => {
  const both = edit(raw({ match: MATCH }), (m) => { for (const k of ['left', 'right']) m.match[k].unshift(m.match[k].pop()) }).match
  assert.deepEqual(answers(both), RIGHT)
  const one = edit(raw({ match: MATCH }), (m) => { const r = m.match.right; [r[0], r[1]] = [r[1], r[0]] }).match
  assert.deepEqual(answers(one), { l1: 'r2', l2: 'r1', l3: 'r3' })
})

test('连线右边有多出来的:配上的排前面,多的不进答案', () => {
  const wide = Object.assign({}, MATCH, { right: ['x', 'r3', 'r1', 'r2'].map(row) })
  const model = cfg.parse(raw({ match: wide })).value
  assert.deepEqual(model.match.right.map((x) => x.id), ['r1', 'r2', 'r3', 'x'])
  model.match.prompt = '是谁的？'
  assert.deepEqual(answers(cfg.normalize(model).match), RIGHT)
  const extra = edit(raw({ match: Object.assign({}, MATCH, { extra: [row('x')] }) }), (m) => { m.match.prompt = '是谁的？' }).match
  assert.deepEqual(answers(extra), RIGHT)
  assert.deepEqual(extra.extra, [row('x')])
})

test('没存答案、答案对不上的,条目原样,不猜', () => {
  const ids = (m) => m.sort.items.map((x) => x.id)
  const items = ['item_3', 'item_1', 'item_2'].map(row)
  assert.deepEqual(ids(cfg.parse(raw({ sort: { enabled: true, prompt: 'p', items } })).value), ['item_3', 'item_1', 'item_2'])
  assert.deepEqual(ids(cfg.parse(raw({ sort: { enabled: true, prompt: 'p', items, answerOrder: ['item_1', 'gone', 'item_2'] } })).value), ['item_3', 'item_1', 'item_2'])
  assert.deepEqual(cfg.parse(raw({ match: { enabled: true, prompt: 'p', left: MATCH.left, right: MATCH.right } })).value.match.right, MATCH.right)
})
