'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createAir } = require('../../../pages/playrun/story/air.js')
const world = require('../../../pages/play/utils/proto-world.js')

for (const early of [true, false]) test('云条导出就卸，换留白仍按原尺寸剪图，边界' + (early ? '先到' : '后到'), async t => {
  const made = [], out = [], old = global.wx
  const ctx = new Proxy({}, { get: (o, k) => (...a) => {
    if (k === 'getImageData') return { data: new Uint8ClampedArray(a[2] * a[3] * 4) }
    if (/Gradient$/.test(k)) return { addColorStop() {} }
    if (k === 'drawImage') assert.ok(a[0].width > 0 && a[0].height > 0)
  } })
  global.wx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createOffscreenCanvas(o) { const c = { ...o, getContext: () => ctx }; made.push(c); return c },
    canvasToTempFilePath(o) {
      out.push([o.canvas.width, o.canvas.height])
      o.success({ tempFilePath: 'layer' + out.length })
    }
  }
  let done
  const page = { data: { dice: {} }, _diceSet({ air }) { this.data.dice.air = air; if (air && (!early || air.near.top)) done(air) } }
  const a = createAir({ world, page, sky: () => true })
  t.after(() => { a.free(); global.wx = old })
  const edge = { top: 150, bottom: 150 }
  const next = async act => {
    const ready = new Promise(resolve => { done = resolve })
    act()
    const air = await ready
    await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(made.filter(c => c.width * c.height).map(c => [c.width, c.height]), [])
    return air
  }
  if (early) a.ends(edge)
  const first = await next(() => a.sync('k', { style: 'SURVIVAL' }, 'storm', [228, 231, 233]))
  const one = early ? first : await next(() => a.ends(edge))
  const n = out.length
  const two = await next(() => a.ends({ ...edge, top: 170 }))
  assert.equal(two.near.u, one.near.u)
  assert.equal(two.far.u, one.far.u)
  assert.notEqual(two.near.top.u, one.near.top.u)
  assert.ok(two.near.top.h > one.near.top.h)
  assert.deepEqual(out.slice(n), [[609, two.far.top.h], [609, two.near.top.h]])
})
