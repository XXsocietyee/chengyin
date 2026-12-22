'use strict'
// 真机 z49 Q107d(Android,消失的她 st3 连线):断网点「确认连线」→「提交中…」永远不收,联网后也不收。
// 修法在所有玩法共用的那条提交链上(页面 _submitPlayKitAction / onAdvancedActionFail + advanced-game),不只修连线:
//   · 断网不发,放开按钮;· 请求失败 / 超时 / 永远不回都会收尾并放开按钮;
//   · 联网后自动重发稍等再发;· 再交一次走同一幂等键(同答案)或原期望版本(改了答案),不会记两次。
const { test, mock } = require('node:test')
const assert = require('node:assert/strict')

const GAME_PATH = require.resolve('../../pages/play/components/advanced-game/index.js')
const PAGE_PATH = require.resolve('../../pages/play/index.js')
const { retryableKitSubmit } = require('../../pages/play/utils/playkit-view.js')

function makeNet() {
  const ls = new Set(); let off = false
  return { subscribe(fn) { ls.add(fn); fn(off); return () => ls.delete(fn) }, set(v) { off = v; ls.forEach((f) => f(v)) } }
}

let definition
const app = { sendRequest() {}, getUserID: () => 7, networkStatus: makeNet() }
function loadGame() {
  const pc = global.Component, pa = global.getApp
  global.Component = (o) => { definition = o }
  global.getApp = () => app
  delete require.cache[GAME_PATH]
  require(GAME_PATH)
  global.Component = pc; global.getApp = pa
}
loadGame()

function storageWx() {
  const m = new Map()
  return { getStorageSync: (k) => m.get(k), setStorageSync: (k, v) => m.set(k, v), removeStorageSync: (k) => m.delete(k) }
}

/** queue 每项:{ res } resolve / { err } reject / { hang: true } 永远不回 */
function createGame(queue) {
  global.wx = storageWx()
  const events = [], calls = []
  const g = {
    properties: {},
    data: Object.assign(JSON.parse(JSON.stringify(definition.data)), {
      node: { nodeId: 7 },
      state: { sessionId: 42, version: 3, status: 'RUNNING', config: { match: {} } },
    }),
    setData(u, cb) { Object.assign(this.data, u); if (cb) cb() },
    triggerEvent(name, detail) { events.push({ name, detail }) },
    hydrate(view) { this.data.state = view },
    syncTimer() {}, stopTimer() {}, loadLeaderboard() {},
  }
  Object.assign(g, definition.methods)
  g.request = function (url, method, data) {
    calls.push({ url, method, data })
    const next = queue.shift()
    if (!next) return Promise.reject(new Error('unexpected ' + url))
    if (next.hang) return new Promise(() => {})
    return next.err ? Promise.reject(next.err) : Promise.resolve(next.res)
  }
  g.events = events; g.calls = calls
  return g
}
const flush = () => new Promise((r) => setImmediate(r))
const netErr = () => ({ err: new Error('request:fail') })
const PAIRS = { pairs: [[0, 1], [1, 0]] }

// ---------------- request():失败 / 超时 / 永远不回 ----------------

test('request:sendRequest 永远不回调时 20 秒兜底 reject,迟到的回包不再改结果', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    let late
    const saved = app.sendRequest
    app.sendRequest = (o) => { late = o }
    const g = createGame([])
    const p = definition.methods.request.call(g, '/api/play/advanced/action', 'POST', { a: 1 })
    let outcome = 'pending'
    p.then(() => { outcome = 'resolved' }, (e) => { outcome = e.message })
    mock.timers.tick(19999); await Promise.resolve()
    assert.equal(outcome, 'pending')
    mock.timers.tick(1); await Promise.resolve(); await Promise.resolve()
    assert.equal(outcome, 'watchdog')
    late.success({ code: 200 })   // 迟到的成功不能把已收尾的请求改成成功
    await Promise.resolve()
    assert.equal(outcome, 'watchdog')
    app.sendRequest = saved
  } finally { mock.timers.reset() }
})

test('request:传输失败(断网 / 12 秒超时)立即 reject,成功照常 resolve,都清掉兜底计时', async () => {
  const saved = app.sendRequest
  const g = createGame([])
  app.sendRequest = (o) => o.fail({ errMsg: 'request:fail timeout' }, undefined)
  await assert.rejects(definition.methods.request.call(g, '/x', 'POST', {}), /timeout/)
  app.sendRequest = (o) => o.success({ code: 200, data: 1 })
  const ok = await definition.methods.request.call(g, '/x', 'GET', {})
  assert.equal(ok.code, 200)
  app.sendRequest = saved
})

// ---------------- action → 没送到 → 放开玩法卡 ----------------

test('提交请求失败 + 回执也读不到:进入「答案没送到」,acting 收掉并通知页面放开玩法卡', async () => {
  const g = createGame([netErr(), netErr()])
  g.action('SUBMIT_MATCH', PAIRS)
  assert.equal(g.data.acting, true)
  await flush(); await flush()
  assert.equal(g.data.acting, false)
  assert.equal(g.data.unknown, true)
  assert.equal(g.data.originalRetryable, true)
  const fail = g.events.find((e) => e.name === 'actionfail')
  assert.deepEqual(fail.detail, { action: 'SUBMIT_MATCH', sessionId: 42, reason: 'NOT_DELIVERED' })
  assert.deepEqual(g.calls.map((c) => c.url), ['/api/play/advanced/action', '/api/play/advanced/receipt'])
})

test('提交请求永远不回:兜底超时后按结果未知走回执核对,不会卡在 acting', async () => {
  const g = createGame([{ err: new Error('request watchdog timeout') }, netErr()])
  g.action('SUBMIT_MATCH', PAIRS)
  await flush(); await flush()
  assert.equal(g.data.acting, false)
  assert.equal(g.data.originalRetryable, true)
  assert.ok(g.events.some((e) => e.detail && e.detail.reason === 'NOT_DELIVERED'))
})

test('再交一次(同一份答案):原样重发同一幂等键与原期望版本,不生成新键', async () => {
  const g = createGame([netErr(), netErr(), { res: { code: 200, data: { sessionId: 42, version: 4, status: 'RUNNING' } } }])
  g.action('SUBMIT_MATCH', PAIRS)
  await flush(); await flush()
  const first = g.calls[0].data
  assert.equal(g.resendKitAction('SUBMIT_MATCH', JSON.parse(JSON.stringify(PAIRS))), true)
  await flush()
  const again = g.calls[2].data
  assert.equal(g.calls[2].url, '/api/play/advanced/action')
  assert.equal(again.idempotencyKey, first.idempotencyKey)
  assert.equal(again.version, first.version)
  assert.deepEqual(again.payload, first.payload)
  assert.equal(g.data.unknown, false)
  assert.equal(g.data.state.version, 4)
})

test('再交一次(改了答案):按原期望版本发新的一条(新键);原请求若已写入,服务端 409 回当前视图,不记两次', async () => {
  const view = { sessionId: 42, version: 4, status: 'RUNNING' }
  const g = createGame([netErr(), netErr(), { res: { code: 409, msg: '玩法状态已更新', data: { view } } }])
  g.action('SUBMIT_MATCH', PAIRS)
  await flush(); await flush()
  const first = g.calls[0].data
  assert.equal(g.resendKitAction('SUBMIT_MATCH', { pairs: [[0, 0], [1, 1]] }), true)
  await flush()
  const next = g.calls[2].data
  assert.equal(next.version, first.version, '仍是原期望版本:服务端只会认其中一条')
  assert.notEqual(next.idempotencyKey, first.idempotencyKey)
  assert.equal(g.data.state.version, 4)
  assert.equal(g.data.acting, false)
})

test('不在「没送到」状态时 resendKitAction 不接手(在途 / 正在核对 / 别的动作)', async () => {
  const g = createGame([netErr(), netErr()])
  assert.equal(g.resendKitAction('SUBMIT_MATCH', PAIRS), false)
  g.action('SUBMIT_MATCH', PAIRS)
  assert.equal(g.resendKitAction('SUBMIT_MATCH', PAIRS), false, '在途不接手')
  await flush(); await flush()
  assert.equal(g.resendKitAction('SUBMIT_SORT', PAIRS), false, '不是原来那个动作')
  g.data.readingBack = true
  assert.equal(g.resendKitAction('SUBMIT_MATCH', PAIRS), false, '正在核对')
})

test('本地锁解开(到期 / 确认没写入)时通知页面放开;本来没锁就不发', () => {
  const g = createGame([])
  g.expireLocalLock()
  assert.equal(g.events.length, 0)
  g._unknownAction = 'SUBMIT_MATCH'
  g.data.unknown = true
  g.expireLocalLock()
  assert.deepEqual(g.events[0].detail, { action: 'SUBMIT_MATCH', sessionId: 42, reason: 'LOCK_RELEASED' })
  assert.equal(g.data.unknown, false)
  // 重进后从本地记录恢复的锁没有 _unknownAction:按原命令的动作名放开
  const h = createGame([])
  h._unknownCommand = { action: 'SUBMIT_SORT', sessionId: 42 }
  h.data.unknown = true
  h.expireLocalLock()
  assert.equal(h.events[0].detail.action, 'SUBMIT_SORT')
})

// ---------------- 联网后自动重发 ----------------

test('断网 → 联网:等 1 秒再按同一幂等键重发;1 秒内又断网就不发', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const g = createGame([])
    definition.lifetimes.attached.call(g)
    let resent = 0
    g.resubmitOriginal = () => { resent++; return Promise.resolve(true) }
    g.resolveUnknown = () => Promise.resolve(false)
    g.data.unknown = true; g.data.originalRetryable = true
    app.networkStatus.set(true)
    app.networkStatus.set(false)
    mock.timers.tick(999)
    assert.equal(resent, 0, '刚联网那一下不发')
    mock.timers.tick(1)
    assert.equal(resent, 1)
    app.networkStatus.set(true); app.networkStatus.set(false); app.networkStatus.set(true)
    mock.timers.tick(2000)
    assert.equal(resent, 1, '又断了:不发')
    app.networkStatus.set(false)
    definition.lifetimes.detached.call(g)
    mock.timers.tick(2000)
    assert.equal(resent, 1, '组件卸载后不发')
  } finally { mock.timers.reset() }
})

// ---------------- 页面:断网门禁 + 放开玩法卡 ----------------

function loadPage() {
  let def
  const saved = { Page: global.Page, getApp: global.getApp, wx: global.wx, getCurrentPages: global.getCurrentPages }
  try {
    global.Page = (c) => { def = c }
    global.getApp = () => ({ globalData: {}, sendRequest() {} })
    global.getCurrentPages = () => []
    global.wx = {}
    delete require.cache[PAGE_PATH]
    require(PAGE_PATH)
  } finally { Object.assign(global, saved) }
  return def
}
const pageDef = loadPage()

function pageWith(kit, game, netOff) {
  const toasts = []
  global.wx = { showToast: (o) => toasts.push(o.title), hideToast() {}, vibrateShort() {} }
  const p = {
    data: { netOff: !!netOff, playKit: { show: true, kit }, advancedPlay: { show: true, node: { nodeId: 7 } } },
    setData(u) { for (const [k, v] of Object.entries(u)) { if (k === 'playKit.kit.failureSeq') this.data.playKit.kit.failureSeq = v; else this.data[k] = v } },
    _kit() { return this.data.playKit.kit },
    selectComponent() { return game },
    _noteKitMine() {}, _isPlayAccountCurrent: () => true,
  }
  p._submitPlayKitAction = pageDef._submitPlayKitAction
  p.onAdvancedActionFail = pageDef.onAdvancedActionFail
  p.toasts = toasts
  return p
}
const fakeGame = (data) => {
  const g = { data: Object.assign({ unknown: false, acting: false, originalRetryable: false, state: {} }, data), acts: [], retries: [] }
  g.action = (n, pl) => g.acts.push([n, pl])
  g.resendKitAction = (n, pl) => { g.retries.push([n, pl]); return !!g.data.originalRetryable }
  return g
}
const MATCH = () => ({ type: 'match', sessionId: 42, version: 3, passed: false, failureSeq: 0 })

test('页面:断网时点「确认连线」不发请求,提示联网后再提交,并放开玩法卡按钮', () => {
  const game = fakeGame()
  const p = pageWith(MATCH(), game, true)
  p._submitPlayKitAction('submit', PAIRS)
  assert.equal(game.acts.length, 0)
  assert.equal(game.retries.length, 0)
  assert.equal(p.data.playKit.kit.failureSeq, 1)
  assert.ok(p.toasts.some((t) => /网络断了/.test(t)))
})

test('页面:联网时照常发;答案没送到时再点交给 resendKitAction,不再被 unknown 锁静默丢掉', () => {
  const game = fakeGame()
  const p = pageWith(MATCH(), game, false)
  p._submitPlayKitAction('submit', PAIRS)
  assert.equal(game.acts.length, 1)
  assert.equal(game.acts[0][0], 'SUBMIT_MATCH')
  game.data.unknown = true; game.data.originalRetryable = true
  p._submitPlayKitAction('submit', PAIRS)
  assert.equal(game.retries.length, 2)
  assert.equal(game.acts.length, 1, 'resendKitAction 接手后不再走 action')
})

test('页面:NOT_DELIVERED / LOCK_RELEASED 放开玩法卡;仍在核对原结果(不可重发)时不放开', () => {
  const game = fakeGame({ unknown: true, originalRetryable: true })
  const p = pageWith(MATCH(), game, false)
  p.onAdvancedActionFail({ detail: { action: 'SUBMIT_MATCH', sessionId: 42, reason: 'NOT_DELIVERED' } })
  assert.equal(p.data.playKit.kit.failureSeq, 1)
  assert.ok(p.toasts.some((t) => /还没送到/.test(t)))
  game.data.originalRetryable = false
  p.onAdvancedActionFail({ detail: { action: 'SUBMIT_MATCH', sessionId: 42 } })
  assert.equal(p.data.playKit.kit.failureSeq, 1, '结果未明且不可重发:不放开')
  game.data.unknown = false
  p.onAdvancedActionFail({ detail: { action: '', sessionId: null, reason: 'LOCK_RELEASED' } })
  assert.equal(p.data.playKit.kit.failureSeq, 1, '锁解开但动作名不认得:不乱放开别的玩法')
  p.onAdvancedActionFail({ detail: { action: 'SUBMIT_MATCH', sessionId: null, reason: 'LOCK_RELEASED' } })
  assert.equal(p.data.playKit.kit.failureSeq, 2)
})

test('同一张表:断网门禁与失败放开用 retryableKitSubmit,口径与原内联表一致', () => {
  assert.equal(retryableKitSubmit('SUBMIT_MATCH', { type: 'match' }), true)
  assert.equal(retryableKitSubmit('SUBMIT_MATCH', { type: 'match', passed: true }), false)
  assert.equal(retryableKitSubmit('SUBMIT_QA', { type: 'qa', finished: true }), false)
  assert.equal(retryableKitSubmit('SUBMIT_SORT', { type: 'sort' }), true)
  assert.equal(retryableKitSubmit('SUBMIT_CLASSIFY', { type: 'classify' }), true)
  assert.equal(retryableKitSubmit('CHOOSE', { type: 'branch' }), false)
  assert.equal(retryableKitSubmit('CHOOSE', { type: 'branch', feedback: { x: 1 } }), true)
  assert.equal(retryableKitSubmit('START_CHALLENGE', { type: 'reaction' }), false, '开表等挑战类不在表里:断网门禁不拦,照旧走原路')
  assert.equal(retryableKitSubmit('SUBMIT_MATCH', null), false)
})
