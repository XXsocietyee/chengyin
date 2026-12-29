'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const boot = require('../../pages/play/utils/play-boot.js')
const paths = ['subpackageMember/signup/index', 'pages/topic/index/index']
const saved = { wx: global.wx, getApp: global.getApp, Page: global.Page }
test.after(() => Object.assign(global, saved))

function host(t, env, enabled = true) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 100 })
  let input, drop = 0, config
  const calls = [], data = {}, app = { globalData: data, getImgUrl: x => x, sendRequest(r) { calls.push(r) } }
  global.getApp = () => app
  global.Page = c => { config = c }
  global.wx = {
    getAccountInfoSync: () => ({ miniProgram: { envVersion: env } }),
    getStorageSync: k => k === 'cy_first_open' && enabled,
    getPerformance: () => ({ createObserver(fn) { input = fn; return { observe() {}, disconnect() { drop++ } } } }),
  }
  const tap = (n, id = 8, dice = true) => {
    const path = require.resolve('../../' + paths[n] + '.js')
    delete require.cache[path]; require(path)
    const wxml = fs.readFileSync(path.replace(/js$/, 'wxml'), 'utf8')
    const action = wxml.match(n ? /prep-cta.*?bindtap="(\w+)"/ : /class="wl-start .*?bindtap="(\w+)"/)[1]
    const item = { kind: 'topic', ownerId: id, wEnter: dice ? 'PAPER' : '', wKey: 'x', wGo: '开始游戏' }
    const page = { ...config, data: { ticketList: [item], currentSwiperTicket: 0, info: { id }, prep: { ready: true } },
      setData(p) { Object.assign(this.data, p) }, _glassFlip() {}, _ticketTarget: () => ({ url: '/pages/play/index' }), _enter: { go() {} } }
    page[action]({ currentTarget: { dataset: { index: 0, go: 1 } } })
  }
  return { data, calls, tap, feed: entries => input({ getEntries: () => entries }), dropped: () => drop }
}

for (const env of ['release', 'unknown', 'develop', 'trial']) test('首进开关关闭或非测试包不记 ' + env, t => {
  const h = host(t, env, !['develop', 'trial'].includes(env))
  h.tap(0)
  assert.equal(h.data.firstOpen, undefined)
})
test('票夹点入到首行：只留毫秒与固定标签，等阅读层回调且没有盖图', async t => {
  const h = host(t, 'trial')
  h.tap(0)
  assert.ok(h.data.firstOpen)
  const step = name => h.data.firstOpen.find(r => r.name === name)
  assert.equal(step('wallet').ms, 0)
  t.mock.timers.tick(71)
  h.feed([{ name: 'downloadPackage', packageName: 'Play', duration: 51, uri: 'PRIVATE' },
    { name: 'evaluateScript', moduleName: 'PRIVATE', duration: 12 }, { name: 'resourceTiming', uri: 'PRIVATE', duration: 4 }])
  assert.equal(step('downloadPackage').duration, 51)
  assert.equal(step('evaluateScript').duration, 12)
  const frames = []
  const p = { data: { loading: true, kitReady: true, dice: { on: true } },
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) frames.push(cb) },
    loadData() {}, _applyStoryVars() {}, _diceRead: async () => ({ code: 200, data: 'PRIVATE' }) }
  boot.boot(p)
  p.loadData(true)
  t.mock.timers.tick(33)
  p._applyStoryVars({ name: 'PRIVATE' })
  await p._diceRead('/api/play/check/run/state', 'GET', { topicId: 'PRIVATE' })
  assert.equal(step('nodesReady').ms - step('nodes').ms, 33)
  assert.ok(step('stateReady'))
  const flush = () => frames.splice(0).forEach(fn => fn())
  p.setData({ chapterFull: true, chapterParas: [{ kind: 'text', in: true, text: 'PRIVATE' }], order: 'gate', loading: false, enterIn: { on: true } })
  flush()
  p.setData({ order: 'read' }); flush()
  assert.ok(!step('firstLine'))
  p.setData({ enterIn: { on: false } })
  assert.ok(!step('firstLine'))
  t.mock.timers.tick(8); flush()
  assert.equal(step('firstLine').ms, 112)
  assert.ok(!JSON.stringify(h.data.firstOpen).includes('PRIVATE'))
  assert.deepEqual(h.calls, [])
  boot.left(p)
  assert.equal(h.dropped(), 1)
  assert.doesNotThrow(() => h.feed([]))
})
test('详情的准备按钮先打点，再做安全预检，退出后重进从头计时', t => {
  const h = host(t, 'develop')
  h.tap(1)
  assert.equal(h.calls[0].url, '/api/orient/safety/check')
  assert.equal(h.data.firstOpen[0].name, 'detail')
  t.mock.timers.tick(35)
  h.tap(0)
  assert.equal(h.data.firstOpen[0].name, 'wallet')
  assert.equal(h.dropped(), 1)
})
test('分开量正文提交到回调、章名第一次没回、坐稳和首行后才接上的骰子', t => {
  const h = host(t, 'trial')
  h.tap(1)
  const order = require('../../pages/play/utils/play-order.js').methods
  const frames = [], seen = name => h.data.firstOpen.find(r => r.name === name)
  let n = 0, first
  const p = {
    ...order, data: { kitGrace: true, sky: true, chapterPrior: [{}], dice: { on: true }, order: 'gate' },
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) frames.push(cb) },
    createSelectorQuery() {
      let send
      return { select() { return this }, boundingClientRect(cb) { send = cb; return this },
        exec() { if (++n === 1) first = send; else send({ top: n === 2 ? 200 : 100, height: 30 }) } }
    },
  }
  boot.boot(p)
  const flush = () => frames.splice(0).forEach(fn => fn())
  p.setData({ chapterFull: true, chapterParas: [{ kind: 'text', text: 'PRIVATE', in: true }] },
    () => p._orderSpot(() => p.setData({ order: 'read' }), 1000))
  t.mock.timers.tick(130); flush()
  for (let i = 0; i < 11; i++) t.mock.timers.tick(40)
  flush()
  assert.equal(p.data.order, 'read', '第一轮量不到，重定位后重新量，连续两次相同才能露出')
  assert.equal(n, 4)
  assert.equal(seen('paragraphFrame').ms - seen('paragraphs').ms, 130)
  assert.ok(seen('spotSilent') && seen('spotStable') && seen('firstLine'))
  first({ height: 10, top: 5 })
  p.setData({ 'dice.ready': true })
  t.mock.timers.tick(50); flush()
  assert.ok(seen('diceReady').ms >= seen('firstLine').ms)
  assert.equal(seen('diceFrame').ms - seen('diceReady').ms, 50)
  assert.ok(!JSON.stringify(h.data.firstOpen).includes('PRIVATE'))
  boot.left(p)
})

test('颂歌不启用', t => {
  const h = host(t, 'develop')
  h.tap(1, 9920001)
  assert.equal(h.data.firstOpen, undefined)
})
test('字体开始和完成分开计时，失败仍可读系统字', async t => {
  const h = host(t, 'develop')
  h.tap(0)
  const fonts = require('../../pages/playrun/core/fonts.js')
  const pending = fonts.loadFonts('paper')
  const labels = () => h.data.firstOpen.map(r => r.name)
  assert.ok(labels().includes('fonts'))
  assert.ok(!labels().includes('fontFallback'))
  assert.deepEqual(await pending, [null, null])
  assert.ok(labels().includes('fontFallback'))
  assert.ok(!labels().includes('fontsReady'))
  h.data._firstClock.stop()
})
test('普通主题票也从点开始游戏起计，连续提交两帧不能用旧回调冒充已露字', t => {
  const h = host(t, 'trial')
  h.tap(0, 8, false)
  assert.equal(h.data.firstOpen?.[0]?.name, 'wallet')
  const frames = []
  const p = { _maybeLeg() {}, data: { kitReady: true, chapterFull: true, order: 'gate', chapterParas: [{ kind: 'text', in: true, text: '正文' }] },
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) frames.push(cb) } }
  boot.boot(p)
  p.setData({ chapterGate: { show: false } }, () => {})
  p.setData({ order: 'read' })
  frames.shift()()
  assert.ok(!h.data.firstOpen.some(r => r.name === 'firstLine'))
  frames.shift()()
  assert.ok(h.data.firstOpen.some(r => r.name === 'firstLine'))
  p._maybeLeg()
  assert.ok(!h.data.firstOpen.some(r => r.name === 'mapReady'))
  p._flyTold = true
  p._maybeLeg()
  assert.equal(h.data.firstOpen.at(-1).name, 'mapReady')
  boot.left(p)
})
