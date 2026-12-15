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

// 2026-12-10 业主:开屏四条连着放,一页一条;「跳过」到下一条,长按全部跳过
test('开屏四条连着放:放完一条接下一条,第四条之后才收尾', () => {
  const p = page({ splashOn: true, splashIdx: 0, splashVideo: true })
  p.nextSplash(); p.nextSplash(); p.nextSplash()
  assert.equal(p.data.splashIdx, 3)
  assert.equal(p.data.splashOut, false)
  p.nextSplash()
  assert.equal(p.data.splashOut, true)
  assert.equal(p.data.splashIdx, 3)
})

// 2026-12-14 业主:每条放完再换 —— 读到时长按「时长 + 2 秒」兜底(最多 30 秒)
// 2026-12-14 审计:读到时长之前只等 10 秒,弱网 4 条不再占屏约 2 分钟
test('每条放完再换:读到时长前 10 秒兜底,读到后按时长 + 2 秒(上限 30 秒),到点换下一条,不是整段结束', () => {
  const p = page({ splashOn: true, splashIdx: 1, splashVideo: true })
  p._armSplash()
  assert.ok(timers.some((x) => x.ms === 10000), '读到时长前 10 秒兜底')
  assert.ok(!timers.some((x) => x.ms === 30000))
  p.onSplashMeta({ detail: { duration: 45 } })
  assert.equal(timers[timers.length - 1].ms, 30000, '长视频封顶 30 秒')
  p.onSplashMeta({ detail: { duration: 14.5 } })
  const t = timers.filter((x) => x.ms === 16500).pop()
  t.fn()
  assert.equal(p.data.splashIdx, 2)
  assert.equal(p.data.splashOut, false)
})

test('某条加载失败:跳到下一条;淡出途中再触发不改条目', () => {
  const p = page({ splashOn: true, splashIdx: 0, splashVideo: true })
  p.onSplashVideoError()
  assert.equal(p.data.splashIdx, 1)
  p.endSplash()
  p.nextSplash()
  assert.equal(p.data.splashIdx, 1)
})

// 2026-12-14 业主:「跳过」点一下四条一起跳过(取代 12-10 的点按下一条 / 长按全跳)
test('「跳过」点一下全部跳过', () => {
  const wxml = require('fs').readFileSync(require('path').join(__dirname, '../../pages/index/index.wxml'), 'utf8')
  assert.match(wxml, /class="hx-skip" catchtap="endSplash" aria-role/)
  assert.doesNotMatch(wxml, /catchlongpress="endSplash"/)
  assert.match(wxml, /wx:for="\{\{ads\}\}" wx:key="src" class="\{\{index <= splashIdx \? 'on' : ''\}\}"/)
})

test('开屏回到前台:重新挂兜底上限', () => {
  const p = page({ splashOn: true, splashIdx: 0, splashVideo: true })
  p.onHide()
  p._resumeSplash()
  assert.ok(timers.some((t) => t.ms === 10000), '有兜底(2026-12-14 审计:读到时长前 10 秒)')
  assert.equal(p.data.splashVideo, true)
})

test('圣诞弹窗:第一次打开不出,第二次起才出', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../pages/index/index.js'), 'utf8')
  assert.match(src, /if \(XMAS_ON && this\._launches > 1 && onceToday\('home_xmas_pop_day'\)\)/)
  assert.match(src, /that\._launches = countLaunch\(\);/)
  assert.match(src, /splashOn: true, splashIdx: 0,/)
  assert.match(src, /const SPLASH_CAP_MS = 30000, SPLASH_WAIT_MS = 10000;/)   // 2026-12-14 审计
  // 2026-12-14 业主:点一下「跳过」四条一起跳过
  assert.match(require('fs').readFileSync(require('path').join(__dirname, '../../pages/index/index.wxml'), 'utf8'), /class="hx-skip" catchtap="endSplash"/)
})
