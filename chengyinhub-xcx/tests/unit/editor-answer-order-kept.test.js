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

const BROKEN = {
  少一个: { sort: { answerOrder: ['c', 'a'] }, match: { pairs: [['l3', 'r3'], ['l1', 'r1']] } },
  多一个: { sort: { answerOrder: ['a', 'b', 'c', 'd'] }, match: { pairs: MATCH.pairs.concat([['l4', 'r4']]) } },
  编号对不上: { sort: { answerOrder: ['a', 'b', 'zzz'] }, match: { pairs: [['l1', 'zzz'], ['l2', 'r2'], ['l3', 'r3']] } },
  空的: { sort: { answerOrder: [] }, match: { pairs: [] } },
}
for (const name of Object.keys(BROKEN)) {
  test('答案' + name + ':条目没动,只改题目,答案一个字不变', () => {
    const sort = Object.assign({}, SORT, BROKEN[name].sort), match = Object.assign({}, MATCH, BROKEN[name].match)
    const out = edit(raw({ sort, match }), (m) => { m.sort.prompt = '先后？'; m.match.prompt = '是谁的？' })
    assert.deepEqual(out.sort, Object.assign({}, sort, { prompt: '先后？' }))
    assert.deepEqual(out.match, Object.assign({}, match, { prompt: '是谁的？' }))
  })
}

test('没有答案的(采用来的模板):只改题目、只改一条的字,都不写出答案;动了条目才写', () => {
  const bare = (o, key) => { const c = Object.assign({}, o); delete c[key]; return c }
  const items = ['item_3', 'item_1', 'item_2'].map(row)
  const source = raw({ sort: Object.assign(bare(SORT, 'answerOrder'), { items }), match: bare(MATCH, 'pairs') })
  const out = edit(source, (m) => { m.sort.prompt = '先后？'; m.sort.items[0].label = '改字'; m.match.prompt = '是谁的？' })
  assert.equal('answerOrder' in out.sort, false)
  assert.equal('pairs' in out.match, false)
  const draft = cfg.parse(source).value // 有错的草稿不走 serializeChanges,整份直接存
  assert.equal('answerOrder' in draft.sort, false)
  assert.equal('pairs' in draft.match, false)
  assert.deepEqual(edit(source, (m) => { m.sort.items.reverse() }).sort.answerOrder, ['item_2', 'item_1', 'item_3'])
})
