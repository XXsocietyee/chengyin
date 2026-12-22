'use strict'
// 真机 z53 Q110g:没开局的路线、定位关着 —— 点「开始任务」→「开启定位」→「暂不开启」只是关掉,要再点一次「开始任务」才问「没开定位，按桌面完成？」。
// 根因:拒绝分支先 unavailable() 清掉 _pendingStart,被拦下的开局动作就此丢了。现在同一次点按里接着问。
const test = require('node:test')
const assert = require('node:assert/strict')

function harness({ merchantCount = 0 } = {}) {
  const dialogs = [], scans = []
  let definition
  global.getApp = () => ({ globalData: {}, getUserID: () => 7, sendRequest() {} })
  global.getCurrentPages = () => []
  global.Page = (p) => { definition = p }
  global.wx = { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, showToast() {}, setKeepScreenOn() {},
    getSystemInfoSync: () => ({}), getWindowInfo: () => ({}), showModal: (o) => dialogs.push(o), scanCode: (o) => scans.push(o),
    stopLocationUpdate() {}, offLocationChange() {} }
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
  page.rebuild = () => {}
  page._isPlayAccountCurrent = () => true
  page.onScanArrive = () => scans.push('scan')
  let opened = 0
  return { page, dialogs, scans, tap: () => page._startGate(node, () => { opened += 1 }), opened: () => opened }
}

test('点「暂不开启」后同一次点按里就问「按桌面完成？」,点「开始」接着开玩法', () => {
  const h = harness()
  assert.equal(h.tap(), true)
  assert.equal(h.dialogs.length, 1); assert.equal(h.dialogs[0].cancelText, '暂不开启')
  h.dialogs[0].success({ confirm: false })
  assert.equal(h.dialogs.length, 2, '不用再点一次「开始任务」')
  assert.match(h.dialogs[1].title, /没开定位，按桌面完成？/)
  assert.equal(h.opened(), 0, '没答应之前不开玩法')
  h.dialogs[1].success({ confirm: true })
  assert.equal(h.opened(), 1); assert.equal(h.page._deskStart(), true)
})

test('「再想想」:玩法不开、不记桌面完成;再点「开始任务」照旧能再问', () => {
  const h = harness()
  h.tap(); h.dialogs[0].success({ confirm: false }); h.dialogs[1].success({ confirm: false })
  assert.equal(h.opened(), 0); assert.equal(h.page._deskStart(), false)
  assert.equal(h.tap(), true); assert.equal(h.dialogs.length, 3)
})

test('不是从开局动作进来的定位说明(没有被拦下的动作):拒绝后不追问', () => {
  const h = harness()
  h.page.requestPlayLocation(); h.dialogs[0].success({ confirm: false })
  assert.equal(h.dialogs.length, 1)
})

test('有站点码的路线照旧:拒绝后走扫码,不问桌面完成', () => {
  const h = harness({ merchantCount: 2 })
  h.tap(); h.dialogs[0].success({ confirm: false })
  assert.equal(h.dialogs.length, 1); assert.equal(h.scans.length, 1); assert.equal(h.opened(), 0)
})
