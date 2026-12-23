'use strict'
// 真机 z54 Q111d:上次进来点过「暂不开启」的路线,重进后第一次点「开始任务」什么都不出现,第二次才问「没开定位，按桌面完成？」。
// 根因:本局存下的「暂不开启」只在 requestPlayLocation 里才读出来,读到就直接返回;而开局闸 / 到达在那之前已按「还没问过」分了路。
// 这里走真实的本地存储(story-resume)和真实的 cy-modal-host(与真机同一条路),不预置页面上的拒绝标记。
const test = require('node:test')
const assert = require('node:assert/strict')

const PAGE = require.resolve('../../pages/play/index.js')
const HOST = require.resolve('../../components/cy/modal-host/index.js')

function setPath(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    const parts = key.split('.'); let t = target
    for (const k of parts.slice(0, -1)) t = t[k] || (t[k] = {})
    t[parts.at(-1)] = value
  }
}

/** 一台手机:存储跨页面保留;enter() = 重新进一次游玩页 */
function phone({ wechatAuth } = {}) {
  const store = {}, reads = [], toasts = []
  global.getApp = () => ({ globalData: {}, getUserID: () => 7, sendRequest() {} })
  global.wx = { getStorageSync: (k) => (k in store ? structuredClone(store[k]) : ''), setStorageSync(k, v) { store[k] = structuredClone(v) },
    removeStorageSync(k) { delete store[k] }, getStorageInfoSync: () => ({ keys: Object.keys(store) }),
    showToast: (o) => toasts.push(o.title), setKeepScreenOn() {}, getSystemInfoSync: () => ({}), getWindowInfo: () => ({}),
    showModal() { throw new Error('有宿主时不走系统弹窗') },
    getSetting: (o) => o.success({ authSetting: wechatAuth === undefined ? {} : { 'scope.userLocation': wechatAuth } }),
    getLocation: (o) => reads.push(o), startLocationUpdate: (o) => o && o.fail && o.fail({}), stopLocationUpdate() {}, onLocationChange() {}, offLocationChange() {} }
  function enter({ merchantCount = 0, sessionId = '9001' } = {}) {
    let definition, hostDef
    global.Component = (d) => { hostDef = d }
    delete require.cache[HOST]; require(HOST)
    global.Page = (p) => { definition = p }
    delete require.cache[PAGE]; require(PAGE)
    const host = Object.assign({ data: structuredClone(hostDef.data), setData(p) { setPath(this.data, p) } }, hostDef.methods)
    const page = Object.assign({}, definition, { data: structuredClone(definition.data) })
    const node = { nodeId: 11, done: false, lat: 31.2, lng: 121.4, vm: 9, hasAdvanced: true }
    Object.assign(page.data, { topicId: 31, mode: 1, merchantCount, nodes: [node], nextNode: { nodeId: 11 } })
    page._playOwner = '7'; page._playDisposed = false
    page.setData = function (patch, cb) { setPath(this.data, patch); if (cb) cb.call(this) }
    page.rebuild = () => {}; page._updateNear = () => {}; page.watchLocation = () => {}
    page._isPlayAccountCurrent = () => true
    page._runSessionScope = () => ({ memberId: '7', activityId: '', topicId: 31, routeSessionId: sessionId })
    page.selectComponent = (s) => (s === '#cy-modal-host' ? host : null)
    global.getCurrentPages = () => [page]
    const arrived = []
    page.arrive = (id) => arrived.push(id)
    let opened = 0
    return { page, host, arrived, opened: () => opened,
      start: () => page._startGate(node, () => { opened += 1 }),
      sheet: () => (host.data.show ? host.data.title : ''),
      yes: () => host.onConfirm(), no: () => host.onCancel() }
  }
  return { enter, reads, toasts }
}

/** 上一次进来:点开始任务 → 暂不开启 → 再想想 → 离开 */
function declinedBefore(p, o) {
  const v = p.enter(o)
  v.start(); assert.equal(v.sheet(), '开启定位')
  v.no(); if (v.sheet()) v.no()
  assert.equal(v.sheet(), ''); assert.equal(v.opened(), 0)
}

test('没问过:第一次点就出「开启定位」,点「暂不开启」同一次点按里接着问桌面完成', () => {
  const p = phone(), v = p.enter()
  assert.equal(v.start(), true); assert.equal(v.sheet(), '开启定位'); assert.equal(p.reads.length, 0)
  v.no(); assert.equal(v.sheet(), '没开定位，按桌面完成？')
  v.yes(); assert.equal(v.opened(), 1); assert.equal(p.reads.length, 0)
})

test('上次点过「暂不开启」,重进后第一次点「开始任务」就问「没开定位，按桌面完成？」', () => {
  const p = phone(); declinedBefore(p)
  const v = p.enter()
  assert.equal(v.start(), true)
  assert.equal(v.sheet(), '没开定位，按桌面完成？', '第一次点就要有反应')
  assert.equal(v.opened(), 0)
  v.yes(); assert.equal(v.opened(), 1, '「开始」接着开玩法'); assert.equal(v.page._deskStart(), true)
  assert.equal(p.reads.length, 0, '拒绝过就不读位置')
})

test('上次拒绝过,微信里却授权着:一样只问桌面完成,不读位置', () => {
  const p = phone({ wechatAuth: true }); declinedBefore(p)
  const v = p.enter(); v.start()
  assert.equal(v.sheet(), '没开定位，按桌面完成？'); assert.equal(p.reads.length, 0)
})

test('上次拒绝过:重进后「再想想」不开玩法,再点还能再问', () => {
  const p = phone(); declinedBefore(p)
  const v = p.enter()
  v.start(); v.no(); assert.equal(v.sheet(), ''); assert.equal(v.opened(), 0)
  v.start(); assert.equal(v.sheet(), '没开定位，按桌面完成？')
})

test('上次拒绝过:重进后第一次点「我已到达」也问桌面完成', () => {
  const p = phone(); declinedBefore(p)
  const v = p.enter(); v.page.onArriveTap()
  assert.equal(v.sheet(), '没开定位，按桌面完成？'); assert.equal(v.arrived.length, 0)
  v.yes(); assert.deepEqual(v.arrived, [11])
})

test('上次拒绝过、有站点码的路线:重进后第一次点「开始任务」直接开玩法(与同一次进来里拒绝后一样)', () => {
  const p = phone(); const o = { merchantCount: 2 }
  const first = p.enter(o); first.page.onScanArrive = () => {}
  first.start(); first.no()
  const v = p.enter(o)
  assert.equal(v.start(), false, '不拦,接着开玩法'); assert.equal(v.sheet(), ''); assert.equal(v.page.data.locAsked, true, '站点卡给「扫码到达」')
})

test('上次拒绝过:重进后要带位置的提交(_locateThen)第一次就有反馈', () => {
  const p = phone(); declinedBefore(p)
  const v = p.enter(); let offered = 0
  v.page._offerStartModes = () => { offered += 1; return true }
  v.page._locateThen(() => assert.fail('没有位置不能接着做'))
  assert.equal(offered, 1); assert.equal(v.page._pendingStart, null); assert.equal(p.reads.length, 0)
})

test('同意过:本页只问一次,读到位置接着开玩法;再点不再问', () => {
  const p = phone({ wechatAuth: true }), v = p.enter()
  v.start(); assert.equal(v.sheet(), '开启定位'); assert.equal(p.reads.length, 0, '没回答之前不读')
  v.yes(); assert.equal(v.sheet(), ''); assert.equal(p.reads.length, 1)
  p.reads[0].success({ latitude: 31.2, longitude: 121.4, accuracy: 10 })
  assert.equal(v.opened(), 1)
  assert.equal(v.start(), false); assert.equal(v.sheet(), '')
})

test('换了一局:上一局的「暂不开启」不带过来,照常先问定位', () => {
  const p = phone(); declinedBefore(p)
  const v = p.enter({ sessionId: '9002' }); v.start()
  assert.equal(v.sheet(), '开启定位')
})
