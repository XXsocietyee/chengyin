'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createBook } = require('./book.js')
const type = require('../../../pages/playrun/components/q-match/engine/type.js')
const { blur } = require('../../../pages/playrun/components/q-kit/mat.js')

test('连线字图复用读回内存，四种材料的两个通道逐字节不变，上传后只留排字信息', t => {
  const book = createBook(), N = 3, w = 712, h = 1008, n = w * h
  const original = type.atlas, Float = Float32Array
  let held, full, during
  t.mock.method(type, 'atlas', (...args) => {
    full = 0
    global.Float32Array = class extends Float {
      constructor(...a) { super(...a); if (this.length === n && typeof a[0] === 'number') full++ }
    }
    try { return (held = original(...args)) } finally { global.Float32Array = Float }
  })
  const { openPen } = require('../../../pages/playrun/components/q-match/engine/draw.js')
  for (const look of ['paper', 'stardust', 'survival', 'cyber']) {
    const cv = book.canvas({ type: 'webgl', width: 780, height: 1346 }), gl = cv.getContext('webgl')
    const ink = new Float(n), d = new Uint8ClampedArray(n * 4)
    for (let i = 0; i < n; i++) {
      d[4 * i + 3] = (i * 71 + Math.floor(i / w)) % 256
      ink[i] = d[4 * i + 3] / 255
    }
    const b = blur(ink.slice(), w, h, look === 'paper' ? 2 : 5, 2)
    const expected = new Uint8Array(2 * n)
    for (let i = 0; i < n; i++) {
      expected[2 * i] = ink[i] * 255
      expected[2 * i + 1] = Math.min(255, b[i] * (look === 'paper' ? 300 : 480))
    }
    const make2d = (width, height) => {
      const canvas = book.canvas({ width, height }), ctx = canvas.getContext('2d')
      ctx.getImageData = () => { during = canvas; return { data: d } }
      return { canvas, ctx }
    }
    let uploaded = 0
    const gpu = new Proxy(gl, { get(g, k) {
      if (k !== 'texImage2D') return g[k]
      return (...a) => {
        if (a[3] === w && a[4] === h) {
          uploaded++
          assert.equal(Buffer.compare(a[8], expected), 0, look)
        }
        g[k](...a)
      }
    } })
    const pen = openPen({ st: { gl: gpu, make2d, w: 390, h: 673 }, look, pal: 'default',
      T: ['a', 'b', 'c', 'd', 'e', 'f'], N, H: 168, half: 178, sw: 356, xs: 186 })
    assert.equal(uploaded, 1)
    assert.equal(during.width * during.height, 1)
    assert.equal(full, 1, '只新分配模糊的横向临时数组')
    assert.equal(held.data?.byteLength || 0, 0, '上传后不应在绘制闭包里留字图')
    assert.equal(held.sh.length, N * 2)
    assert.equal(pen.lines, held.F)
    pen.free()
  }
})
