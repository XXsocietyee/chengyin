'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { component, sleep } = require('../story-page/mount.js')
const { createBook } = require('./book.js')
const { give } = require('./nodes.js')
const file = require.resolve('../../../pages/playrun/components/run-pet/index.js').slice(0, -3)

test('角宠进出 30 次，共用待机图只预绘一次，清池后新图重新预绘', async t => {
  const book = createBook(), old = global.wx, dots = [], frames = []
  global.wx = {
    getDeviceInfo: () => ({ platform: 'android' }),
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
    getStorageSync() {}, nextTick: f => setImmediate(f),
    createOffscreenCanvas(o) {
      const c = book.canvas(o)
      if (o.width === 1 && o.height === 1) c.getContext('2d').drawImage = im => dots.push(im)
      return c
    },
  }
  const pool = require('../../../pages/playrun/components/run-pet/pool.js')
  t.after(() => { pool.forget(); global.wx = old })
  const visit = async () => {
    const pet = component(file, { show: true, mode: 'corner', storyCard: true, look: 'paper', pet: 'peng' })
    pet.selectOwnerComponent = () => ({ data: { d: {} } })
    give(pet, file, { canvas(o) {
      const c = book.canvas(o)
      c.getContext('2d').drawImage = im => frames.push(im)
      return c
    } })
    const start = frames.length, end = Date.now() + 2000
    pet.up()
    try {
      while (frames.length === start || pet._f?.st.name !== 'idle') {
        assert.ok(Date.now() < end, '未画出待机帧')
        await sleep(10)
      }
      assert.equal(frames.at(-1), pet._core.sheets.get('idle'))
    } finally { pet.pageLife('hide'); pet.gone() }
    assert.equal(pet._core, null)
    assert.equal(pet._cv, null)
  }
  for (let i = 0; i < 30; i++) await visit()
  assert.equal(dots.length, 1, '同一张图反复新开离屏画布预绘')
  assert.equal(dots[0], frames.at(-1))
  pool.trim()
  assert.equal(dots[0].src, '')
  await visit()
  assert.equal(dots.length, 2)
  assert.notEqual(dots[0], dots[1])
  assert.equal(dots[1], frames.at(-1))
})
