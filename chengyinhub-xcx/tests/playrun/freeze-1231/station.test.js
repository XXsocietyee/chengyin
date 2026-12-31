'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { route } = require('./route')
const { render } = require('../../../subpackagePass/play/utils/station-picture')
const { within } = require('../../../pages/play/utils/dice-map')

test('城市桌面第四站，站图解码超时、迟到回调都不占用正文', async t => {
  const w = await route('cyber', true)
  t.after(() => w.close())
  const create = wx.createOffscreenCanvas
  const image = {}
  let canvas
  wx.createOffscreenCanvas = o => (canvas = { ...o, createImage: () => image })
  const task = render({ look: 'cyber', src: 'local.png', within, live: () => !w.page._playDisposed })
  wx.createOffscreenCanvas = create
  const late = image.onload
  assert.equal(typeof late, 'function')
  await w.check()
  w.tapCard()
  assert.equal(await task, undefined)
  assert.deepEqual([canvas.width, canvas.height, image.src, image.onload, image.onerror], [1, 1, '', null, null])
  late()
  await w.until(() => w.ph === 'play' && w.page._quizNow?.up, '图没到也能开题')
  w.shell.onClose()
  await w.until(() => w.scene === 'story' && !w.page._quizNow && !w.page.data.advancedPlay.show && !w.shell?.data.on, '收题')
  await w.check()
})
