'use strict'
// r17(主管 12-23 定):我的队伍「附近招募」、附近地图「开始挑战」、附近商家 —— 微信授权过也先用「开启定位」问一次,没同意不读位置;
// 游玩页抽屉「自动记录足迹 / 到点提醒」:点过「暂不开启」后再点,重新出「开启定位」,不是没反应。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')
const TEAMS = 'subpackageRoam/my-teams/index.js'
const MAP = 'subpackageRoam/nearby/index.js'
const COOP = 'pages/coop/nearby/index.js'
const PLAY = 'pages/play/index.js'
const HERE = { latitude: 31.2, longitude: 121.4, accuracy: 10 }
const flush = () => new Promise((r) => setImmediate(r))

function setPath(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    const q = key.split('.'); let t = target
    q.slice(0, -1).forEach((k) => { t = t[k] || (t[k] = {}) }); t[q.at(-1)] = value
  }
}
function mount(rel, user = '7') {
  const log = { asks: [], reads: [], posts: [], settings: 0 }, store = {}, app = {
    user, globalData: { statusBarHeight: 20, navBarHeight: 44 }, getUserID() { return this.user }, getUserRole: () => '', getUserType: () => 1,
    getAuthorization() { return 'token-' + this.user }, getImgUrl: (u) => u, sendRequest: (o) => { log.posts.push(o); return { abort() {} } },
    ensureLoginFor: () => true, firstLogin() { this.user = '7'; return Promise.resolve({ ok: true }) },
  }
  global.getCurrentPages = () => []
  global.getApp = () => app
  global.wx = {
    getStorageSync: (k) => (k in store ? structuredClone(store[k]) : ''), setStorageSync(k, v) { store[k] = structuredClone(v) }, removeStorageSync(k) { delete store[k] },
    getStorageInfoSync: () => ({ keys: Object.keys(store) }), getSystemInfoSync: () => ({}), getWindowInfo: () => ({}),
    showToast() {}, hideToast() {}, stopPullDownRefresh() {}, navigateTo() {}, setKeepScreenOn() {},
    showModal: (o) => log.asks.push(o), getLocation: (o) => log.reads.push(o), openSetting() { log.settings++ },
    getSetting: (o) => o.success({ authSetting: { 'scope.userLocation': true } }),   // 微信早就授权过
    startLocationUpdate: (o) => o && o.fail && o.fail({}), stopLocationUpdate() {}, onLocationChange() {}, offLocationChange() {},
  }
  let def
  const prev = global.Page, f = path.join(ROOT, rel)
  global.Page = (d) => { def = d }
  try { delete require.cache[f]; require(f) } finally { global.Page = prev }
  const page = Object.assign({}, def, { data: structuredClone(def.data), selectComponent: () => null })
  page.setData = function (patch, cb) { setPath(this.data, patch); if (cb) cb.call(this) }
  return { page, log, app, answer: (yes) => log.asks.at(-1).success({ confirm: yes, cancel: !yes }) }
}
const sheet = (o) => [o.title, o.content, o.confirmText, o.cancelText]
const APPROVED = ['用位置确认你在这一带。', '用来显示你附近的活动和距离。', '用来显示你附近的商家和距离。']

/* ---------- 我的队伍 ---------- */
function teams(user) { const h = mount(TEAMS, user); h.page.reload = () => {}; h.page.reloadTeamCommands = () => {}; h.tab = (tab) => h.page.switchTab({ currentTarget: { dataset: { tab } } }); return h }

test('我的队伍:点「附近招募」先问,没回答不读;同意后读一次,之后不再问', () => {
  const h = teams(); h.page.onLoad({}); h.page.onShow(); h.tab('open')
  assert.deepEqual(sheet(h.log.asks[0]), ['开启定位', APPROVED[1], '开启定位', '暂不开启'])
  assert.equal(h.log.reads.length, 0)
  h.answer(true); assert.equal(h.log.reads.length, 1)
  h.log.reads[0].success(HERE); h.log.posts.at(-1).success({ code: 200, data: [] })
  assert.equal(h.page.data.openLoaded, true)
  h.page.loadOpen(true); assert.equal(h.log.asks.length, 1); assert.equal(h.log.reads.length, 2)
})

test('我的队伍:一支队伍都没有、停在「我的」时,进页不弹说明也不读位置', () => {
  const h = teams(); h.page.onLoad({}); h.page.onShow(); h.page._render([], [], { joined: true, apps: true })
  assert.equal(h.log.asks.length, 0); assert.equal(h.log.reads.length, 0)
  assert.equal(h.page.data.openLoading, false)
})

test('我的队伍:暂不开启 → 不读、留重试行;回前台 / 刷新不追问,点重试再问;换账号要重新问', () => {
  const h = teams(); h.page.onLoad({ tab: 'open' }); h.page.onShow(); h.page.loadOpen(true)
  assert.equal(h.log.asks.length, 1); h.answer(false)
  assert.equal(h.log.reads.length, 0); assert.equal(h.page.data.openError, '需要定位才能看附近的队伍'); assert.equal(h.page.data.openLoading, false)
  h.page.onHide(); h.page.onShow(); h.page.loadOpen(true)
  assert.equal(h.log.asks.length, 1)
  h.page.loadOpen({ type: 'tap' }); assert.equal(h.log.asks.length, 2)
  h.answer(true); assert.equal(h.log.reads.length, 1)
  h.app.user = '8'; h.page.onHide(); h.page.onShow(); h.page.loadOpen(true)
  assert.equal(h.log.asks.length, 3); assert.equal(h.log.reads.length, 1)
})

test('我的队伍:说明开着时切后台,旧弹窗的「暂不开启」不算这一次的回答', () => {
  const h = teams(''); h.page.onLoad({}); h.page.onShow()
  assert.equal(h.log.asks.length, 1); const old = h.log.asks[0]
  h.page.onHide(); h.page.onShow(); assert.equal(h.log.asks.length, 2)
  old.success({ confirm: false, cancel: true })
  assert.equal(h.page.data.openError, ''); assert.equal(h.page.data.openLoading, true)
  h.answer(true); assert.equal(h.log.reads.length, 1)
})

test('我的队伍:游客同意过、登录后不再问', () => {
  const h = teams(''); h.page.onLoad({}); h.page.onShow(); h.answer(true); h.log.reads[0].success(HERE)
  h.app.user = '7'; h.page.onHide(); h.page.onShow(); h.page.loadOpen(true)
  assert.equal(h.log.asks.length, 1); assert.equal(h.log.reads.length, 2)
})

/* ---------- 附近地图 · 开始挑战 ---------- */
function map() {
  const h = mount(MAP)
  h.card = (id) => { h.page.data.poiCard = { id, title: '外滩', lat: 31.2, lng: 121.4, official: true, game: { radiusM: 80 } } }
  h.card(10); return h
}

test('附近地图「开始挑战」:先问再读,到了开相机;同一地点不再问,换一个地点再问', () => {
  const h = map(); h.page._startChallenge()
  assert.equal(h.log.asks.length, 1); assert.ok(APPROVED.includes(h.log.asks[0].content)); assert.equal(h.log.reads.length, 0)
  h.answer(true); h.log.reads[0].success(HERE)
  assert.equal(h.page.data.camOpen, true)
  h.page._startChallenge(); assert.equal(h.log.asks.length, 1); assert.equal(h.log.reads.length, 2)
  h.card(11); h.page._startChallenge(); assert.equal(h.log.asks.length, 2); assert.equal(h.log.reads.length, 2)
})

test('附近地图「开始挑战」:暂不开启 → 不读、不开相机,卡上写原因;卡已关掉就不再写', () => {
  const h = map(); h.page._startChallenge(); h.answer(false)
  assert.equal(h.log.reads.length, 0); assert.equal(h.page.data.camOpen, false)
  assert.equal(h.page.data.poiCard.hint, '需要定位才能确认你到了这里')
  h.page._startChallenge(); assert.equal(h.log.asks.length, 2)
  h.page.data.poiCard = null; h.answer(false); assert.equal(h.page.data.poiCard, null)
})

/* ---------- 附近商家 ---------- */
test('附近商家:先问再读;同意后下拉刷新不再问', async () => {
  const h = mount(COOP); h.page.onLoad({})
  assert.equal(h.log.asks.length, 1); assert.equal(h.log.asks[0].content, APPROVED[2]); assert.equal(h.log.reads.length, 0)
  h.answer(true); h.log.reads[0].success(HERE); h.log.posts[0].success({ code: 200, data: [] }); await flush()
  assert.equal(h.page.data.pageState, 'ready')
  h.page.onPullDownRefresh(); assert.equal(h.log.asks.length, 1); assert.equal(h.log.reads.length, 2)
})

test('附近商家:暂不开启 → 不读;按钮是「开启定位」,点了重新问,不去微信设置', () => {
  const h = mount(COOP); h.page.onLoad({}); h.answer(false)
  assert.equal(h.log.reads.length, 0); assert.equal(h.page.data.pageState, 'permission'); assert.equal(h.page.data.locAsk, true)
  h.page.openLocationSettings()
  assert.equal(h.log.settings, 0); assert.equal(h.log.asks.length, 2); assert.equal(h.page.data.locAsk, false)
  h.answer(true); h.log.reads[0].fail({ errMsg: 'getLocation:fail auth deny' })
  assert.equal(h.page.data.pageState, 'permission'); assert.equal(h.page.data.locAsk, false)
  h.page.openLocationSettings(); assert.equal(h.log.settings, 1)
  assert.match(fs.readFileSync(path.join(ROOT, 'pages/coop/nearby/index.wxml'), 'utf8'), /cta="\{\{locAsk \? '开启定位' : '去设置'\}\}" bind:cta="openLocationSettings"/)
})

test('附近商家:带主题时暂不开启,照样列出可承接的商家(不带坐标)', () => {
  const h = mount(COOP); h.page.onLoad({ topicId: '7' }); h.answer(false)
  assert.equal(h.log.reads.length, 0)
  assert.match(h.log.posts[0].url, /invitable/); assert.equal(JSON.parse(h.log.posts[0].data).latitude, null)
})

test('附近商家:游客暂不开启看到的是「开启定位」;同意后登录,不再问第二遍', async () => {
  const no = mount(COOP, ''); no.page.onLoad({}); no.answer(false)
  assert.equal(no.page.data.pageState, 'permission')
  const h = mount(COOP, ''); h.page.onLoad({}); h.answer(true); h.log.reads[0].success(HERE)
  h.log.posts[0].success({ code: 401, msg: '登录状态已失效' }); await flush()
  assert.equal(h.page.data.pageState, 'guest')
  h.page.loginToView(); await flush()
  assert.equal(h.log.asks.length, 1); assert.equal(h.log.reads.length, 2)
})

/* ---------- 游玩页抽屉 ---------- */
function play(sessionId = '9001') {
  const h = mount(PLAY), p = h.page
  Object.assign(p.data, { topicId: 31, mode: 1, merchantCount: 0, nodes: [], nextNode: null })
  p._playOwner = '7'; p._playDisposed = false
  p.rebuild = p._updateNear = p.watchLocation = p._stopTracking = () => {}
  p._isPlayAccountCurrent = () => true
  p._runSessionScope = () => ({ memberId: '7', activityId: '', topicId: 31, routeSessionId: sessionId })
  return h
}
const saved = (p) => require('../../pages/play/utils/story-resume.js').read(p._runSessionScope()).locationDeclined === true

test('抽屉两行:暂不开启之后每次点都重新出「开启定位」,不读位置;同意后读一次并记下来', () => {
  const h = play(); h.page.onLocationRowTap(); h.answer(false)
  assert.equal(saved(h.page), true)
  h.page.onLocationRowTap(); assert.equal(h.log.asks.length, 2); assert.equal(h.log.asks[1].title, '开启定位'); h.answer(false)
  assert.equal(saved(h.page), true); assert.equal(h.log.reads.length, 0)
  h.page.onLocationRowTap(); assert.equal(h.log.asks.length, 3); assert.equal(h.log.reads.length, 0)
  h.answer(true); assert.equal(h.log.reads.length, 1); h.log.reads[0].success(HERE)
  assert.equal(h.page.data.gpsOk, true); assert.equal(saved(h.page), false)
})

test('抽屉两行:上次进来点过「暂不开启」,重进后第一次点就出「开启定位」', () => {
  const h = play('9002')
  require('../../pages/play/utils/story-resume.js').patch(h.page._runSessionScope(), { locationDeclined: true })
  assert.equal(saved(h.page), true)
  h.page.onLocationRowTap(); assert.equal(h.log.asks.length, 1); assert.equal(h.log.reads.length, 0)
})

test('抽屉两行:正在取位置时再点,不叠第二张说明', () => {
  const h = play('9003'); h.page.onLocationRowTap(); h.answer(true); h.page.onLocationRowTap()
  assert.equal(h.log.asks.length, 1); assert.equal(h.log.reads.length, 1)
})
