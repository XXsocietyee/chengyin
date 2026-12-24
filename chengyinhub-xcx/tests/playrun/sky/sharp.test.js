'use strict'
// 星尘默认：底图照屏幕真实倍数烘，掷骰地面停着 3 倍、在动 2.4。别的外观一处不变。逐点比见 measure.js（要浏览器）。
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), Module = require('node:module')
const X = path.join(__dirname, '../../..'), at = (f) => require(path.join(X, f)), scale = at('utils/canvas-scale.js'), sharp = at('pages/playrun/story/sharp.js'), world = at('pages/play/utils/proto-world.js'), ground = at('pages/playrun/story/ground.js'), { createBackdrop } = at('pages/playrun/story/backdrop.js')
function phone(t, ratio, memory = 8192) {
  const old = global.wx, log = { made: [], out: [] }; t.after(() => { global.wx = old; scale.forget() }); scale.forget()
  const px = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), ctx = () => new Proxy({}, { set: () => true, get: (o, k) => (...a) => (/Gradient$/.test(k) ? { addColorStop() {} } : k === 'createImageData' ? px(a[0], a[1]) : k === 'getImageData' ? px(a[2], a[3]) : undefined) })
  global.wx = { getWindowInfo: () => ({ windowWidth: 407, windowHeight: 904, pixelRatio: ratio }), getDeviceInfo: () => ({ memorySize: memory }), getStorageSync: () => '', setStorageSync() {}, createOffscreenCanvas: (o) => { const x = ctx(), c = { width: o.width, height: o.height, getContext: () => x }; log.made.push(c); return c }, canvasToTempFilePath: (o) => { log.out.push([o.canvas.width, o.canvas.height, o.quality]); o.success({ tempFilePath: 'p' }) } }
  return log
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const story = async (look) => { const page = { data: { worldBg: '' }, _look: { dice: true, ...look }, _lookKey: 'k', _chapterWeather: () => '', _skyBind() {}, setData(d) { Object.assign(this.data, d) } }; createBackdrop({ world, page, ground }).sync(); await wait(30); return page.data.worldBg }
const STAR = { style: 'STARDUST', palette: 'DEFAULT' }

test('故事页底图：3 倍屏就是 3 倍，老手机一边不过 1365，画布都放掉', async (t) => {
  let log = phone(t, 3); assert.equal(await story(STAR), 'p'); assert.deepEqual(log.out, [[1413, 2904, 0.94]]); assert.ok(log.made.every((c) => c.width === 0 && c.height === 0))
  log = phone(t, 3, 2800); await story(STAR); assert.deepEqual(log.out[0].slice(0, 2), [664, 1365])
  log = phone(t, 1); await story(STAR); assert.deepEqual(log.out[0].slice(0, 2), [471, 968], '一倍屏不白放大')
})
test('大图导不出来：退一半再试一次，还不行就留底色，画布都放掉', async (t) => {
  for (const bad of [1, 2]) { const log = phone(t, 3), ok = global.wx.canvasToTempFilePath; let n = 0; global.wx.canvasToTempFilePath = (o) => { n += 1; if (n <= bad) o.fail({}); else ok(o) }; assert.equal(await story(STAR), bad === 1 ? 'p' : ''); assert.equal(n, 2); if (bad === 1) assert.deepEqual(log.out, [[707, 1452, 0.94]]); assert.ok(log.made.every((c) => c.width === 0)) }
})
test('别的外观：还是 1 倍，质量照旧', async (t) => {
  for (const [style, palette, w, h] of [['STARDUST', 'BLUE', 471, 968], ['STARDUST', 'WHITE', 471, 968], ['SURVIVAL', 'DEFAULT', 471, 968], ['PAPER', 'DEFAULT', 423, 904]]) { const log = phone(t, 3); await story({ style, palette }); assert.deepEqual(log.out, [[w, h, 0.94]], style + palette) }
  const log = phone(t, 3); await story({ style: 'STARDUST', palette: 'XMAS' }); assert.equal(log.out.length, 0)
})
test('后备页同一张：星尘照屏幕像素，别的照旧', async (t) => {
  const f = path.join(X, 'pages/playrun/components/run-ground/backdrop/bake.js'), m = new Module(f); m.filename = f
  m._compile(fs.readFileSync(f, 'utf8').replace(/require\.async\(/g, 'require('), f)   // require.async 只有小程序里有
  let log = phone(t, 3); assert.equal((await m.exports.backdrop('stardust', 'default')).img, 'p'); assert.deepEqual(log.out, [[1413, 2904, 0.94]]); assert.ok(log.made.every((c) => c.width === 0))
  log = phone(t, 3); await m.exports.backdrop('survival', 'default'); assert.deepEqual(log.out, [[471, 968, 0.94]])
})
test('噪点固定，最多两级', (t) => {
  phone(t, 3); const got = []; global.wx.createOffscreenCanvas = () => ({ getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (d) => got.push(d.data) }) })
  const x = { save() {}, restore() {}, scale() {}, drawImage() {} }; sharp.paint(x, 1, 10, 10, () => {}); sharp.paint(x, 1, 10, 10, () => {})
  assert.deepEqual(got[0], got[1]); let top = 0; for (let i = 3; i < got[0].length; i += 4) top = Math.max(top, got[0][i]); assert.equal(top, 2)
})

/** 真的 run-ground/index.js，场景是假的，时间自己拨 */
function pad(t, look, pal, memory) {
  phone(t, 3, memory); let def, now = 1e6; const real = Date.now, C = global.Component, D = path.join(X, 'pages/playrun/components/run-ground/index.js'); Date.now = () => now; global.Component = (d) => { def = d }; delete require.cache[D]; require(D); t.after(() => { Date.now = real; global.Component = C; delete require.cache[D] })
  const scales = [], s = { frame: () => true, paint() {}, repaint() {}, setScale(k) { scales.push(k) }, glow() {}, act() {}, skin() {} }, x = new Proxy({}, { set: () => true, get: () => () => {} }), c = Object.assign({ data: { ...def.data, look, pal, mode: 'duel' }, setData(d) { Object.assign(this.data, d) } }, def.methods)
  Object.assign(c, { _s: s, _w: 407, _h: 904, _dpr: 2, _cv: { width: 0, height: 0 }, _ctx: x }); c._size()
  return { c, scales, step(ms, moving) { for (let i = 0; i < ms; i += 16) { now += 16; if (moving) c._call('glow', [{ i: now }]); c._frame() } return c._cv.width / 407 } }
}
test('掷骰的地面：停着 3 倍，动着 2.4，停下 0.1 秒内回到 3；碰一下不降，纹理不重烘', (t) => {
  const p = pad(t, 'stardust', 'default'), near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, a + ' 应是 ' + b); near(p.step(200), 3); near(p.step(16, true), 3); near(p.step(200), 3)
  near(p.step(400, true), 2.4); near(p.step(96), 3); assert.deepEqual(p.scales, [3])
})
test('地面：别的外观、星尘别的配色照旧 2 倍，动静都不换', (t) => {
  for (const [l, q] of [['paper', 'default'], ['survival', 'default'], ['cyber', 'default'], ['stardust', 'blue']]) { const p = pad(t, l, q); assert.equal(p.step(300), 2, l); assert.equal(p.step(300, true), 2, l) }
})
