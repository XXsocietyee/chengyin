'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const sky = require('../../pages/play/utils/story-sky.js')
const boot = require('../../pages/play/utils/play-boot.js')
const dice = require('../../pages/play/utils/dice-run.js')
const tilt = require('../../pages/play/utils/tilt.js')
const reading = require('../../pages/playrun/story/reading.js')

function platform(t) {
  const old = global.wx, styles = new Map(), listeners = new Set(), motions = new Set()
  const timers = new Map()
  let seq = 0
  t.after(() => { global.wx = old })
  for (const [set, clear] of [['setTimeout', 'clearTimeout'], ['setInterval', 'clearInterval']]) {
    t.mock.method(global, set, (fn, ms) => { timers.set(++seq, { fn, ms }); return seq })
    t.mock.method(global, clear, id => timers.delete(id))
  }
  const worklet = {
    Easing: { linear: 1, out: x => x, quad: 2 },
    shared(value) {
      return { get value() { return value }, set value(next) {
        if (typeof next === 'object') motions.add(this)
        else motions.delete(this)
        value = next.to ?? next
      } }
    },
    timing: to => ({ to }), spring: to => ({ to }),
    cancelAnimation: v => motions.delete(v)
  }
  const wx = global.wx = {
    worklet, getWindowInfo: () => ({ windowHeight: 844 }),
    onDeviceMotionChange: fn => listeners.add(fn), offDeviceMotionChange: fn => listeners.delete(fn),
    startDeviceMotionListening({ fail }) { wx.fail = fail }, stopDeviceMotionListening() {}
  }
  return { wx, styles, timers, motions, listeners, empty() {
    assert.deepEqual([styles.size, motions.size, listeners.size, timers.size], [0, 0, 0, 0])
  } }
}

function page(env) {
  let id = 0
  const p = {
    ...sky.methods, ...tilt.methods, ...dice.methods(() => {}, {}),
    _plainStop() {}, _sky: true, renderer: 'skyline', queries: [], replies: [],
    data: { chapterFull: true, lookOn: true, wfxKind: 'star', wfxDots: [{}, {}], dice: { on: true, look: 'stardust' } },
    setData(patch) { Object.assign(this.data, patch) },
    _settleStory() { assert.fail('迟到的观察回调') },
    createIntersectionObserver() {
      return { relativeToViewport() { return this }, observe(sel, cb) { p.observe = cb }, disconnect() { p.disconnected = true } }
    },
    createSelectorQuery() {
      return { select() { return this }, fields() { return this }, boundingClientRect() { return this },
        exec(fn) { p.queries.push(fn) } }
    },
    applyAnimatedStyle(sel, fn, opts, cb) {
      const styleId = id++
      env.styles.set(styleId, sel)
      if (p.delay) p.replies.push(() => cb({ styleId }))
      else cb({ styleId })
    },
    clearAnimatedStyle(sel, ids) {
      for (const key of ids) { assert.equal(env.styles.get(key), sel); env.styles.delete(key) }
    }
  }
  reading.into(p)
  return p
}

function leave(p) {
  boot.left(p)
  p._diceFree()
  p._tiltStop()
  p._playDisposed = true
  p._skyUnwatch()
}

test('连续进退 20 次，每次退出都释放样式、监听、动画和定时器', t => {
  const env = platform(t)
  for (let i = 0; i < 20; i++) {
    const p = page(env)
    p._skyWatch()
    p._skyBind()
    p.queries.shift()([{ height: 20 }, { height: 20 }])
    p._tiltStart()
    p._skyTilt('1,1')
    p._diceFallSky()
    p._diceTip('down')
    p._skyPaper(1, 1, 1)
    p._skyPaper(0, 0, 0)
    p._skyPaper(1, 1, 1)
    sky.skyFade(p, '.chfull', 200)
    p._inkWatch()
    p._firstGo('')
    assert.equal(env.styles.size, 8)
    assert.equal(env.motions.size, 5)
    assert.equal(env.listeners.size, 1)
    leave(p)
    assert.ok(p.disconnected)
    assert.equal(p._skyTop, null)
    assert.equal(p._diceG, null)
    env.empty()
  }
})

test('临时隐藏后沿用共享滚动值，旧监听、旧绑定回执不影响重挂', t => {
  const env = platform(t), p = page(env)
  p.delay = true
  p._skyWatch(); p._skyBind(); p._tiltStart()
  const observer = p.observe, fail = env.wx.fail, motion = [...env.listeners][0]
  const top = p._skyTop
  top.value = 42
  p._tiltStop()
  p._themeHidden = true
  p._skyUnwatch()
  assert.equal(env.motions.size, 0)
  const oldMeasure = p.queries.shift()
  p.delay = false
  p._tiltStart()
  p._themeHidden = false
  p._skyWatch(); p._skyBind()
  p.queries.shift()([{ height: 20 }, { height: 20 }])
  oldMeasure([{ height: 20 }])
  observer({ id: 'row', intersectionRatio: 1 })
  fail(); motion({ gamma: 1, beta: 1 })
  p.replies.forEach(fn => fn())
  assert.equal(p._skyTop, top)
  assert.equal(top.value, 42)
  assert.deepEqual(p._skySeen, {})
  assert.equal(env.listeners.size, 1)
  assert.equal(env.styles.size, 3)
  assert.ok(p._skyClock)
  leave(p)
  env.empty()
})

test('退出时交还进场画布，迟到的测量、弹簧和样式编号不能重启', t => {
  const env = platform(t), p = page(env)
  let off = 0
  p._enter = { off() { off++ } }
  p.delay = true
  p._skyBind()
  p._diceFallSky()
  p.data.heroBox = { show: true }
  env.wx.createSelectorQuery = p.createSelectorQuery
  p._heroGrow({ width: 10, height: 10, left: 0, top: 0 })
  p.queries.pop()([{ width: 20, height: 20, left: 0, top: 0 }])
  leave(p)
  boot.left(p)
  p.queries.shift()([{ height: 20 }, { height: 20 }])
  p.replies.forEach(fn => fn())
  assert.equal(off, 1)
  assert.equal(p._enter, null)
  env.empty()
})

test('退出取消等待中的预读重试并结清原调用', async t => {
  const env = platform(t), p = page(env)
  let calls = 0
  p._enterOn = true
  p._diceSoonOf = () => null
  p._diceRead = async () => { calls++; return { netFail: true } }
  p._diceEarly()
  const job = p._diceSoon.job
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(env.timers.size, 1)
  leave(p)
  assert.equal((await job).netFail, true)
  assert.equal(calls, 1)
  env.empty()
})

test('旧总控释放后，宠物测量、震动和听读计时器不再访问新页面', async t => {
  const env = platform(t)
  t.mock.method(require('../../pages/playrun/core/fonts.js'), 'loadFonts', async () => [])
  const { createHost } = require('../../pages/playrun/story/host.js')
  const p = page(env), writes = []
  const host = p._dice = createHost({ set: patch => writes.push(patch), page: {
    up() {}, lay() {}, still: () => false, kid: () => ({}), pill() {}
  } })
  host.view({ scene: 'story' })
  host.scroll(0)
  host.page('shake')
  assert.ok(env.timers.size >= 3)
  leave(p)
  const count = writes.length
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(writes.length, count)
  env.empty()
})

test('屏外行不回调，超时只落定一次，卸载后迟到的行不再登记', t => {
  const env = platform(t), p = page(env)
  let settled = 0
  p._settleStory = () => settled++
  p.data.chapterParas = [{ i: 0 }, { i: 1 }]
  p._skyWatch()
  p._skyProbe()
  p.queries.shift()([{ top: 0, height: 200 }])
  const row = [{ top: 0, bottom: 20, height: 20 }]
  p.queries.shift()(row)
  const deadline = [...env.timers.values()].find(timer => timer.ms === 300)
  deadline.fn()
  p.queries.shift()(row)
  assert.equal(settled, 1)
  assert.deepEqual(p._skySeen, { 'chapter-block-0': 1 })
  p._skyProbe()
  p.queries.shift()([{ top: 0, height: 200 }])
  leave(p)
  p.queries.forEach(fn => fn(row))
  assert.equal(settled, 1)
  env.empty()
})

test('星尘画布导出期间退出，迟到的导出不再创建下一帧', async t => {
  const env = platform(t)
  let pending
  const ctx = { scale() {}, createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }
  env.wx.getWindowInfo = () => ({ windowWidth: 390, windowHeight: 844 })
  env.wx.createOffscreenCanvas = opts => ({ ...opts, getContext: () => ctx })
  env.wx.canvasToTempFilePath = opts => { pending = opts }
  const { createAir } = require('../../pages/playrun/story/air.js')
  const world = require('../../pages/play/utils/proto-world.js')
  const air = createAir({ world, page: page(env), sky: () => true })
  air.sync('k', { style: 'STARDUST', palette: 'DEFAULT', dice: true })
  const [id, timer] = [...env.timers][0]
  env.timers.delete(id)
  timer.fn()
  assert.ok(pending.canvas.width > 0)
  air.free()
  assert.equal(pending.canvas.width, 0)
  pending.success({})
  await new Promise(resolve => setImmediate(resolve))
  env.empty()
})
