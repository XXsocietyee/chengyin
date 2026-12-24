'use strict'
// 星尘默认那张底图照屏幕像素烘；别的外观、没开掷骰的画布和存图质量一处不变。逐点比见 measure.js（要浏览器）。
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const X = path.join(__dirname, '../../..'), sharp = require(path.join(X, 'pages/playrun/story/sharp.js')), world = require(path.join(X, 'pages/play/utils/proto-world.js')), ground = require(path.join(X, 'pages/playrun/story/ground.js')), { createBackdrop } = require(path.join(X, 'pages/playrun/story/backdrop.js'))
function phone(t, ratio, W = 407, H = 904) {
  const old = global.wx, log = { made: [], out: [] }; t.after(() => { global.wx = old })
  const px = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), ctx = () => new Proxy({}, { set: () => true, get: (o, k) => (...a) => (/Gradient$/.test(k) ? { addColorStop() {} } : k === 'createImageData' ? px(a[0], a[1]) : k === 'getImageData' ? px(a[2], a[3]) : undefined) })
  global.wx = { getWindowInfo: () => ({ windowWidth: W, windowHeight: H, pixelRatio: ratio }), createOffscreenCanvas: (o) => { const x = ctx(), c = { width: o.width, height: o.height, getContext: () => x }; log.made.push(c); return c }, canvasToTempFilePath: (o) => { log.out.push([o.canvas.width, o.canvas.height, o.quality]); o.success({ tempFilePath: 'p' }) } }
  return log
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const story = async (look) => { const page = { data: { worldBg: '' }, _look: { dice: true, ...look }, _lookKey: 'k', _chapterWeather: () => '', _skyBind() {}, setData(d) { Object.assign(this.data, d) } }; createBackdrop({ world, page, ground }).sync(); await wait(20); return page.data.worldBg }
const brief = async (look, on) => { const M = require(path.join(X, 'pages/play/utils/play-fly.js')).methods, m = typeof M === 'function' ? M() : M; m._briefBg.call({ _look: look, data: { dice: { on }, storyIntro: { show: true } }, setData() {} }); await wait(90) }
const STAR = { style: 'STARDUST', palette: 'DEFAULT' }

test('星尘默认：照屏幕像素烘，一边不超过 1365，画布都放掉', async (t) => {
  let log = phone(t, 3); assert.equal(await story(STAR), 'p'); assert.deepEqual(log.out, [[664, 1365, 0.98]]); assert.ok(log.made.every((c) => c.width === 0 && c.height === 0))
  log = phone(t, 3); await brief(STAR, true); assert.deepEqual(log.out, [[615, 1365, 0.98]]); assert.ok(log.made.every((c) => c.width === 0))
  log = phone(t, 1); await story(STAR); assert.deepEqual(log.out[0].slice(0, 2), [471, 968], '一倍屏不白放大')
})
test('别的外观和没开掷骰的出发页：还是 1 倍，质量照旧', async (t) => {
  for (const [style, palette, w, h] of [['STARDUST', 'BLUE', 471, 968], ['STARDUST', 'WHITE', 471, 968], ['SURVIVAL', 'DEFAULT', 471, 968], ['PAPER', 'DEFAULT', 423, 904]]) { const log = phone(t, 3); await story({ style, palette }); assert.deepEqual(log.out, [[w, h, 0.94]], style + palette) }
  for (const [look, on] of [[STAR, false], [{ style: 'STARDUST', palette: 'BLUE' }, true], [{ style: 'PAPER', palette: 'DEFAULT' }, true]]) { const log = phone(t, 3); await brief(look, on); assert.deepEqual(log.out, [[407, 904, 0.86]]) }
  const log = phone(t, 3); await story({ style: 'STARDUST', palette: 'XMAS' }); assert.equal(log.out.length, 0)
})
test('后备页同一张：星尘照屏幕像素，别的照旧', async (t) => {
  const f = path.join(X, 'pages/playrun/components/run-ground/backdrop/bake.js'), Module = require('node:module'), m = new Module(f); m.filename = f
  m._compile(require('node:fs').readFileSync(f, 'utf8').replace(/require\.async\(/g, 'require('), f)   // require.async 只有小程序里有
  let log = phone(t, 3); assert.equal((await m.exports.backdrop('stardust', 'default')).img, 'p'); assert.deepEqual(log.out, [[664, 1365, 0.98], [1221, 1356, 0.98], [1221, 1356, 0.98]]); assert.ok(log.made.every((c) => c.width === 0))
  log = phone(t, 3); await m.exports.backdrop('survival', 'default'); assert.deepEqual(log.out, [[471, 968, 0.94]])
})
test('噪点固定，最多两级', (t) => {
  phone(t, 3); const got = []; global.wx.createOffscreenCanvas = () => ({ getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (d) => got.push(d.data) }) })
  const x = { save() {}, restore() {}, scale() {}, drawImage() {} }; sharp.paint(x, 1, 10, 10, () => {}); sharp.paint(x, 1, 10, 10, () => {})
  assert.deepEqual(got[0], got[1]); let top = 0; for (let i = 3; i < got[0].length; i += 4) top = Math.max(top, got[0][i]); assert.equal(top, 2)
})

test('分块：上下接着铺满一屏，低端机 2 倍，半路不要了就停', async (t) => {
  let log = phone(t, 3); const open = () => ground.open(world, STAR, 407, 904)
  const r = await sharp.tiles(open(), 407, 904); assert.deepEqual(r.map((q) => [q.y, q.w, q.h]), [[0, 407, 452], [452, 407, 452]])
  log = phone(t, 3); global.wx.getDeviceInfo = () => ({ benchmarkLevel: 10 }); await sharp.tiles(open(), 407, 904); assert.ok(log.out.every((q) => q[0] === 814 && q[1] <= 1365))
  log = phone(t, 3); let n = 0; assert.equal(await sharp.tiles(open(), 407, 904, () => (n += 1) < 2), null); assert.ok(log.made.filter((c) => c.width).length <= 1)
})
const { createTier, split } = require(path.join(X, 'pages/playrun/components/run-ground/tier.js'))
test('地面三档：停着 3，连着动 2.4，停下 0.1 秒内回到 3；碰一下不降', () => {
  const k = createTier({ dpr: 3 }); assert.equal(k.at(0), 3); k.touch(1000); assert.equal(k.at(1005), 3)
  for (let t = 1000; t <= 1400; t += 16) { k.touch(t); k.lap(t) } assert.equal(k.at(1400), 2.4); assert.equal(k.at(1500), 3)
})
test('低于 50 帧降一档并记住：3、2.4、2；老手机固定 2；切后台不算掉帧', () => {
  const kept = [], run = (k, step, n, t0 = 0) => { for (let i = 0; i < n; i += 1) k.lap(t0 + i * step) }, k = createTier({ dpr: 3, save: (n) => kept.push(n) })
  run(k, 16, 300); assert.deepEqual(kept, []); run(k, 25, 100, 1e5); assert.deepEqual(kept.slice(0, 2), [1, 2]); assert.equal(k.at(2e5), 2)
  const again = createTier({ dpr: 3, saved: 1 }); assert.equal(again.at(0), 2.4)
  const old = createTier({ dpr: 3, low: true, save: () => assert.fail() }); run(old, 40, 300); assert.equal(old.at(0), 2)
  const away = createTier({ dpr: 3, save: () => assert.fail() }); run(away, 5000, 200)
})
test('地面分两块：每块不超过 1365，接头在三档倍数下都落在整颗像素上', () => {
  for (const [w, h, top] of [[407, 904, 105], [390, 844, 90], [430, 932, 112]]) { const p = split(top, h, 3, 1365); assert.equal(p.reduce((n, q) => n + q.h, 0), h - top); p.forEach((q, i) => { assert.ok(q.h * 3 <= 1365); [3, 2.4, 2].forEach((k) => { const n = (q.top - top) * k; assert.ok(Math.abs(n - Math.round(n)) < 1e-6) }); if (i) assert.equal(q.top, p[i - 1].top + p[i - 1].h) }) }
})
