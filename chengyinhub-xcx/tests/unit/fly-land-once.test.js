'use strict'
// 代码画的出发底图：同一条线再进页不重画；半路走掉、画不成，建过的画布一块不留；图文件没了才重画
const test = require('node:test'), assert = require('node:assert/strict'), Module = require('node:module')
const own = Module.prototype._compile
Module.prototype._compile = function (src, file) { return own.call(this, /play-fly\.js$/.test(file) ? 'require.async = (p) => Promise.resolve(require(p));' + src : src, file) }
const fly = require('../../pages/play/utils/play-fly.js'), land = require('../../pages/playkit/utils/fly-land.js')
Module.prototype._compile = own
const pen = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : /^create.*(Gradient|Pattern)$/.test(String(k)) ? () => ({ addColorStop() {}, setTransform() {} }) : k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(4 * (w || x) * (h || y)) }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (t, k, v) => { t[k] = v; return true } })
function phone(o = {}) {
  const w = { made: [], shots: 0, gone: new Set() }
  global.wx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createOffscreenCanvas: ({ width, height }) => { const p = pen(), c = { width, height, getContext: () => p }; w.made.push(c); return c },
    canvasToTempFilePath: ({ success, fail }) => { w.shots += 1; if (o.bad) fail({ errMsg: '存不下' }); else success({ tempFilePath: 'wxfile://' + w.shots }) },
    getFileSystemManager: () => ({ access: ({ path, success, fail }) => (w.gone.has(path) ? fail() : success()) }),
  }
  w.left = () => w.made.filter((c) => c.width > 1 || c.height > 1).length
  return w
}
let topic = 0
const page = (id, look) => Object.assign({}, fly.methods(), { _look: { style: look }, _flyPatchKm() {}, _flyUnder() { return this._flyBleed }, setData(p) { Object.assign(this.data, p) },
  data: { topicId: id, routeFly: {}, nodes: [[121.47, 31.23], [121.48, 31.235], [121.49, 31.24], [121.485, 31.25]].map(([lng, lat]) => ({ lng, lat })) } })
const go = async (id, look = 'STARDUST') => { const p = page(id, look); p._flyDraw(); await p._flyDrew; return p }

for (const look of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) test(look + '：第二次进页一块画布都不建，图和位置一样', async () => {
  const w = phone(), id = ++topic, a = await go(id, look), n = w.made.length
  assert.ok(n >= 3, a._flyWhy); assert.equal(w.left(), 0); assert.equal(w.shots, 2); assert.ok(a._flyLocal && a._flyBleed.near)
  const b = await go(id, look)
  assert.deepEqual([w.made.length, w.shots, b._flyLocal, b._flyBleed], [n, 2, a._flyLocal, a._flyBleed])
})
test('换一条线、换了外观、图文件没了：重画', async () => {
  const w = phone(), id = ++topic; await go(id); assert.equal(w.shots, 2); const c = await go(id, 'PAPER'); assert.equal(w.shots, 4)
  w.gone.add(c._flyBleed.near); const d = await go(id, 'PAPER'); assert.equal(w.shots, 6); assert.notEqual(d._flyLocal, c._flyLocal); await go(++topic, 'PAPER'); assert.equal(w.shots, 8)
})
test('存不下：不记，画布收干净，下次再画', async () => { const w = phone({ bad: true }), id = ++topic; await go(id); assert.equal(w.left(), 0); const v = phone(); await go(id); assert.equal(v.shots, 2) })
for (const step of [1, 2, 3, 4]) test('画到第 ' + step + ' 步玩家走了：建过的全缩掉', async () => {
  const w = phone(), RF = require('../../pages/play/utils/route-fly.js'), L = RF.layoutFromOrder(6); let n = 0
  await assert.rejects(land.bake({ L, look: 'cyber', seed: '1', view: [390, 844], make: (width, height) => wx.createOffscreenCanvas({ width, height }), rest: async () => { if ((n += 1) === step) throw new Error('走了') } }), /走了/)
  assert.equal(w.left(), 0); if (step > 2) assert.ok(w.made.length > 0)
})
