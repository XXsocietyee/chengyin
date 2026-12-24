'use strict'
// r17g(隐私 P1,Redmi 真机):我的队伍「附近招募」点过两次「暂不开启」,再点右上「地图」,附近地图一打开就高精度读位置、不弹说明。
// 规则:进页不直接读。前面的页面答应过 → 读一次;点过「暂不开启」→ 不读、不带位置打开,横条「开启定位」再问;没问过 → 先问。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')
const TEAMS = 'subpackageRoam/my-teams/index.js', MAP = 'subpackageRoam/nearby/index.js', ROAM = 'pages/roam/index.js'
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const HERE = { latitude: 22.54, longitude: 114.06, accuracy: 10 }
const FIXED = { lat: 31.230416, lng: 121.473701 }
const WHY = '用来显示你附近的活动和距离。'

function setPath(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    const q = key.split('.'); let t = target
    q.slice(0, -1).forEach((k) => { t = t[k] || (t[k] = {}) }); t[q.at(-1)] = value
  }
}
/** 一台手机:微信早就授权过(读位置不会有系统弹窗),页面栈由测试推进 */
function phone(store = {}) {
  const log = { asks: [], reads: [], posts: [], toasts: [], urls: [] }, stack = []
  const app = {
    user: '7', globalData: { statusBarHeight: 20, navBarHeight: 44 }, getUserID() { return this.user }, getUserRole: () => '', getUserType: () => 1,
    getAuthorization() { return 'token-' + this.user }, getImgUrl: (u) => u, sendRequest: (o) => { log.posts.push(o); return { abort() {} } }, ensureLoginFor: () => true,
  }
  global.getApp = () => app
  global.getCurrentPages = () => stack
  global.wx = {
    getStorageSync: (k) => (k in store ? structuredClone(store[k]) : ''), setStorageSync(k, v) { store[k] = structuredClone(v) }, removeStorageSync(k) { delete store[k] },
    getStorageInfoSync: () => ({ keys: Object.keys(store) }), getSystemInfoSync: () => ({}), getWindowInfo: () => ({}),
    showToast: (o) => log.toasts.push(o.title), hideToast() {}, navigateTo: (o) => log.urls.push(o.url), setKeepScreenOn() {},
    showModal: (o) => log.asks.push(o), getLocation: (o) => log.reads.push(o), openSetting() {},
    getSetting: (o) => o.success({ authSetting: { 'scope.userLocation': true } }),
  }
  const define = (rel) => {
    let def; const prev = global.Page, f = path.join(ROOT, rel)
    global.Page = (d) => { def = d }
    try { delete require.cache[f]; require(f) } finally { global.Page = prev }
    const page = Object.assign({}, def, { data: structuredClone(def.data), selectComponent: () => null })
    page.setData = function (patch, cb) { setPath(this.data, patch); if (cb) cb.call(this) }
    return page
  }
  const answer = (yes) => log.asks.at(-1).success({ confirm: yes, cancel: !yes })
  /** 打开一页(按小程序的顺序 onLoad → onShow → onReady) */
  const open = (rel, options = {}) => {
    const page = define(rel)
    stack.push(page); page.onLoad(options); if (page.onShow) page.onShow(); if (page.onReady) page.onReady()
    return page
  }
  const nearby = () => log.posts.filter((o) => /\/(team|roam\/hangout)\/nearby|\/roam\/pois/.test(o.url))
  return { app, log, store, stack, define, open, answer, nearby }
}
/** 我的队伍 →「附近招募」→ 回答 → 右上「地图」 */
function teamsToMap(p, answers) {
  const teams = p.open(TEAMS)
  teams.reload = () => {}
  for (const yes of answers) {
    if (teams.data.tab !== 'open') teams.switchTab({ currentTarget: { dataset: { tab: 'open' } } }); else teams.loadOpen({ type: 'tap' })
    p.answer(yes)
  }
  p.log.reads.forEach((o) => o.success(HERE))
  const base = { asks: p.log.asks.length, reads: p.log.reads.length }
  p.log.posts.length = 0
  teams.openMap()
  const url = p.log.urls.at(-1)
  assert.match(url, /^\/subpackageRoam\/nearby\/index\?radius=/)
  const map = p.open(MAP, Object.fromEntries(new URL('https://x' + url).searchParams))
  return { map, asks: () => p.log.asks.length - base.asks, reads: () => p.log.reads.length - base.reads }
}
/** 漫游入口:真跑 enableEntryLocation 与「附近」入口;roam 页其余部分与此无关 */
function roamToMap(p, yes) {
  const roam = p.define(ROAM)
  roam._loadEntryMap = () => {}; p.stack.push(roam)
  if (yes !== undefined) { roam.enableEntryLocation(); assert.equal(p.log.asks.at(-1).content, WHY); p.answer(yes); p.log.reads.forEach((o) => { o.success(HERE); if (o.complete) o.complete() }) }
  const base = { asks: p.log.asks.length, reads: p.log.reads.length }
  p.log.posts.length = 0
  roam.openNearbyMap()
  assert.equal(p.log.urls.at(-1), '/subpackageRoam/nearby/index')
  return { map: p.open(MAP), asks: () => p.log.asks.length - base.asks, reads: () => p.log.reads.length - base.reads }
}
function assertNoPosition(p, h) {
  assert.equal(h.reads(), 0, '不读位置'); assert.equal(h.asks(), 0, '打开时不追问')
  assert.deepEqual(h.map.data.center, FIXED); assert.equal(h.map._me, null, '不画自己'); assert.equal(h.map.data.locAsk, true)
  assert.ok(p.nearby().length >= 3, '照样列出默认城市的内容')
  for (const o of p.nearby()) assert.deepEqual([o.data.lat, o.data.lng], [FIXED.lat, FIXED.lng], '上次的位置也不发给服务端')
}

for (const [name, go] of [['我的队伍「地图」', (p, yes) => teamsToMap(p, [yes])], ['漫游入口', roamToMap]]) {
  test(name + ' 点过「暂不开启」→ 附近地图 0 次读位置;存过上次位置也不用', () => {
    const p = phone({ 'cy_last_location:7': { latitude: 22.5, longitude: 114.1 } })
    assertNoPosition(p, go(p, false))
  })
  test(name + ' 同意过 → 附近地图不再问,只读 1 次', () => {
    const p = phone(), h = go(p, true)
    assert.equal(h.asks(), 0); assert.equal(h.reads(), 1)
    assert.notEqual(p.log.reads.at(-1).isHighAccuracy, true)
    p.log.reads.at(-1).success(HERE)
    assert.deepEqual(h.map.data.center, { lat: HERE.latitude, lng: HERE.longitude }); assert.equal(h.map.data.locAsk, false)
    assert.equal(h.reads(), 1)
  })
}

test('真机原路径:「附近招募」连点两次「暂不开启」再进地图,0 次读位置', () => {
  const p = phone(); assertNoPosition(p, teamsToMap(p, [false, false]))
})

test('没问过(漫游首页卡直接进)→ 先出「开启定位」,没回答不读;同意读 1 次', () => {
  const p = phone(), h = roamToMap(p)
  assert.equal(h.asks(), 1); assert.equal(h.reads(), 0)
  const o = p.log.asks.at(-1)
  assert.deepEqual([o.title, o.content, o.confirmText, o.cancelText], ['开启定位', WHY, '开启定位', '暂不开启'])
  p.answer(true); assert.equal(h.reads(), 1)
})

test('没问过、在地图上点「暂不开启」:不带位置打开;切出去再回来不读也不追问;横条再问,同意后读 1 次', () => {
  const p = phone(), h = roamToMap(p)
  p.answer(false); assert.equal(h.reads(), 0); assert.equal(h.map.data.locAsk, true); assert.deepEqual(h.map.data.center, FIXED)
  h.map.onHide(); h.map._refreshOnShow = true; h.map.onShow(); h.map.onRangePick({ detail: { index: 0 } })
  assert.equal(h.asks(), 1); assert.equal(h.reads(), 0)
  h.map._locateMe(); h.map._locateMe(); assert.equal(h.asks(), 2, '连点只出一张')
  p.answer(false); assert.equal(h.reads(), 0); assert.equal(h.map.data.locAsk, true)
  h.map._locateMe(); p.answer(true); assert.equal(h.reads(), 1)
  p.log.reads.at(-1).success(HERE); assert.equal(h.map.data.locAsk, false); assert.equal(h.map._me.lat, HERE.latitude)
  assert.match(read('subpackageRoam/nearby/index.wxml'), /wx:elif="\{\{locAsk && !sheet\}\}"[\s\S]{0,160}retry="开启定位" bind:retry="_locateMe"/)
})

test('「开始挑战」对一个地点的同意不当成附近地图的同意;换账号不沿用', () => {
  const p = phone(), h = roamToMap(p, false)
  h.map.data.poiCard = { id: 10, title: '外滩', lat: 31.2, lng: 121.4, game: { radiusM: 80 } }
  h.map._startChallenge(); p.answer(true); assert.equal(h.reads(), 1)
  assert.equal(h.map._nearAnswer(), 'no')
  p.app.user = '8'; assert.equal(h.map._nearAnswer(), '')
})

test('离开页面 / 换账号后才回答的弹窗、才回来的定位都丢弃', () => {
  const p = phone(), h = roamToMap(p); p.answer(true)
  p.app.user = '8'; p.log.reads.at(-1).success(HERE); assert.equal(h.map._me, null)
  const q = phone(), g = roamToMap(q); g.map.onUnload(); q.answer(false); assert.equal(g.map.data.locAsk, false); assert.equal(q.nearby().length, 0)
})

test('同意了但手机没取到:退回上次所在位置并说明', () => {
  const p = phone({ 'cy_last_location:7': { latitude: 22.5, longitude: 114.1 } }), h = roamToMap(p); p.answer(true)
  p.log.reads.at(-1).fail({ errMsg: 'getLocation:fail timeout' })
  assert.deepEqual(h.map.data.center, { lat: 22.5, lng: 114.1 }); assert.equal(h.map.data.locAsk, false)
})

test('带坐标的链接打开:不问也不读;地图组件不开系统定位点', () => {
  const p = phone(); const map = p.open(MAP, { lat: '30.2', lng: '120.1' })
  assert.equal(p.log.asks.length, 0); assert.equal(p.log.reads.length, 0); assert.deepEqual(map.data.center, { lat: 30.2, lng: 120.1 })
  assert.match(read('components/cy/free-map/index.wxml'), /show-location="\{\{false\}\}"/)
  assert.doesNotMatch(read(MAP) + read('components/cy/free-map/index.js'), /moveToLocation|getCurrentLocation|wx\.getLocation/)
})
