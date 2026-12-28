'use strict'
// 末世进场认手：按着拖拨风雨，手机给得出倾斜就用；轻点和返回照旧。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const hand = () => require(path.join(X, 'subpackagePass/enter/hand.js'))

test('点一下不算按着；拖开了才算，拖过的那次松手不当轻点', () => {
  const h = hand().create()
  h.down(100, 200); assert.equal(h.touch.down, false); h.move(104, 202); assert.equal(h.touch.down, false)
  assert.deepEqual(h.up(false), { x: 100, y: 200 })
  h.down(100, 200); assert.equal(h.move(160, 210), true)
  assert.deepEqual([h.touch.down, h.touch.x, h.touch.y], [true, 160, 210])
  assert.equal(h.up(false), null); assert.equal(h.touch.down, false)
  h.down(1, 1); assert.equal(h.up(true), null, '系统取消的不算轻点')
})
test('收不到松手的那一页：停手一会儿自己放开', () => {
  let t = 0
  const h = hand().create({ stale: 600, now: () => t })
  h.down(0, 0); h.move(50, 0); assert.equal(h.touch.down, true)
  t = 700; assert.equal(h.touch.down, false)
})
test('倾斜：不用另外同意才开；按开头那一下算平，收场放手', () => {
  const on = [], w = { startAccelerometer() {}, stopAccelerometer() { w.off = true }, onAccelerometerChange: (f) => on.push(f), offAccelerometerChange() {}, getPrivacySetting: (o) => o.success({ needAuthorization: false }) }
  const h = hand().create()
  h.tilt(w); on[0]({ x: 0.1, y: -0.5, z: 0 }); assert.deepEqual([h.touch.tx, h.touch.ty], [0, 0])
  on[0]({ x: 0.4, y: -0.5, z: 0 }); assert.ok(h.touch.tx > 0.5 && h.touch.tx <= 1); on[0]({ x: 9, y: -9, z: 0 }); assert.deepEqual([h.touch.tx, h.touch.ty], [1, 1])
  h.stop(); assert.equal(w.off, true); assert.deepEqual([h.touch.tx, h.touch.ty], [0, 0])
  const ask = Object.assign({}, w, { getPrivacySetting: (o) => o.success({ needAuthorization: true }), onAccelerometerChange: () => assert.fail('要同意的不开') })
  hand().create().tilt(ask)
  hand().create().tilt({})
})
test('两页都把手递给末世那套：别的套不认，pages/play 不用改', () => {
  assert.equal(require(path.join(X, 'subpackagePass/enter/survival.js')).TOUCH, true)
  ;['star', 'cyber', 'paper'].forEach((n) => assert.equal(require(path.join(X, 'subpackagePass/enter/' + n + '.js')).TOUCH, undefined))
  const w = read('subpackagePass/enter/wallet.js'), g = read('subpackagePass/enter/game.js'), x = read('subpackageMember/signup/index.wxml')
  assert.match(w, /touch: hand\.touch/); assert.match(g, /touch: hand\.touch/); assert.match(g, /page\.noop = /)
  assert.match(x, /bindtouchstart="onEnterTap" bindtouchmove="onEnterMove" bindtouchend="onEnterUp" bindtouchcancel="onEnterUp"/)
})
test('游戏页：拖开不快进、轻点照旧快进，落地收场把 noop 还回去', async () => {
  const run = require(path.join(X, 'subpackagePass/enter/run.js')), stub = (f, m) => { const k = require.resolve(path.join(X, 'subpackagePass/enter', f)); require.cache[k] = { id: k, filename: k, loaded: true, exports: m } }
  stub('stuff.js', { stuff: async () => ({ buddy: {} }), cellOf: () => null }); stub('land.js', { create: () => ({ off() {} }) })
  const was = { kit: run.kit, play: run.play, wx: global.wx }
  let fast = 0, given = null, end = null
  const cv = { requestAnimationFrame: (f) => setImmediate(f), getContext: () => ({}) }
  run.kit = () => ({ TOUCH: true, HAND: 1, MS: 9, back: async (o) => { given = o.touch; return { draw() {}, off() {} } } })
  run.play = (o) => { end = o.onEnd; return { fast: () => { fast += 1 }, back: () => true, stop() {} } }
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }), createSelectorQuery: () => ({ in() { return this }, select() { return this }, fields() { return this }, exec: (f) => f([{ node: cv }]) }) }
  try {
    const noop = () => {}, page = { noop, data: {}, setData() {}, selectComponent: () => null }, wait = (ms) => new Promise((f) => setTimeout(f, ms))
    const enter = require(path.join(X, 'subpackagePass/enter/game.js')).create(page, { note: { look: 'SURVIVAL', pic: 'a' }, done() {}, away() {} })
    for (let i = 0; i < 60 && page.noop === noop; i += 1) await wait(50)
    assert.notEqual(page.noop, noop)
    enter.tap(100, 300); page.noop({ touches: [{ clientX: 200, clientY: 300 }] }); await wait(230)
    assert.equal(fast, 0, '拖的时候不快进'); assert.deepEqual([given.down, given.x], [true, 200])
    enter.tap(100, 300); await wait(230); assert.equal(fast, 1, '轻点照旧快进')
    end('done'); assert.equal(page.noop, noop)
  } finally { run.kit = was.kit; run.play = was.play; global.wx = was.wx }
})
test('末世前半：拖着画出来的和不拖的不一样', () => {
  const js = read('subpackagePass/enter/survival-world.js')
  assert.match(js, /tc\.down \? \(tc\.x \/ W - \.5\) \* 2/, '画面读的就是 hand.touch 的 down、x、y、tx、ty')
})
