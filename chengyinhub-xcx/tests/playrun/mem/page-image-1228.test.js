'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { open } = require('../story-page/kit.js')
const tick = () => new Promise(r => setImmediate(r))

async function enter() {
  const { page } = await open({})
  const make = wx.createOffscreenCanvas, imgs = [], exports = []
  wx.createOffscreenCanvas = o => {
    const cv = make(o)
    cv.createImage = () => {
      const im = { width: 800, height: 1200 }
      imgs.push({ im, cv })
      return im
    }
    return cv
  }
  wx.canvasToTempFilePath = o => exports.push(o)
  return { page, imgs, exports }
}

for (const end of ['离开掷骰', '卸载页面']) test('城市顶栏等图时' + end + '，立即退还图片和采样板', async () => {
  const { page, imgs } = await enter()
  page.data.lookCity = 'wxfile://street'
  page._look = { style: 'CYBER', palette: 'DEFAULT' }
  page._dicePet = { free() {}, view() {} }
  page._diceHead = require('../../../pages/play/utils/dice-bar.js').create(page, () => {})
  page.onDiceView({ detail: { scene: 'open' } })
  const { cv, im } = imgs.find(r => r.cv.width === 24)
  const late = im.onload
  assert.equal(im.src, page.data.lookCity)
  if (end === '离开掷骰') page.onDiceView({ detail: { scene: 'story' } })
  else page.onUnload()
  assert.deepEqual([cv.width, cv.height, im.src, im.onload, im.onerror], [0, 0, '', null, null])
  late()
  await tick()
  assert.equal(cv.width, 0)
  if (!page._playDisposed) page.onUnload()
})

for (const end of ['等远景', '等导出']) test('离线大地图' + end + '时卸载页面，不等超时就释放', async () => {
  const { page, imgs, exports } = await enter()
  Object.assign(page.data, { netOff: true, nodes: [{ nodeId: 1, done: true }, { nodeId: 2 }], dice: { on: true, look: 'paper' } })
  page._flyUnder = () => ({ far: { src: 'wxfile://far' } })
  assert.equal(page._diceMapOpen(), true)
  await tick()
  const { cv, im } = imgs.find(r => r.im.src === 'wxfile://far')
  const late = im.onload
  assert.ok(cv.width >= 320 && cv.height >= 500)
  if (end === '等导出') { late(); await tick(); assert.equal(exports[0].canvas, cv) }
  page.onUnload()
  assert.deepEqual([cv.width, cv.height, im.src, im.onload, im.onerror], [0, 0, '', null, null])
  if (end === '等导出') exports[0].success({ tempFilePath: 'wxfile://late' })
  else late()
  await tick()
  assert.ok(!page._flat)
  assert.equal(exports.length, end === '等导出' ? 1 : 0)
})

test('续玩点罗盘才画离线路线图，显示导出图后归还画布', async () => {
  const { page, exports } = await enter()
  const src = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '../../../pages/play/index.wxml'), 'utf8')
  const tap = src.match(/bindtap="(onNavTap)"/)[1]
  Object.assign(page.data, { netOff: true, chapterFull: true, nodes: [{ nodeId: 1, done: true }, { nodeId: 2 }], dice: { on: true, look: 'paper' } })
  assert.equal(page._orderFlies(), false)
  page._flyDraw()
  await page._flyDrew
  assert.equal(exports.length, 0)
  page[tap]()
  await tick()
  assert.equal(exports.length, 1)
  assert.ok(page.data.storyMap && exports[0].canvas.width > 1)
  exports[0].success({ tempFilePath: 'wxfile://route' })
  await tick()
  assert.equal(page.data.dice.map.art, 'wxfile://route')
  assert.equal(exports[0].canvas.width + exports[0].canvas.height, 0)
  page.onUnload()
})
