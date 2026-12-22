'use strict'
// 真机 z54 Q111e(漫游定位):
//  · 暂停后微信还挂着高精度定位 —— 暂停只停了计时,没停 startLocationUpdate。
//  · 微信早就授权的手机,一进漫游页就自己读一次位置,应用内没问过;「开启定位」也直接读。
const test = require('node:test')
const assert = require('node:assert/strict')
const ROAM = require.resolve('../../pages/roam/index.js')
const TRACKER = require.resolve('../../utils/location/bg-tracker.js')
const HOST = require.resolve('../../components/cy/modal-host/index.js')

function mount({ agree = true } = {}) {
  let def, hostDef
  const w = { sys: false, starts: 0, stops: 0, handlers: new Set(), reads: [], uid: '9', openSetting: 0 }
  global.getApp = () => ({ getUserID: () => w.uid, globalData: { user_id: 9, features: {} }, isDevEnv: () => false, sendRequest() {}, recordConsent: () => Promise.resolve() })
  global.wx = { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getWindowInfo: () => ({ statusBarHeight: 20 }), getSystemInfoSync: () => ({ statusBarHeight: 20 }),
    startLocationUpdateBackground(o) { w.sys = true; w.starts += 1; o.success() }, startLocationUpdate(o) { w.sys = true; w.starts += 1; o.success() },
    stopLocationUpdate(o) { w.sys = false; w.stops += 1; o.success() },
    onLocationChange: (f) => w.handlers.add(f), offLocationChange: (f) => w.handlers.delete(f),
    getSetting: (o) => o.success({ authSetting: { 'scope.userLocation': true } }), getLocation: (o) => w.reads.push(o),
    openSetting() { w.openSetting += 1 }, setKeepScreenOn() {}, showToast() {}, showModal() { throw new Error('有宿主时不走系统弹窗') } }
  global.Component = (d) => { hostDef = d }
  delete require.cache[HOST]; require(HOST)
  global.Page = (d) => { def = d }
  delete require.cache[ROAM]; delete require.cache[TRACKER]; require(ROAM)
  const tracker = require(TRACKER)
  const set = (t) => function (p, cb) { for (const [k, v] of Object.entries(p)) { const a = k.split('.'); let o = t.data; for (const x of a.slice(0, -1)) o = o[x] || (o[x] = {}); o[a.at(-1)] = v } if (cb) cb.call(this) }
  const host = Object.assign({ data: structuredClone(hostDef.data) }, hostDef.methods); host.setData = set(host)
  const page = Object.assign({}, def, { data: structuredClone(def.data) }); page.setData = set(page)
  page.selectComponent = (s) => (s === '#cy-modal-host' ? host : null)
  global.getCurrentPages = () => [page]
  for (const k of ['_syncMarkers', '_flushTrackLine', '_fitRouteOverview', '_enterWalkZoom', '_syncPlayHud', '_mistBreak', '_mistTick', '_mistStep', '_syncIdle', '_loadEntryMap']) page[k] = () => {}
  const { createSessionClock } = require('../../utils/play-ui-contract.js')
  page._sessionClock = createSessionClock(); page._sessionClock.start()
  page._track = []; page._reveals = []
  if (agree) { page.data.screen = 'map'; page._startReal(true) }
  return { page, host, w, tracker, sheet: () => (host.data.show ? host.data.title : '') }
}

test('暂停:停掉系统定位和监听;「继续」不再问,接着开', () => {
  const { page, w, sheet } = mount()
  assert.equal(w.sys, true); assert.equal(w.handlers.size, 1)
  page.togglePause()
  assert.equal(page.data.paused, true); assert.equal(w.sys, false, '暂停后系统里不能还挂着定位'); assert.equal(w.handlers.size, 0)
  page.togglePause()
  assert.equal(page.data.paused, false); assert.equal(w.sys, true); assert.equal(w.handlers.size, 1); assert.equal(sheet(), '')
})

test('暂停期间走的路不计里程', () => {
  const { page, w } = mount(); page._syncStats = () => {}; page._addReveal = () => {}
  const at = (lat) => { for (const f of [...w.handlers]) f({ latitude: lat, longitude: 121.4, accuracy: 5 }) }
  try { at(31.2) } catch (e) { /* 只看锚点与里程 */ }
  const before = page._dist || 0
  page.togglePause(); page.togglePause()
  assert.equal(page._realAnchor, null)
  try { at(31.21) } catch (e) { /* 同上 */ }
  assert.equal(page._dist || 0, before)
})

test('暂停中切后台再回来:不会重新开定位', () => {
  const { page, w } = mount()
  page._flushReveal = page._persistTiles = page._mistSave = page._supersedePresencePrivacy = page._saveRoamRecovery = () => {}
  page.togglePause(); page.onHide()
  assert.equal(w.sys, false); assert.equal(w.starts, 1); assert.equal(page.data.paused, true)
})

test('没开定位的漫游:暂停 / 继续都不开定位、不弹窗', () => {
  const { page, w, sheet } = mount({ agree: false }); page.data.screen = 'map'
  page.togglePause(); page.togglePause()
  assert.equal(w.starts, 0); assert.equal(sheet(), '')
})

test('暂停期间撤回了漫游定位:「继续」不自动开', () => {
  const { page, w, tracker } = mount()
  page.togglePause(); tracker.revoke('roam'); page.togglePause()
  assert.equal(page.data.paused, false); assert.equal(w.starts, 1); assert.equal(w.sys, false)
})

test('暂停中:目标条不变成「开启定位」;没开过的点了先接着走再问', () => {
  const a = mount(); a.page.togglePause(); a.page._syncGoal()
  assert.notEqual(a.page.data.goal.act, 'gps')
  const b = mount({ agree: false }); b.page.data.screen = 'map'; b.page.togglePause(); b.page.toggleGps()
  assert.equal(b.page.data.paused, false); assert.equal(b.sheet(), '开启实时定位'); assert.equal(b.w.starts, 0)
})

test('微信早就授权:进漫游页不自己读位置', () => {
  const { page, w, sheet } = mount({ agree: false })
  assert.equal(page.data.screen, 'entry-map')
  page._syncRoamPermission()
  assert.equal(w.reads.length, 0); assert.equal(sheet(), '')
})

test('入口「开启定位」:先问;不同意不读、不引导去设置、还能再点;同意后读一次,之后回前台可直接读', () => {
  const { page, host, w, sheet } = mount({ agree: false })
  page.enableEntryLocation({}); assert.equal(sheet(), '开启定位'); assert.equal(w.reads.length, 0)
  host.onCancel(); assert.equal(w.reads.length, 0); assert.equal(sheet(), ''); assert.equal(page.data.entryLocated || false, false)
  page.enableEntryLocation({}); assert.equal(sheet(), '开启定位', '不同意之后按钮不能变成死键')
  host.onConfirm(); assert.equal(w.reads.length, 1)
  w.reads[0].fail({ errMsg: 'getLocation:fail auth deny' }); w.reads[0].complete()
  assert.equal(sheet(), '需要定位权限'); host.onCancel()
  page._syncRoamPermission(); assert.equal(w.reads.length, 2, '从设置回来')
  w.reads[1].complete(); w.uid = '10'
  page._syncRoamPermission(); assert.equal(w.reads.length, 2, '换了账号要重新问')
})
