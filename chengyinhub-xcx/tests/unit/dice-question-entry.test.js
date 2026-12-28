'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const entry = require('../../pages/play/utils/dice-question-entry.js')
const live = require('../../pages/playrun/story/quiz.js')
const play = require('../../pages/play/utils/play-quiz.js')
const dice = require('../../pages/play/utils/dice-run.js')
const resume = require('../../pages/play/utils/story-resume.js')

const tick = () => new Promise(resolve => setImmediate(resolve))

// 真实页面方法；只替换网络、存储、画布和计时器宿主。模拟回执按局、站、进入编号去重。
function setup(t) {
  const memory = new Map(), sent = [], ids = new Set()
  const old = global.wx
  global.wx = { getStorageSync: key => memory.get(key), setStorageSync: (key, value) => memory.set(key, value) }
  t.after(() => { global.wx = old })
  const scope = { memberId: '11', topicId: '22', activityId: '0', routeSessionId: '33' }
  const api = { sent, ids, scope, req }
  function req(url, method, data) {
    if (!url.endsWith('/enter')) return Promise.resolve({ code: 200 })
    sent.push({ url, method, data })
    ids.add([data.sessionId, data.nodeId, data.entryId].join('/'))
    const ack = { code: 200, data: { diceAttempts: ids.size } }
    return api.reply ? api.reply(ack) : Promise.resolve(ack)
  }
  const page = Object.assign({}, play.methods(req), dice.methods(req, {}), entry.bind(live.methods({}), req), {
    data: { dice: { on: true }, nodes: [{ nodeId: 44 }], playKit: { quiz: 'on' }, advancedPlay: {} },
    _routeNodeCatalog: [{ nodeId: 44 }], _runPanels: { run: { judges: {} } },
    _runSessionScope: () => scope, _advancedGameComponent: () => null,
    selectComponent: () => null, _quizVeil() {}, onPlayKitAction() {},
    setData(patch) {
      if (patch['nodes[0].diceAttempts']) this.data.nodes[0].diceAttempts = patch['nodes[0].diceAttempts']
    }
  })
  entry.source(page, { runKey: '33', routeState: { sessionId: 33 }, registered: true, playable: true, diceRun: { enabled: true } }, true)
  function open(extra = {}) {
    const kit = Object.assign({ type: 'qa', sessionId: 55, version: 1, attempts: 0 }, extra)
    const q = page._quizNow = { nodeId: '44', kit, type: kit.type, stop: 1 }
    page._quizUp(q)
    clearTimeout(page._quizK)
    return q
  }
  t.after(() => clearTimeout(page._quizK))
  return Object.assign(api, { page, open, flush: () => entry.flush(page, req) })
}

test('预取不计，真实打开未答即计一次，恢复与重复 up 不计，主动重开再计', async t => {
  const { page, open, sent } = setup(t)
  page._quizBoot([])
  assert.equal(sent.length, 0)
  const q = open()
  page._quizUp(q)
  await tick()
  assert.equal(sent.length, 1)
  assert.equal(sent[0].method, 'POST')
  assert.equal(sent[0].url, '/api/play/check/run/enter')
  assert.deepEqual(sent[0].data, { topicId: '22', activityId: '0', sessionId: '33', nodeId: '44',
    kit: 'qa', gameId: 55, gameVersion: 1, entryId: 'open' })
  assert.equal(page.data.nodes[0].diceAttempts, 1)
  assert.equal(page._routeNodeCatalog[0].diceAttempts, 1)
  open()
  assert.equal(sent.length, 1)
  page._quizDrop = () => { page._quizNow = null }
  page._quizShut()
  open()
  await tick()
  assert.equal(page.data.nodes[0].diceAttempts, 2)
})

test('答错回执本身不计，下一次显式作答计一次，重投与中间回复不计', async t => {
  const { open, page, sent } = setup(t)
  const q = open()
  const submit = () => page._quizHear('kitaction', { action: 'submit', detail: {} })
  submit()
  q.kit.attempts = 1
  q.kit.version++
  assert.equal(sent.length, 1)
  submit()
  submit()
  q.kit.keepGoing = true
  q.kit.version++
  submit()
  await tick()
  assert.equal(sent.length, 2)
  assert.equal(page.data.nodes[0].diceAttempts, 2)
  assert.equal(sent[1].data.entryId, 'a2-1')
  assert.ok(!('detail' in sent[1].data))
})

test('同屏重开需服务端确认，同版本更新及重复确认都不计', async t => {
  const { page, open, sent } = setup(t)
  const q = open()
  page._quizFeed = (_, k) => k
  page._quizLay = page._quizSend = () => {}
  q.kit.finished = true
  page._quizHear('kitaction', { action: 'retry', detail: {} })
  page._quizSync({ kit: q.kit })
  assert.equal(sent.length, 1)
  const kit = Object.assign({}, q.kit, { version: 2, finished: false })
  page._quizSync({ kit })
  page._quizSync({ kit })
  await tick()
  assert.deepEqual(sent.map(x => x.data.entryId), ['open', 'r2'])
  assert.equal(page.data.nodes[0].diceAttempts, 2)
})

test('逐项判题只认上一条已确认的错答序号，乱序重投与自动交整份不计', async t => {
  const { page, open, sent } = setup(t)
  const q = open({ type: 'match' })
  const judges = page._runPanels.run.judges
  const send = seq => page._diceSend('/api/play/check/run/check', 'POST', { stop: 1, seq })
  await send(0)
  judges[1] = { seq: 1, result: 'wrong' }
  await send(0)
  await send(1)
  await send(1)
  judges[1] = { seq: 2, result: 'step' }
  await send(2)
  judges[1] = { seq: 3, result: 'solved' }
  q.kit.attempts = 1
  page._quizHear('kitaction', { action: 'submit', detail: {} })
  assert.deepEqual(sent.map(x => x.data.entryId), ['open', 's1'])
})

test('丢回执只重用原编号，未回不重发，离线退出后可补送，不保存作答', async t => {
  const a = setup(t)
  a.page.data.netOff = true
  a.open()
  assert.equal(a.sent.length, 0)
  assert.equal(resume.read(a.scope).questionEntries.length, 1)
  a.page.data.netOff = false
  a.reply = () => Promise.reject(new Error('offline'))
  a.flush()
  a.flush()
  await tick()
  assert.equal(a.sent.length, 1)
  a.reply = null
  a.flush()
  await tick()
  assert.equal(a.sent.length, 2)
  assert.deepEqual(a.sent[0].data, a.sent[1].data)
  assert.equal(a.ids.size, 1)
  assert.deepEqual(resume.read(a.scope).questionEntries, [])
  assert.equal(a.page.data.nodes[0].diceAttempts, 1)
})

test('旧回执不能覆盖新次数或写入另一局', async t => {
  const a = setup(t), jobs = []
  a.reply = value => new Promise(resolve => jobs.push(() => resolve(value)))
  const q = a.open()
  q.kit.attempts = 1
  a.page._quizHear('kitaction', { action: 'submit', detail: {} })
  jobs[1]()
  await tick()
  jobs[0]()
  await tick()
  assert.equal(a.page.data.nodes[0].diceAttempts, 2)
  q.kit.attempts = 2
  a.page._quizHear('kitaction', { action: 'submit', detail: {} })
  a.scope.routeSessionId = '66'
  jobs[2]()
  await tick()
  assert.equal(a.page.data.nodes[0].diceAttempts, 2)
  assert.equal(resume.read(a.scope).questionEntries, undefined)
})

test('非掷骰、剧情、未认证、模拟、预览、已完成与回看均不发请求', t => {
  const { page, open, sent, scope } = setup(t)
  open({ type: 'branch' })
  open({ judge: false })
  open({ passed: true })
  open({ finished: true })
  page.data.isPreview = true
  open()
  page.data.isPreview = false
  page.data.isMock = true
  open()
  page.data.isMock = false
  page.data.dice.on = false
  open()
  page.data.dice.on = true
  scope.memberId = ''
  open()
  scope.memberId = '11'
  const review = { kind: 'story', resultText: '甲', question: { text: '合成', step: '1', options: [{ id: 'x', text: '甲' }] }, selection: { ids: ['x'] } }
  // 节点由 /nodes 的映射方提供。回看和已完成节点不得再写入。
  const nodes = [{ nodeId: 44, done: true, diceReview: structuredClone(review) }, { nodeId: 45, diceAttempts: 2 }]
  page.data.nodes = nodes
  open()
  page.data.isMock = true
  open()
  page.data.isMock = false
  assert.deepEqual(nodes[0].diceReview, review)
  assert.equal(nodes[1].diceReview, undefined)
  assert.equal(nodes[1].diceAttempts, 2)
  assert.equal(sent.length, 0)
})

test('命中已加载的题壳也只在真实 up 计次，重复绑定不多发', async t => {
  const { page, sent } = setup(t)
  const contract = require('../../pages/playrun/components/q-shell/contract.js')
  const node = page.data.advancedPlay.node = page.data.nodes[0]
  node.advancedConfigJson = JSON.stringify({ qa: { enabled: true } })
  const kit = { type: 'qa', mode: 'pick', options: [{ id: 'u' }, { id: 'v' }], sessionId: 55, version: 1 }
  Object.assign(page, live.methods({}), {
    _quizC: contract, _quizPics() {}, _quizVeil() {}, _quizNet() {},
    _quizOpen(key, kit, stop) { this._quizNow = { key, kit, type: kit.type, nodeId: '44', stop } }
  })
  page._quizBoot([node])
  assert.equal(sent.length, 0)
  assert.equal(page._quizTake({ kit }).quiz, 'on')
  assert.equal(sent.length, 0)
  page._quizHear('up', {})
  page._quizHear('up', {})
  await tick()
  assert.equal(sent.length, 1)
  assert.equal(node.diceAttempts, 1)
  assert.equal(node.diceReview, undefined)
})

test('只认本人在线的 /nodes 局号，拒绝过期、错局、离线副本和未接受的投影', async t => {
  const { page, open, sent, scope } = setup(t)
  const data = { runKey: '33', routeState: { sessionId: 33 }, registered: true, playable: true, diceRun: { enabled: true } }
  for (const patch of [{ runKey: '34' }, { routeState: {} }, { playable: false }, { registered: false }, { diceRun: {} }]) {
    entry.source(page, Object.assign({}, data, patch), true)
    open()
  }
  entry.source(page, data, false)
  open()
  entry.source(page, data, true)
  page._routeOfflineCopy = true
  open()
  page._routeOfflineCopy = false
  page.data.storyExpired = true
  open()
  page.data.storyExpired = false
  scope.memberId = '12'
  open()
  scope.memberId = '11'
  assert.equal(sent.length, 0)
  assert.equal(resume.read(scope).questionEntries, undefined)
  open()
  await tick()
  assert.equal(sent.length, 1)
})

test('恢复已打开的题不重计，明确重开一次才加一', async t => {
  const { page, open, scope, sent } = setup(t)
  const node = page.data.nodes[0]
  node.hasTemplate = true
  page.data.chapterFull = true
  page._leadHolds = () => false
  page.startGame = () => open()
  open()
  await tick()
  resume.patch(scope, { openNodeId: '44' })
  page._quizGo(node)
  assert.equal(sent.length, 1)
  resume.patch(scope, { openNodeId: '' })
  page._quizGo(node)
  await tick()
  assert.equal(sent.length, 2)
  assert.equal(node.diceAttempts, 2)
})

test('重字取自提交当时的真实字块，整份提交带编号，判题不带、不加请求', async t => {
  const { Model } = require('../../pages/playrun/components/q-spell/model.js')
  const contract = require('../../pages/playrun/components/q-shell/contract.js')
  const { page, open, sent } = setup(t)
  const q = open({ type: 'hangman', inputMode: 'pool', pool: ['A', 'A', 'B'],
    slots: [{ i: 0, kind: 'BLANK' }, { i: 1, kind: 'BLANK' }] })
  const data = contract.question(q.kit, 'paper', { run: { enabled: true }, stop: 1 })
  const model = Model(data)
  model.put(model.tiles[1], model.vs[0])
  model.put(model.tiles[0], model.vs[1])
  page._diceStage = { selectComponent: () => ({ selectComponent: () => ({ play: { model } }) }) }
  const check = contract.submit(data, { picks: model.picks() })
  assert.deepEqual(check.payload, { text: 'AA' })
  const request = { stop: 1, seq: 0, payload: JSON.stringify(check.payload) }
  await page._diceSend('/api/play/check/run/check', 'POST', request)
  assert.equal(request.diceTileIds, undefined)
  model.tiles.reverse()
  await page._diceSend('/api/play/check/run/check', 'POST', request)
  const whole = contract.finish(data, { result: 'solved', kind: 'spell', done: check.payload })
  const payload = { slots: whole.detail.slots }
  entry.tiles(page, q.kit, payload)
  assert.deepEqual(payload, { slots: { 0: 'A', 1: 'A' }, diceTileIds: ['c1', 'c0'] })
  const { buildActionKey } = require('../../pages/play/utils/play-action-key.js')
  for (const action of ['SUBMIT_QA', 'SUBMIT_HANGMAN']) {
    const original = action === 'SUBMIT_QA' ? { input: 'AA' } : { slots: payload.slots }
    assert.equal(buildActionKey(55, 1, action, original, 11),
      buildActionKey(55, 1, action, { ...original, diceTileIds: payload.diceTileIds }, 11))
  }
  const other = {}
  entry.tiles(page, { type: 'qa', letterPool: {}, sessionId: 56 }, other)
  assert.deepEqual(other, {})
  assert.equal(sent.length, 1)
})

test('原题面终局按钮明确重开，服务器确认后新题壳 up 只登记一次', async t => {
  const { page, open, sent } = setup(t)
  open()
  await tick()
  page._quizNow = null
  page.data.advancedPlay.node = page.data.nodes[0]
  entry.retry(page, { sessionId: 55, version: 1 })
  assert.equal(sent.length, 1)
  const q = open({ version: 2 })
  page._quizUp(q)
  await tick()
  assert.deepEqual(sent.map(r => r.data.entryId), ['open', 'r2'])
})

test('选字问答直接提交只附重复候选的真实编号，缺证据和过期不附', t => {
  const { Model } = require('../../pages/playrun/components/q-spell/model.js')
  const { page, open } = setup(t)
  const q = open({ type: 'qa', letterPool: { chars: ['A', 'A'], answerLength: 1 } })
  q.stop = 0
  const model = Model({ pool: q.kit.letterPool.chars, slots: [{ i: 0, kind: 'BLANK' }] })
  page.selectComponent = () => ({ selectComponent: () => ({ play: { model } }) })
  const submit = () => { const p = { input: 'A' }; entry.tiles(page, q.kit, p); return p }
  assert.deepEqual(submit(), { input: 'A' })
  model.put(model.tiles[1], model.vs[0])
  assert.deepEqual(submit(), { input: 'A', diceTileIds: ['c1'] })
  page.data.storyExpired = true
  assert.deepEqual(submit(), { input: 'A' })
})

function stemPanel(t) {
  const a = setup(t), p = a.page
  const node = p.data.nodes[0]
  const kit = { type: 'qa', mode: 'pick', imageUrl: '/images/sample.png', options: [{ id: 'u' }, { id: 'v' }],
    sessionId: 55, nodeId: 44, attempts: 0, version: 1 }
  p._quizC = require('../../pages/playrun/components/q-shell/contract.js')
  p._quizPics = () => {}
  p.data.advancedPlay = { show: true, node }
  p.data.playKit = p._quizTake({ kit, show: true })
  assert.equal(p.data.playKit.quiz, undefined)
  const views = []
  p.createIntersectionObserver = () => ({
    relativeToViewport() { return this },
    observe(selector, fn) { views.push({ selector, fn }) },
    disconnect() {}
  })
  const render = () => entry.panel(p, a.req)
  const visible = () => views.at(-1).fn({ intersectionRatio: 1 })
  return { ...a, kit, views, render, visible }
}

test('题干图只在原面板可见后计，重绘、后台、迟到通知不计，退出同版本重进可计', async t => {
  const { page, sent, views, render, visible } = stemPanel(t)
  render()
  assert.equal(views[0].selector, '#playKit >>> .qa__media')
  views[0].fn({ intersectionRatio: 0 })
  page._themeHidden = true
  visible()
  page._themeHidden = false
  assert.equal(sent.length, 0)
  visible()
  visible()
  render()
  await tick()
  assert.equal(sent.length, 1)
  page._quizShut()
  visible()
  assert.equal(sent.length, 1)
  render()
  visible()
  await tick()
  assert.equal(sent.length, 2)
  assert.equal(sent[1].data.gameVersion, 1)
  assert.notEqual(sent[0].data.entryId, sent[1].data.entryId)
  assert.equal(page.data.nodes[0].diceAttempts, 2)
})

test('内嵌题干图重试按错答序号去重，完成后不再登记', async t => {
  const { page, req, sent, kit, views, render, visible } = stemPanel(t)
  page.data.playKit.show = false
  page.data.chapterFull = true
  kit.present = 'inline'
  render()
  assert.equal(views[0].selector, '#kitblk-44 >>> .qa__media')
  visible()
  kit.version++
  kit.attempts++
  render()
  assert.equal(sent.length, 1)
  entry.submit(page, req, kit, {})
  entry.submit(page, req, kit, {})
  await tick()
  assert.deepEqual(sent.map(x => x.data.entryId), ['open', 'a2-1'])
  kit.passed = true
  kit.version++
  kit.attempts++
  render()
  visible()
  entry.submit(page, req, kit, {})
  assert.equal(sent.length, 2)
})

test('混选、剧情、非选项、未展开、错局和过期面板不得计次', t => {
  const { page, sent, kit, views, scope, render, visible } = stemPanel(t)
  for (const patch of [{ judge: false }, { mode: 'type' }, { audioUrl: 'x' }, { nodeId: 45 },
      { options: [{ img: 'x' }, {}] }, { options: [{ img: 'x' }, { img: 'y' }] }]) {
    page.data.playKit.kit = { ...kit, ...patch }
    render()
  }
  page.data.playKit = { kit, show: false }
  render()
  assert.equal(views.length, 0)
  page.data.playKit.show = true
  render()
  scope.routeSessionId = '66'
  visible()
  assert.equal(sent.length, 0)
})

test('未确认的当前进入编号随原提交送达，重投不改动作键，不能跨题或跨局携带', async t => {
  const { buildActionKey } = require('../../pages/play/utils/play-action-key.js')
  const { page, req, open, sent, scope } = setup(t)
  const q = open()
  const body = () => { const data = {}; entry.submit(page, req, q.kit, data); return data }
  assert.deepEqual(body(), { diceEntryId: 'open' })
  assert.deepEqual(body(), { diceEntryId: 'open' })
  assert.equal(sent.length, 1)
  for (const action of ['SUBMIT_QA', 'SUBMIT_HANGMAN', 'SUBMIT_MATCH', 'SUBMIT_SORT', 'SUBMIT_CLASSIFY']) {
    assert.equal(buildActionKey(55, 1, action, {}, 11), buildActionKey(55, 1, action, body(), 11))
  }
  const other = {}
  entry.submit(page, req, { ...q.kit, sessionId: 56 }, other)
  assert.deepEqual(other, {})
  scope.routeSessionId = '66'
  assert.deepEqual(body(), {})
  scope.routeSessionId = '33'
  await tick()
  assert.deepEqual(body(), {})
})

test('第一张回执在途，重建自动恢复不计，主动再点同版本计新次，失败仍能原号重送', async t => {
  const a = setup(t), jobs = []
  a.reply = ack => new Promise((resolve, reject) => jobs.push({ ok: () => resolve(ack), fail: reject }))
  a.open()
  resume.patch(a.scope, { openNodeId: '44' })
  const node = { nodeId: 44, hasTemplate: true }
  const rebuild = () => {
    const p = { ...a.page, _quizNow: null, data: { ...a.page.data, nodes: [node], chapterFull: true, advancedPlay: {} },
      _leadHolds: () => false, _sheetFacts: () => ({}), _quizVeil() {} }
    p.startGame = () => {
      const q = p._quizNow = { nodeId: '44', type: 'qa', kit: { type: 'qa', sessionId: 55, version: 1 }, stop: 1 }
      p._quizUp(q)
      clearTimeout(p._quizK)
    }
    return p
  }
  const restored = rebuild()
  restored._quizGo(node)
  assert.equal(a.sent.length, 1)
  const tapped = rebuild()
  tapped._quizTap(node)
  assert.equal(a.sent.length, 2)
  assert.equal(a.sent[0].data.entryId, 'open')
  assert.notEqual(a.sent[1].data.entryId, 'open')
  assert.equal(a.sent[1].data.gameVersion, 1)
  assert.equal(resume.read(a.scope).questionEntries.length, 2)
  jobs[1].ok()
  jobs[0].fail(new Error('offline'))
  await tick()
  assert.deepEqual(resume.read(a.scope).questionEntries.map(e => e.entryId), ['open'])
  entry.flush(tapped, a.req)
  assert.deepEqual(a.sent[2].data, a.sent[0].data)
  jobs[2].ok()
  await tick()
  assert.equal(node.diceAttempts, 2)
  assert.deepEqual(resume.read(a.scope).questionEntries, [])
})

test('同类全图选项和题干图一起显示，恢复已计次的面板仍可证明题干可见', t => {
  const { page, req, sent, kit, render, visible } = stemPanel(t)
  kit.options = [{ id: 'u', img: '/images/a.png' }, { id: 'v', img: '/images/b.png' }]
  page.data.nodes[0].diceAttempts = 1
  render()
  visible()
  assert.equal(sent.length, 0)
  const payload = {}
  entry.submit(page, req, kit, payload)
  assert.ok(payload.diceEntryId)
  assert.equal(payload.diceEntryId, 'visible')
  assert.equal(sent.length, 0)
})

test('计次增量：恢复同版本待确认重开只沿用进入时的错答序号', async t => {
  const { page, open, sent } = setup(t)
  const check = seq => page._diceSend('/api/play/check/run/check', 'POST', { stop: 1, seq })
  const judges = page._runPanels.run.judges
  open({ type: 'match' })
  await tick()
  judges[1] = { seq: 1, result: 'wrong' }
  page._entryReopen = '44'
  open({ type: 'match' })
  const restored = open({ type: 'match' })
  assert.equal(restored.entryId, sent[1].data.entryId)
  await check(1)
  assert.equal(sent.length, 2)
  judges[1] = { seq: 2, result: 'wrong' }
  await check(2)
  await check(2)
  assert.deepEqual(sent.slice(2).map(r => r.data.entryId), ['s2'])
})

test('计次增量：恢复时才收到错答，不得吞掉下一次主动重试', async t => {
  const { page, open, sent } = setup(t)
  open({ type: 'match' })
  page._runPanels.run.judges[1] = { seq: 1, result: 'wrong' }
  open({ type: 'match' })
  await page._diceSend('/api/play/check/run/check', 'POST', { stop: 1, seq: 1 })
  assert.deepEqual(sent.map(r => r.data.entryId), ['open', 's1'])
})

test('计次增量：两次进入都在途，交卷只关联同题同版本的一个前序编号', async t => {
  const { page, req, open, sent, scope } = setup(t)
  const { buildActionKey } = require('../../pages/play/utils/play-action-key.js')
  const first = open()
  page._entryReopen = '44'
  const second = open()
  const body = () => { const data = {}; entry.submit(page, req, second.kit, data); return data }
  const pair = { diceEntryId: second.entryId, dicePendingEntryIds: [first.entryId] }
  assert.deepEqual(body(), pair)
  assert.deepEqual(body(), pair)
  assert.equal(sent.length, 2)
  for (const action of ['SUBMIT_QA', 'SUBMIT_HANGMAN', 'SUBMIT_SORT', 'SUBMIT_MATCH', 'SUBMIT_CLASSIFY']) {
    assert.equal(buildActionKey(55, 1, action, pair, 11), buildActionKey(55, 1, action, {}, 11))
  }
  const [a, b] = resume.read(scope).questionEntries
  for (const patch of [{ gameVersion: 0 }, { gameId: 56 }, { kit: 'match' }, { nodeId: '45' }]) {
    resume.patch(scope, { questionEntries: [{ ...a, ...patch }, b] })
    assert.deepEqual(body(), { diceEntryId: second.entryId })
  }
  resume.patch(scope, { questionEntries: [a] })
  assert.deepEqual(body(), pair)
  await tick()
  assert.deepEqual(body(), {})
  assert.equal(sent.length, 2)
})

test('计次增量：观察器缺失、异常或无回调，仅原整屏题面退出事件可补证', async t => {
  const { page, req, sent, render } = stemPanel(t)
  const source = require('node:fs').readFileSync(require.resolve('../../pages/play/index.js'), 'utf8')
  const method = source.slice(source.indexOf('  onPlayKitAction(e) {'), source.indexOf('\n  },', source.indexOf('  onPlayKitAction(e) {')) + 5)
  const host = require('node:vm').runInNewContext('({' + method + '})', { diceEntry: entry, req })
  page.closePlayKit = () => page._quizShut()
  const close = id => host.onPlayKitAction.call(page, { currentTarget: { id }, detail: { type: 'qa', action: 'close' } })
  for (const observer of [undefined, () => { throw Error('unavailable') }, page.createIntersectionObserver]) {
    page.createIntersectionObserver = observer
    const before = sent.length
    render()
    close('')
    render()
    page._themeHidden = true
    close('playKit')
    page._themeHidden = false
    render()
    assert.equal(sent.length, before)
    close('playKit')
    close('playKit')
    await tick()
    assert.equal(sent.length, before + 1)
  }
})

test('计次增量：离线三次同版进题，恢复后全部保留，乱序回执只移除本次', async t => {
  const a = setup(t), jobs = []
  a.page.data.netOff = true
  const first = a.open()
  a.page._entryReopen = '44'
  const second = a.open()
  a.page._entryReopen = '44'
  const third = a.open()
  const restored = a.open()
  assert.equal(restored.entryId, third.entryId)
  assert.equal(a.sent.length, 0)
  const before = [first, second, third].map(q => q.entryId)
  assert.equal(new Set(before).size, 3)
  const body = () => { const p = {}; entry.submit(a.page, a.req, restored.kit, p); return p }
  a.reply = ack => new Promise(resolve => jobs.push(() => resolve(ack)))
  a.page.data.netOff = false
  a.flush()
  a.flush()
  assert.deepEqual(a.sent.map(x => x.data.entryId), before)
  const submitted = { diceEntryId: third.entryId, dicePendingEntryIds: before.slice(0, 2) }
  assert.deepEqual(body(), submitted)
  assert.deepEqual(body(), submitted)
  jobs[2]()
  await tick()
  assert.deepEqual(body(), submitted)
  jobs[1]()
  await tick()
  assert.deepEqual(body(), { diceEntryId: third.entryId, dicePendingEntryIds: [first.entryId] })
  jobs[0]()
  await tick()
  assert.deepEqual(body(), {})
  assert.equal(a.sent.length, 3)
  assert.equal(a.page.data.nodes[0].diceAttempts, 3)
})

test('计次增量：重开先确认而首次仍在途，重建不能退回旧的错答序号', async t => {
  const a = setup(t), jobs = []
  a.reply = ack => new Promise(resolve => jobs.push(() => resolve(ack)))
  a.open({ type: 'match' })
  a.page._runPanels.run.judges[1] = { seq: 1, result: 'wrong' }
  a.page._entryReopen = '44'
  a.open({ type: 'match' })
  jobs[1]()
  await tick()
  assert.deepEqual(resume.read(a.scope).questionEntries.map(e => e.entryId), ['open'])
  a.open({ type: 'match' })
  await a.page._diceSend('/api/play/check/run/check', 'POST', { stop: 1, seq: 1 })
  jobs[0]()
  await tick()
  assert.equal(a.sent.length, 2)
})

test('计次增量：旧版本尚在途时自动恢复，不得改版本重送或代入新提交', async t => {
  const a = setup(t)
  a.page.data.netOff = true
  a.open({ version: 1 })
  a.page.data.netOff = false
  const restored = a.open({ version: 2, attempts: 1 })
  const payload = {}
  entry.submit(a.page, a.req, restored.kit, payload)
  assert.deepEqual(payload, {})
  assert.equal(a.sent.length, 0)
  a.flush()
  await tick()
  assert.deepEqual(a.sent.map(x => x.data.gameVersion), [1])
})

test('系统返回：整屏题干图已展示但观察器还没回调，关闭只登记一次', async t => {
  const { page, req, sent, render, visible, kit } = stemPanel(t)
  const source = require('node:fs').readFileSync(require.resolve('../../pages/play/index.js'), 'utf8')
  const start = source.indexOf('  onGameStageBack() {')
  const end = source.indexOf('\n  },', source.indexOf('  closePlayKit() {', start)) + 5
  const host = require('node:vm').runInNewContext('({' + source.slice(start, end) + '})', { diceEntry: entry, req })
  const stage = { data: { show: true, skin: 'qa', peGo: 1 } }
  const panel = { data: { show: true, kit }, _pkStage: stage }
  page.selectComponent = id => id === '#playKit' ? panel : null
  page.data.kitReady = true
  page.data.journeyCheck = { show: false }
  page.closePlayKit = host.closePlayKit
  page._collapseKitCard = () => false
  page._stopPlayKitAudio = () => {}
  render()
  assert.equal(sent.length, 0)
  host.onGameStageBack.call(page)
  assert.equal(page._entryPanel, null)
  visible()
  await tick()
  assert.deepEqual(sent.map(r => r.data.entryId), ['open'])
})

test('错序回执：重开已确认且队列清空，恢复的 s1 仍由该次重开覆盖', async t => {
  const a = setup(t)
  const { page, open, scope, sent } = a
  // 只模拟服务端已核实的同局同题错序回执。恢复后客户端仍发送 s1。
  a.reply = ack => {
    const e = sent.at(-1).data
    if (e.entryId === 's1' && sent.some(({ data: r }) => r.entryId.startsWith('r') && r.entrySeq === 1 &&
        r.gameId === e.gameId && r.gameVersion === e.gameVersion && r.nodeId === e.nodeId && r.sessionId === e.sessionId)) {
      ack.data.diceAttempts--
    }
    return Promise.resolve(ack)
  }
  const show = () => open({ type: 'match' })
  show()
  await tick()
  page._runPanels.run.judges[1] = { seq: 1, result: 'wrong' }
  page._entryReopen = '44'
  show()
  await tick()
  assert.deepEqual(resume.read(scope).questionEntries, [])
  show()
  await page._diceSend('/api/play/check/run/check', 'POST', { stop: 1, seq: 1 })
  await tick()
  assert.equal(page.data.nodes[0].diceAttempts, 2)
  assert.equal(sent[1].data.entrySeq, 1)
  assert.equal(sent[2].data.entryId, 's1')
  assert.equal(sent[2].data.entrySeq, undefined)
})

test('错序回执：只带重开当时已知的错序，乱序、补交与重投不改原凭据', async t => {
  const a = setup(t)
  const { page, open, sent, req, scope } = a
  const { buildActionKey } = require('../../pages/play/utils/play-action-key.js')
  const reopen = () => { page._entryReopen = '44'; return open({ type: 'match' }) }
  const body = k => { const p = {}; entry.submit(page, req, k, p); return p }
  page.data.netOff = true
  open({ type: 'match' })
  const early = reopen()
  const j = page._runPanels.run.judges
  j[1] = { seq: 1, result: 'wrong' }
  assert.equal(body(early.kit).diceEntrySeq, undefined)
  await page._diceSend('/api/play/check/run/check', 'POST', { stop: 1, seq: 1 })
  const later = reopen()
  j[1] = { seq: 2, result: 'wrong' }
  const p = body(later.kit)
  assert.equal(p.diceEntrySeq, 1)
  assert.equal(p.diceEntryId, later.entryId)
  assert.equal(body({ ...later.kit, version: 2 }).diceEntrySeq, undefined)
  assert.equal(buildActionKey(55, 1, 'SUBMIT_MATCH', p, 11), buildActionKey(55, 1, 'SUBMIT_MATCH', {}, 11))
  reopen()
  j[1] = { seq: 3, result: 'step' }
  reopen()
  page.data.netOff = false
  a.reply = () => Promise.reject(new Error('offline'))
  a.flush()
  await tick()
  const first = sent.map(x => x.data)
  assert.equal(first[2].entryId, 's1')
  assert.deepEqual(first.map(e => e.entrySeq), [undefined, undefined, undefined, 1, 2, undefined])
  assert.equal(new Set(first.map(e => e.entryId)).size, 6)
  a.reply = null
  a.flush()
  await tick()
  assert.deepEqual(sent.slice(6).map(x => x.data), first)
  assert.deepEqual(resume.read(scope).questionEntries, [])
})

function scoped(t, dice = true) {
  const a = setup(t)
  a.page.data.dice.on = dice
  entry.source(a.page, { runKey: '33', routeState: { sessionId: 33, configVersion: '5' },
    registered: true, playable: true, ...(dice ? { diceRun: { enabled: true } } : {}) }, true)
  return a
}

test('开题编号：A 晚收错答，B 先收，乱序和补传都不能串次', async t => {
  for (const order of [[0, 1], [1, 0]]) {
    const a = scoped(t), { page, open, sent, req } = a
    page.data.netOff = true
    const one = open({ type: 'match' })
    page._runPanels.run.judges[1] = { seq: 1, result: 'wrong' }
    page._entryReopen = '44'
    const two = open({ type: 'match' })
    assert.ok(one.openId && two.openId)
    assert.notEqual(one.openId, two.openId)
    for (const i of order) {
      const q = page._quizNow = [one, two][i], data = { stop: 1, seq: 1 }
      await page._diceSend('/api/play/check/run/check', 'POST', data)
      assert.equal(data.openId, q.openId)
      const payload = {}
      entry.submit(page, req, q.kit, payload)
      assert.equal(payload.diceOpenId, q.openId)
      assert.equal(payload.diceEntryId, i ? two.openId : 's1')
      const key = require('../../pages/play/utils/play-action-key.js').buildActionKey
      assert.equal(key(55, 1, 'SUBMIT_MATCH', payload, 11), key(55, 1, 'SUBMIT_MATCH', {}, 11))
    }
    page.data.netOff = false
    a.flush()
    await tick()
    assert.equal(sent.length, 3)
    assert.deepEqual(sent.map(x => x.data.openId), [one.openId, two.openId, one.openId])
    assert.deepEqual(sent.map(x => x.data.entrySeq), [undefined, 1, undefined])
    assert.equal(open({ type: 'match' }).openId, two.openId)
  }
})

test('开题编号：普通题真实出现才计，恢复、剧情、过期与排除主题不计', async t => {
  const a = scoped(t, false)
  const { page, open, sent } = a
  assert.equal(sent.length, 0)
  open({ judge: false })
  open({ type: 'branch' })
  assert.equal(sent.length, 0)
  const q = open()
  await tick()
  assert.equal(sent.length, 1)
  assert.equal(open().openId, q.openId)
  assert.equal(page.data.dice.on, false)
  page.data.carol = true
  page._entryReopen = '44'
  open()
  page.data.carol = false
  page._routeOfflineCopy = true
  open()
  assert.equal(sent.length, 1)
})

test('开题编号：已发步骤重送仍属 A，旧版与换局不能借用 A', async t => {
  const { page, open, req, scope } = scoped(t)
  const a = open({ type: 'match' })
  const step = {}, send = async () => {
    const body = { stop: 1, seq: 0 }
    await page._diceSend('/api/play/check/run/check', 'POST', body, step)
    return body.openId
  }
  assert.equal(await send(), a.openId)
  page._entryReopen = '44'
  const b = open({ type: 'match' })
  assert.notEqual(a.openId, b.openId)
  assert.equal(await send(), a.openId)
  assert.equal(open({ type: 'match', version: 2 }).openId, undefined)
  page._quizNow = a
  scope.routeSessionId = '34'
  const payload = {}
  entry.submit(page, req, a.kit, payload)
  assert.deepEqual(payload, {})
  const old = setup(t)
  assert.equal(old.open().openId, undefined)
  assert.equal(old.sent[0].data.openId, undefined)
})

test('开题编号：普通逐项重连后沿用确认时的编号，不把重读当成打开', async t => {
  const { createStepCheck } = require('../../pages/playrun/core/step-check.js')
  const { page, sent } = scoped(t, false)
  const posts = []
  let ready
  const steps = createStepCheck({ topicId: 22, nodeId: '44', send(url, method, data) {
    if (method === 'GET') return new Promise(resolve => { ready = resolve })
    posts.push(data)
    return posts.length === 1 ? null : { code: 200, data: {} }
  } })
  const q = page._quizNow = { nodeId: '44', type: 'match', kit: { type: 'match', sessionId: 55, version: 1 }, steps }
  page._quizUp(q)
  const first = steps.check({})
  await tick()
  ready({ code: 200, data: {} })
  await first
  const again = steps.check({})
  const original = q.openId
  page._entryReopen = '44'
  const next = page._quizNow = { nodeId: '44', type: q.type, kit: q.kit }
  page._quizUp(next)
  assert.notEqual(next.openId, original)
  ready({ code: 200, data: {} })
  await again
  assert.deepEqual(posts.map(p => p.openId), [original, original])
  assert.equal(sent.length, 2)
})

test('服务端不认的旧编号只送一次，眼前这道题的编号留到交卷', async t => {
  const a = setup(t)
  a.reply = () => Promise.resolve({ code: 400, errorCode: 'DR_BAD_REQUEST' })
  const first = a.open()
  await tick()
  a.flush()
  await tick()
  assert.deepEqual(a.sent.map(x => x.data.entryId), [first.entryId, first.entryId])
  a.page._quizNow = null
  a.flush()
  await tick()
  a.flush()
  await tick()
  assert.equal(a.sent.length, 3)
})
