'use strict'
// 再进来不重烘：同一套外观、同一种天气，路径还是上一次那几个；文件没了、两头让的变了才重来。
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const X = path.join(__dirname, '../../..'), S = path.join(X, 'pages/playrun/story'), world = require(path.join(X, 'pages/play/utils/proto-world.js'))
const { createBank } = require(S + '/bank.js'), { createAir } = require(S + '/air.js'), { createBackdrop } = require(S + '/backdrop.js')
const wait = (ms) => new Promise((k) => setTimeout(k, ms)), look = { style: 'SURVIVAL', palette: 'DEFAULT', dice: true }, ink = [228, 231, 233]
function rig() {
  const log = { n: 0, lost: false, made: [] }, ctx = new Proxy({}, { set: () => true, get: (t, k) => (...a) => (/Gradient$/.test(k) ? { addColorStop() {} } : k === 'getImageData' ? { data: new Uint8ClampedArray(a[2] * a[3] * 4).fill(30) } : undefined) })
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), createOffscreenCanvas: (o) => { const c = { width: o.width, height: o.height, getContext: () => ctx }; log.made.push(c); return c },
    canvasToTempFilePath: (o) => setTimeout(() => o.success({ tempFilePath: 'wxfile://tmp/' + (log.n += 1) + '.png' }), 1), getFileSystemManager: () => ({ access: (o) => setTimeout(() => (log.lost ? o.fail() : o.success()), 1) }) }
  const page = () => ({ data: { dice: {}, worldBg: '' }, _look: look, _lookKey: 'k', _chapterWeather: () => 'storm', _skyBind() {}, _diceSet(p) { Object.assign(this.data.dice, p) }, setData(p, cb) { Object.assign(this.data, p); if (cb) cb() } })
  return { log, page }
}
test('会动的那几张：第二次进来一张不烘；两头让的变了重烘；文件没了重烘', async () => {
  const { log, page } = rig(), bank = createBank(3), go = async (edge) => { const p = page(), a = createAir({ world, page: p, sky: () => true, bank }); a.ends(edge); a.sync('k', look, 'storm', ink); await wait(1500); const air = p.data.dice.air; a.free(); return air }
  const one = await go({ top: 150, bottom: 150 }), n = log.n; assert.ok(n > 3 && one.near.top)
  assert.deepEqual(await go({ top: 150, bottom: 150 }), one); assert.equal(log.n, n)
  const two = await go({ top: 170, bottom: 150 }); assert.ok(log.n > n); assert.notDeepEqual(two, one)
  const m = log.n; log.lost = true; assert.ok(await go({ top: 170, bottom: 150 })); assert.ok(log.n > m); assert.ok(log.made.every((c) => c.width === 0))
})
test('静的那张：第二次进来直接用；文件没了重画；已经离开就不画', async () => {
  const { log, page } = rig(), bank = createBank(4), w = { handles: () => true, create: () => ({ C: { ink } }), backdrop() {}, draw() {}, free() {} }
  const go = () => { const p = page(), b = createBackdrop({ world: w, page: p, bank }); b.sync(); return { p, b } }
  const a = go(); await wait(20); const url = a.p.data.worldBg; assert.ok(url); a.b.free()
  const b = go(); assert.equal(b.p.data.worldBg, url); await wait(20); assert.equal(log.n, 1)
  log.lost = true; const c = go(); await wait(30); assert.equal(log.n, 2); assert.notEqual(c.p.data.worldBg, url)
  const d = go(); d.b.free(); await wait(30); assert.equal(log.n, 2)
})
test('等分包时那张底：第二次进来不重画，换了天气才画', async () => {
  const { log, page } = rig(), hold = require(path.join(X, 'pages/play/utils/dice-hold.js')), w = { handles: () => true, create: () => ({}), backdrop() {}, draw() {}, free() {} }
  const go = async (wx1) => { const p = Object.assign(page(), { _chapterWeather: () => wx1, _syncChapterWx() {} }); Object.assign(p.data, { order: 'dice', dice: { on: true, scene: 'boot' }, reducedMotion: true }); hold.begin(p, w); await wait(330); const h = p.data.dice.hold; hold.end(p); return h && h.img }
  const a = await go('storm'); assert.ok(a); assert.equal(await go('storm'), a); assert.equal(log.n, 1); assert.notEqual(await go('clear'), a)
})
