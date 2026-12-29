'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const world = require('../../../pages/play/utils/proto-world.js')
const ground = require('../../../pages/playrun/story/ground.js')
const { createAir } = require('../../../pages/playrun/story/air.js')
const { createBook } = require('./book.js')

function watch(t) {
  const old = global.wx, b = createBook(), sizes = [], used = new Set()
  global.wx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createOffscreenCanvas(o) {
      const c = b.canvas(o)
      sizes.push([o.width, o.height])
      const ctx = c.getContext('2d'), draw = ctx.drawImage
      ctx.drawImage = (src, ...a) => { used.add(src); draw(src, ...a) }
      return c
    },
    canvasToTempFilePath(o) { o.success({ tempFilePath: 'layer' + sizes.length }) },
  }
  t.after(() => { global.wx = old })
  return { sizes, used, b }
}

for (const style of ['PAPER', 'SURVIVAL']) test(style + ' 静底自绘，不提前另做一张未用的整屏纹理', t => {
  const { sizes, b } = watch(t), look = { style, dice: true }
  const g = ground.open(world, look, 390, 844, { weather: 'storm' })
  const target = wx.createOffscreenCanvas({ width: g.w, height: g.h })
  g.paint(target.getContext('2d'))
  g.free()
  assert.equal(b.list().length, 1)
  assert.equal(sizes.some(([w, h]) => w === 390 && h === 844), false)
  const normal = world.create({ style }, 390, 844, {})
  assert.ok(normal.glass || normal.bgc)
  world.free(normal)
})

for (const style of ['STARDUST', 'CYBER']) test(style + ' 静底用原星云，动层只读配色，不再做第二张静态星云', async t => {
  const { sizes, b, used } = watch(t), look = { style, dice: true }
  const g = ground.open(world, look, 390, 844)
  const target = wx.createOffscreenCanvas({ width: g.w, height: g.h })
  g.paint(target.getContext('2d'))
  assert.ok([...used].some(c => c.width === 546 && c.height === 1182))
  g.free()
  const page = { data: { dice: {} } }
  const air = createAir({ world, page, sky: () => true })
  t.after(() => air.free())
  const next = new Promise(resolve => { page._diceSet = resolve })
  air.sync('look', look, 'storm', g.ink)
  const result = await next
  assert.equal(result.air.stars.length, 2)
  assert.equal(b.list().length, 1)
  assert.equal(sizes.filter(([w, h]) => w === 546 && h === 1182).length, 1)
})
