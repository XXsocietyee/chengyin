'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')
const { GlassDeck } = require('../../subpackageMember/signup/glass-deck.js')
const { shot } = require('../../subpackagePass/enter/page-shot.js')
const flush = () => new Promise(setImmediate)

// 保留生产模块之间的调用，只替换平台、下载和绘图接口。
function load(file, mocks, wx = {}, app = {}) {
  const path = require.resolve(file), local = createRequire(path), mod = {}
  const req = k => mocks[k] || local(k)
  req.async = k => Promise.resolve(req(k))
  new Function('module', 'require', 'wx', 'getApp', readFileSync(path, 'utf8'))(mod, req, wx, () => app)
  return mod.exports
}

function setup() {
  const live = new Set(), calls = [], frames = [], images = []
  const gl = new Proxy({}, { get: (_, k) => /^[A-Z_0-9]+$/.test(k) ? 0 : obj => {
    calls.push(k)
    if (k === 'checkFramebufferStatus') return 0
    if (k === 'getParameter') return 4096
    if (/^create(Texture|Framebuffer|Program)$/.test(k)) {
      const resource = {}
      live.add(resource)
      return resource
    }
    if (/^delete(Texture|Framebuffer|Program)$/.test(k)) assert.ok(live.delete(obj), k)
    return {}
  } })
  const ctx = new Proxy({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 1 })
  }, { get: (o, k) => o[k] || (() => {}) })
  const make = (width, height) => ({ width, height, getContext: () => ctx })
  const deck = new GlassDeck({ gl, width: 375, height: 812, dpr: 1, card: { x: 43, y: 200, w: 288, h: 432, r: 27 },
    makeCanvas: make, requestFrame: f => frames.push(f), loadImage: (_, f) => images.push(f), now: Date.now })
  deck.setCards([{ wKey: '1' }], 0)
  return { deck, calls, live, make, frames, images }
}

test('短进场量完以后已经退出，不再启动截图', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { deck, calls } = setup(), queries = []
  const q = { in: () => q, select: () => q, fields: () => q, exec: f => queries.push(f) }
  const wx = { createSelectorQuery: () => q, getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812 }) }
  const page = { _glass: deck, data: { ticketList: [{ wKey: '1', wSoft: 'PAPER' }], currentSwiperTicket: 0, glassOn: true },
    _enterBar() {}, _enterLift() {}, _enterDrop() {} }
  const wallet = load('../../subpackagePass/enter/wallet.js', { './ahead.js': { has: () => true } }, wx).create(page)
  wallet.go('', assert.fail)
  await flush()
  assert.equal(queries.length, 2)
  wallet.off()
  calls.length = 0
  queries.forEach(f => f([]))
  await flush()
  assert.equal(calls.length, 0)
})

test('截图各次让帧时销毁，临时资源当场还清，迟回调不再碰 GL', async () => {
  for (const stop of [1, 2, 3, 4, 5, 6]) {
    const { deck, make, calls, live, images } = setup()
    deck.setCards([{ wKey: '1', wImg: '2' }], 0)
    images[0]({ width: 64, height: 64 })
    let n = 0, count
    const rest = () => {
      if (++n !== stop) return
      if (stop === 1) assert.equal(calls.filter(c => c === 'createTexture').length, 8)
      deck.destroy()
      count = calls.length
    }
    const err = await shot({ deck, make, W: 180, H: 240, dpr: 1, rest }).catch(e => e)
    assert.ok(count)
    assert.equal(calls.length - count, 0)
    assert.equal(live.size, 0)
    assert.equal(err.message, 'enter-off')
  }
})

test('单独取消截图不销毁卡带，下一张截图仍能画', async () => {
  const { deck, live, make } = setup()
  const before = new Set(live)
  let cancel = false
  const opts = { deck, make, W: 180, H: 240, dpr: 1 }
  await assert.rejects(shot({ ...opts, rest() { cancel = true }, cancelled: () => cancel }), /enter-off/)
  assert.deepEqual(live, before)
  const next = await shot({ ...opts, rest() {} })
  assert.equal(next.canvas.height, 240)
  deck.destroy()
  assert.equal(live.size, 0)
})

test('票夹隐藏后封面迟到，回原票才上传一次，共用同一张封面', t => {
  let def
  global.getApp = () => ({ globalData: {}, getImgUrl: x => x })
  global.wx = { getStorageSync: () => '' }
  global.Page = o => { def = o }
  t.after(() => { delete global.getApp; delete global.wx; delete global.Page })
  require('../../subpackageMember/signup/index.js')
  const { deck, calls, frames, images } = setup()
  deck.setCards([{ wKey: '1', wImg: '3' }, { wKey: '2', wImg: '3' }], 1)
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const page = { ...def, _glass: deck, _walletOwner: '',
    data: { ...def.data, glassWait: true, walletState: 'ready', reduced: false },
    setData(o) { Object.assign(this.data, o) },
    _lightStart() {}, _enterArm() {}, _enterStop() {}, _gateTick() {}, _clearQrTimer() {}, _invalidateWalletRequests() {} }
  page._glassReveal()
  page.onHide()
  calls.length = 0
  images[0]({ width: 64, height: 64 })
  frames.splice(0).forEach(f => f())
  assert.equal(calls.length, 0)
  t.mock.timers.tick(3500)
  assert.equal(page.data.glassOn, false)
  page._refreshOnShow = false
  page.onShow()
  assert.equal(page.data.glassWait, true)
  deck.resume()
  assert.equal(calls.filter(k => k === 'createTexture').length, 2)
  frames.splice(0).forEach(f => f())
  t.mock.timers.tick(60)
  assert.equal(page.data.glassOn, true)
  assert.equal(deck.imgs[3].hasImg, true)
  assert.equal(deck.pending, 0)
  assert.equal(deck.index, 1)
  assert.equal(images.length, 1)
})

test('隐藏时重试到期先不读图，换走的封面不补传', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { deck, images, calls } = setup()
  deck.setCards([{ wKey: '1', wImg: '2' }], 0)
  images[0](null)
  deck.pause()
  t.mock.timers.tick(1000)
  assert.equal(images.length, 1)
  deck.resume()
  assert.equal(images.length, 2)
  deck.pause()
  calls.length = 0
  images[1]({ width: 64, height: 64 })
  deck.setCards([{ wKey: '1' }], 0)
  deck.resume()
  assert.ok(!calls.includes('createTexture'))
})

function materials(get) {
  const die = () => ({ heat() {}, free() {} })
  const createScene = () => ({ view: { dist: () => 10, Y() {}, f: 1 }, tick() {}, free() {} })
  return load('../../subpackagePass/enter/stuff.js', {
    '../run/components/run-pet/store.js': { store: { get } },
    '../run/components/run-die/engine/scene.js': { createScene },
    '../run/components/run-die/engine/die.js': { makeDie: die, restDie: die }
  }).stuff
}

test('切票后下载才返回，不再造图、烤骰子', async () => {
  let cancelled = false, created = 0
  const { deck, make, calls } = setup()
  const stuff = materials(async () => '1')
  const canvas = { createImage() { created++; return { set src(v) { this.onload() } } } }
  calls.length = 0
  const pending = stuff({ canvas, gl: deck.gl, W: 375, H: 812, make, style: 'PAPER', kit: {}, rest() {}, cancelled: () => cancelled })
  cancelled = true
  const err = await pending.catch(e => e)
  assert.equal(created, 0)
  assert.equal(calls.length, 0)
  assert.equal(err.message, 'enter-off')
})

test('前后半共用原尺寸骰面，下一轮不扣留上一轮的画布', async () => {
  const stuff = materials(async () => '1')
  const { deck, make } = setup()
  const canvas = { createImage: () => ({ set src(v) { this.onload() } }) }
  const opts = { canvas, gl: deck.gl, W: 375, H: 812, make, style: 'PAPER', kit: {}, rest() {}, cache: {} }
  const a = await stuff({ ...opts, half: 'front' })
  const b = await stuff({ ...opts, half: 'back' })
  const c = await stuff({ ...opts, half: 'front', cache: {} })
  assert.deepEqual([a.die.img.width, a.die.img.height], [1024, 640])
  assert.equal(a.die.img, b.die.img)
  assert.notEqual(a.die.img, c.die.img)
})

test('进场关掉后断开页面引用，返回时只带回原票所需信息', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const app = { globalData: {} }, redirects = []
  const wx = { getWindowInfo: () => ({}), redirectTo: o => redirects.push(o) }
  const game = load('../../subpackagePass/enter/game.js', {}, wx)
  const { methods } = load('../../pages/play/utils/play-order.js', { '../../../subpackagePass/enter/game.js': game }, wx, app)
  const page = { ...methods, data: { loading: true }, setData(o) { Object.assign(this.data, o) } }
  for (const short of [true, false]) {
    app.globalData.enter = { since: Date.now(), short, pic: '1' }
    game.give({ short, look: 'PAPER', pic: '1', page: { canvas: {} } })
    page._enterStart()
    await flush()
    const control = page._enter
    if (short) control.off()
    else {
      page.onEnterBack()
      t.mock.timers.tick(16)
      assert.equal(redirects.length, 1)
      assert.match(redirects[0].url, /enterBack=1/)
      assert.equal(app.globalData.enter.pic, '1')
      const home = game.take()
      assert.equal(home.home, true)
      assert.ok(!home.page && !home.cache)
    }
    assert.ok(!page._enter)
    assert.equal(control.back(), false)
    control.tap(0, 0)
  }
})
