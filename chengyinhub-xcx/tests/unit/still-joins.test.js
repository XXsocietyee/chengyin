'use strict'
// 进离场中间不停住：量那一段屏上连续多久一点没动。画面在 artifacts-still/看 里用浏览器走。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const X = path.join(__dirname, '../..')
/** 每 step 毫秒取一次样，最长多少毫秒一点没变 */
const longest = (at, from, to, step = 10) => { let was = at(from), n = 0, most = 0; for (let t = from + step; t <= to; t += step) { const now = at(t); n = now === was ? n + step : 0; most = Math.max(most, n); was = now } return most }

/* ---------- 路线地图 ---------- */
const RF = require('../helpers/route-fly.js'), FLY = path.join(X, 'pages/playkit/components/route-fly/index.js')
/** 微信里布局的 observer 会赶在 attached 前面；early = 先后就是这样 */
function fly(card, early) {
  let def; const was = { Component: global.Component, wx: global.wx, getApp: global.getApp }
  Object.assign(global, { Component: (d) => { def = d }, wx: { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }) }, getApp: () => ({ globalData: {} }) })
  delete require.cache[FLY]; require(FLY)
  const L = RF.layoutFromCoords(Array.from({ length: 8 }, (_, i) => [0.001 + (i % 3) * 0.0011, 0.001 + i * 0.0009]))
  const vm = { ...def.methods, data: { ...structuredClone(def.data), layout: { ...L, drawn: true }, img: 'a.jpg', drawn: true, hold: true, card, look: 'paper', pal: 'default' }, setData(p) { Object.assign(this.data, p) }, triggerEvent() {} }
  if (early) def.observers.layout.call(vm); def.lifetimes.attached.call(vm); clearInterval(vm._wd); Object.assign(global, was); return vm
}
test('路线地图：分完点露出来第一格就在动，布局先到、后到都一样', () => {
  for (const early of [true, false]) {
    const vm = fly({ quick: true, dice: true, chs: [], stats: [] }, early), at = (t) => RF.camCss(vm._tl.frameAt(t).cam)
    assert.ok(longest(at, 0, 1200) <= 20, `布局${early ? '先' : '后'}到，停了 ${longest(at, 0, 1200)} 毫秒`); assert.equal(vm._tl.T_BLACK, 0); assert.equal(vm.data.cam, at(0), '备着的那一格就是起步那一格')
  }
})
test('路线地图：没开掷骰的那一遍照旧，黑幕退了才动', () => { for (const early of [true, false]) assert.equal(fly({ chs: [], stats: [] }, early)._tl.T_BLACK, 417) })

test('路线地图：露出来 450 毫秒以后「跳过」才淡进来；点地图照样跳；没开掷骰的一露出来就有', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const wxml = require('node:fs').readFileSync(path.join(X, 'pages/playkit/components/route-fly/index.wxml'), 'utf8'), hush = /\{\{(card\.dice && !skipIn[^}]*)\? 'is-hush'/.exec(wxml)
  assert.ok(hush, '外层没有挂 is-hush'); const hidden = (vm) => new Function('card', 'skipIn', 'vmode', 'reducedMotion', 'return !!(' + hush[1] + ')')(vm.data.card, vm.data.skipIn, vm.data.vmode, vm.data.reducedMotion)
  const open = (card) => { const vm = fly(card, false); vm.play(); vm.onImgLoad(); return vm }
  const vm = open({ quick: true, dice: true, chs: [], stats: [] }); assert.ok(hidden(vm), '刚露出来就看得见'); t.mock.timers.tick(440); assert.ok(hidden(vm), '不到 450 毫秒'); t.mock.timers.tick(20); assert.ok(!hidden(vm), '过了 450 毫秒还没出来')
  const tap = open({ quick: true, dice: true, chs: [], stats: [] }); tap.onSkip(); assert.equal(tap.data.blackOff, true, '藏着的时候点地图也要能跳'); assert.ok(!hidden(open({ chs: [], stats: [] })))
  vm._stop(); tap._stop()
})

/* ---------- 护照最后那一格盖着真票夹 ---------- */
let wallet; const G = {}, was = { getApp: global.getApp, Page: global.Page, wx: global.wx }
global.getApp = () => ({ globalData: G, getImgUrl: (s) => s, getUserID: () => '7', getPageSize: () => 10, getTotalPage: (t, n) => Math.ceil(t / n), getRequestErrorMessage: (r, s) => s, sendRequest() {} })
global.Page = (p) => { wallet = p }; global.wx = { getStorageSync: () => '', setStorageSync() {}, showToast() {} }
require(path.join(X, 'subpackageMember/signup/index.js')); test.after(() => Object.assign(global, was))
function land(t, pic = { path: 'p.jpg', title: '样例路线', at: Date.now() }) {
  const vm = { ...wallet, data: structuredClone(wallet.data), setData(p, cb) { for (const [k, v] of Object.entries(p)) if (!/[.[]/.test(k)) this.data[k] = v; if (cb) cb() } }; ['_prefetchPlay', '_glassSync', '_lightStart', '_waitLogin', '_deckSend'].forEach((k) => { vm[k] = () => {} })
  G.walletPic = pic; G.walletHand = { key: '_topic', owner: '7', at: Date.now(), row: { id: 31, ownerType: 1, ownerId: 4, registrationStatus: 2, paymentStatus: 2, clearState: 'CLEARED', topicCompleted: true, cmsTopic: { id: 4, name: '样例路线', imgUrl: 'a.jpg', productType: 1 } } }
  vm._walletOwner = '7'; vm._topic = vm._activity = { list: [], state: 'loading' }; vm.takeHand(); return vm
}
test('换到票夹：护照最后那一格盖着，画布和左右两张都好了才淡掉；手一碰马上撤；不是这张票的不盖', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const run = (ms) => { for (let i = 0; i < ms; i += 20) t.mock.timers.tick(20) }, vm = land(t); assert.equal(vm.data.handPic, 'p.jpg'); assert.equal(G.walletPic, null); assert.equal(vm._takeNudge(), false, '刚落稳的票不往旁边探')
  run(3000); assert.equal(vm.data.handPic, 'p.jpg', '票还没读完，不撤'); Object.assign(vm, { _topic: { list: [], state: 'ready' }, _activity: { list: [], state: 'empty' }, _hand: null, _glass: { drawn: true, pending: 1, raf: false } }); vm.data.glassOn = true
  run(600); assert.equal(vm.data.handPicOut, false, '左右两张的图还在路上'); vm._glass.pending = 0; run(300); assert.equal(vm.data.handPicOut, true); run(400); assert.equal(vm.data.handPic, '')
  const a = land(t); a._glassPt = () => null; a.onGlassStart({ touches: [] }); assert.equal(a.data.handPic, ''); const b = land(t); run(9000); assert.equal(b.data.handPic, '', '最多盖 8 秒')
  assert.equal(land(t, { path: 'p.jpg', title: '别的', at: Date.now() }).data.handPic, ''); assert.equal(land(t, null).data.handPic, '')
})

/* ---------- 护照合上、票升到位以后 ---------- */
test('票夹的标题和按钮跟着票一起出来：票到位的时候它们也到位，不先停一下', () => {
  const P = path.join(X, 'subpackagePass/run-passport'), T = require(path.join(P, 'times.js')).home, { rising } = require(path.join(P, 'stardust-move.js')), css = require('node:fs').readFileSync(path.join(P, 'index.wxss'), 'utf8')
  const show = Number(/\.rp__btn \{[^}]*transition: opacity ([.\d]+)s/.exec(css)[1]) * 1000, at = (t) => { const r = rising(t, 390, 844); return `${r ? Math.round(r.y) : ''} ${Math.round(Math.min(1, Math.max(0, (t - T.side[0]) / show)) * 100)}` }
  assert.ok(T.side[0] > T.rise[0] && T.side[0] < T.rise[1], '票还在往上走就该出来了'); assert.ok(longest(at, T.go[0] + 60, T.side[0] + show) <= 50, `按钮出来以前停了 ${longest(at, T.go[0] + 60, T.side[0] + show)} 毫秒`); assert.ok(T.ms - T.hit < 250, '都到位了还多停')
})

/* ---------- 纸本章节门 ---------- */
test('纸本章节门：「第一章」写完停着，纸上的灯影、毛边一直在动；没开掷骰的、减弱动态照旧什么都不画', () => {
  const F = path.join(X, 'pages/playkit/components/chapter-flip/index.js'), was = { Component: global.Component, wx: global.wx }; let def; global.Component = (d) => { def = d }; global.wx = {}; delete require.cache[F]; require(F); Object.assign(global, was)
  const paint = (look, reduced) => (t) => {
    const out = [], ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => { out.push(k + a.map((v) => (typeof v === 'number' ? v.toFixed(1) : v)).join()); return { addColorStop: (n, c) => out.push(n + c) } }), set(o, k, v) { o[k] = v; return true } })
    const vm = { ...def.methods, _S: 1, _W: 390, _H: 844, _off: () => { throw new Error('没有画布') }, _at() {}, _colors: () => ({ bg: '#1C1A18', ink: '#EEE6D2' }), data: { mode: 'gate', gp: {}, look, reducedMotion: reduced }, setData(p) { Object.assign(this.data, p) } }; vm._v = 'brush'; const now = Date.now; Date.now = () => 1; try { vm._gateIntro({ number: '1' }) } finally { Date.now = now } vm._drawVariant(ctx, t); return out.join('|')
  }
  const on = paint({ style: 'PAPER', dice: true }); assert.ok(longest(on, 2300, 6300, 100) === 0, `停了 ${longest(on, 2300, 6300, 100)} 毫秒`); assert.equal(paint({ style: 'PAPER' })(3000), ''); assert.equal(paint({ style: 'PAPER', dice: true }, true)(3000), '')
})
test('画布没好以前垫着的那张票：下半截用护照算好的颜色，不先暗一下；平常进票夹照旧', () => {
  const vm = land(null, { path: 'p.jpg', title: '样例路线', at: Date.now(), tone: [80, 70, 60] }); clearTimeout(vm._picTimer); clearTimeout(vm._handTimer)
  assert.match(vm.data.handTone, /rgba\(80,70,60,0\.92\) 100%/); assert.match(vm.data.handTone, /backdrop-filter:none/); assert.equal(wallet.data.handTone, '')
  assert.match(require('node:fs').readFileSync(path.join(X, 'subpackageMember/signup/index.wxml'), 'utf8'), /wt__tint" style="\{\{index === currentSwiperTicket \? handTone : ''\}\}"/)
})
