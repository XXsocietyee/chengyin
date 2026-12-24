'use strict'
// 末世正文后面那层玻璃颗粒：整屏一次写进去，不许再一格一格调画布（手机上七万多次调用，脚本停好几秒）
const test = require('node:test'), assert = require('node:assert/strict')
test('末世底纹：画布调用不到 100 次，颗粒照旧（3 点一格，左上淡白、右下淡黑）', () => {
  let calls = 0, put = null
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' ? (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) : /^create/.test(k) ? () => { calls += 1; return { addColorStop() {} } } : (...a) => { calls += 1; if (k === 'putImageData') put = a[0] }), set: (o, k, v) => { o[k] = v; return true } })
  const was = global.wx; global.wx = { createOffscreenCanvas: (o) => ({ width: o.width, height: o.height, getContext: () => ctx }) }
  try { require('../../pages/play/utils/proto-world.js').create({ style: 'SURVIVAL', palette: 'DEFAULT' }, 390, 844, {}) } finally { global.wx = was }
  assert.ok(calls < 100, String(calls)); const a = (x, y) => Array.from(put.data.slice((y * 390 + x) * 4, (y * 390 + x) * 4 + 4))
  assert.equal(a(0, 0)[0], 255); assert.ok(a(0, 0)[3] >= 5 && a(0, 0)[3] <= 14); assert.deepEqual(a(1, 1), a(0, 0)); assert.equal(a(2, 2)[0], 0); assert.ok(a(2, 2)[3] >= 4 && a(2, 2)[3] <= 9); assert.equal(a(2, 0)[3], 0)
})
