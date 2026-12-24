'use strict'
// 阿蓬的 32 格：票夹裁一次，游戏页只管传，传完清掉；不把整张图片直接交给显卡（会当场再解一遍码，换页时卡很久）
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const DIR = path.join(__dirname, '../../subpackagePass/enter')
const C = require(path.join(DIR, 'pet-cells.js'))

const setup = () => {
  const S = { reads: 0, sub: [], whole: 0, rests: 0 }
  const make = (width, height) => ({ width, height, getContext: () => ({ clearRect() {}, drawImage() {}, getImageData: (x, y, w, h) => { S.reads += 1; return { data: new Uint8ClampedArray(w * h * 4) } } }) })
  const gl = new Proxy({ getParameter: () => 4096, texSubImage2D: (...a) => S.sub.push(a), texImage2D: () => { S.whole += 1 } }, { get: (o, k) => (k in o ? o[k] : /^[A-Z_0-9]+$/.test(String(k)) ? 1 : () => {}) })
  return { S, make, gl, rest: async () => { S.rests += 1 } }
}
const pet = (url = 'a') => ({ url, img: { width: 80, height: 48 }, cols: 8, w: 10, h: 12 })

test('票夹裁好，游戏页不再裁；传完就清', async () => {
  const { S, make, gl, rest } = setup(), b = pet(); C.drop()
  await C.fill({ gl, t: {}, at: 0, b, make, rest }); assert.equal(S.reads, 32); assert.equal(S.sub.length, 32); assert.ok(C.held)
  await C.fill({ gl, t: {}, at: 0, b: pet(), make, rest, last: true }); assert.equal(S.reads, 32); assert.equal(S.sub.length, 64); assert.equal(S.whole, 0); assert.equal(C.held, false)
  assert.deepEqual(S.sub[9].slice(2, 6), [10, 12, 10, 12])
})
test('换了宠物不会拿错', async () => { const { S, make, rest } = setup(); C.drop(); await C.cut(pet('a'), make, rest); await C.cut(pet('b'), make, rest); assert.equal(S.reads, 64); C.drop() })
test('不是一格格排的、手机放不下的，给 null', () => {
  const { gl } = setup(); assert.deepEqual(C.fits(gl, pet()), { w: 80, h: 48 }); assert.equal(C.fits(gl, { ...pet(), w: 11 }), null); assert.equal(C.fits({ ...gl, getParameter: () => 64 }, pet()), null); assert.equal(C.fits(gl, null), null)
})
test('纸本、末世、城市都走这一份，没有把整张宠物图直接交给显卡', () => {
  ['paper.js', 'survival-gl.js', 'cyber-gl.js'].forEach((n) => assert.match(fs.readFileSync(path.join(DIR, n), 'utf8'), /Cells\.fill\(/, n))
})
