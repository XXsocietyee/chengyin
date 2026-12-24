'use strict'
// r17g(隐私 P1,Redmi 真机):游玩页「···」里点「自动记录足迹」→ 开启定位 → 两枚开关一起亮,再点哪一枚都关不掉,定位一直读到离开游玩页。
// 规则:点哪一行只动哪一行;开着的点一下当场关;两行都关 → stopLocationUpdate + offLocationChange,之后不再自己读。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')
const PLAY = path.join(ROOT, 'pages/play/index.js'), TRACKER = path.join(ROOT, 'utils/location/bg-tracker.js')
const wxml = ['index', 'play-tools'].map((f) => fs.readFileSync(path.join(ROOT, 'pages/play/' + f + '.wxml'), 'utf8')).join('\n')
const HERE = { latitude: 31.2, longitude: 121.4, accuracy: 10 }

/** 真页面 + 真 bg-tracker,只有 wx 是假的;listeners 是还挂着的持续定位监听 */
function phone(store = {}, run = '9001') {
  const log = { asks: [], reads: [], starts: 0, stops: 0, listeners: new Set(), toasts: [] }
  global.getApp = () => ({ globalData: {}, getUserID: () => 7, sendRequest() {} })
  global.getCurrentPages = () => []
  global.wx = {
    getStorageSync: (k) => (k in store ? structuredClone(store[k]) : ''), setStorageSync(k, v) { store[k] = structuredClone(v) }, removeStorageSync(k) { delete store[k] },
    getStorageInfoSync: () => ({ keys: Object.keys(store) }), getSystemInfoSync: () => ({}), getWindowInfo: () => ({}), setKeepScreenOn() {}, vibrateShort() { log.buzz = (log.buzz || 0) + 1 },
    showToast: (o) => log.toasts.push(o.title), showModal: (o) => log.asks.push(o), getLocation: (o) => log.reads.push(o),
    getSetting: (o) => o.success({ authSetting: { 'scope.userLocation': true } }),
    startLocationUpdate(o) { log.starts++; o.success() }, stopLocationUpdate(o) { log.stops++; o.success() },
    onLocationChange: (f) => log.listeners.add(f), offLocationChange: (f) => log.listeners.delete(f),
  }
  let def; const prev = global.Page
  global.Page = (d) => { def = d }
  try { for (const f of [TRACKER, PLAY]) delete require.cache[f]; require(PLAY) } finally { global.Page = prev }
  const page = Object.assign({}, def, { data: structuredClone(def.data), selectComponent: () => null })
  page.setData = function (patch, cb) {
    for (const [key, value] of Object.entries(patch)) { const q = key.split('.'); let t = this.data; q.slice(0, -1).forEach((k) => { t = t[k] || (t[k] = {}) }); t[q.at(-1)] = value }
    if (cb) cb.call(this)
  }
  Object.assign(page.data, { topicId: 31, mode: 1, merchantCount: 0, nodes: [], nextNode: null })
  Object.assign(page, { _playOwner: '7', _playDisposed: false, rebuild() {}, _runSessionScope: () => ({ memberId: '7', activityId: '', topicId: 31, routeSessionId: run }) })
  for (const m of ['restoreGuardAppeal', '_syncCommunityEntry', '_startThemePoll', '_flushTrail', '_startZeroHpTimer', '_resetPackFx', 'loadData', '_consumePendingStart']) page[m] = () => {}
  const h = { page, log, store }
  // 行上的点按:从真 wxml 里取这一行的 data-t 与处理函数,和手机上一样只有 currentTarget.dataset
  h.tap = (label) => {
    const row = wxml.match(new RegExp('bindtap="(\\w+)" aria-role="button" aria-label="' + label + '[^>]*?data-t="(\\w+)"'))
    page[row[1]]({ type: 'tap', currentTarget: { dataset: { t: row[2] } } })
  }
  h.on = () => { const f = (label) => { // 真 wxml 里开关的 class 表达式
    const expr = wxml.match(new RegExp('class="dsw \\{\\{(.+?)\\}\\}" aria-role="switch" aria-checked="[^"]+" aria-label="' + label))[1]
    return new Function('d', 'with (d) { return (' + expr + ') }')(page.data) === 'is-on' }; return [f('自动记录足迹'), f('到点提醒')] }
  h.answer = (yes) => log.asks.at(-1).success({ confirm: yes, cancel: !yes })
  h.agree = () => { h.answer(true); log.reads.at(-1).success(HERE) }
  h.move = (loc) => [...log.listeners].forEach((f) => f(Object.assign({}, HERE, loc)))
  h.running = () => require(TRACKER).isRunning()
  return h
}
const TRAIL = '自动记录足迹', REMIND = '到点提醒'

test('真机原路径:先「暂不开启」一次,再点足迹 → 开启定位:只有足迹亮;再点足迹当场关,持续定位停、监听摘掉', () => {
  const h = phone()
  h.tap(REMIND); h.answer(false); assert.deepEqual(h.on(), [false, false]); assert.equal(h.log.reads.length, 0)
  h.tap(TRAIL); h.agree()
  assert.deepEqual(h.on(), [true, false]); assert.equal(h.log.listeners.size, 1); assert.equal(h.running(), true)
  h.tap(TRAIL)
  assert.deepEqual(h.on(), [false, false]); assert.equal(h.log.stops, 1); assert.equal(h.log.listeners.size, 0); assert.equal(h.running(), false)
  assert.equal(h.page._loc, null)
})

test('点到点提醒只开到点提醒;另一枚再开不用再问、不重复开定位', () => {
  const h = phone(); h.tap(REMIND); h.agree(); assert.deepEqual(h.on(), [false, true])
  h.tap(TRAIL); assert.deepEqual(h.on(), [true, true])
  assert.equal(h.log.asks.length, 1); assert.equal(h.log.reads.length, 1); assert.equal(h.log.starts, 1)
})

for (const [first, second] of [[TRAIL, REMIND], [REMIND, TRAIL]]) test('两枚都开着:关「' + first + '」另一枚不动、定位还在;再关另一枚才停', () => {
  const h = phone(); h.tap(first); h.agree(); h.tap(second); assert.deepEqual(h.on(), [true, true])
  h.tap(first); assert.deepEqual(h.on(), first === TRAIL ? [false, true] : [true, false])
  assert.equal(h.log.stops, 0); assert.equal(h.log.listeners.size, 1)
  h.tap(second); assert.deepEqual(h.on(), [false, false]); assert.equal(h.log.stops, 1); assert.equal(h.log.listeners.size, 0)
})

test('都关了以后:切后台再回来、点到达都不自己读;再点开关重新问', () => {
  const h = phone(); h.tap(TRAIL); h.agree(); h.tap(TRAIL)
  h.page.onHide(); h.page.onShow(); h.page._relocateSilently(); h.page._freshStartFix(() => {}); h.page._relocateForced(() => {})
  assert.equal(h.log.reads.length, 1); assert.equal(h.log.starts, 1); assert.deepEqual(h.on(), [false, false])
  h.tap(TRAIL); assert.equal(h.log.asks.length, 2); assert.equal(h.log.reads.length, 1)
  h.agree(); assert.deepEqual(h.on(), [true, false]); assert.equal(h.log.listeners.size, 1)
})

test('关掉的那一行真的不干活:足迹关 → 不记路线;提醒关 → 到站不震不提示,「我已到达」照样点亮', () => {
  const h = phone(), notes = []
  h.page._playTrail = () => ({ note: (l) => { notes.push(l); return false } }); h.page._questArrivalCandidates = () => []; h.page._distText = () => ''
  const node = { nodeId: 5, name: '外滩', lat: HERE.latitude, lng: HERE.longitude, vm: 0, done: false }
  h.tap(TRAIL); h.agree(); h.move(); assert.equal(notes.length, 1)
  Object.assign(h.page.data, { nodes: [node], nextNode: node }); h.move()
  assert.equal(h.page.data.nearNodeId, 5); assert.equal(h.log.buzz, undefined); assert.equal(h.log.toasts.length, 0)
  h.tap(REMIND); h.tap(TRAIL); notes.length = 0; h.page.data.nearNodeId = null; h.move()
  assert.equal(notes.length, 0); assert.ok(h.log.buzz >= 1)
})

test('重新进来:关掉的那一行记得住,从开局定位进来也不替玩家打开;两行都关着时开局只读一次、不持续读', () => {
  const store = {}, h = phone(store); h.tap(TRAIL); h.agree(); h.page.onUnload()
  const again = phone(store); assert.deepEqual(again.on(), [false, false]); assert.equal(again.log.reads.length, 0)
  again.page._locateThen(() => {}); again.agree(); assert.deepEqual(again.on(), [true, false])
  again.tap(TRAIL)
  const third = phone(store); let resumed = 0
  third.page._askAgain(); third.page._locateThen(() => { resumed++ }); third.agree()
  assert.equal(resumed, 1, '开局动作接着做'); assert.deepEqual(third.on(), [false, false])
  assert.equal(third.log.reads.length, 1); assert.equal(third.log.starts, 0)
  third.tap(REMIND); assert.deepEqual(third.on(), [false, true]); assert.equal(third.log.starts, 1)
})

test('没碰过开关、从开局定位进来:照旧两行都开(行为不变);换一局不沿用', () => {
  const store = {}, h = phone(store); h.page._locateThen(() => {}); h.agree(); assert.deepEqual(h.on(), [true, true]); assert.equal(h.log.starts, 1)
  h.tap(TRAIL); h.page.onUnload()
  const next = phone(store, '9002'); next.page._locateThen(() => {}); next.agree(); assert.deepEqual(next.on(), [true, true])
})

test('自由探索只有足迹一行:关了就停', () => {
  const h = phone(); h.page.data.mode = 2; h.tap(TRAIL); h.agree(); assert.equal(h.page.data.remindOff, false); assert.equal(h.running(), true)
  h.tap(TRAIL); assert.equal(h.log.stops, 1); assert.equal(h.log.listeners.size, 0)
})

test('暂停着这一局时再开一行,不偷偷恢复定位', () => {
  const h = phone(); h.tap(TRAIL); h.agree(); h.page._stopTracking(); h.page.data.runState = 'paused'
  h.tap(REMIND); assert.deepEqual(h.on(), [true, true]); assert.equal(h.log.listeners.size, 0)
})

test('说明文案(业主 12-23 确认):两枚开关问的是记录路线和到站提醒;开局 / 到达仍是「确认你在第一站附近」', () => {
  const WHY = '用来记录路线和到站提醒，只在本页前台使用。', START = '确认你在第一站附近，只在本页前台使用。'
  for (const row of [TRAIL, REMIND]) {
    const h = phone(); h.tap(row); assert.equal(h.log.asks[0].title, '开启定位'); assert.equal(h.log.asks[0].content, WHY)
    h.answer(false); h.tap(row); assert.equal(h.log.asks[1].content, WHY)
    h.answer(false); h.page._askAgain(); h.page._locateThen(() => {}); assert.equal(h.log.asks[2].content, START)
  }
  // 开关的说明没回答就被顶掉,之后开局再问:用开局的说明,也不只开一行
  const h = phone(); h.tap(TRAIL); h.log.asks[0].fail(); h.page._locateThen(() => {})
  assert.equal(h.log.asks[1].content, START); h.agree(); assert.deepEqual(h.on(), [true, true])
})

test('有站点码的路线:从开关问时取消键是「暂不开启」,点了留在本局、不开扫码;「怎么打开」引导也一样;到达那张仍是「扫站点码」', () => {
  const mk = () => { const h = phone(); h.scans = 0; h.page.data.merchantCount = 2; h.page._arriveTarget = () => ({ nodeId: 5, done: false }); h.page.onScanArrive = () => { h.scans++ }; h.page._offerStartModes = () => false; return h }
  for (const row of [TRAIL, REMIND]) {
    const h = mk(); h.tap(row); assert.equal(h.log.asks[0].cancelText, '暂不开启'); h.answer(false); assert.equal(h.scans, 0)
    h.tap(row); h.answer(true); h.log.reads.at(-1).fail({ errMsg: 'getLocation:fail auth deny' })
    assert.equal(h.log.asks.at(-1).title, '打开定位'); assert.equal(h.log.asks.at(-1).cancelText, '暂不开启'); h.answer(false); assert.equal(h.scans, 0)
    h.page._askAgain(); h.page._locateThen(() => {}); assert.equal(h.log.asks.at(-1).cancelText, '扫站点码'); h.answer(false); assert.equal(h.scans, 1)
  }
})
