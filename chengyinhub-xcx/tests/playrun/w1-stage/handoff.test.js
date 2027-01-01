'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open } = require('../story-page/kit')

test('WebView 停在续玩票时只取分包和角宠首图，不预读变化中的局', async t => {
  const w = await open()
  t.after(() => w.close())
  w.app._playRenderer = 'webview'
  const { store } = require('../../../pages/playrun/components/run-pet/store')
  const { petArt } = require('../../../pages/playrun/skins/assets-manifest')
  const { current } = require('../../../utils/pet-choice')
  const get = t.mock.method(store, 'get')
  const ahead = require('../../../subpackagePass/enter/ahead')
  const ticket = { wKey: 'topic-1', ownerId: 1, id: 2, wSoft: 'CYBER', wGo: '继续游戏' }
  const wallet = require('../../../subpackagePass/enter/wallet').create({
    _walletOwner: '1', data: { currentSwiperTicket: 0, ticketList: [ticket] },
  })
  wallet.peek()
  await w.until(() => ahead.has('kit') && ahead.has('play') && ahead.has('run') && get.mock.callCount(), '预取分包和角宠首图')
  assert.deepEqual(get.mock.calls.map(c => c.arguments[0]), [petArt(current(), 'idle', 'small').url])
  assert.deepEqual(w.log, [])
  assert.equal(w.app.globalData.recordSoon, undefined)
  wallet.off()
})

for (const leave of [false, true]) test('淡入回调延后，' + (leave ? '卸载清掉等待中的舞台' : '从回调开始保留完整淡入时间'), async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  let ack, released = false, fills = 0
  const page = {
    data: { order: 'read', doneCount: 5, chapterParas: [{}], dice: { on: true, seat: { see: true } } },
    setData(o, cb) {
      if (o['enterIn.ms']) ack = cb
      if (o.enterIn?.on === false) fills++
    },
  }
  const game = require('../../../subpackagePass/enter/game').create(page, {
    note: { look: 'CYBER', short: true, pic: '' }, done() {}, away() {},
  })
  assert.equal(typeof ack, 'function')
  game.fading.then(() => { released = true })
  t.mock.timers.tick(650)
  await Promise.resolve()
  assert.equal(released, false)
  if (leave) game.off()
  ack()
  t.mock.timers.tick(399)
  await Promise.resolve()
  assert.equal(released, leave)
  assert.equal(fills, 0)
  t.mock.timers.tick(1)
  await Promise.resolve()
  assert.equal(released, true)
  assert.equal(fills, leave ? 0 : 1)
})
