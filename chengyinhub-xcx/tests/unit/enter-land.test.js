'use strict'
// 进场最后落在掷骰那一屏的场景图上（subpackagePass/enter/land.js）。画面对不对在 artifacts-first 的并排图里看。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../..'), E = path.join(X, 'subpackagePass/enter'), scene = require(path.join(X, 'pages/playrun/components/scene-pic/scene.js'))
const wait = async () => { for (let i = 0; i < 30; i += 1) await new Promise((f) => setImmediate(f)) }
function open({ here = true, set = true, look = 'paper' } = {}) {
  const drew = [], live = new Set(); let n = 0, bound = null, k = 0
  const gl = new Proxy({ createTexture: () => { const t = { id: n += 1 }; live.add(t); return t }, deleteTexture: (t) => live.delete(t), bindTexture: (_, t) => { bound = t }, getUniformLocation: (_, name) => name, uniform1f: (u, v) => { if (u === 'uA') k = v }, uniform4f: (u, ...b) => { gl.box = b }, drawArrays: () => drew.push([bound.id, +k.toFixed(3), gl.box.map((q) => +q.toFixed(4))]) }, { get: (o, p) => (p in o ? o[p] : /^[A-Z]/.test(p) ? 1 : () => ({})) })
  const image = () => { const im = {}; Object.defineProperty(im, 'src', { set() { setImmediate(() => im.onload()) } }); return im }
  const req = () => {}; req.async = async (p) => { if (/scene-pic\/scene/.test(p)) return Object.assign({}, scene, { setOf: set ? scene.setOf : () => null, layers: async () => (here ? ['a', 'b', 'c'] : null) }); throw new Error('影子不在这儿测') }
  const m = { exports: {} }; new Function('module', 'exports', 'require', fs.readFileSync(path.join(E, 'land.js'), 'utf8'))(m, m.exports, req)
  return { land: m.exports.create({ gl, W: 390, H: 844, unit: 6, look, pal: 'default', image, pen: () => ({}), rest: async () => {} }), drew, live, EASE: m.exports.EASE }
}
test('停稳那一刻三层的位置大小和掷骰那一屏的一模一样', async () => {
  for (const look of ['paper', 'stardust', 'survival', 'cyber']) {
    const { land, drew } = open({ look }); await wait(); assert.ok(land.full); land.draw(0.5, null, 1000); drew.length = 0; land.draw(1, null, 9000)
    const f = scene.fit(390, 844), want = scene.boxes(scene.setOf(look, 'default'), f).map((b) => [b.x / 390 * 2 - 1, 1 - b.y / 844 * 2, b.w / 390 * 2, -b.h / 844 * 2].map((q) => +q.toFixed(4)))
    assert.deepEqual(drew.filter((d) => d[2][3] < 0).map((d) => d[2]), want, look); assert.ok(drew.every((d) => d[1] === 1))
  }
})
test('图没到：先铺包里那张小的；到了淡进来，不是一下换掉', async () => {
  const a = open({ here: false }); await wait(); a.land.draw(1, null, 0); assert.equal(new Set(a.drew.map((d) => d[0])).size, 1); assert.equal(a.land.full, false)
  const b = open(); await wait(); b.land.draw(1, null, 100); b.drew.length = 0; b.land.draw(1, null, 100 + b.EASE / 2); assert.ok(b.drew.some((d) => d[1] === 0.5))
})
test('这一套没有图：什么都不画；收掉以后贴图一张不剩，也不再画', async () => {
  const a = open({ set: false }); await wait(); a.land.draw(1, null, 0); assert.equal(a.drew.length, 0)
  const b = open(); await wait(); assert.equal(b.live.size, 4); b.land.off(); b.land.off(); assert.equal(b.live.size, 0); b.land.draw(1, null, 0); assert.equal(b.drew.length, 0)
})
