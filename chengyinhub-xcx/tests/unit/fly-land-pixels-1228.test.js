'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createBook } = require('../playrun/mem/book.js')
const { MAX_SIDE } = require('../../utils/canvas-scale.js')
const Module = require('node:module'), compile = Module.prototype._compile
Module.prototype._compile = function (code, file) {
  return compile.call(this, /play-fly\.js$/.test(file) ? 'require.async = p => Promise.resolve(require(p));' + code : code, file)
}
const fly = require('../../pages/play/utils/play-fly.js')
Module.prototype._compile = compile
const { ring } = require('../../pages/playkit/utils/fly-land.js')

for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) test(style + ' 出发图按屏幕像素裁预算，换倍数重画，原镜头四边仍有底', async t => {
  const prior = global.wx
  t.after(() => { global.wx = prior })
  const book = createBook(), sizes = [], saves = []
  let W, H, ratio
  global.wx = {
    getWindowInfo: () => ({ windowWidth: W, windowHeight: H, pixelRatio: ratio }),
    createOffscreenCanvas(o) { sizes.push([o.width, o.height]); return book.canvas(o) },
    canvasToTempFilePath({ canvas, success }) { saves.push([canvas.width, canvas.height]); success({ tempFilePath: 'wxfile://map' + saves.length }) },
    getFileSystemManager: () => ({ access: ({ success }) => success() })
  }
  async function open() {
    const page = Object.assign({}, fly.methods(), { _look: { style }, _flyPatchKm() {}, data: { topicId: 1, routeFly: {}, nodes: Array.from({ length: 8 }, () => ({})) } })
    page._flyDraw()
    await page._flyDrew
    assert.ok(page._flyLocal && page._flyBleed.near, page._flyWhy)
    return page
  }
  for ([W, H, ratio] of [[320, 568, 2], [390, 844, 3], [390, 844, 1]]) {
    const prev = saves.length
    sizes.length = 0
    const page = await open(), L = page._flyLayout
    assert.equal(saves.length, prev + 2)
    for (const [w, h] of sizes) assert.ok(w > 0 && h > 0 && w <= Math.min(MAX_SIDE, W * ratio) && h <= Math.min(MAX_SIDE, H * ratio), w + '×' + h)
    const [l, t, w, h] = page._flyBleed.bleed.match(/-?[\d.]+(?=px)/g).map(Number)
    const [a, b, c, d] = ring(L, [W, H])
    assert.ok(l <= -a + 6 && t <= -b + 6 && l + w >= L.W + c - 6 && t + h >= L.H + d - 6)
    assert.deepEqual(saves.at(-1), { 1: [237, 523], 2: [388, 857], 3: [490, 1083] }[ratio], '近景保留屏内可用的分辨率')
    await open()
    assert.equal(saves.length, prev + 2)
    assert.deepEqual(book.list(), [])
    assert.deepEqual(book.used, [])
  }
})

test('末世底纹的重复间距不随出发图采样变粗', async () => {
  const L = require('../../pages/play/utils/route-fly.js').layoutFromOrder(8)
  const { bake } = require('../../pages/playkit/utils/fly-land.js')
  async function period(view) {
    const book = createBook(), xs = []
    await bake({ L, view, look: 'survival', seed: '1', rest: async () => {}, make(width, height) {
      const c = book.canvas({ type: '2d', width, height }), x = c.getContext('2d')
      let scale = 1
      const set = x.setTransform, draw = x.drawImage
      x.setTransform = (...a) => { scale = a[0]; set.apply(x, a) }
      x.drawImage = (im, ...a) => {
        if (im.width === 160 && im.height === 160 && a[1] === 0) xs.push(a[0] * scale / height)
        draw.call(x, im, ...a)
      }
      return c
    } })
    assert.ok(xs.length > 1)
    return xs[1] - xs[0]
  }
  const original = await period([390, 844])
  for (const view of [[390, 844, 3], [320, 568, 2]]) assert.ok(Math.abs(await period(view) - original) < .0001)
})
