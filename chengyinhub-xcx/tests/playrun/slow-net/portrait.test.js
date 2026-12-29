'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { tree, find, flat } = require('../m7-f/wxml-tree.js')
const H = require('../../helpers/route-playthrough-page.js')
const { createNetworkStatus } = require('../../../utils/network-status.js')
const street = require('../../../pages/playkit/utils/street-conditions-lazy.js')
const face = { initial: '甲', url: 'https://example.invalid/face.jpg' }

for (const style of ['paper', 'cyber', 'stardust', 'survival']) test(style + ' 人像取不到用原有首字，联网后卡片、对话和背包恢复原图', () => {
  H.installGlobals()
  const p = H.makePage(H.loadPageConfig(), { topicId: 1 }), app = getApp()
  global.getApp = () => app
  let signal
  const status = createNetworkStatus({ onNetworkStatusChange(fn) { signal = fn } })
  const stop = new Error('已订阅')
  app.networkStatus = { subscribe(fn) { status.subscribe(fn); throw stop } }
  Object.assign(p, street.methods(), { _skyBoot() {}, _enterNote() {}, _packSkyInit() {}, _routeCopyBack() {} })
  const card = { id: 'a', met: true, show: true, log: true, face, displayInitial: '甲' }
  Object.assign(p.data, { lookClass: 'look--' + style, dice: { on: true }, cast: { on: true, cards: [card], card }, kitReady: true })
  assert.throws(() => p.onLoad({}), stop)
  const render = file => tree(require.resolve('../../../pages/play/' + file + '.wxml'), { ...p.data, img: { first: s => s } })
  const get = cls => find(render(cls === 'pb-cast__av' ? 'theme-backpack' : 'cast-play'), cls)[0]
  signal({ isConnected: false })
  const image = get('cast-portrait')
  assert.equal(image[1].src, face.url)
  assert.equal(typeof p[image[1].binderror], 'function')
  p[image[1].binderror]({ currentTarget: { dataset: { src: image[1]['data-src'] } } })
  for (const cls of ['cast-portrait', 'ccard__face', 'pb-cast__av']) {
    assert.equal(get(cls)[0], 'view')
    assert.equal(flat(get(cls)), '甲')
  }
  assert.ok(!get('cast-blur'))
  signal({ isConnected: true })
  for (const cls of ['cast-portrait', 'ccard__face', 'cast-blur', 'pb-cast__av']) {
    assert.equal(get(cls)[1].src, face.url)
    assert.equal(get(cls)[1].binderror, image[1].binderror)
  }
})
