'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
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
  restart.save(wx, scope, '31', '22')
  const request = routes[0]
  const launch = (path = 'pages/index/index') => restart.launch(app, wx, { path })
  const play = () => restart.enter(app, wx, { playRecovery: '1000000' })
  return { app, wx, routes, files, request, launch, play }
}

test('path 生效，游玩页直接接到局号，已删除凭据，重复进入不能重放', t => {
  const s = start(t)
  assert.equal(s.request.path, 'pages/play/index?playRecovery=1000000')
  s.launch('pages/play/index')
  assert.equal(s.files.size, 0)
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
  assert.equal(restart.fromHome(s.app, s.wx), true)
  assert.equal(s.routes[1].url, '/' + s.request.path)
  assert.equal(s.files.size, 0)
  assert.ok(!restart.fromHome(s.app, s.wx))
  assert.equal(s.app._playRestart, null)
  s.routes[1].fail()
  assert.equal(s.routes[2].url, '/pages/index/index')
  assert.ok(!restart.fromHome(s.app, s.wx))
})

for (const name of ['换号', '过期', '跨入口', '撤销同意', '重启失败']) test(name + '不自动接续', t => {
  const s = start(t)
  if (name === '换号') s.app.getUserID = () => '10'
  if (name === '过期') t.mock.timers.tick(120001)
  if (name === '撤销同意') s.app.getUsageConsent = () => ({ granted: () => false })
  if (name === '重启失败') s.request.fail()
  s.launch(name === '跨入口' ? 'pages/topic/index/index' : undefined)
  assert.ok(!restart.fromHome(s.app, s.wx))
  assert.equal(s.routes.length, 1)
  assert.equal(s.files.size, 0)
})
test('两分钟整同账号允许，跳转中换号则回首页', t => {
  const s = start(t)
  t.mock.timers.tick(120000)
  s.launch()
  assert.ok(restart.fromHome(s.app, s.wx))
  s.app.getUserID = () => '10'
  assert.ok(!s.play())
  assert.equal(s.routes.at(-1).url, '/pages/index/index')
})

test('同局有效才接续。结束、换局、断网、未报名均回首页，绝不重开', t => {
  const s = start(t)
  s.launch()
  const saved = s.play()
  const d = { activityId: '11', topicId: '2', runKey: run, routeState: { status: 'ACTIVE', sessionId: run }, nodes: [{ nodeId: 31, done: false }] }
  const check = data => restart.matches(saved, { code: 200, data })
  assert.equal(check(d), true)
  assert.equal(check({ ...d, routeState: { sessionId: run, status: 'COMPLETED' } }), false)
  assert.equal(check({ ...d, runKey: '4' }), false)
  assert.equal(check({ ...d, routeState: { sessionId: '4', status: 'ACTIVE' } }), false)
  assert.equal(check({ ...d, registered: false }), false)
  assert.equal(check({ ...d, nodes: [{ nodeId: 31, done: true }] }), false)
  assert.equal(check({ ...d, playable: false }), false)
  assert.equal(check({ ...d, savedAt: 1 }), false)
  assert.equal(restart.matches(saved, { code: 200, httpFail: true, data: d }), false)
  assert.equal(restart.matches(saved, { code: 200, netFail: true, data: d }), false)
})

test('用户主动打开另一局或收到邀请，旧记录不能截走入口', t => {
  const s = start(t)
  restart.launch(s.app, s.wx, { path: 'pages/play/index', query: { topicId: '3' } })
  assert.equal(s.app._playRestart, null)
  restart.save(s.wx, { memberId: '9', activityId: '11', routeSessionId: run }, '31')
  s.app.pendingPlayerInvite = { topicId: '3' }
  s.launch()
  assert.ok(!restart.fromHome(s.app, s.wx))
  assert.equal(s.files.size, 0)
})
