'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const rig = require('../m7-f/rig.js')
const { find, flat } = require('../m7-f/wxml-tree.js')
const panel = require('../../../pages/playrun/components/panel-items')
const { createNetworkStatus } = require('../../../utils/network-status.js')
const street = require('../../../pages/playkit/utils/street-conditions-lazy.js')

for (const style of ['paper', 'cyber', 'stardust', 'survival']) test(style + ' 物品图和详情断网退首字，恢复后保留同一件、同一组操作', () => {
  const p = rig.page({ dice: { on: true }, lookClass: 'look--' + style + ' look-dice' })
  const bag = rig.mount('pages/playkit/components/proto-bag/index.js', {})
  bag.selectOwnerComponent = () => p
  bag._attached = true
  bag._syncSheet = () => {}
  p._playOwner = 'a'
  p._isPlayAccountCurrent = () => true
  p._routeState = { sessionId: '11', version: 1 }
  const src = 'https://example.invalid/item.png'
  const item = { id: 'a', name: '样例', img: src, stop: 1, in: 'bag', stat: 'hp', d: 1 }
  p._applyBagRun({ enabled: true, sessionId: '11', stateVersion: 1, items: [item], road: {}, zero: [], stat: { hp: 1 }, caps: { hp: 5 } }, panel)
  p.setData({ themeBackpackOpen: true })
  bag.setData({ bag: p.data.themeBag, show: true, lookClass: p.data.lookClass })
  const host = rig.bagTree(p)[0].find(n => n[0] === 'proto-bag')
  p.selectComponent = id => id === '#' + host[1].id ? bag : null
  let signal
  const net = createNetworkStatus({ onNetworkStatusChange(fn) { signal = fn } })
  net.subscribe(off => street.methods()._netBack.call(p, off))
  const get = cls => find(bag.tree(), cls)[0][1]
  const slot = get('pb-slot')
  bag[slot.bindtap]({ currentTarget: { dataset: { id: slot['data-id'] } } })
  const img = get('pb-det__art')
  assert.equal(img.src, src)
  signal({ isConnected: false })
  bag[img.binderror]({ currentTarget: { dataset: { id: img['data-id'], src: img['data-src'] } } })
  assert.equal(flat(find(bag.tree(), 'pb-tile')[0]), '样')
  assert.equal(bag.data.gridItems[0].image, '')
  signal({ isConnected: true })
  assert.equal(bag.data.detail?.image, src)
  assert.equal(get('pb-det__art').src, src)
  assert.equal(bag.data.gridItems[0].image, src)
  assert.deepEqual(bag.data.detail.tap, slot['data-id'])
  assert.deepEqual(bag.events, [])
})
