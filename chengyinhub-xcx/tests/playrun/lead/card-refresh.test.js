'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const draw = require('../story-page/film-draw.js')
const side = require('../../../pages/playrun/components/story-side/model.js')
const file = require.resolve('../../../pages/play/dice-card.wxml')
draw.load(file).tree = draw.load(file).tpl.stopCard
const stop = nodeId => ({ kind: 'stopdone', nodeId })
function setup() {
  H.installGlobals()
  const page = H.loadPageConfig(), writes = [], opened = []
  const p = { ...page, _routeState: { status: 'ACTIVE', sessionId: '5', version: 3, configVersion: '4' }, _reviewScope: {},
    _playOwner: '1', _playLoadEpoch: 1, _historyConfigPin: { key: '["1","0","2","5"]', version: '4', loadEpoch: 1 },
    data: { ...page.data, topicId: 2, activityId: 0, routeSessionId: '5', chapterFull: true, dice: { on: true },
      chapter: { id: '2' }, chapterParas: [stop('7')], chapterPrior: [{ id: '1', items: [stop('8')] }] },
    _isPlayAccountCurrent: () => true, _openDiceReview(id) { opened.push(id); this.data.diceReview = {} },
    setData(patch) {
      writes.push(Object.keys(patch))
      for (const [key, value] of Object.entries(patch)) this.data.dice[key.slice(5)] = value
    } }
  const row = (nodeId, chapterId) => ({ nodeId, chapterId, name: '样例', done: true, locked: false, diceAttempts: 2,
    diceReview: { kind: 'choice', resultText: '结果', question: { text: '合成' }, selection: { index: 0 } } })
  const live = p.normNode(row('7', '2'), 0, 1, true)
  p._routeNodeCatalog = [live]
  p.data.nodes = [p._nodeForSetData(live)]
  const old = Object.freeze({ ...row('8', '1'), history: true, readOnly: true, story: '冻结正文' })
  p._historyNodes = [old]
  p._completedHistory = { nodes: [old], owner: '1', activityId: '0', topicId: '2', routeSessionId: '5', configVersion: '4' }
  const tap = id => p.onDoneStopTap({ currentTarget: { dataset: { nodeid: id } } })
  return { p, writes, opened, tap, live, old }
}
function check(p, review) {
  for (const id of ['7', '8']) {
    const m = p.data.dice.cards[id]
    assert.ok(m.done)
    assert.equal(m.review, review)
    assert.equal(m.result, review ? '结果 · 试了 2 次' : '')
    assert.equal(!!m.line, review)
    const rendered = JSON.stringify(draw.tree(file, { m }, () => null))
    assert.equal(rendered.includes('dc-arrow'), review)
    assert.equal(rendered.includes('data-nodeid'), review)
    assert.doesNotMatch(JSON.stringify(m), /question|selection|合成/)
  }
}
test('缺少复核或非严格通过，本章与冻结往章均无摘要、次数、箭头及点入', () => {
  for (const verdict of [undefined, false, 1, 'true', {}]) {
    const { p, opened, tap } = setup()
    if (verdict !== undefined) p._canDiceReview = () => verdict
    p._leadLay()
    check(p, false)
    tap('7'); tap('8')
    assert.deepEqual(opened, [])
  }
})
test('绑定前后和撤销只同步卡片，重复点入复核，折叠再展开不复活', () => {
  const { p, writes, opened, tap, old } = setup()
  delete p.data.nodes[0].diceReview
  let ok = false
  p._canDiceReview = id => ok && ['7', '8'].includes(id)
  p._leadLay()
  check(p, false)
  ok = true
  p._refreshDiceReviewCards()
  check(p, true)
  tap('8'); tap('8')
  assert.deepEqual(opened, ['8'])
  p.data.diceReview = null
  ok = false
  writes.length = 0
  tap('7')
  p._refreshDiceReviewCards()
  p._refreshDiceReviewCards()
  check(p, false)
  assert.deepEqual(opened, ['8'])
  assert.deepEqual(writes, [['dice.cards']])
  assert.equal(old.story, '冻结正文')
  ok = true
  p._refreshDiceReviewCards()
  p.data.chapterPrior[0].fold = 1
  ok = false
  p._refreshDiceReviewCards()
  assert.equal(p.data.dice.cards[8], undefined)
  p.data.chapterPrior[0].fold = 0
  p._leadLay()
  check(p, false)
})
test('过期、身份切换、配置和进度变化、耗尽、代过和非法字段均不能保留旧回看', () => {
  for (const change of [
    p => { p._routeState.status = 'ENDED' }, p => { p._playOwner = '2' },
    p => { p._routeState.sessionId = '6' }, p => { p._routeState.configVersion = '8' },
    p => { p._playLoadEpoch++ }, p => { p._routeState.version++ },
    p => { p.data.storyExpired = true }, p => { p.data.netOff = true },
  ]) {
    const { p } = setup()
    p._canDiceReview = () => p._routeState.version === 3
    p._leadLay()
    check(p, true)
    change(p)
    p._refreshDiceReviewCards()
    assert.doesNotMatch(JSON.stringify(p.data.dice.cards), /结果|试了|"review":true/)
  }
  for (const patch of [{ completionMode: 'EXHAUSTED' }, { visitedByTeam: true }, { diceReview: null }, { done: 1 }]) {
    const { p, live } = setup()
    p._canDiceReview = () => true
    p._leadLay()
    Object.assign(live, patch)
    p._refreshDiceReviewCards()
    assert.equal(p.data.dice.cards[7].result, '')
    assert.equal(p.data.dice.cards[7].review, false)
  }
})
test('仅解锁且已尝试的后题显示选项和次数，撤销同步清理，不动活题', () => {
  const { p } = setup()
  const branch = { enabled: true, options: [{ label: '前甲' }, { label: '前乙' }] }
  const qa = { enabled: true, mode: 'PICK', title: '后题', options: [{ label: '乙' }, { label: '甲' }] }
  const n = p.normNode({ nodeId: '7', chapterId: '2', locked: false, done: false, diceAttempts: 3,
    advancedConfigJson: JSON.stringify({ branch, qa }) }, 0, 1, true)
  p._canDiceReview = () => false
  p.data.chapter.blocks = [{ type: 'node', nodeId: '7', locationRequired: false }]
  p.data.chapterParas = [{ kind: 'game', nodeId: '7' }]
  p.data.nodes = [p._nodeForSetData(n)]
  p.data.nextNode = p.data.nodes[0]
  p.data.quiz = { show: true }
  const card = () => { p._leadLay(); return p.data.dice.cards[7] }
  p._routeNodeCatalog = []
  assert.equal(card().type, 'branch')
  assert.doesNotMatch(JSON.stringify(card()), /后题|试了/)
  p._routeNodeCatalog = [n]
  assert.equal(card().type, 'choice')
  assert.equal(card().result, '试了 3 次')
  assert.doesNotMatch(JSON.stringify(card()), /前甲|前乙/)
  p._routeNodeCatalog = [{ ...n, locked: true }]
  assert.doesNotMatch(JSON.stringify(card()), /后题|试了/)
  p._routeNodeCatalog = [n]
  assert.equal(card().type, 'choice')
  p._reviewScope = null
  p._refreshDiceReviewCards()
  assert.doesNotMatch(JSON.stringify(p.data.dice.cards), /后题|试了/)
  assert.deepEqual(p.data.quiz, { show: true })
})
test('小图打开整条路线，重复点击和换章回调不重开，下一章一行且进度不变', () => {
  const { p } = setup(), d = p.data
  const n = { nodeId: '9', chapterId: '2', name: '地点', lat: 1, lng: 2 }
  d.nodes.push(n)
  d.nextNode = n
  p._leadLay()
  d.dice.mini = d.dice.leads[2]
  let opens = 0
  p.openStoryMap = () => { d.storyMap = true; opens++ }
  wx.openLocation = () => assert.fail('小图应进总览')
  const tap = () => p.onDiceLead({ currentTarget: { dataset: { nodeid: '9', ch: '2', mini: '1' } } })
  tap(); tap()
  d.chapter.id = '3'; d.storyMap = false; tap()
  assert.equal(opens, 1)
  assert.equal(d.nodes[0].done, true)
  const path = require.resolve('../../../pages/playrun/components/story-side/index.wxml')
  p._way = () => ({ way: { kind: 'next', k: '第三章', title: '新章', hold: true } })
  for (const flag of ['', 'isMock', 'isPreview', 'carol']) {
    if (flag) d[flag] = true
    const data = p._dicePage().way(false)
    assert.equal(data.way.hold, true)
    const html = JSON.stringify(draw.tree(path, { data, m: side.view(data) }, () => null))
    assert.ok(html.includes('新章'))
    assert.equal(html.includes('第三章'), !!flag)
    if (flag) d[flag] = false
  }
})
