'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const lead = require('../../../pages/play/utils/dice-lead.js')
const seat = require('../../../pages/play/utils/dice-seat.js')
const flow = require('../../../pages/play/utils/flow-walk.js')
const tap = (nodeid, ch = 1) => ({ currentTarget: { dataset: { nodeid, ch } } })
function page(n) {
  return Object.assign({
    data: { dice: { on: true, seat: { id: n.nodeId, see: true } }, chapterFull: true, chapter: { id: 1 },
      nodes: [n], nextNode: n, chapterParas: [{ kind: 'text' }], fmStyleReady: true },
    _diceSet(x) { Object.assign(this.data.dice, x) },
  }, seat.methods, lead.methods)
}
test('当前章单点，隐藏地址，迟到的观察与定位回调不串章', t => {
  const p = page({ nodeId: 7, name: '甲', chapterId: 1, lat: 1, lng: 2, addressHidden: true, address: '隐藏' })
  const d = p.data, calls = [], eyes = []
  const wx = global.wx
  global.wx = { openLocation: v => calls.push(v) }
  p.createIntersectionObserver = () => ({ relativeToViewport() { return this }, observe(k, cb) { eyes.push(cb) }, disconnect() {} })
  p._next = lead.track(p, x => p._diceSet(x))
  t.after(() => { global.wx = wx; p._next.free() })
  p._leadLay()
  p._leadAct(tap(7))
  assert.deepEqual([calls.length, calls[0].latitude, calls[0].longitude, calls[0].address], [1, 1, 2, ''])
  const out = { boundingClientRect: { bottom: -1 }, relativeRect: { top: 0 } }
  eyes[0](out)
  assert.equal(d.dice.mini.id, 7)
  d.chapter = { id: 2 }
  p._leadLay()
  eyes[0](out)
  p._leadAct(tap(7))
  assert.equal(d.dice.mini, null)
  assert.equal(calls.length, 1)
  assert.equal(d.dice.leads[2], undefined)
})
test('只取当前可玩的题面，旧按键不能开下一题', () => {
  const n = { nodeId: 8, chapterId: 1, name: '样例', advancedConfig: {} }, p = page(n), d = p.data
  d.chapter.blocks = [{ type: 'node', nodeId: n.nodeId, locationRequired: false }]
  const rows = ['乙','甲','丙'].map(label => ({ label }))
  const examples = { qa: ['choice', { options: rows }], sort: ['sort', { items: rows }], classify: ['classify', { items: rows }],
    match: ['match', { left: rows, right: rows }], hangman: ['spell', { prompt: '散落字片' }], branch: ['branch', {}] }
  for (const [key, [type, fields]] of Object.entries(examples)) {
    n.advancedConfig = { [key]: Object.assign({ enabled: true, internal: '不可见' }, fields) }
    const m = lead.cards(p)[8]
    assert.equal(m.type, type)
    assert.equal(m.pin, null)
    assert.ok(!JSON.stringify(m).includes('不可见'))
  }
  n.advancedConfig = { qa: { enabled: true, options: [{ img: '/a' }, { img: '/b' }] } }
  assert.equal(lead.cards(p)[8].type, 'image')
  for (const vm of [4, 5]) {
    n.vm = vm
    assert.equal(lead.cards(p)[8].place, true)
    assert.deepEqual(lead.cards(p)[8].bits, [])
  }
  n.vm = 0
  n.locked = true
  assert.deepEqual(lead.cards(p), {})
  n.locked = false
  p.goStop = id => { assert.equal(id, 8); p.opened = (p.opened || 0) + 1 }
  p._seatGo(tap(8)); d.chapter.id = 2; p._seatGo(tap(8))
  assert.equal(p.opened, 1)
  for (const k of ['carol', 'isMock', 'isPreview']) assert.equal(lead.active({ ...d, [k]: true }), false)
})
const sample = () => ({ nodeId: 9, chapterId: 1, name: '样例', done: true, validationMethod: 3, completionMode: 'SOLVED', diceAttempts: 3,
  diceReview: { kind: 'choice', resultText: '结果甲', question: { text: '样例题面' }, selection: { label: '样例记录' } } })

test('只有完整在线本人凭据可以回看，临时完成和本地记录不算，剧情只显示所选', () => {
  const n = sample(), p = page(n), d = p.data, got = []
  const raw = sample()
  p._playOwner = '1'; d.topicId = 2; p._playLoadEpoch = 1
  p._historyConfigPin = { key: '["1","0","2","4"]', version: '4', loadEpoch: 1 }
  p._routeState = { status: 'ACTIVE', sessionId: '4' }; d.routeSessionId = '4'; p._routeNodeCatalog = [raw]
  p._isPlayAccountCurrent = () => true
  p._reviewScope = {}; p._canDiceReview = id => id === 9
  p._openDiceReview = id => got.push(id)
  const hit = () => { p._leadLay(); flow.methods().onDoneStopTap.call(p, tap('9')) }
  d.chapterParas = [{ kind: 'stopdone', nodeId: 9 }]
  const each = () => d.dice.cards[9]
  hit()
  assert.deepEqual(got, [9])
  assert.equal(each().result, '结果甲 · 试了 3 次')
  assert.doesNotMatch(JSON.stringify(each()), /样例题面|样例记录|question|selection/)
  p._mineFor = () => ({ echo: {}, said: { lines: [] } })
  p._runPanels = { run: { sessionId: '4', answers: [{ nodeId: '9', payload: { id: 1 } }] } }
  for (const patch of [{ diceReview: null }, { done: false }, { locked: true }, { skipped: true }, { revealed: true },
    { visitedByTeam: true }, { completionMode: 'EXHAUSTED' }, { completionMode: 'REVEALED' }, { completionMode: 'SKIPPED' },
    { nodeId: 10 }, { chapterId: 2 }, { history: true }]) {
    p._routeNodeCatalog = [{ ...raw, ...patch }]
    hit(); assert.equal(each().result, ''); assert.equal(each().review, false)
  }
  for (const patch of [{ kind: 'table' }, { kind: 'choice-dot' }, { kind: 3 }, { resultText: ' ' }, { selection: [] }, { question: {} }, { selection: null }]) {
    p._routeNodeCatalog = [{ ...raw, diceReview: { ...raw.diceReview, ...patch } }]
    hit(); assert.equal(each().result, '')
  }
  p._routeNodeCatalog = [raw]
  p._routeState.sessionId = '5'; hit(); p._routeState.sessionId = '4'
  p._isPlayAccountCurrent = () => false; hit(); p._isPlayAccountCurrent = () => true
  d.netOff = true; hit(); d.netOff = false
  n.done = false; p._quizLaid = { id: '9' }; hit()
  assert.equal(each().result, ''); assert.equal(each().fold, true)
  assert.deepEqual(got, [9])
  d.chapterParas = []; p._quizLaid = null
  assert.equal(lead.cards(p)[9].result, '')
  p._routeNodeCatalog = [{ ...raw, done: false, diceReview: undefined, completionMode: '' }]
  assert.equal(lead.cards(p)[9].result, '试了 3 次')
  p._routeNodeCatalog = [raw]
  n.done = true; d.chapterPrior = [{ id: 1, items: [{ kind: 'stopdone', nodeId: 9 }] }]; d.chapter = { id: 2 }
  for (const look of ['stardust', 'survival', 'paper', 'cyber']) {
    d.dice.look = look
    for (const kind of ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'story']) {
      raw.diceReview.kind = n.diceReview.kind = kind
      hit()
      assert.equal(each().result, kind === 'story' ? '结果甲' : '结果甲 · 试了 3 次')
    }
  }
  assert.deepEqual(got, Array(29).fill(9))
  d.chapter = { id: 1 }; d.chapterParas = d.chapterPrior[0].items; d.chapterPrior = []
  p._chapterReadCursor = { id: 1, sessionId: '4' }
  hit(); assert.equal(got.length, 30)
  p._historyNodeById = () => ({ ...raw, history: true, readOnly: true })
  d.nodes = []; hit()
  assert.ok(each().done); assert.equal(each().review, false); assert.equal(each().result, '')
  assert.equal(got.length, 30)
})

test('中途次数只取正整数，选字缺字池使用公开题名', () => {
  const n = { nodeId: 9, done: false, diceAttempts: 1 }
  assert.deepEqual(lead.projection(n), { diceAttempts: 1 })
  assert.deepEqual(lead.projection(sample(), { sort: { enabled: true } }), {})
  assert.deepEqual(lead.projection(n, { branch: { enabled: true } }), {})
  for (const diceAttempts of [0, -1, 1.2, '1', true, Number.MAX_SAFE_INTEGER + 1]) assert.deepEqual(lead.projection({ ...n, diceAttempts }), {})
  const m = lead.preview({ name: '乙甲', advancedConfig: { qa: { enabled: true, mode: 'TYPE', prompt: '不取' } } })
  assert.deepEqual(m.bits.slice().sort(), Array.from('乙甲').sort()); assert.equal(m.type, 'spell')
})

test('离线副本写入和旧版读回都剔除两项，在线原件不变', () => {
  const cache = require('../../../pages/play/utils/route-offline-cache.js')
  const scope = { memberId: '1', topicId: '2', routeSessionId: '5' }, key = cache.keyOf(scope)
  H.installGlobals()
  const d = { mode: 1, nodes: [sample()], other: { nested: sample() } }, before = JSON.stringify(d)
  assert.equal(cache.save(scope, d), true)
  const old = wx.getStorageSync(key)
  assert.doesNotMatch(old.data, /diceReview|diceAttempts/)
  assert.equal(JSON.stringify(d), before)
  wx.setStorageSync(key, { ...old, data: before })
  const read = cache.read(scope)
  assert.ok(read.savedAt && read.nodes[0].done)
  assert.doesNotMatch(JSON.stringify(read), /diceReview|diceAttempts/)
})

const H = require('../../helpers/route-playthrough-page.js')
test('节点回包只承认在线本人本局本版本，题壳用原行，页面不带快照内部', async () => {
  H.installGlobals()
  const app = getApp()
  global.getApp = () => app
  const config = H.loadPageConfig()
  async function read(change, expected, early) {
    const p = { ...config, data: { ...config.data, topicId: 2 }, setData(x) { Object.assign(this.data, x) } }
    const d = { topicId: 2, mode: 1, diceRun: { enabled: true }, runKey: '5',
      routeState: { status: 'ACTIVE', sessionId: '5', version: 3, configVersion: '4' }, nodes: [sample()] }
    const res = { code: 200, data: d }
    let opts, call
    app.sendRequest = r => { call = r }
    p._diceBoot = () => {}
    p._quizBoot = (raw, body, flags) => { opts = { raw, body, flags } }
    p._routeState = { status: 'ACTIVE', sessionId: '5', version: 3 }
    if (early) early(app, p, res)
    p.loadData(true)
    if (change) change(app, p, res)
    if (call) call.success(res)
    await new Promise(resolve => setImmediate(resolve))
    if (expected == null) { assert.equal(opts, undefined); return }
    assert.equal(opts.raw, d.nodes)
    assert.equal(opts.body, d)
    assert.deepEqual(opts.flags, { trusted: expected })
    const n = p.data.nodes[0]
    assert.equal(n.vm, 3)
    assert.equal(n.diceAttempts, expected ? 3 : undefined)
    assert.equal(!!n.diceReview, expected)
    if (expected) assert.deepEqual(Object.keys(n.diceReview), ['kind', 'resultText'])
    assert.equal(!!p._routeNodeCatalog[0].diceReview, expected)
  }
  await read(null, true)
  await read((a, p, r) => { r.offlineCopy = true }, false)
  await read((a, p, r) => Object.defineProperty(r.data, 'savedAt', { value: 1 }), false)
  await read((a, p, r) => { r.data.routeState.version = 2 }, false)
  await read((a, p, r) => { r.data.topicId = 3 }, false)
  await read((a, p, r) => { r.data.diceRun.enabled = false }, false)
  const xmas = require('../../../pages/play/utils/xmas-play.js'), isCarol = xmas.isCarol
  try { xmas.isCarol = () => true; await read(null, false) } finally { xmas.isCarol = isCarol }
  await read((a, p) => { p._routeState.sessionId = '6' }, false)
  await read((a, p, r) => { r.data.runKey = '6' }, false)
  await read((a, p, r) => { r.data.routeState.sessionId = r.data.runKey = '6' }, false)
  await read((a, p, r) => { delete r.data.routeState.version }, false)
  await read((a, p) => { p._playLoadEpoch++ }, null)
  await read(null, null, (a, p) => { p.data.isPreview = true })
  await read(null, null, (a, p) => { p.data.isMock = true })
  await read((a) => { a._loginEpoch = 1 }, null)
  await read(null, false, (a, p, r) => {
    p._enterFrom = true
    a.globalData.recordSoon = { topicId: '2', at: Date.now(), owner: 1, generation: '0', nodes: Promise.resolve(r) }
  })
  await read(a => { a.getUserID = () => 2 }, null)
})

test('冻结章、无块章与两条展开路径都保留完成卡，冻结手记不受当前正文替换', () => {
  const story = require('../../../pages/play/utils/story-continuous.js')
  const n = sample(), p = page(n), d = p.data
  Object.assign(p, story.methods)
  p._runSessionScope = () => null
  p._dicePics = () => {}
  p.setData = patch => Object.assign(d, patch)
  const b = { type: 'node', nodeId: '9' }
  const frozen = { chapters: [{ id: '1', blocks: [b] }], nodes: [{ nodeId: '9', chapterId: '1', name: '甲', done: true, history: true, story: '原文' }] }
  p._currentCompletedHistory = () => frozen
  p._historyReadAttempted = true
  d.chapterCards = [{ id: 1, blocks: [b] }, { id: 2 }, { id: 3, blocks: [{ ...b, nodeId: 11 }] }, { id: 4 }]
  n.story = '新版'
  d.nodes.push({ nodeId: 10, chapterId: 2, done: true }, { nodeId: 11, chapterId: 3, done: true })
  d.chapter = { id: 4 }
  for (const byMenu of [false, true]) {
    p._priorOpen = {}
    p._syncPrior(false)
    assert.ok(d.chapterPrior[0].fold)
    assert.equal(d.chapterPrior[1].items[0].nodeId, 10)
    if (byMenu) assert.ok(p._scrollToChapter(d.chapterCards[0]))
    else p.onPriorUnfold({ currentTarget: { dataset: { id: 1 } } })
    assert.ok(d.dice.cards[9].done)
    assert.equal(d.chapterPrior[0].items[1].text, '原文')
  }
})

test('回看接点：断网、退后台、重载先清，前台和两处采纳的路由才复核', () => {
  H.installGlobals()
  const app = getApp(), events = [], stop = new Error('只到接点')
  global.getApp = () => app
  const config = H.loadPageConfig(), halt = () => { throw stop }
  const p = { ...config, data: { ...config.data, topicId: 2, nodes: [] }, setData(x) { Object.assign(this.data, x) },
    _routeState: { sessionId: '5', version: 1 }, _skyBoot() {}, _enterNote() {}, _packSkyInit() {},
    _netBack(off) { events.push(off) }, _routeCopyBack() {}, _tiltStop: halt, _readBattery: halt,
    _clearDiceReview(...args) { assert.equal(args.length, 0); events.push('清') },
    _checkDiceReview(...args) { assert.equal(args.length, 0); events.push(this._routeState.version) } }
  let notify
  app.networkStatus = { subscribe(cb) { notify = cb; halt() } }
  assert.throws(() => p.onLoad({}), stop)
  notify(true); notify(false)
  assert.throws(() => p.onHide(), stop)
  assert.throws(() => p.onShow(), stop)
  p._themeHidden = true
  p.loadData()
  p._themeHidden = false
  const route = version => ({ sessionId: '5', version })
  p._applyRouteState(route(2)); p._applyRouteState(route(1))
  p.onComplete(9, { routeState: route(3) }); p.onComplete(9, { routeState: route(2) })
  assert.deepEqual(events, ['清', true, false, '清', 1, '清', 2, 3])
  delete p._clearDiceReview
  delete p._checkDiceReview
  notify(true)
  assert.throws(() => p.onShow(), stop)
  assert.throws(() => p.onHide(), stop)
})

test('回看接点：前台换轮共享只读正文，票夹同人重登、迟回和离线均不认旧凭据', async () => {
  H.installGlobals()
  const app = getApp()
  global.getApp = () => app
  app.networkStatus = require('../../../utils/network-status.js').createNetworkStatus({})
  app.getAuthorization = () => false
  const config = H.loadPageConfig(), wallet = require('../../../subpackagePass/enter/wallet.js')
  const turn = () => new Promise(resolve => setImmediate(resolve))
  const ticket = { wSoft: true, wGo: '查看记录', ownerId: 2 }
  async function check(mode, expected) {
    const pending = [], flags = []
    const p = { ...config, data: { ...config.data, topicId: 2 }, setData(x) { Object.assign(this.data, x) },
      _diceBoot() {}, _quizBoot(raw, d, opts) { flags.push(opts) } }
    const res = { code: 200, data: { topicId: 2, mode: 1, diceRun: { enabled: true }, runKey: '5',
      routeState: { status: 'ACTIVE', sessionId: '5', version: 3, configVersion: '4' }, nodes: [sample()] } }
    app.sendRequest = r => { if (r.url === '/api/play/nodes') pending.push(r) }
    app._loginEpoch = 4
    app.globalData.recordSoon = null
    let stale
    if (mode.startsWith('票夹')) {
      p._enterFrom = true
      const entry = wallet.create({ _walletOwner: '1', data: { ticketList: [ticket], currentSwiperTicket: 0 } })
      if (mode === '票夹错人') {
        entry.peek()
        const old = app.globalData.recordSoon, request = pending.shift()
        const send = app.sendRequest, extra = []
        app.sendRequest = r => { extra.push(r.url); send(r) }
        app.getUserID = () => 2
        app._loginEpoch++
        entry.peek()
        assert.equal(app.globalData.recordSoon, null)
        entry.peek()
        assert.deepEqual(extra, [])
        assert.equal(app.globalData.recordSoon, null)
        app._loginEpoch++
        stale = async () => {
          const before = extra.length
          request.success({ ...res, data: { ...res.data, nodes: [{ ...sample(), diceAttempts: 9 }] } })
          await turn()
          assert.equal(await old.nodes, null)
          assert.equal(await old.state, null)
          assert.equal(extra.length, before)
          assert.equal(app.globalData.recordSoon, null)
          assert.equal(p._routeNodeCatalog[0].diceReview, res.data.nodes[0].diceReview)
        }
      } else entry.peek()
      app.getUserID = () => 1
      if (mode === '票夹重登') app._loginEpoch++
      if (mode === '票夹缺代次') delete app.globalData.recordSoon.generation
    }
    if (mode === '断网发起') p.data.netOff = true
    p.loadData(true)
    if (mode === '共享' || mode === '后台') {
      p._suspendForeground()
      if (mode === '共享') { p._themeHidden = false; p.loadData(false) }
    }
    if (mode === '票夹晚回') app.globalData.recordSoon.at -= 61000
    if (mode === '请求中重登') app._loginEpoch++
    p.data.netOff = mode === '断网返回'
    assert.equal(pending.length, 1, mode)
    pending[0].success(res)
    await turn()
    if (stale) await stale()
    assert.equal(pending.length, 1, mode)
    assert.deepEqual(flags, expected == null ? [] : [{ trusted: expected }], mode)
    if (expected != null) {
      assert.equal(!!p.data.nodes[0].diceReview, expected, mode)
      assert.equal(p.data.nodes[0].diceAttempts, expected ? 3 : undefined, mode)
    }
  }
  await check('票夹', true)
  await check('票夹错人', true)
  for (const mode of ['共享', '断网发起', '断网返回', '票夹重登', '票夹缺代次', '票夹晚回']) await check(mode, false)
  for (const mode of ['请求中重登', '后台']) await check(mode, null)
})
