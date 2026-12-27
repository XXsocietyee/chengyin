'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const lead = require('../../../pages/play/utils/dice-lead.js')
const pick = { enabled: true, mode: 'PICK', options: [{ label: '甲' }, { label: '乙' }] }
const branch = { enabled: true, options: [{ label: '前' }, { label: '后' }] }
const node = () => ({ nodeId: '9', chapterId: '1', name: '样例', validationMethod: 3, done: true,
  completionMode: 'SOLVED', diceAttempts: 3, advancedConfigJson: JSON.stringify({ qa: pick, branch }),
  diceReview: { kind: 'choice', resultText: '完成', question: { image: '/synthetic.png' }, selection: { index: 0 } } })
const stop = { kind: 'stopdone', nodeId: '9' }
function setup() {
  H.installGlobals()
  const app = getApp(), calls = [], opened = []
  global.getApp = () => app
  app.sendRequest = r => calls.push(r)
  const page = H.loadPageConfig()
  const p = { ...page, _routeState: { status: 'ACTIVE', sessionId: '5', version: 3 }, _reviewScope: {},
    data: { ...page.data, dice: { on: true }, topicId: 2, activityId: 0, routeSessionId: '5',
      chapter: { id: '1' }, chapterParas: [stop], chapterCards: [], nodes: [] },
    setData(patch) { Object.assign(this.data, patch) }, _diceSet(patch) { Object.assign(this.data.dice, patch) },
    _canDiceReview: id => id === '9', _openDiceReview(...args) { opened.push(args) }, _diceBoot() {}, _probeCasebook() {} }
  const tap = () => {
    p.data.chapterFull = true
    p._leadLay()
    p.onDoneStopTap({ currentTarget: { dataset: { nodeid: '9' } } })
    return p.data.dice.cards[9]
  }
  return { p, app, calls, opened, tap }
}

test('原节点回包和前置分支之后的选项题共用本人凭据，重读不沿用旧身份', async () => {
  const { p, calls, opened, tap } = setup(), keys = new WeakMap()
  p._quizBoot = (raw, body, flags) => { if (flags.trusted) keys.set(raw[0].diceReview, body) }
  for (const count of [3, 5]) {
    const n = { ...node(), diceAttempts: count }
    const data = { topicId: 2, mode: 1, diceRun: { enabled: true }, runKey: '5', routeState: { ...p._routeState, configVersion: '4' }, nodes: [n] }
    p.loadData(true)
    assert.equal(calls.length, 1)
    calls.shift().success({ code: 200, data })
    await new Promise(resolve => setImmediate(resolve))
    assert.ok(keys.get(p._routeNodeCatalog[0].diceReview) === data)
    assert.ok(p._mergeRouteCatalogCurrent()[0].diceReview === n.diceReview)
    assert.deepEqual(Object.keys(p.data.nodes[0].diceReview), ['kind', 'resultText'])
    p.data.chapter = { id: '1' }
    p.data.chapterParas = [stop]
    assert.equal(tap().result, '完成 · 试了 ' + count + ' 次')
    assert.doesNotMatch(JSON.stringify(p.data.dice.cards), /question|selection|synthetic|diceReview/)
  }
  assert.deepEqual(opened, [['9'], ['9']])
  p.loadData(true)
  const merged = p._mergeRouteCatalogCurrent()[0]
  assert.ok(!merged.diceReview && !merged.diceAttempts)
  calls.shift().fail()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(tap().review, false)
  assert.equal(opened.length, 2)
})

test('前置未答、混选、键盘输入、图排序和临时完成都不能借后题回看', () => {
  const { p, opened, tap } = setup(), n = node()
  const project = (c, r = n.diceReview) => lead.projection({ ...n, diceReview: r }, c)
  assert.deepEqual(lead.projection({ ...n, done: false, diceReview: null }, { branch, qa: pick }), {})
  const image = { ...n.diceReview, kind: 'image' }
  assert.ok(project({ qa: { ...pick, options: [{ img: '/a' }, { img: '/b' }] } }, image).diceReview === image)
  assert.deepEqual(project({ qa: { ...pick, options: [{ img: '/a' }, { label: '乙' }] } }), {})
  assert.deepEqual(project({ qa: { enabled: true, mode: 'TYPE' } }, { ...n.diceReview, kind: 'spell', question: { text: '甲' } }), {})
  assert.deepEqual(project({ sort: { enabled: true, items: [{ img: '/a' }] } }, { ...n.diceReview, kind: 'order', question: { text: '乙' } }), {})
  const story = { ...n.diceReview, kind: 'story', question: { text: '甲' } }
  assert.ok(project({ branch }, story).diceReview === story)
  assert.equal(project({ branch }, story).diceAttempts, undefined)
  assert.deepEqual(project({ branch, qa: pick }, story), {})
  const next = { nodeId: '10', chapterId: '1', done: false }
  p._routeNodeCatalog = [n]
  p.data.nodes = [{ ...n, done: false }, next]
  p._quizLaid = { id: '9' }
  p.data.nextNode = next
  p._leadLay({ see: true, id: '10' })
  assert.equal(p.data.dice.seat, null)
  assert.equal(tap().review, false)
  assert.equal(tap().result, '')
  assert.equal(p.data.dice.cards[10], undefined)
  assert.deepEqual(opened, [])
  p._quizLaid = null
  p.data.nextNode = p.data.nodes[0]
  p.data.chapterParas = [{ kind: 'game', nodeId: '9' }]
  assert.equal(lead.cards(p)[9].done, false)
  assert.equal(lead.cards(p)[9].place, true)
})

function historyRead() {
  const ctx = setup(), { p, calls } = ctx
  p._playLoadEpoch = 1
  p._historyConfigPin = { key: '["1","0","2","5"]', version: '4', loadEpoch: 1 }
  const row = { ...node(), history: true, results: [] }
  const data = { routeSessionId: '5', topicId: '2', activityId: '0', configVersion: '4', readOnly: true,
    nodes: [row], chapters: [], narrativeAvailable: true }
  const response = { code: 200, data }, bound = []
  p._clearDiceHistoryReview = () => bound.push('clear')
  p._bindDiceHistoryReview = (raw, h, flags) => {
    bound.push([raw === data, p._currentCompletedHistory() === h, flags.trusted])
  }
  p._quizBoot = () => bound.push('boot')
  const start = () => p._loadCompletedHistory('4')
  const send = () => {
    const r = calls.shift()
    assert.equal(r.url, '/api/play/history')
    assert.deepEqual(r.data, { activityId: '0', topicId: '2', routeSessionId: '5' })
    r.success(response)
  }
  return { ...ctx, start, send, data, row, response, bound }
}

test('在线历史精确引用、只读往章及展开、当前结果优先、重新读取立即撤销', async () => {
  const { p, start, send, row, bound, opened, tap } = historyRead()
  const read = start()
  send()
  assert.equal(await read, true)
  assert.deepEqual(bound, ['clear', [true, true, true]])
  const h = p._historyNodes[0]
  assert.ok(h.diceReview === row.diceReview)
  assert.equal(h.diceAttempts, 3)
  assert.doesNotMatch(JSON.stringify(p._completedHistory), /diceReview|diceAttempts|synthetic|selection/)
  assert.ok(Object.isFrozen(h) && !Object.isFrozen(row.diceReview))
  p._chapterReadCursor = { id: '1', sessionId: '5' }
  assert.equal(tap().result, '完成 · 试了 3 次')
  p._chapterReadCursor = null
  p.data.chapter = { id: '2' }
  p.data.chapterParas = []
  p.data.chapterPrior = [{ id: '1', items: [stop], fold: true }]
  assert.equal(tap(), undefined)
  p.data.chapterPrior[0].fold = false
  assert.ok(tap().review)
  const live = node()
  live.diceReview.resultText = '本次'
  p._routeNodeCatalog = [p.normNode(live, 0, 1, true)]
  p.data.nodes = [p._nodeForSetData(p._routeNodeCatalog[0])]
  assert.equal(tap().result, '本次 · 试了 3 次')
  assert.deepEqual(opened, [['9'], ['9'], ['9']])
  p.data.nodes = []
  p.data.chapterFull = false
  const reload = start()
  assert.equal(h.diceReview, undefined)
  send()
  await reload
  p._routeState.version++
  assert.equal(p._historyNodes[0].diceReview, undefined)
  p._discardCompletedHistory()
  assert.equal(bound.at(-1), 'clear')
})

test('错局、撤权、旧副本、过期与迟回不能产生历史凭据', async () => {
  for (const change of [
    x => { x.p._reviewScope = {} }, x => { x.p._routeState.sessionId = '6' },
    x => { x.app._loginEpoch++ }, x => { x.app.getUserID = () => 2 },
    x => { x.p._routeState.version++ }, x => { x.p._routeState.status = 'ENDED' },
    x => { x.p.data.netOff = true }, x => { x.p._themeHidden = true }, x => { x.p._playLoadEpoch = 9 },
    x => { x.response.offlineCopy = true }, x => { Object.defineProperty(x.data, 'savedAt', { value: 1 }) },
    x => { x.data.configVersion = '7' }, x => { x.data.activityId = '3' }, x => { x.data.topicId = '4' },
    x => { x.p.data.dice.on = false }, x => { x.p.data.carol = true },
    x => { delete x.row.diceReview }, x => { x.row.completionMode = 'SKIPPED' },
    x => { x.row.visitedByTeam = true }, x => { x.row.diceReview.selection = {} },
  ]) {
    const x = historyRead()
    x.app._loginEpoch = 0
    const read = x.start()
    change(x)
    x.send()
    await read
    const n = (x.p._historyNodes || [])[0] || {}
    assert.ok(!n.diceReview && !n.diceAttempts, String(change))
  }
})
