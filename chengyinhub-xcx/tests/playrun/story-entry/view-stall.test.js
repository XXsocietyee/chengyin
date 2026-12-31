'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const resume = require('../../../pages/play/utils/story-resume')
const quiz = require('../../../pages/playrun/story/quiz').methods({ resume, passed: k => !!k.passed })
const cover = require('../../../pages/play/utils/dice-cover').methods()

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000000 })
  const store = new Map(), calls = [], queries = [], scope = { memberId: '3', topicId: '4', routeSessionId: '99' }
  global.wx = { getDeviceInfo: () => ({ platform: 'android' }),
    getStorageSync: key => structuredClone(store.get(key)),
    setStorageSync: (key, value) => store.set(key, structuredClone(value)),
    removeStorageSync: key => store.delete(key) }
  t.after(() => { delete global.wx })
  const page = { ...quiz, _runStarted: true, renderer: 'skyline', data: { dice: { on: true }, chapterParas: [{ nodeId: 12, kind: 'game' }], nodes: [{ nodeId: 12 }] },
    _runSessionScope: () => ({ ...scope }), _isPlayAccountCurrent: () => true,
    createSelectorQuery() {
      return { select(sel) { this.sel = sel; return this }, boundingClientRect() { return this },
        exec(cb) { queries.push({ sel: this.sel, cb }) } }
    },
    selectComponent: () => ({ _snapshot: () => calls.push('draft') }),
    _persistRunSession: keep => { assert.equal(keep, true); calls.push('clock'); return true },

    _landAt: id => calls.push(id), _landCurrent: () => calls.push('top'),
  }
  wx.restartMiniProgram = ({ path }) => calls.push(path)
  const enter = () => page._quizWatch(page._quizNow = { nodeId: '12', up: true })
  const tick = (n = 5000) => { while (n > 0) { t.mock.timers.tick(Math.min(250, n)); n -= 250 } }
  return { enter, page, queries, tick, scope, store, calls }
}

test('两轮都不回，断网也先存稿、保留提交编号和欠站，回来只定位一次', t => {
  const { enter, page, queries, tick, scope, calls } = setup(t)
  page.data.netOff = true
  const saved = { openNodeId: '12', owe: '12', questionEntries: [{ entryId: 'a' }], questionOpen: { openId: 'b' } }
  resume.patch(scope, saved)
  enter(); tick(2499)
  assert.deepEqual(queries.map(q => q.sel), ['.play', '#lookTx'])
  tick(1); assert.equal(queries.length, 4); tick(2499)
  assert.deepEqual(calls, [])
  tick(1)
  assert.deepEqual(calls, ['draft', 'clock', 'pages/index/index'])
  const after = resume.read(scope)
  for (const k of Object.keys(saved)) assert.deepEqual(after[k], saved[k])
  page._restartNode = wx.getStorageSync('cy_play_restart').nodeId
  assert.equal(cover._diceTop.call(page, after), true)
  assert.equal(calls.at(-1), 'chapter-game-12')
  assert.ok(!page._restartNode)
  queries[0].cb([]); tick()
  assert.equal(calls.length, 4)
})
for (const delay of [0, 2000, 3600]) test('一条查询在 ' + delay + 'ms 回来就不自救', t => {
  const { enter, queries, tick, calls } = setup(t)
  enter(); tick(delay); queries[1].cb(null); tick(2999)
  assert.deepEqual(calls, [])
  assert.equal(queries.length, delay < 2500 ? 2 : 4)
  tick(1); assert.equal(queries.at(-1).sel, '.play')
  assert.equal(queries.length, delay < 2500 ? 3 : 5)
})
test('后台快速往返、换局、脚本卡住、卸载均不算画面停住', t => {
  const { enter, queries, tick, page, calls, scope } = setup(t)
  enter(); tick(2500); page._stopViewCheck(); tick()
  enter(); scope.routeSessionId = '100'; tick()
  enter(); t.mock.timers.tick(4900); tick()
  enter(); page._quizQuit(); tick()
  assert.deepEqual(calls, [])
  assert.ok(queries.length >= 10)
})
test('同局十分钟两次，跨实例限次，超出窗口再允许，旧查询不取消新检查', t => {
  const { enter, tick, page, calls, queries } = setup(t)
  enter(); enter(); queries[0].cb([]); tick()
  const next = { ...page }
  for (let n = 0; n < 2; n++) { next._quizWatch(next._quizNow = { nodeId: '12', up: true }); tick() }
  const count = () => calls.filter(c => c.startsWith('pages/')).length
  assert.equal(count(), 2)
  assert.equal(wx.getStorageSync('cy_play_view_stalls'), 3)
  t.mock.timers.tick(600000); enter(); tick()
  assert.equal(count(), 3)
})
test('非安卓、预览均不发查询，写盘失败不重开', t => {
  const { enter, tick, page, queries, calls } = setup(t)
  page.data.isPreview = true; enter()
  page.data.isPreview = false; wx.getDeviceInfo = () => ({ platform: 'ios' }); enter()
  assert.equal(queries.length, 0)
  wx.getDeviceInfo = () => ({ platform: 'android' })
  wx.setStorageSync = () => { throw new Error('full') }
  enter(); tick()
  assert.ok(queries.length)
  assert.ok(!calls.some(c => c.startsWith('pages/')))
})

test('草稿写盘失败必须可重试，同一手势不能被当成已保存', t => {
  const { enter, page, tick, calls, store } = setup(t)
  const draft = require('../../../pages/playrun/components/q-shell/draft').open({
    draftKey: 'test:q', node: '12', kit: { sessionId: 1, type: 'qa' }
  }, 'choice')
  const write = wx.setStorageSync
  wx.setStorageSync = (k, v) => { if (k === 'test:q') throw new Error('full'); write(k, v) }
  tick(3000) // 已结束的告警仍需在真正重启前释放资源。
  page.selectComponent = () => ({ _snapshot: () => draft.save({ on: [1] }) })
  enter(); tick()
  assert.deepEqual(calls, [])
  wx.setStorageSync = write
  enter(); tick()
  assert.deepEqual(store.get('test:q')[0].state.on, [1])
  assert.equal(calls.at(-1), 'pages/index/index')
})

test('没有重启接口也落盘，不扣次数，不降级换页。场次只带业务入口', t => {
  const { enter, page, scope, tick, calls } = setup(t)
  scope.activityId = '5'
  page.data.regId = '13'
  page.options = { inviteCode: 'never-replay', layer: 'scoring' }
  const restart = wx.restartMiniProgram
  delete wx.restartMiniProgram
  enter(); tick()
  assert.deepEqual(calls, ['draft', 'clock'])
  assert.ok(!resume.read(scope).rescues)
  wx.restartMiniProgram = restart
  enter(); tick()
  assert.equal(calls.at(-1), 'pages/index/index')
  assert.deepEqual(wx.getStorageSync('cy_play_restart').options, { activityId: '5', registrationId: '13' })
  assert.equal(resume.read(scope).rescues.length, 1)
})

test('内存告警后先把交接写稳，再释放故事图、题面、宠物并重启', t => {
  const { enter, page, tick, calls, store } = setup(t)
  const app = { globalData: {} }
  global.getApp = () => app
  require('../../../pages/playkit/utils/play-memory').onWarn({ level: 10 })
  t.after(() => { delete global.getApp })
  tick(3000) // 已结束的告警仍需在真正重启前释放资源。
  page.selectComponent = () => ({ _snapshot: () => calls.push('draft'), releaseForRestart() { calls.push('shell') } })
  page._imgSleep = on => { if (on) calls.push('sleep') }
  page._flyFree = () => { calls.push(store.has('cy_play_restart') ? 'images' : 'too early') }
  page._quizQuit = () => calls.push('quiz')
  page._diceStage = { _dice: { drop: () => calls.push('stage') }, selectComponent: sel => sel === '#pet' ? { _drop: () => calls.push('pet') } : null }
  enter(); tick()
  assert.deepEqual(calls.slice(0, 2), ['draft', 'clock'])
  assert.deepEqual(calls.slice(2, -1).sort(), ['images', 'pet', 'quiz', 'shell', 'sleep', 'stage'])
  assert.equal(calls.at(-1), 'pages/index/index')
})

for (const renderer of ['skyline', 'webview']) test(renderer + ' 首查先回后停，每三秒查一次，两次都不回才自救', t => {
  const { page, enter, tick, calls, queries } = setup(t)
  page.renderer = renderer
  enter()
  queries[0].cb([])
  tick(2999)
  assert.equal(queries.length, 2)
  tick(1)
  assert.equal(queries.length, 3)
  tick(3000)
  assert.equal(queries.length, 4)
  tick(2999)
  assert.deepEqual(calls, [])
  tick(1)
  assert.deepEqual(calls, ['draft', 'clock', 'pages/index/index'])
  queries[2].cb([])
  tick(12000)
  assert.equal(queries.length, 4)
})

test('一次未回后恢复，迟到的首查不能替下一轮报平安，退题停止', t => {
  const { page, enter, tick, calls, queries } = setup(t)
  enter(); queries[0].cb([]); tick(6000)
  queries[3].cb([]); tick(3000)
  queries[1].cb([]); tick(3000)
  assert.equal(queries.length, 6)
  assert.deepEqual(calls, [])
  page._quizNow = null
  tick(12000)
  assert.equal(queries.length, 6)
  assert.deepEqual(calls, [])
})

test('系统框、内存告警与后台期间不累计超时，解除后仍检测', t => {
  const { page, enter, tick, calls, queries } = setup(t)
  const globalData = {}
  global.getApp = () => ({ globalData })
  t.after(() => { delete global.getApp })
  enter(); queries[0].cb([]); tick(6000)
  page._systemUiCover = 1; tick(9000)
  assert.equal(queries.length, 4)
  page._systemUiCover = 0; tick(6000)
  globalData.memWarn = { at: Date.now(), n: 1 }; tick(6000)
  assert.deepEqual(calls, [])
  page._themeHidden = true; tick(12000)
  assert.deepEqual(calls, [])
  page._themeHidden = false; enter(); queries.at(-1).cb([]); tick(9000)
  assert.equal(calls.at(-1), 'pages/index/index')
})
