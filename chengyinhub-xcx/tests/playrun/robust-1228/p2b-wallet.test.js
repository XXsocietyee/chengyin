'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createRequestClient } = require('../../../utils/transport/request-client.js')
const { createWallet } = require('../../../pages/playrun/story/wallet.js')

test('护照回票夹时断网，重试收到重叠的分页，原票只有一张，另一报名不串通关', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const previous = { getApp: global.getApp, Page: global.Page, wx: global.wx }
  t.after(() => Object.assign(global, previous))
  const queue = []
  const client = createRequestClient({ getBaseUrl: () => '', getUserID: () => '7',
    wxRequest: r => queue.push(r) })
  const app = { globalData: {}, getUserID: () => '7', getImgUrl: s => s,
    getPageSize: () => 2, getTotalPage: (n, size) => Math.ceil(n / size), sendRequest: r => client.send(r) }
  let config
  global.getApp = () => app
  global.wx = { getStorageSync: () => '', showToast() {} }
  global.Page = p => { config = p }
  require('../../../subpackageMember/signup/index.js')

  const row = { id: 31, ownerType: 1, ownerId: 4, registrationStatus: 2, paymentStatus: 2,
    cmsTopic: { id: 4, name: '样例', diceOn: true }, topicCompleted: true, clearState: 'CLEARED' }
  const hand = createWallet({ page: { data: { topicId: 4, regId: '31' } }, put() {},
    send: (url, method, data) => new Promise((resolve, reject) =>
      app.sendRequest({ url, method, data, success: resolve, fail: reject })) })
  t.after(() => hand.free())
  function reply(r, data) {
    const response = { statusCode: 200, data: { code: 200, data } }
    r.success(response)
    r.complete(response)
  }
  hand.ready()
  hand.ready()
  assert.equal(queue.length, 1)
  assert.equal(queue[0].url, '/api/registration/info')
  reply(queue.shift(), row)
  await new Promise(setImmediate)
  app.globalData.walletHand = hand.hand('7')
  const frames = []
  const p = { ...config, data: structuredClone(config.data), _prefetchPlay() {}, _glassSync() {},
    setData(patch) {
      Object.assign(this.data, patch)
      if (patch.ticketList) frames.push(patch.ticketList.map(x => x.wKey))
    } }
  p.onLoad({ topicId: '4' })
  const topics = () => queue.filter(r => r.data?.owner_type === 1)
  const first = topics()[0]
  reply(queue.find(r => r.data?.owner_type === 2), { rows: [], total: 0 })
  const err = { errMsg: 'request:fail timeout' }
  first.fail(err)
  first.complete(err)
  p.retryWallet()
  assert.equal(topics().length, 2)
  const other = { ...row, id: 32, clearState: 'NOT_CLEARED', topicCompleted: false }
  reply(topics()[1], { rows: [other, row], total: 3 })
  assert.equal(topics()[2].data.pageNum, 2)
  reply(topics()[2], { rows: [{ ...row, id: '31' }], total: 3 })
  assert.ok(frames.length >= 2)
  for (const keys of frames) assert.equal(keys.filter(k => k === 'topic-31').length, 1)
  assert.equal(p.data.ticketList.length, 2)
  assert.equal(p.data.ticketList.find(x => x.wKey === 'topic-32').wGo, '开始游戏')
  const current = p.data.ticketList[p.data.currentSwiperTicket]
  assert.deepEqual([current.wKey, current.wGo], ['topic-31', '查看记录'])
})
