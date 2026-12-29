'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const filename = require.resolve('../../subpackageMember/signup/index')
const button = readFileSync(filename.replace(/js$/, 'wxml'), 'utf8').match(/<view class="wl-start [^>]*?bindtap="(\w+)" data-index="{{currentSwiperTicket}}" data-go="1"/)[1]

for (const change of [false, true]) test('进场包超时后重按，旧回调不能替新的一次进场或取消换票 ' + change, async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const load = require('node:module').createRequire(filename)
  const pending = [], opens = []
  load.async = () => new Promise(resolve => pending.push(() => resolve({
    create: () => ({ go(url) { opens.push(url) } })
  })))
  const app = { globalData: {}, getUserID: () => '7', getImgUrl: s => s }
  const prev = [global.wx, global.getApp]
  t.after(() => { [global.wx, global.getApp] = prev })
  global.wx = { getStorageSync: () => '' }
  global.getApp = () => app
  let def
  new Function('require', 'Page', readFileSync(filename, 'utf8'))(load, p => { def = p })
  const ticketList = [1, 2].map(id => ({ id, wKey: 't' + id, ownerId: id, kind: 'topic', wEnter: 'PAPER',
    registrationStatus: 2, paymentStatus: 2, wGo: '开始游戏' }))
  const page = { ...def, data: { ...structuredClone(def.data), ticketList, walletState: 'ready', currentSwiperTicket: 0 },
    setData(p) { Object.assign(this.data, p) } }
  const tap = () => page[button]({ currentTarget: { dataset: { index: page.data.currentSwiperTicket, go: '1' } } })
  tap()
  tap()
  assert.equal(pending.length, 1)
  t.mock.timers.tick(20000)
  assert.equal(page.data.enterAgain, true)
  t.mock.timers.tick(250)
  page.data.currentSwiperTicket = change ? 1 : 0
  tap()
  tap()
  assert.equal(pending.length, 2)
  pending[0]()
  await new Promise(setImmediate)
  assert.deepEqual(opens, [])
  assert.ok(page.data.enterWait && page.data.enterWait !== 'set')
  pending[1]()
  await new Promise(setImmediate)
  assert.deepEqual(opens, ['/pages/play/index?topicId=' + (change ? 2 : 1) + '&registrationId=' + (change ? 2 : 1) + '&entry=ticket'])
})
