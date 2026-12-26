'use strict'
// 票夹等平台回调的地方要有时限：画布节点、画布里的封面、进场换上画布那两格。
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const load = require('node:module').createRequire(require.resolve('../../subpackagePass/enter/wallet.js'))

let def
global.getApp = () => ({ globalData: {}, getUserID: () => '7', getImgUrl: s => s })
global.wx = { getStorageSync: () => '' }
global.Page = p => { def = p }
require('../../subpackageMember/signup/index.js')
const { GlassDeck } = require('../../subpackageMember/signup/glass-deck.js')

function glassPage(t, exec) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const images = []
  const gl = new Proxy({}, { get: (_, k) => (k === 'getShaderParameter' || k === 'getProgramParameter' ? () => true : k === 'checkFramebufferStatus' ? () => 3 : k === 'FRAMEBUFFER_COMPLETE' ? 3 : /^[A-Z_0-9]+$/.test(String(k)) ? 0 : () => ({})) })
  const canvas = { getContext: () => gl, requestAnimationFrame() {}, createImage() { const img = {}; images.push(img); return img } }
  const q = { in: () => q, select: () => q, fields: () => q, exec: f => exec(f, [{ node: canvas, width: 390, height: 500 }]) }
  const before = global.wx
  t.after(() => { global.wx = before })
  global.wx = { createSelectorQuery: () => q, createOffscreenCanvas: () => ({ getContext: () => ({}) }) }
  const p = { ...def, data: { ...structuredClone(def.data), glassWant: true, glassWait: true, walletState: 'loading' },
    _glassScreen: { W: 390, H: 844, rpx: 0.52, cardY: 200, dpr: 2 }, setData(o) { Object.assign(this.data, o) } }
  return { p, images }
}

test('画布节点查询一直不回：到时退回 WXML 卡带，迟到的节点不再接管', t => {
  let late
  const { p } = glassPage(t, (f, res) => { late = () => f(res) })
  p._glassInit()
  t.mock.timers.tick(90000)
  assert.deepEqual([p.data.glassWant, p.data.glassWait, p.data.glassOn], [false, false, false])
  late()
  assert.ok(!p._glass)
})

test('画布节点按时回来：超时不再把它撤掉', t => {
  const { p } = glassPage(t, (f, res) => f(res))
  p._glassInit()
  t.mock.timers.tick(90000)
  assert.ok(p._glass && p.data.glassWant)
})

test('封面既不成功也不失败：按失败算，走原有 1、3、8 秒重试，次数不变', t => {
  const { p, images } = glassPage(t, (f, res) => f(res))
  p._glassInit()
  assert.ok(p._glass instanceof GlassDeck)
  p._glass.setCards([{ wKey: 'topic-1', wImg: 'A' }], 0)
  assert.equal(images.length, 1)
  t.mock.timers.tick(20000)
  assert.equal(p._glass.pending, 0)
  for (const ms of [1000, 3000, 8000]) { t.mock.timers.tick(ms); t.mock.timers.tick(20000) }
  t.mock.timers.tick(90000)
  assert.equal(images.length, 4)
  assert.equal(p._glass.imgs.A.exhausted, true)
  images[0].onload()   // 迟到的不认，pending 不会减成负数
  assert.equal(p._glass.pending, 0)
})

// 实跑进场接线；套装、截图、画布按合成数据给。frames=false：备好以后画布一格都不回
function enter(t, { home = false } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const calls = [], app = { globalData: {}, getUserID: () => '7' }
  const state = { frames: true }
  const list = [{ id: 31, wKey: '31', ownerId: 4, kind: 'topic', wEnter: 'X', wGo: '开始游戏' }]
  const page = {
    _walletOwner: '7', _topic: { list }, _glass: { dpr: 2, pending: 0 },
    data: { ticketList: list, currentSwiperTicket: 0, glassOn: true, glassWant: true, navTop: 80, navH: 44, enterDim: home },
    setData(o, cb) { Object.assign(this.data, o); if (cb) cb() },
    _enterLift() {}, _enterBar() {}, _enterDrop() { return Promise.resolve() },
  }
  const gl = new Proxy({}, { get: (_, k) => (/^[A-Z_0-9]+$/.test(String(k)) ? 0 : () => ({})) })
  const x = { drawImage() {}, putImageData() {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: () => ({ data: new Uint8Array(32) }) }
  const node = { getContext: () => gl, requestAnimationFrame: f => { if (state.frames) setTimeout(f, 16) } }
  const q = { in: () => q, select: () => q, fields: () => q, exec: f => f([{ node }]) }
  const wx = { getWindowInfo: () => ({ windowWidth: 16, windowHeight: 16, pixelRatio: 1 }), createSelectorQuery: () => q,
    createOffscreenCanvas: () => ({ getContext: () => x }), canvasToTempFilePath: o => o.success({ tempFilePath: 'f' }), redirectTo: () => calls.push('redirect') }
  const half = { draw() {}, off() {} }
  const R = { has: () => true, kit: () => ({ HAND: 100, front: async () => half }), createRest: () => ({ rest: async () => {}, off() {} }),
    give() {}, take() {}, play: () => { calls.push('play'); return { stop() {} } }, OFF: 'enter-off' }
  const mocks = {
    './run.js': R, './page-shot.js': { MOST: 2000, shot: async () => ({ canvas: {}, boxes: [{ x: 0, y: 0, w: 1, h: 1 }] }), flat: async () => ({ canvas: {} }) },
    './stuff.js': { stuff: async () => ({}), early() {}, palOf: () => '' }, './ahead.js': { has: () => true, pack: async () => true, warm: async () => {} },
    './hand.js': { create: () => ({ stop() {}, touch: {} }) }, '../../utils/pet-choice.js': { current: () => 'p' },
  }
  const m = {}
  new Function('module', 'require', 'wx', 'getApp', readFileSync(load.resolve('./wallet.js'), 'utf8'))(m, k => mocks[k] || load(k), wx, () => app)
  const wallet = m.exports.create(page)
  const tick = async ms => { for (let i = 0; i < ms; i += 100) { t.mock.timers.tick(Math.min(100, ms - i)); for (let k = 0; k < 4; k++) await new Promise(setImmediate) } }
  return { page, wallet, calls, state, tick }
}

test('备好后点开始，画布那两格不回：撤掉盖屏画布，照短版进游戏', async t => {
  const { page, wallet, calls, state, tick } = enter(t)
  wallet.arm(); await tick(1000)
  assert.ok(wallet.ready)
  state.frames = false
  wallet.go('play', () => calls.push('plain'))
  assert.equal(page.data.enterOn, true)
  await tick(8000)
  assert.equal(page.data.enterOn, false)
  assert.ok(calls.includes('redirect') || calls.includes('plain'), calls.join())
  assert.ok(!calls.includes('play'))
})

test('退回票夹倒放时画布那两格不回：撤掉黑幕和盖屏画布', async t => {
  const { page, wallet, state, tick } = enter(t, { home: true })
  state.frames = false
  wallet.home(); wallet.arm()
  await tick(8000)
  assert.deepEqual([page.data.enterDim, !!page.data.enterOn], [false, false])
})

test('画布两格正常回来：照常开演，时限不打断', async t => {
  const { page, wallet, calls, tick } = enter(t)
  wallet.arm(); await tick(1000)
  wallet.go('play', () => calls.push('plain'))
  await tick(8000)
  assert.deepEqual(calls, ['play'])
  assert.equal(page.data.enterShow, true)
})
