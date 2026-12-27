'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const { createNetworkStatus } = require('../../../utils/network-status.js')
const wallet = require('../../../subpackagePass/enter/wallet.js')
const tick = () => new Promise(resolve => setImmediate(resolve))
const review = { kind: 'choice', resultText: '样例', question: { text: '题面' }, selection: { index: 0 } }
const row = { nodeId: '7', chapterId: '1', name: '样例', done: true, diceReview: review, diceAttempts: 2 }
function setup() {
  H.installGlobals()
  const app = getApp(), calls = [], flags = [], bound = [], stop = new Error('订阅完成')
  global.getApp = () => app
  let signal
  const net = createNetworkStatus({ onNetworkStatusChange(f) { signal = f } })
  app.networkStatus = net
  app.getAuthorization = () => false
  app.sendRequest = r => { if (['/api/play/nodes', '/api/play/history'].includes(r.url)) calls.push(r) }
  const config = H.loadPageConfig()
  const p = { ...config, _routeState: { status: 'ACTIVE', sessionId: '5', version: 3 }, _reviewScope: {},
    data: { ...config.data, topicId: 2, activityId: 0, routeSessionId: '5', dice: { on: true } },
    _skyBoot() {}, _enterNote() {}, _packSkyInit() {}, _routeCopyBack() {}, _netBack() {},
    setData(x) { Object.assign(this.data, x) }, _diceSet(x) { Object.assign(this.data.dice, x) },
    _diceBoot() {}, _probeCasebook() {}, _quizBoot(raw, body, opts) { flags.push(opts.trusted); if (opts.trusted) this._reviewScope = { theme: {} } },
    _bindDiceHistoryReview(raw, history, opts) { bound.push(opts.trusted) } }
  function enter() {
    app.networkStatus = { subscribe(fn) { net.subscribe(fn); throw stop } }
    assert.throws(() => p.onLoad({}), stop)
    app.networkStatus = net
  }
  function prefetch() {
    p._enterFrom = true
    wallet.create({ _walletOwner: '1', data: { ticketList: [{ wSoft: true, wGo: '查看记录', ownerId: 2 }], currentSwiperTicket: 0 } }).peek()
  }
  function reconnect() { signal({ isConnected: false }); signal({ isConnected: true }) }
  async function send(configVersion, patch = {}) {
    assert.equal(calls.length, 1)
    const r = calls.shift()
    const data = r.url.endsWith('/nodes')
      ? { topicId: 2, diceRun: { enabled: true }, mode: 1, routeState: { status: 'ACTIVE', sessionId: '5', version: 3 }, nodes: [{ ...row }] }
      : { topicId: '2', activityId: '0', routeSessionId: '5', readOnly: true, narrativeAvailable: true,
        nodes: [{ ...row, history: true, storyText: '冻结正文', results: [] }], chapters: [] }
    if (configVersion !== undefined) (data.routeState || data).configVersion = configVersion
    r.success({ code: 200, data: { ...data, ...patch } })
    await tick()
  }
  return { p, app, enter, prefetch, reconnect, send, flags, bound, calls }
}

test('断网后在途节点、票夹及共享读取只留正文，必须重新在线读取', async () => {
  for (const mode of ['节点', '票夹进页前', '票夹进页后', '共享']) {
    const x = setup()
    if (mode.startsWith('票夹')) x.prefetch()
    if (mode === '票夹进页前') x.reconnect()
    x.enter()
    x.p.loadData(true)
    if (mode !== '票夹进页前') x.reconnect()
    if (mode === '共享') x.p.loadData(false)
    await x.send('4')
    assert.deepEqual(x.flags, [false], mode)
    assert.equal(x.p.data.nodes[0].name, '样例')
    assert.ok(!x.p._routeNodeCatalog[0].diceReview && !x.p.data.nodes[0].diceAttempts)
    x.p.loadData(false)
    await x.send('4')
    assert.deepEqual(x.flags, [false, true])
    x.reconnect()
    assert.ok(!x.p._routeNodeCatalog[0].diceReview && !x.p._routeNodeCatalog[0].diceAttempts)
    assert.equal(x.calls.length, 0)
  }
})

test('历史不能自证配置，节点须给精确字符串，历史不能改绑', async () => {
  const x = setup()
  x.enter()
  for (const value of [undefined, null, '', 4]) {
    x.p.loadData(true)
    await x.send(value)
    assert.equal(x.flags.at(-1), false)
    const read = x.p._loadCompletedHistory('4')
    await x.send('4')
    assert.ok(await read)
    assert.equal(x.bound.at(-1), false)
    assert.equal(x.p._historyNodes[0].story, '冻结正文')
    assert.equal(x.p._historyNodes[0].diceReview, undefined)
  }
  x.p.loadData(true)
  await x.send('4')
  assert.equal(x.flags.at(-1), true)
  for (const value of [undefined, null, '', 4, '6']) {
    const read = x.p._loadCompletedHistory('4')
    await x.send(value)
    await read
    assert.ok(!(x.p._historyNodes[0] || {}).diceReview)
    assert.equal(x.p._historyConfigPin.version, '4')
  }
  x.p.loadData(false)
  await x.send('6')
  assert.equal(x.flags.at(-1), false)
})

test('旧章重复读取与断网迟回保留冻结正文，已交接的旧凭据永久失效', async () => {
  const x = setup(), p = x.p
  x.enter()
  p.loadData(true)
  await x.send('4')
  const pin = p._historyConfigPin
  assert.equal(pin.version, '4')
  assert.equal(pin.key, '["1","0","2","5"]')
  const read = async off => {
    const job = p._loadCompletedHistory('4')
    if (off) x.reconnect()
    await x.send('4')
    assert.ok(await job)
    const n = p._historyNodes[0]
    assert.ok(Object.isFrozen(n))
    assert.equal(n.story, '冻结正文')
    return n
  }
  const a = await read()
  assert.equal(a.diceReview, review)
  const b = await read()
  assert.equal(a.diceReview, undefined)
  assert.equal(b.diceAttempts, 2)
  x.reconnect()
  assert.equal(b.diceReview, undefined)
  assert.equal((await read()).diceAttempts, undefined)
  p.loadData(false)
  await x.send('4')
  assert.equal((await read(true)).diceReview, undefined)
  assert.deepEqual(x.bound, [true, true, false, false])
})

test('节点落屏到排队历史之间掉线，迟回不能重新授权，仍可读原文', async () => {
  for (const phase of ['落屏前', '排队时', '在线']) {
    const x = setup(), p = x.p
    x.enter()
    let render
    const stop = new Error('历史已排队')
    p.setData = (patch, cb) => { Object.assign(p.data, patch); if (patch.nodes) render = cb }
    p._fbRunStart = p._initWalkingSync = p.rebuild = p._resumeCarolLead = () => {}
    p._ensureSessionClock = () => { throw stop }
    p.loadData(true)
    await x.send('4')
    assert.equal(p._historyConfigPin.version, '4')
    if (phase === '落屏前') x.reconnect()
    assert.throws(() => render(), stop)
    if (phase === '排队时') x.reconnect()
    await new Promise(resolve => setTimeout(resolve, 650))
    assert.equal(x.calls[0].url, '/api/play/history')
    await x.send('4')
    assert.deepEqual(x.bound, [phase === '在线'])
    const n = p._historyNodes[0]
    assert.equal(n.story, '冻结正文')
    assert.equal(!!n.diceReview, phase === '在线')
    if (phase === '在线') {
      p._chapterReadCursor = { id: '1', sessionId: '5' }
      p.data.chapter = { id: '2' }
      assert.equal(n.diceReview, undefined)
      p.data.chapter = { id: '1' }
      x.app.getUserID = () => 2
      assert.equal(n.diceReview, undefined)
    }
  }
})

test('活动、页面场次、配置或终态不匹配时不接凭据，历史标识必须是字符串', async () => {
  const x = setup(), p = x.p
  x.enter()
  for (const patch of [{ activityId: '1' }, { routeState: { version: 3, configVersion: '4' } },
    { routeState: { sessionId: '5', version: 3, configVersion: '4', status: 'STATUS_ENDED' } }]) {
    p.loadData(true)
    await x.send('4', patch)
    assert.equal(x.flags.at(-1), false)
  }
  p.data.routeSessionId = '6'
  p.loadData(true)
  await x.send('4')
  assert.equal(x.flags.at(-1), false)
  p.loadData(true)
  await x.send('4')
  assert.equal(x.flags.at(-1), true)
  for (const patch of [{ activityId: 0 }, { routeSessionId: 5 }, { topicId: 2 }]) {
    const read = p._loadCompletedHistory('4')
    await x.send('4', patch)
    await read
    assert.equal(x.bound.at(-1), false)
    assert.equal(p._historyNodes[0].diceReview, undefined)
  }
  p._applyRouteState({ status: 'ACTIVE', sessionId: '5', version: 3, configVersion: '6' })
  assert.equal(p._routeNodeCatalog[0].diceReview, undefined)
  assert.equal(p._historyConfigPin.loadEpoch, undefined)
})

test('同版本撤销后旧节点回包只留正文，新鲜同局完成回包仍可回看', async () => {
  for (const patch of [{ status: 'ENDED' }, { status: 'UNAVAILABLE' }, { configVersion: '6' }]) {
    const x = setup(), p = x.p
    x.enter()
    p.loadData(true)
    await x.send('4')
    const route = { sessionId: '5', version: 3, status: 'ACTIVE', configVersion: '4' }
    p.loadData(false)
    p._applyRouteState({ ...route, ...patch })
    p._applyRouteState(route)
    await x.send('4', { routeState: route })
    assert.equal(x.flags.at(-1), false)
    assert.equal(p.data.nodes[0].name, '样例')
    assert.equal(p._routeNodeCatalog[0].diceReview, undefined)
    assert.equal(p._historyConfigPin.loadEpoch, undefined)
    p.loadData(false)
    await x.send('4', { routeState: { ...route, status: 'COMPLETED' } })
    assert.equal(x.flags.at(-1), true)
    assert.equal(p._routeNodeCatalog[0].diceReview, review)
    assert.equal(x.calls.length, 0)
  }
})

test('仅真实运行状态允许节点和历史凭据，失效时保留冻结正文', async () => {
  const lead = require('../../../pages/play/utils/dice-lead.js')
  for (const status of [undefined, null, '', 'UNAVAILABLE', 'ENDED', '未知', ['ACTIVE'], 'ACTIVE', 'COMPLETED']) {
    const x = setup(), p = x.p
    x.enter()
    const accepted = status === 'ACTIVE' || status === 'COMPLETED'
    p.loadData(true)
    await x.send('4', { routeState: { sessionId: '5', version: 3, configVersion: '4', status } })
    assert.equal(x.flags[0], accepted)
    assert.equal(!!lead.current(p), accepted)
    const read = p._loadCompletedHistory('4')
    await x.send('4')
    assert.ok(await read)
    assert.equal(x.bound[0], accepted)
    const old = p._historyNodes[0]
    assert.equal(!!old.diceReview, accepted)
    p._applyRouteState({ sessionId: '5', version: 3, status: 'UNAVAILABLE' })
    assert.equal(p._routeNodeCatalog[0].diceReview, undefined)
    assert.equal(old.diceReview, undefined)
    assert.equal(old.story, '冻结正文')
  }
})

test('旧票夹换号后不预取，已替代的节点和状态回调不得交接', async t => {
  const { app } = setup(), requests = []
  app.sendRequest = r => requests.push(r)
  const ticket = { wSoft: true, wGo: '查看记录', ownerId: 2 }
  const w = wallet.create({ _walletOwner: '1', data: { ticketList: [ticket], currentSwiperTicket: 0 } })
  const record = () => app.globalData.recordSoon
  t.after(() => { if (record() && record().release) record().release() })
  app.getUserID = () => 2
  w.peek()
  assert.equal(requests.length, 0)
  app.getUserID = () => 1
  w.peek()
  const a = record()
  ticket.ownerId = 3
  w.peek()
  const b = record()
  const reply = { code: 200, data: { routeState: { sessionId: '5' } } }
  requests.shift().success(reply)
  assert.equal(await a.nodes, null)
  assert.equal(await a.state, null)
  assert.equal(requests.length, 1)
  requests.shift().success(reply)
  await tick()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, '/api/play/check/run/state')
  ticket.ownerId = 4
  w.peek()
  requests.shift().success(reply)
  assert.equal(await b.state, null)
  app.getUserID = () => 2
  requests.shift().success(reply)
  app.getUserID = () => 1
  assert.equal(await record().nodes, null)
  assert.equal(await record().state, null)
  assert.equal(requests.length, 0)
})
