'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { render } = require('../../../subpackagePass/play/utils/station-picture.js')

// 深浅两套烘图水面、干道、底色取自 tools/map-bake/bake.html。
async function pixels(t, look, pale, narrow) {
  const [water, road, bg] = pale ? [[181, 212, 233], [255, 246, 216], [238, 238, 236]] :
    [[10, 39, 64], [47, 66, 96], [11, 18, 32]]
  const data = new Uint8ClampedArray(64 * 8)
  for (let i = 0; i < data.length; i += 4) data.set([...(i === 0 ? water : i === 64 ? road : bg), 255], i)
  const credits = []
  const ctx = new Proxy({
    getImageData: () => ({ data }),
    measureText: s => ({ width: s.length * 14 }),
    fillText(s, x, y) { credits.push({ s, x, y, font: this.font, ink: this.fillStyle }) }
  }, { get: (obj, k) => obj[k] || (() => {}) })
  const previous = global.wx
  t.after(() => { global.wx = previous })
  global.wx = {
    createOffscreenCanvas: options => ({ ...options, getContext: () => ctx,
      createImage: () => ({ width: 1200, height: 1200, set src(v) { if (v) this.onload() } }) }),
    canvasToTempFilePath: o => o.success({ tempFilePath: 'crop.png' })
  }
  const path = await render({ L: { W: 1200, H: 1200 }, src: 'base.jpg', point: { x: 600, y: 600 },
    span: 600, look, narrow, colors: { a: '#ff8a3d' }, live: () => true, within: p => p })
  assert.equal(path, 'crop.png')
  assert.equal(credits.length, 1)
  const c = credits[0]
  assert.equal(c.s, '© OpenStreetMap 贡献者')
  assert.ok(c.x < 620 && c.x > ctx.measureText(c.s).width && c.y < (narrow ? 196 : 256))
  assert.equal(c.ink, look === 'paper' ? '#2a1a16' : '#f4f1ea')
  return { water: [...data.slice(0, 3)], road: [...data.slice(64, 67)], font: parseInt(c.font) }
}

test('末世两版水面降低饱和度和亮度，保留道路和完整右下署名', async t => {
  for (const pale of [false, true]) for (const narrow of [false, true]) {
    const { water, road, font } = await pixels(t, 'survival', pale, narrow)
    assert.deepEqual(road, pale ? [42, 52, 65] : [95, 118, 163])
    const [r, g, b] = water
    assert.ok(r < g && g < b && b < 120 && (b - r) / b < .45, water.join(','))
    assert.ok(font >= 23)
  }
})

test('纸本、城市、星尘深浅底水色和署名保持原样', async t => {
  const before = { paper: [[120, 150, 137], [96, 135, 125]], cyber: [[48, 89, 143], [56, 106, 167]],
    stardust: [[64, 92, 152], [76, 108, 174]] }
  for (const look of Object.keys(before)) for (const pale of [false, true]) for (const narrow of [false, true]) {
    const { water, font } = await pixels(t, look, pale, narrow)
    assert.deepEqual(water, before[look][+pale])
    assert.equal(font, 21)
  }
})
