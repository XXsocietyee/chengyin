'use strict'
// map2：合成站点，离线走真实入口、绘图和演出时钟。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { playOf } = require('../../../pages/playrun/story/passport-play.js')
const { drawRoute } = require('../../../pages/playkit/utils/route-still.js')
const flush = () => new Promise((r) => setImmediate(r))
const nodes = (sign) => [1, 2, 3, 4].map((i) => ({ nodeId: i, name: i < 4 ? 'S' + i : 'HIDDEN', lat: 1 + i / 100, lng: 2 + sign * (i % 2) / 100, done: i < 3, address: 'PRIVATE', picUrl: 'EXTRA' }))
const put = function (o, cb) {
  for (const [path, v] of Object.entries(o)) {
    const a = path.split('.'), key = a.pop()
    a.reduce((d, k) => d[k], this.data)[key] = v
  }
  if (cb) cb()
}
const ctx = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: () => ({ width: 14 }) }, { get: (o, k) => o[k] || (() => ({ addColorStop() {} })) })
const canvas = (o) => ({ ...o, getContext: () => ctx })
global.getApp = () => ({ getAuthorization: () => false })
global.wx = { getStorageSync: () => '', getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568, pixelRatio: 2 }), createOffscreenCanvas: canvas }
const proto = module.constructor.prototype, compile = proto._compile
proto._compile = function (src, file) {
  return compile.call(this, /\/(dice-run|dice-map)\.js$/.test(file) ? 'require.async = async id => require(id);' + src : src, file)
}
const card = require('../../../subpackagePass/run-passport/lib/card.js')
const { methods } = require('../../../pages/play/utils/dice-map.js')
const dice = require('../../../pages/play/utils/dice-run.js').methods()
proto._compile = compile

test('离线大地图保留实际方向，未到站只留编号，坏坐标回示意图', () => {
  const draw = (stops, project = true) => drawRoute(ctx, { project, w: 400, h: 440, pad: { top: 58, bottom: 62 }, look: 'survival', stops }).spots
  const a = draw(nodes(1)), b = draw(nodes(-1))
  assert.ok(a[0].x > a[1].x && b[0].x < b[1].x)
  assert.deepEqual(draw(nodes(1), false), draw(nodes(-1), false))
  assert.deepEqual(draw(nodes(1).map((n) => ({ ...n, lat: 91 }))), draw(nodes(1).map(() => ({}))))
  const ns = nodes(1), p = { ...methods(), data: { dice: { on: true }, storyLeg: {}, nodes: ns, nextNode: ns[2], fmNodes: ns }, setData: put, onDiceFeel() {}, _flushTrail() {} }
  p._diceMapOpen()
  p._mapPin({ detail: { nodeId: 4 } })
  assert.doesNotMatch(JSON.stringify(p.data.dice.map), /PRIVATE|HIDDEN|EXTRA/)
  assert.equal(p.data.dice.map.lat, null)
})

test('断网导出超时释放画布，重开可重试，关图后迟到的失败不弹层', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const jobs = [], ns = nodes(1)
  let pop = 0
  global.wx.canvasToTempFilePath = (o) => jobs.push(o)
  const p = { ...methods(), data: { dice: { on: true, look: 'paper' }, chrome: { contentTop: 80 }, netOff: true, nodes: ns, nextNode: ns[2] },
    setData: put, onDiceFeel() {}, _flyUnder: () => ({}), openMapPopup() { pop++ }, closeStoryMap() { this.setData({ storyMap: false, 'dice.map': null }) } }
  p._diceMapOpen(); await flush()
  t.mock.timers.tick(3000); await flush()
  assert.equal(pop, 1)
  assert.equal(jobs[0].canvas.width, 0)
  p._diceMapOpen(); await flush()
  jobs[1].success({ tempFilePath: 'new' }); await flush()
  assert.equal(p.data.dice.map.art, 'new')
  assert.equal(p.data.dice.map.spots[3].name, '')
  p.data.nodes = nodes(-1); p._diceMapSync(); await flush()
  assert.equal(p.data.dice.map.art, undefined)
  p.closeStoryMap(); jobs[2].fail(); await flush()
  assert.equal(pop, 1)
  assert.equal(p.data.dice.map, null)
})

test('演出掉到 5 帧仍按时结束，停住后重建画布能收回且不重复通知', (t) => {
  let spec, frame, now = 0
  global.Component = (v) => { spec = v }
  require('../../../pages/playkit/components/run-map/index.js')
  delete global.Component
  t.mock.method(Date, 'now', () => now)
  const sent = [], job = { raf: 0, t: 0, clk: 0, out: -1, again: true, held: [], pics: [], sheets: [], canvas: { requestAnimationFrame(f) { frame = f; return 1 } } }
  const c = { ...spec.methods, data: { data: {} }, _job: job, setData: put, triggerEvent: (k, d) => sent.push(k === 'act' ? d.payload.step : k) }
  const film = { ms: 4620, frame() {}, pace() {}, stay() {}, fill: async () => false, off() {}, gone() {} }
  c._up(job, film)
  const tick = (n) => { for (let i = 0; i < n; i++) { now += 200; frame() } }
  tick(24)
  assert.deepEqual(sent, ['done'])
  const restored = c._job = { ...job, raf: 0, film: null }
  c._up(restored, film)
  c._leave(restored)
  tick(6)
  assert.deepEqual(sent, ['done', 'gone'])
  assert.equal(c._job, null)
})

const ordinary = require('../../../subpackagePass/run-passport/lib/any-page.js')
const book = { sumOf: () => ({}), gotOf: () => ({}) }
function setup(isDice) {
  const p = {
    ...dice, _diceKit: { playOf }, _runPanels: { run: { enabled: true, sessionId: 17, phase: 'RUN' } }, _routeState: { sessionId: '17' },
    data: { topicId: 9, topicName: '样例', routeSessionId: '17', themeBag: { sessionId: '17' }, nodes: nodes(1), dice: { on: isDice, page: {}, look: 'paper' } },
    setData: put, onDiceFeel() {}, _diceStage: { data: { run: { sessionId: '17' } }, tell() {} }, _diceTell(name) { this.data.dice.scene = name },
    _reviewDistanceKm() {}, _reviewOrderedNodes() {}, _runElapsedSeconds() {}, loadFinishResult: async () => null,
  }
  p.data.nodes[2] = { nodeId: 3, name: 'SKIP', done: true, skipped: true }
  const close = () => {
    p.data.dice.scene = 'story'
    if (p._passJob) { p._passJob.free(); p._passJob = null }
  }
  const open = async () => {
    if (isDice) p.onDiceBook()
    else {
      const job = p._passJob = { kind: 'open', live: () => job === p._passJob }
      const show = await ordinary.read(p, job, { book })
      show()
    }
    await flush()
  }
  return { p, open, close, value: () => isDice ? p.data.dice.page.passport.play : p.data.pass.data.trips[0] }
}
for (const isDice of [false, true]) {
  const name = isDice ? '掷骰' : '普通'
  test(name + '中途：按原页面取卡，失败重试，成功才标当前局和实际站数', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { p, open, close, value } = setup(isDice)
    const replies = ['', 'wrong-size', 'pic']
    t.mock.method(card, 'mark', (im, url) => url === 'wrong-size' ? { spots: [1, 2, 3] } : im)
    const spy = t.mock.method(card, 'cardOf', async () => replies.length ? replies.shift() : 'pic')
    await open()
    assert.ok(!value().card)
    t.mock.timers.tick(1000); await flush()
    assert.ok(!value().card)
    close()
    await open()
    assert.equal(spy.mock.calls.length, 3)
    assert.equal(spy.mock.calls[1].arguments[0], p)
    assert.deepEqual(value().card, { url: 'pic', title: '样例', routeCardScope: { doneOnly: true, sessionId: '17', done: 2 } })
    assert.doesNotMatch(JSON.stringify(value()), /HIDDEN|SKIP/)
    close()
    p.data.nodes[3].done = true
    await open()
    assert.equal(value().card.routeCardScope.done, 3)
    close()
  })

  test(name + '中途：缺局号、场次不符、进度变化、关书再开均拒绝旧图', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const waiting = []
    t.mock.method(card, 'cardOf', () => new Promise((resolve) => waiting.push(resolve)))
    for (const change of ['missing', 'mismatch', 'session', 'progress', 'same-count', 'reopen', ...(isDice ? ['model'] : [])]) {
      const { p, open, close, value } = setup(isDice)
      if (change === 'missing') { p._routeState.sessionId = p._runPanels.run.sessionId = '' }
      if (change === 'mismatch') p.data.routeSessionId = '18'
      await open()
      if (change === 'session') p._routeState.sessionId = '18'
      if (change === 'model') p._diceStage.data.run.sessionId = '18'
      if (change === 'progress') p.data.nodes[3].done = true
      if (change === 'same-count') p.data.nodes[1].lng += 1
      if (change === 'reopen') { close(); await open() }
      if (change === 'missing' || change === 'mismatch') assert.equal(waiting.length, 0)
      else { waiting.shift()('stale'); await flush() }
      assert.ok(!value().card, change)
      close()
      for (const give of waiting.splice(0)) give('')
      await flush()
    }
  })
}
test('掷骰完结态保留原图片字段，不加中途标记', async (t) => {
  const { p, value } = setup(true)
  p._runPanels.run.phase = 'DONE'
  p._diceBookMore = () => { p._bookCard = { url: 'done', title: p.data.topicName } }
  const spy = t.mock.method(card, 'cardOf', async () => 'unexpected')
  p._diceBook(); await flush()
  assert.equal(spy.mock.calls.length, 0)
  assert.deepEqual(value().card, { url: 'done', title: '样例' })
})

for (const isDice of [false, true]) {
  test('跟进：' + (isDice ? '掷骰' : '普通') + '取卡剔除两种跳过，已到站改为跳过时丢弃旧图', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { p, open, close, value } = setup(isDice)
    const ns = p.data.nodes, pending = []
    ns[1].completionMode = 'SKIPPED'
    t.mock.method(card, 'cardOf', () => new Promise((resolve) => pending.push(resolve)))
    await open()
    pending.shift()('one'); await flush()
    assert.deepEqual(value().card.routeCardScope, { doneOnly: true, sessionId: '17', done: 1 })
    assert.doesNotMatch(JSON.stringify(value()), /S2|SKIP|HIDDEN/)
    close()
    await open()
    ns[1].lng += 1
    pending.shift()('same'); await flush()
    assert.equal(value().card.url, 'same')
    close()
    await open()
    ns[0].completionMode = 'skipped'
    pending.shift()('stale'); await flush()
    assert.ok(!value().card)
    close()
  })
}

test('跟进：大地图的跳过站不标已到、不露站名或导航', () => {
  const ns = nodes(1)
  ns[0].completionMode = 'SKIPPED'
  ns[1].skipped = true
  const fmNodes = ns.map((n) => ({ nodeId: n.nodeId, state: n.done ? 'completed' : 'restricted' }))
  const p = { ...methods(), data: { dice: { on: true }, storyLeg: {}, nodes: ns, nextNode: ns[2], fmNodes },
    setData: put, onDiceFeel() {}, _flushTrail() {} }
  p._diceMapOpen()
  assert.ok(p.data.fmNodes.every((n) => n.state !== 'completed'))
  assert.equal(fmNodes[0].state, 'completed', '不改宿主的原始图钉对象')
  for (const nodeId of [1, 2]) {
    p._mapPin({ detail: { nodeId } })
    assert.doesNotMatch(JSON.stringify(p.data.dice.map), /去过了|到了|S1|S2|PRIVATE/)
    assert.equal(p.data.dice.map.name, '已跳过')
    assert.equal(p.data.dice.map.lat, null)
  }
  let stops
  p._diceFlatPaint = (list) => { stops = list }
  p.data.netOff = true
  p._diceMapSync()
  assert.deepEqual(stops.map((n) => n.state), ['todo', 'todo', 'next', 'todo'])
  assert.deepEqual(stops.map((n) => n.name), ['', '', 'S3', ''])
  ns[0].completionMode = 'SOLVED'
  p._diceMapSync()
  assert.equal(stops[0].state, 'done')
})

test('跟进：断网只留可点罗盘，打开离线图，复网恢复正常到站', (t) => {
  const wx = global.wx
  const w = require('./kit.js').open({ data: { flowCompass: { state: 'here' } },
    page: { ...methods(), setData: put, openStoryMap() { this._diceMapOpen() }, _diceFlatPaint() {} } })
  t.after(() => { w.close(); global.wx = wx })
  w.go(100)
  assert.equal(w.mode, 'open')
  w.d.netOff = true
  w.c.act('next-here')  // 离线通知刚到，上一帧的按钮还在
  w.go(200)
  assert.deepEqual([w.mode, w.card.off], ['dial', false])
  w.c.act('next-here')
  assert.equal(w.did('到站'), 0)
  w.c.act('next-dial')
  assert.ok(w.d.storyMap && w.d.dice.map.flat)
  assert.equal(w.did('小地图'), 0)
  w.go(100)
  assert.ok(w.card.off)
  w.d.storyMap = w.d.netOff = false
  w.d.dice.map = null
  w.go(100)
  w.c.act('next-dial')
  assert.deepEqual([w.mode, w.card.s, w.card.off], ['open', 'near', false])
  w.c.act('next-here')
  assert.equal(w.did('到站'), 1)
})
