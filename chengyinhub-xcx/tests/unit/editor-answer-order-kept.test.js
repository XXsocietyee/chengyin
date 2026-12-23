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

/* 页面真的那几个方法:挪、加、删以后别处还空着就存草稿(整份直接存),再打开 */
const pageModule = require.resolve('../../pages/publish/temp/index.js')
function editor(sections) {
  let definition
  const old = { Page: global.Page, getApp: global.getApp, wx: global.wx }
  Object.assign(global, { Page: (d) => { definition = d }, getApp: () => ({ globalData: {} }), wx: { getStorageSync() {}, getWindowInfo: () => ({}) } })
  delete require.cache[pageModule]
  try { require(pageModule) } finally { Object.assign(global, old) }
  const p = Object.assign({}, definition, { data: { formData: {}, advanced: cfg.parse(raw(sections)).value }, _affectedRefreshers: () => ({}), _refreshR5Editor() {} })
  p.setData = (patch, done) => {
    Object.keys(patch).forEach((path) => { const keys = path.split('.'), last = keys.pop(); keys.reduce((o, k) => o[k], p.data)[last] = patch[path] })
    if (done) done.call(p)
  }
  return p
}
const tap = (dataset) => ({ currentTarget: { dataset }, detail: {} })
const reopen = (p) => cfg.parse(JSON.stringify(p.data.advanced)).value
const idsOf = (list) => list.map((x) => x.id)

test('加一条、删一条以后还没填完就存草稿,再打开先后和答案都是新的', () => {
  const p = editor({ sort: SORT, match: MATCH })
  p.removeSortItem(tap({ index: 0 }))
  p.addSortItem()
  p.removeMatchPair(tap({ index: 0 }))
  p.addMatchPair()
  const { sort, match } = p.data.advanced, again = reopen(p)
  assert.deepEqual(sort.answerOrder, idsOf(sort.items))
  assert.deepEqual(sort.answerOrder.slice(0, 2), ['b', 'c'])
  assert.deepEqual(match.pairs.slice(0, 2), [['l2', 'r2'], ['l3', 'r3']])
  assert.deepEqual(idsOf(again.sort.items), idsOf(sort.items))
  assert.deepEqual(idsOf(again.match.right), idsOf(match.right))
})

test('只改字的时候,答案不动', () => {
  const p = editor({ sort: SORT, match: MATCH })
  p._setFormState({ 'advanced.sort.items': p.data.advanced.sort.items.map((x) => Object.assign({}, x, { label: '改' })) })
  assert.deepEqual(p.data.advanced.sort.answerOrder, SORT.answerOrder)
  assert.deepEqual(p.data.advanced.match.pairs, MATCH.pairs)
})

test('往前挪一位以后还没填完就存草稿,再打开先后和答案都是新的', () => {
  const p = editor({ sort: SORT, match: MATCH })
  p.moveRowUp(tap({ path: 'sort.items', index: 2 }))
  p.moveRowUp(tap({ path: 'match.left', index: 1 }))
  p.data.advanced.sort.items[0].label = ''
  assert.deepEqual(p.data.advanced.sort.answerOrder, ['a', 'c', 'b'])
  assert.deepEqual(p.data.advanced.match.pairs, [['l2', 'r2'], ['l1', 'r1'], ['l3', 'r3']])
  const again = reopen(p)
  assert.deepEqual(idsOf(again.sort.items), ['a', 'c', 'b'])
  assert.deepEqual(idsOf(again.match.right), ['r2', 'r1', 'r3'])
})

/* 没填完就存下的草稿,打开填完再存。旧编辑页加、删条目时不改答案,新条目都在末尾 */
const inOrder = (letters) => letters.split('').map(row)
const left = (nums) => nums.split('').map((n) => row('l' + n)), right = (nums) => nums.split('').map((n) => row('r' + n))
const PAIRS = [['l1', 'r1'], ['l2', 'r2'], ['l3', 'r3']]
const OLD_DRAFTS = { 加一条: ['abcd', '1234'], 删一条: ['ac', '13'], 先删再加: ['acd', '134'] }
for (const name of Object.keys(OLD_DRAFTS)) {
  test('旧编辑页存的草稿' + name + ',打开填完再存,答案跟着条目补齐', () => {
    const [letters, nums] = OLD_DRAFTS[name]
    const blank = (list) => list.map((x, i) => (name !== '删一条' && i === list.length - 1 ? Object.assign({}, x, { label: '' }) : x))
    const source = raw({
      sort: Object.assign({}, SORT, { items: blank(inOrder(letters)), answerOrder: ['a', 'b', 'c'] }),
      match: Object.assign({}, MATCH, { left: blank(left(nums)), right: blank(right(nums)), pairs: PAIRS }),
    })
    const out = edit(source, (m) => {
      for (const list of [m.sort.items, m.match.left, m.match.right]) list[list.length - 1].label = '填上'
    })
    assert.deepEqual(out.sort.answerOrder, letters.split(''))
    assert.deepEqual(out.match.pairs, nums.split('').map((n) => ['l' + n, 'r' + n]))
  })
}

test('新编辑页存的草稿:加一条、删一条后没填完,打开填完再存,答案跟着条目齐', () => {
  const p = editor({ sort: SORT, match: MATCH })
  p.removeSortItem(tap({ index: 0 }))
  p.addSortItem()
  p.removeMatchPair(tap({ index: 0 }))
  p.addMatchPair()
  const out = edit(JSON.stringify(p.data.advanced), (m) => {
    for (const list of [m.sort.items, m.match.left, m.match.right]) list[list.length - 1].label = '填上'
  })
  assert.deepEqual(out.sort.answerOrder, idsOf(out.sort.items))
  assert.deepEqual(out.match.pairs, idsOf(out.match.left).map((id, i) => [id, idsOf(out.match.right)[i]]))
  assert.equal(out.sort.answerOrder.length, 3)
  assert.equal(out.match.pairs.length, 3)
})

test('缺的那条不在末尾,认不出是旧草稿,改题目时答案不动', () => {
  const sort = Object.assign({}, SORT, { items: inOrder('dabc'), answerOrder: ['a', 'b', 'c'] })
  assert.deepEqual(edit(raw({ sort }), (m) => { m.sort.prompt = '先后？' }).sort.answerOrder, ['a', 'b', 'c'])
})
