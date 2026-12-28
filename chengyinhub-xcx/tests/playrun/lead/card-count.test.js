'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const lead = require('../../../pages/play/utils/dice-lead.js')
const draw = require('../story-page/film-draw.js')
const file = require.resolve('../../../pages/play/dice-card.wxml'), tpl = draw.load(file)
tpl.tree = tpl.tpl.stopCard
const block = { type: 'node', nodeId: '7', locationRequired: false }
function page(config, fields = {}, trusted = true) {
  H.installGlobals()
  const p = { ...H.loadPageConfig(), _routeState: { status: 'ACTIVE', sessionId: '5' }, _isPlayAccountCurrent: () => true,
    _reviewScope: {}, _canDiceReview: id => id === '7', _openDiceReview() {}, _diceSet(x) { Object.assign(this.data.dice, x) },
    _playOwner: '1', _playLoadEpoch: 1, _historyConfigPin: { key: '["1","0","2","5"]', version: '4', loadEpoch: 1 },
    data: { topicId: 2, routeSessionId: '5', chapter: { id: '1', blocks: [block] }, dice: { on: true, seat: { see: true, id: '7' } } } }
  const n = p.normNode({ nodeId: '7', chapterId: '1', name: '样例', done: false, diceAttempts: 3,
    advancedConfigJson: JSON.stringify(config), ...fields }, 0, 1, trusted)
  p._routeNodeCatalog = [n]
  p.data.nodes = [p._nodeForSetData(n)]
  p.data.nextNode = p.data.nodes[0]
  p.data.chapterParas = [{ kind: n.done ? 'stopdone' : 'text', nodeId: '7' }]
  return p
}
function render(m) {
  const collect = rows => rows.flatMap(n => [n, ...collect(n[3] || [])])
  const nodes = collect(draw.tree(file, { m, look: 'paper' }, () => null))
  return name => nodes.find(n => (n[2].class || '').split(' ').includes(name))
}

test('长结果与次数同排，只省略结果，撤回后无残留', () => {
  const resultText = '合成字片'.repeat(10)
  const p = page({ hangman: { enabled: true, blankCount: 40, length: 40 } }, { done: true,
    diceReview: { kind: 'spell', resultText, question: { text: '题面' }, selection: { picks: [0] } } })
  p._leadLay()
  const m = p.data.dice.cards[7], find = render(m)
  assert.equal(find('dc-holes')[3].length, 40)
  assert.ok(find('dc-arrow') && m.review)
  assert.equal(find('dc-value')[2]['max-lines'], '1')
  assert.deepEqual(find('dc-pair')[3].map(n => n[3][0][2]), [resultText, ' · 试了 3 次'])
  assert.equal(m.result, resultText + ' · 试了 3 次')
  assert.ok(tpl.tree[0].kids[0].attrs['aria-label'].includes("{{m.result || m.doneLabel || ''}}"))
  const css = require('node:fs').readFileSync(file.replace('.wxml', '.wxss'), 'utf8')
  assert.match(css, /\.dc-pair\s*\{[^}]*display:flex;[^}]*flex-direction:row;/)
  assert.match(css, /\.dc-count\s*\{[^}]*flex:none;[^}]*white-space:pre;/)
  assert.match(css, /\.dc-value\s*\{[^}]*overflow:hidden;[^}]*text-overflow:ellipsis;/)
  lead.revoke(p)
  assert.doesNotMatch(JSON.stringify(p.data.dice.cards), /合成字片|试了|题面|picks/)
})

test('前置剧情后仅已尝试的后题显示选项与次数，纯剧情只显示本人选择', () => {
  const branch = { enabled: true }, qa = { enabled: true, mode: 'PICK', title: '后题', options: [{ label: '后甲' }, { label: '后乙' }] }
  const card = (...args) => lead.cards(page(...args))[7]
  for (const options of [qa.options, [{ img: '/a' }, { img: '/b' }]]) {
    const m = card({ branch, qa: { ...qa, options } })
    assert.equal(m.result, '试了 3 次')
    assert.equal(m.type, options === qa.options ? 'choice' : 'image')
    assert.equal(m.name, '后题')
    assert.deepEqual(m.bits, options === qa.options ? ['后乙', '后甲'] : ['/a', '/b'])
    assert.equal(m.review, false)
    const unopened = card({ branch, qa: { ...qa, options } }, { diceAttempts: undefined })
    assert.equal(unopened.type, 'branch')
    assert.doesNotMatch(JSON.stringify(unopened), /后题|后甲|后乙|\/a|\/b|试了/)
    assert.ok(!render(m)('dc-count'))
  }
  for (const patch of [{ enabled: false }, { mode: 'TYPE' }, { judge: false }, { options: [] },
    { options: [{ img: '/a' }, { label: '后乙' }] }]) assert.equal(card({ branch, qa: { ...qa, ...patch } }).result, '')
  assert.equal(card({ branch }).result, '')
  const story = card({ branch }, { done: true, diceReview: { kind: 'story', resultText: '本人选择',
    question: { text: '样例' }, selection: { index: 0 } } })
  assert.equal(story.result, '本人选择')
  assert.equal(story.line, null)
  assert.ok(story.review)
  assert.equal(card({ branch, qa }, {}, false).result, '')
  for (const diceAttempts of [undefined, 0, -1, 1.5, '3']) assert.equal(card({ branch, qa }, { diceAttempts }).result, '')
})

test('缺少地点要求或地点未知时仍走到站入口', () => {
  const p = page({ qa: { enabled: true, mode: 'PICK' } })
  for (const blocks of [[], [{ type: 'node', nodeId: '7' }], [{ ...block, locationRequired: null }], [{ ...block, locationRequired: true }]]) {
    p.data.chapter.blocks = blocks
    const m = lead.cards(p)[7]
    assert.equal(p._isStoryGame(p.data.nextNode), false)
    assert.ok(m.place && !m.pin && !m.type)
    assert.equal(render(m)('dc-action')[3][0][2], '已到达')
  }
})
