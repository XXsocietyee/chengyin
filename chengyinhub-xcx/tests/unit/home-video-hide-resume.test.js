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

test('弱网(2g/3g/无网)直接跳过开屏,不拉视频', () => {
  net = '3g'
  const p = page({ splashOn: true, splashIdx: 0, splashVideo: true })
  p._checkSplashNetwork()
  assert.equal(p.data.splashOut, true, '先整层淡出')
  p.onSplashFaded({ target: { id: 'hxSplash' } })
  assert.equal(p.data.splashOn, false)
  assert.equal(p.data.splashVideo, false)
})

test('开屏淡出:子元素的 transitionend 不算;淡出途中切后台直接收尾', () => {
  const p = page({ splashOn: true, splashIdx: 3, splashVideo: true })
  p.endSplash()
  assert.equal(p.data.splashOut, true)
  p.onSplashFaded({ target: { id: '' } })
  assert.equal(p.data.splashOn, true, '跳过按钮回弹结束不能当成整层淡完')
  p.onHide()
  assert.equal(p.data.splashOn, false)
  assert.equal(p.data.splashOut, false)
})

test('圣诞弹窗关闭:先淡出再卸;减弱动效直接卸', () => {
  const p = page({ popOn: true })
  p.closeXmasPop()
  assert.equal(p.data.popOut, true)
  assert.equal(p.data.popOn, true)
  p.onPopFaded({ target: { id: 'hxPop' } })
  assert.equal(p.data.popOn, false)
  const q = page({ popOn: true, reducedMotion: true })
  q.closeXmasPop()
  assert.equal(q.data.popOn, false)
})

test('Wi-Fi 下开屏照常放视频', () => {
  const p = page({ splashOn: true, splashIdx: 0, splashVideo: true })
  p._checkSplashNetwork()
  assert.equal(p.data.splashOn, true)
  assert.equal(p.data.splashVideo, true)
})

// 2026-12-09 业主:首次打开不要层层叠 —— 开屏一次只放一条(轮换)、最长 10 秒;圣诞弹窗从第二次打开起
test('开屏一次只放一条:放完(ended)直接收尾,不接下一条', () => {
  const p = page({ splashOn: true, splashIdx: 2, splashVideo: true })
  p.nextSplash()
  assert.equal(p.data.splashOut, true)
  assert.equal(p.data.splashIdx, 2)
})

test('开屏回到前台:重新挂 10 秒上限', () => {
  const p = page({ splashOn: true, splashIdx: 0, splashVideo: true })
  p.onHide()
  p._resumeSplash()
  assert.ok(timers.some((t) => t.ms === 10000), '有 10 秒上限')
  assert.equal(p.data.splashVideo, true)
})

test('圣诞弹窗:第一次打开不出,第二次起才出', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../pages/index/index.js'), 'utf8')
  assert.match(src, /if \(XMAS_ON && this\._launches > 1 && onceToday\('home_xmas_pop_day'\)\)/)
  assert.match(src, /that\._launches = countLaunch\(\);/)
  assert.match(src, /splashIdx: nextAdIndex\(that\.data\.ads\.length\)/)
  assert.match(src, /const SPLASH_CAP_MS = 10000;/)
})
