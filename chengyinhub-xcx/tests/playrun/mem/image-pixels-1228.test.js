'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const pics = require('../../../pages/playrun/components/q-image/engine/pics.js')

for (const [width, height, ratio] of [[320, 568, 2], [390, 844, 3]]) {
  test('选图大照片的裁图和中间面不超实屏，取的仍是原图正中 ' + width, t => {
    const before = global.wx
    global.wx = { getWindowInfo: () => ({ windowWidth: width, windowHeight: height, pixelRatio: ratio }) }
    t.after(() => { global.wx = before })
    const screen = [width * ratio, height * ratio]
    for (const ar of [1.5, 1, .5]) {
      const cells = [], draws = []
      const st = { make2d(w, h) {
        const canvas = { width: w, height: h }
        cells.push([w, h, canvas])
        return { canvas, ctx: { drawImage(img, ...args) { draws.push(args) } } }
      } }
      const out = pics.crop(st, { width: 6000, height: 4000 }, ar, 960)
      assert.deepEqual(draws[0].slice(0, 4), [(6000 - 4000 * ar) / 2, 0, 4000 * ar, 4000])
      for (const [w, h, c] of cells) {
        assert.ok(w <= screen[0] && h <= screen[1], [w, h].join('×'))
        assert.ok(Math.abs(w - h * ar) <= 1)
        if (c !== out) assert.deepEqual([c.width, c.height], [1, 1])
      }
      assert.equal(Math.max(out.width, out.height), Math.min(960, Math.round(screen[0] / Math.min(ar, 1))))
      assert.deepEqual(draws.at(-1).slice(-4), [0, 0, out.width, out.height])
    }
  })
}
