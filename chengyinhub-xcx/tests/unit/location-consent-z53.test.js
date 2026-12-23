'use strict'
// z53 Q110i(隐私):游戏内「开启定位」说明还没回答时,不许读位置。
// 微信里早就授权过(scope.userLocation = true)的手机上:说明开着 → 切后台 → 回前台,onShow 的「系统里已开启就静默定位」把「问过」当成了「同意」,
// 直接 wx.getLocation;而且切过后台后回调代次作废,玩家随后点的「暂不开启」整个丢掉,不记拒绝。
const test = require('node:test')
const assert = require('node:assert/strict')

function harness({ merchantCount = 0 } = {}) {
  let definition
  const dialogs = [], reads = [], scans = []
  global.getApp = () => ({ globalData: {}, getUserID: () => 7, sendRequest() {} })
  global.getCurrentPages = () => []
  global.Page = (p) => { definition = p }
  global.wx = { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, showToast() {}, setKeepScreenOn() {},
    getSystemInfoSync: () => ({}), getWindowInfo: () => ({}), showModal: (o) => dialogs.push(o),
    getSetting: (o) => o.success({ authSetting: { 'scope.userLocation': true } }),   // 微信层早就授权
    getLocation: (o) => reads.push(o), startLocationUpdate: () => reads.push('watch'), startLocationUpdateBackground: () => reads.push('watch'),
    stopLocationUpdate() {}, onLocationChange() {}, offLocationChange() {} }
  const file = require.resolve('../../pages/play/index.js')
  delete require.cache[file]; require(file)
  const page = Object.assign({}, definition, { data: structuredClone(definition.data) })
  const node = { nodeId: 11, done: false, lat: 31.2, lng: 121.4, vm: 9, hasAdvanced: true }
  Object.assign(page.data, { topicId: 31, mode: 1, merchantCount, nodes: [node], nextNode: { nodeId: 11 } })
  page._playOwner = '7'; page._playDisposed = false
  page.setData = function (patch, cb) {
    for (const [key, value] of Object.entries(patch)) {
      const parts = key.split('.'); let t = this.data
      for (const k of parts.slice(0, -1)) t = t[k] || (t[k] = {})
      t[parts.at(-1)] = value
    }
    if (cb) cb.call(this)
  }
  page.rebuild = () => {}; page._updateNear = () => {}
  page._isPlayAccountCurrent = () => true
  page.onScanArrive = () => scans.push(1)
  let opened = 0
  return { page, dialogs, reads, scans, opened: () => opened, tap: () => page._startGate(node, () => { opened += 1 }),
    // onHide → _suspendForeground → _stopTracking;onShow 第 881 行同一条件
    background() { page._themeHidden = true; page._stopTracking(); page._themeHidden = false
      if (page._locAsked && !page.data.gpsOk) page._recheckLocationSetting() } }
}
const fix = { latitude: 31.2, longitude: 121.4, accuracy: 10 }

test('说明还没回答:切后台再回来不读位置,也没有「我」的位置', () => {
  const h = harness()
  h.tap(); h.background()
  assert.equal(h.reads.length, 0); assert.equal(h.page._loc, undefined); assert.equal(h.page.data.gpsOk, false)
})

test('切过后台后点「暂不开启」:记下拒绝、不读位置,同一次点按里接着问桌面完成', () => {
  const h = harness()
  h.tap(); h.background(); h.dialogs[0].success({ confirm: false })
  assert.equal(h.page._playLocationDeclined, true); assert.equal(h.reads.length, 0)
  assert.equal(h.dialogs.length, 2); assert.match(h.dialogs[1].title, /按桌面完成/)
  h.background(); assert.equal(h.reads.length, 0, '拒绝之后再切后台也不读')
  h.dialogs[1].success({ confirm: true }); assert.equal(h.opened(), 1)
})

test('切过后台后点「开启定位」:读一次并接着开玩法', () => {
  const h = harness()
  h.tap(); h.background(); h.dialogs[0].success({ confirm: true })
  assert.equal(h.reads.length, 1); assert.equal(h.dialogs.length, 1, '不重复问')
  h.reads[0].success(fix)
  assert.equal(h.page.data.gpsOk, true); assert.equal(h.opened(), 1)
})

test('有站点码的路线:切过后台后点「扫站点码」照旧打开扫码', () => {
  const h = harness({ merchantCount: 2 })
  h.tap(); h.background(); h.dialogs[0].success({ confirm: false })
  assert.equal(h.scans.length, 1); assert.equal(h.reads.length, 0)
})

test('E-C5 保留:游戏内同意过、微信里才打开授权,回前台照旧静默定位', () => {
  const h = harness()
  h.tap(); h.dialogs[0].success({ confirm: true })
  h.reads.shift().fail({ errMsg: 'getLocation:fail timeout' })
  h.background()
  assert.equal(h.reads.length, 1)
})

test('同一个说明只认一次回答;换过新说明后,旧弹窗的结算不算', () => {
  const h = harness()
  h.tap(); h.background(); h.page._locateThen(() => {})
  assert.equal(h.dialogs.length, 2, '没回答过:再问,不静默读')
  h.dialogs[0].success({ confirm: true }); assert.equal(h.reads.length, 0)
  h.dialogs[1].success({ confirm: false }); assert.equal(h.page._playLocationDeclined, true)
  h.dialogs[1].success({ confirm: true }); assert.equal(h.reads.length, 0)
})

test('开场路线飞越上的「我」是沿路线走的小人:飞越组件与数据不碰定位', () => {
  const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '../..')
  for (const f of ['pages/playkit/components/route-fly/index.js', 'pages/playkit/components/route-fly/fly-sky.js', 'pages/play/utils/route-fly.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /getLocation|LocationChange|LocationUpdate|\b_loc\b|fmPlayer/, f)
  }
  const fly = fs.readFileSync(path.join(root, 'pages/play/utils/play-fly.js'), 'utf8')
  const start = fly.slice(fly.indexOf('    _flyStart(done) {'), fly.indexOf('    _flyLayoutFor('))
  assert.doesNotMatch(start, /_loc\b|fmPlayer|getLocation/)
})

test('换了局之后,旧弹窗的回答不落到新一局', () => {
  const h = harness()
  h.tap(); h.background(); h.page.data.topicId = 32
  h.dialogs[0].success({ confirm: true })
  assert.equal(h.reads.length, 0); assert.notEqual(h.page._playLocationDeclined, true)
})

test('收尾页的 wx:for:没有里程碑(milestone = null)时给 [];背包格子初值是数组', () => {
  const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '../..')
  assert.ok(fs.readFileSync(path.join(root, 'pages/play/index.wxml'), 'utf8').includes('wx:for="{{milestone.tiers || []}}"'))
  let def; const prev = global.Component; global.Component = (d) => { def = d }
  try { const f = path.join(root, 'pages/playkit/components/proto-bag/index.js'); delete require.cache[f]; require(f) } finally { global.Component = prev }
  assert.deepEqual(def.data.gridItems, [])
})
