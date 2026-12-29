'use strict'
// 平台暂存导出回调。只查它还能否走到已卸载的页面，不用堆大小推算显存。
const test = require('node:test')
const assert = require('node:assert/strict')
const { queryObjects } = require('node:v8')
const world = require('../../../pages/play/utils/proto-world.js')
const ground = require('../../../pages/playrun/story/ground.js')
const { createAir } = require('../../../pages/playrun/story/air.js')
const { createBackdrop } = require('../../../pages/playrun/story/backdrop.js')
const { createBook } = require('./book.js')
const turn = () => new Promise(resolve => setImmediate(resolve))

function start(Page, moving) {
  const page = new Page()
  page.data = { dice: {} }
  page._look = { style: 'STARDUST', dice: true }
  page._chapterWeather = () => 'storm'
  const air = createAir({ page, world, sky: () => !!page._sky })
  const back = createBackdrop({ page, world, ground, then: air.sync })
  if (moving) air.sync('k', page._look)
  else back.sync()
  return () => { back.free(); air.free() }
}

for (const moving of [false, true]) test((moving ? '动层' : '静底') + '导出未回，离场就断开回调到页面的引用', async t => {
  class StoryPage {}
  const old = global.wx, book = createBook(), pending = []
  global.wx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createOffscreenCanvas: o => book.canvas(o),
    canvasToTempFilePath: o => pending.push(o),
  }
  t.after(() => { global.wx = old })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let free = start(StoryPage, moving)
  t.mock.timers.tick(550)
  assert.equal(pending.length, 1)
  assert.ok(pending[0].canvas.width > 0)
  assert.equal(queryObjects(StoryPage), 1)
  free()
  free = null
  await turn()
  assert.equal(pending[0].canvas.width, 0)
  assert.equal(queryObjects(StoryPage), 0)
  pending[0].success({ tempFilePath: 'late.jpg' })
  await turn()
  assert.deepEqual(book.list(), [])
})
