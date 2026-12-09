'use strict'
// 2026-12-09 真机行为:首页切后台再回来,首屏视频继续轮换、开屏广告不卡在一帧;弱网开屏不拉视频
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
let config, store, timers, net
global.getApp = () => ({ globalData: {}, getUserID: () => '', getUserType: () => 0, getImgUrl: (v) => v, sendRequest: () => ({ abort() {} }) })
global.Page = (v) => { config = v }
beforeEach(() => {
  store = {}; timers = []; net = 'wifi'
  global.wx = {
    getStorageSync: (k) => store[k] || '', setStorageSync: (k, v) => { store[k] = v }, hideTabBar() {}, setNavigationBarColor() {},
    getNetworkType: (o) => o.success({ networkType: net }),
  }
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length }
  global.clearTimeout = () => {}
  delete require.cache[require.resolve('../../pages/index/index.js')]
  require('../../pages/index/index.js')
})
function page(patch) {
  const p = Object.assign({}, config, { data: Object.assign(JSON.parse(JSON.stringify(config.data)), patch || {}) })
  p.setData = (d, cb) => { Object.assign(p.data, d); if (cb) cb() }
  p._startHomeCanvases = () => {}
  return p
}

test('交叉淡入途中离开首页,回来后首屏视频还能轮换', () => {
  const p = page({ heroSlots: [{ id: 'a', src: 'x', top: true }, { id: 'b', src: '', top: false }] })
  p._heroNext()
  assert.equal(p._heroXfade, true)
  p.onHide()
  assert.equal(p._heroXfade, false, '淡入计时器被清掉时一并复位,否则 _heroNext 永远早退')
})

test('开屏期间切后台:卸掉视频;回来从当前这条重新播', () => {
  const p = page({ splashOn: true, splashIdx: 2, splashVideo: true })
  p.onHide()
  assert.equal(p.data.splashVideo, false)
  p._resumeSplash()
  assert.equal(p.data.splashVideo, true)
  assert.equal(p.data.splashIdx, 2, '停在哪条就从哪条接着放')
  assert.equal(p._splashPaused, false)
})

test('弱网开屏只停海报 1.5 秒,不拉视频', () => {
  net = '3g'
  const p = page({ splashOn: true, splashIdx: 0, splashVideo: true })
  p._checkSplashNetwork()
  assert.equal(p.data.splashVideo, false)
  const t = timers.find((x) => x.ms === 1500)
  assert.ok(t)
  t.fn()
  assert.equal(p.data.splashOn, false)
})

test('Wi-Fi 下开屏照常放视频', () => {
  const p = page({ splashOn: true, splashIdx: 0, splashVideo: true })
  p._checkSplashNetwork()
  assert.equal(p.data.splashVideo, true)
  assert.equal(timers.length, 0)
})
