'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const storyRestart = require('../../pages/playrun/story/restart')
const playRestart = require('../../pages/play/utils/play-restart')
const restart = require('../../utils/play-restart')
const run = '9007199254740993'
function start(t) {
  t.mock.timers.enable({ apis: ['Date'], now: 1000000 })
  const files = new Map(), routes = []
  const wx = {
    getStorageSync: k => structuredClone(files.get(k)), removeStorageSync: k => files.delete(k),
    setStorageSync: (k, v) => files.set(k, structuredClone(v)),
    restartMiniProgram: opts => routes.push(opts), redirectTo: opts => routes.push(opts), reLaunch: opts => routes.push(opts)
  }
  const app = { getUserID: () => '9', getUsageConsent: () => ({ granted: () => true }) }
  const scope = { memberId: '9', activityId: '11', topicId: '2', routeSessionId: run }
  storyRestart.save(wx, scope, '31', '22')
  const request = routes[0]
  const launch = (path = 'pages/index/index') => restart.launch(app, wx, { path })
  const play = () => playRestart.enter(app, wx, { playRecovery: '1000000' })
  return { app, wx, routes, files, request, launch, play }
}

test('path 生效，游玩页直接接到局号，保留落站凭据，重复进入不能重放', t => {
  const s = start(t)
  assert.equal(s.request.path, require('../../app.json').pages[0])
  s.launch('pages/play/index')
  assert.equal(s.files.get('cy_play_restart').uses, 1)
  const saved = s.play()
  assert.equal(saved.routeSessionId, run)
  assert.equal(saved.nodeId, '31')
  assert.deepEqual(saved.options, { activityId: '11', registrationId: '22' })
  assert.equal(s.routes.length, 1)
  assert.ok(!s.play())
  assert.equal(s.routes[1].url, '/pages/index/index')
})

test('path 丢失，首页只跳一次，普通再进不拦，跳转失败回正常首页', t => {
  const s = start(t)
  s.launch()
  assert.equal(restart.forward(s.app, s.wx), true)
  assert.equal(s.routes[1].url, '/pages/play/index')
  assert.equal(s.files.get('cy_play_restart').uses, 1)
  s.routes[1].fail()
  assert.equal(s.app._playRestart, null)
  assert.equal(s.routes[2].url, '/pages/index/index')
  assert.ok(!restart.forward(s.app, s.wx))
})

for (const name of ['换号', '过期', '跨入口', '撤销同意', '重启失败']) test(name + '不自动接续', t => {
  const s = start(t)
  if (name === '换号') s.app.getUserID = () => '10'
  if (name === '过期') t.mock.timers.tick(120001)
  if (name === '撤销同意') s.app.getUsageConsent = () => ({ granted: () => false })
  if (name === '重启失败') s.request.fail()
  if (name === '跨入口') restart.launch(s.app, s.wx, { path: 'pages/topic/index/index', query: { id: '3' } })
  else s.launch()
  assert.ok(!restart.forward(s.app, s.wx))
  assert.equal(s.routes.length, 1)
  assert.equal(s.files.size, 0)
})
test('两分钟整同账号允许，跳转中换号则回首页', t => {
  const s = start(t)
  t.mock.timers.tick(120000)
  s.launch()
  assert.ok(restart.forward(s.app, s.wx))
  s.app.getUserID = () => '10'
  assert.ok(!s.play())
  assert.equal(s.routes.at(-1).url, '/pages/index/index')
})

test('同局有效才接续。结束、换局、断网、未报名均回首页，绝不重开', t => {
  const s = start(t)
  s.launch()
  const saved = s.play()
  const d = { activityId: '11', topicId: '2', runKey: run, routeState: { status: 'ACTIVE', sessionId: run }, nodes: [{ nodeId: 31, done: false }] }
  const check = data => playRestart.matches(saved, { code: 200, data })
  assert.equal(check(d), true)
  assert.equal(check({ ...d, routeState: { sessionId: run, status: 'COMPLETED' } }), false)
  assert.equal(check({ ...d, runKey: '4' }), false)
  assert.equal(check({ ...d, routeState: { sessionId: '4', status: 'ACTIVE' } }), false)
  assert.equal(check({ ...d, registered: false }), false)
  assert.equal(check({ ...d, nodes: [{ nodeId: 31, done: true }] }), false)
  assert.equal(check({ ...d, playable: false }), false)
  assert.equal(check({ ...d, savedAt: 1 }), false)
  assert.equal(playRestart.matches(saved, { code: 200, httpFail: true, data: d }), false)
  assert.equal(playRestart.matches(saved, { code: 200, netFail: true, data: d }), false)
})

test('用户主动打开另一局或收到邀请，旧记录不能截走入口', t => {
  const s = start(t)
  restart.launch(s.app, s.wx, { path: 'pages/play/index', query: { topicId: '3' } })
  assert.equal(s.app._playRestart, null)
  storyRestart.save(s.wx, { memberId: '9', activityId: '11', routeSessionId: run }, '31')
  s.app.pendingPlayerInvite = { topicId: '3' }
  s.launch()
  assert.ok(!restart.forward(s.app, s.wx))
  assert.equal(s.files.size, 0)
})

test('M1b 重启只交给主包首页，路径不带查询串或局号', t => {
  const s = start(t)
  assert.equal(s.request.path, 'pages/index/index')
  assert.equal(s.files.get('cy_play_restart').routeSessionId, run)
})

test('M1b 启动路径 other 仍可由首页接走，仅消费一次', t => {
  const s = start(t)
  s.launch('pages/unknown/index')
  assert.equal(s.files.get('cy_play_restart').uses, 1)
  assert.ok(restart.forward(s.app, s.wx))
  assert.equal(s.routes[1].url, '/pages/play/index')
  assert.equal(playRestart.enter(s.app, s.wx, {}).routeSessionId, run)
  assert.ok(!restart.forward(s.app, s.wx))
})

for (const e of [{ query: { scene: 'abc' } }, { query: { inviter: '42' } }, { query: { id: '42' } },
  { query: { inviteCode: 'x' } }, { query: { from: 'share' } }, { shareTicket: 't' },
  { scene: 1007 }, { scene: 1008 }, { scene: 1044 }, { scene: 1047 }, { scene: 1154 }]) {
  test('15 秒后扫码、邀请或分享不接续 ' + JSON.stringify(e), t => {
    const s = start(t)
    t.mock.timers.tick(15001)
    restart.launch(s.app, s.wx, { path: 'pages/index/index', ...e })
    assert.ok(!s.app._playRestart)
    assert.equal(s.files.size, 0)
    assert.equal(s.routes.length, 1)
  })
}

test('路径 other 实际加载成功也只回首页交接一次', t => {
  const s = start(t)
  let after
  s.wx.onAfterPageLoad = f => { after = f }
  s.wx.offAfterPageLoad = f => { assert.equal(f, after); after = null }
  s.launch('pages/pick/index')
  assert.equal(typeof after, 'function')
  after({ path: 'pages/pick/index' })
  assert.equal(after, null)
  assert.equal(s.routes[1].url, '/pages/index/index')
  assert.ok(restart.forward(s.app, s.wx))
  assert.equal(s.routes[2].url, '/pages/play/index')
  assert.equal(playRestart.enter(s.app, s.wx, {}).routeSessionId, run)
})

test('已发出接续，第二次首页加载不再跳，第一跳迟到的失败也不再回首页', t => {
  const s = start(t)
  s.launch()
  assert.ok(restart.forward(s.app, s.wx))
  assert.ok(!restart.forward(s.app, s.wx))
  assert.equal(s.app._playRestart, null)
  s.routes[1].fail()
  assert.equal(s.routes.length, 2)
})

for (const scene of [1007, 1047]) for (const missing of [false, true]) {
  test('交接 15 秒整，仅有原 scene ' + scene + (missing ? ' 缺页' : ' 首页') + '仍接续', t => {
    const s = start(t)
    t.mock.timers.tick(15000)
    const path = missing ? 'missing/entry' : 'pages/index/index'
    restart.launch(s.app, s.wx, { path, scene, query: {}, shareTicket: '' })
    assert.ok(restart.forward(s.app, s.wx, missing ? { path, query: {} } : undefined))
    assert.equal(s.routes[1].url, '/pages/play/index')
    assert.equal(playRestart.enter(s.app, s.wx, {}).routeSessionId, run)
  })
}

for (const e of [{ query: { scene: 'abc' } }, { query: { inviter: '42' } }, { query: { id: '42' } },
  { query: { playRecovery: '1000000' } }, { query: { other: '' } }, { shareTicket: 't' }, { referrerInfo: { appId: 'x' } }]) {
  test('15 秒内仍避让带参、分享票和外部来源 ' + JSON.stringify(e), t => {
    const s = start(t)
    restart.launch(s.app, s.wx, { path: 'pages/index/index', scene: 1007, ...e })
    assert.ok(!restart.forward(s.app, s.wx))
    assert.equal(s.files.size, 0)
  })
}

test('启动时未超 15 秒，真正缺页已超时，按原 scene 让路', t => {
  const s = start(t)
  restart.launch(s.app, s.wx, { path: 'gone', scene: 1008 })
  t.mock.timers.tick(15001)
  assert.ok(!restart.forward(s.app, s.wx, { path: 'gone' }))
  assert.equal(s.app._playRestart, null)
})

test('15 秒内不接管成功打开的分享页', t => {
  const s = start(t)
  let after
  s.wx.onAfterPageLoad = f => { after = f }
  s.wx.offAfterPageLoad = () => {}
  restart.launch(s.app, s.wx, { path: 'pages/template/index', scene: 1007 })
  if (after) after({ path: 'pages/template/index' })
  assert.equal(s.app._playRestart, null)
  assert.equal(s.routes.length, 1)
})

test('直接到游玩页的分享 scene 不享受首页例外', t => {
  const s = start(t)
  restart.launch(s.app, s.wx, { path: 'pages/play/index', scene: 1007, query: {} })
  assert.equal(s.app._playRestart, null)
  assert.equal(s.files.size, 0)
})

test('新分享票在缺页事件才到，15 秒内也不跳', t => {
  const s = start(t)
  restart.launch(s.app, s.wx, { path: 'gone', scene: 1047 })
  assert.ok(!restart.forward(s.app, s.wx, { path: 'gone', shareTicket: 'new' }))
  assert.equal(s.app._playRestart, null)
  assert.equal(s.routes.length, 1)
})

test('仅靠原 scene 暂存后，缺页才拿到旧 playRecovery 参数也不适用例外', t => {
  const s = start(t)
  restart.launch(s.app, s.wx, { path: 'gone', scene: 1007 })
  assert.ok(!restart.forward(s.app, s.wx, { path: 'gone', query: { playRecovery: '1000000' } }))
  assert.equal(s.app._playRestart, null)
})

for (const when of ['launch 后', 'matches 前']) test(when + '崩溃，第二次还能回同一站，落站才删除', t => {
  const s = start(t)
  s.launch()
  if (when === 'matches 前') {
    assert.ok(restart.forward(s.app, s.wx))
    assert.equal(s.play().nodeId, '31')
  }
  assert.equal(s.files.get('cy_play_restart')?.uses, 1)
  t.mock.timers.tick(110000)
  s.launch()
  assert.ok(restart.forward(s.app, s.wx))
  const r = s.play()
  assert.equal(r.routeSessionId, run)
  assert.equal(s.files.get('cy_play_restart').uses, 2)
  assert.equal(r.at, 1000000)
  restart.land(s.wx, r)
  assert.equal(s.files.size, 0)
  s.launch()
  assert.ok(!s.app._playRestart)
})

test('第二次仍崩，第三次启动不再接管', t => {
  const s = start(t)
  for (let i = 0; i < 2; i++) { s.launch(); assert.ok(s.play()) }
  s.launch()
  assert.ok(!restart.forward(s.app, s.wx))
  assert.equal(s.files.size, 0)
})

test('第一次的落站迟回不能删掉下次交接，重试不续期', t => {
  const s = start(t)
  s.launch()
  const first = s.play()
  t.mock.timers.tick(110000)
  s.launch()
  restart.land(s.wx, first)
  assert.equal(s.files.get('cy_play_restart').uses, 2)
  t.mock.timers.tick(10001)
  assert.ok(!restart.forward(s.app, s.wx))
})

test('落站 setData 回调前仍可接续，收到回调才清交接', t => {
  const s = start(t)
  s.launch()
  const saved = s.play()
  const cover = require('../../pages/play/utils/dice-cover').methods()
  const flow = require('../../pages/play/utils/story-continuous').methods
  let after
  global.wx = s.wx
  t.after(() => { delete global.wx })
  const page = { _restartNode: saved.nodeId, _restartTicket: saved, data: { sky: true, dice: { on: true }, nextNode: { nodeId: 31 } },
    _landAt: flow._landAt, createSelectorQuery() {}, setData(patch, cb) { Object.assign(this.data, patch); after = cb } }
  assert.ok(cover._diceTop.call(page, {}))
  assert.equal(page.data.chapterGameAnchor, 'nextSeat')
  assert.ok(s.files.has('cy_play_restart'))
  after()
  assert.equal(s.files.size, 0)
})
