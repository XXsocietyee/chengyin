'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { createRequire } = require('node:module')
const H = require('../helpers/route-playthrough-page.js')
const read = f => fs.readFileSync(require.resolve('../../pages/play/' + f), 'utf8')
const mask = new vm.Script(read('index.wxml').match(/class="play-loading" wx:if="{{([^}]+)}}"/)[1])
const flush = () => new Promise(setImmediate)

test('节点失败时不等玩法就能点重试，沿同一条路线重读', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  H.installGlobals()
  const app = getApp(), requests = []
  app.sendRequest = o => requests.push(o)
  global.getApp = () => app
  const page = H.makePage(H.loadPageConfig(), { topicId: 8 })
  page.loadData(true)
  assert.equal(mask.runInNewContext(page.data), true)
  const nodes = requests.shift()
  assert.equal(nodes.url, '/api/play/nodes')
  nodes.fail({ errMsg: 'offline' })
  await flush()
  assert.ok(page.data.nodeFailure)
  assert.equal(mask.runInNewContext(page.data), false)
  const tap = read('nodes-failure.wxml').match(/class="nodes-failure__retry".*?bindtap="([^"]+)"/)[1]
  page[tap]()
  assert.equal(mask.runInNewContext(page.data), true)
  assert.deepEqual(requests.map(o => [o.method, o.url, o.data]), [['GET', nodes.url, nodes.data]])
})

test('慢玩法包：有正文和站点才放行，玩法到达不重排；颂歌保留原等待', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const carol of [false, true]) {
    const p = { data: { loading: true, bootHold: true, kitReady: false, kitGrace: false, carol },
      setData(o) { Object.assign(this.data, o) } }
    require('../../pages/play/utils/play-boot.js').boot(p)
    p.setData({ loading: false })
    assert.equal(mask.runInNewContext(p.data), true)
    const chapterParas = [{ kind: 'text', text: 'A' }, { kind: 'node', nodeId: 2 }]
    p.setData({ chapterFull: true, chapterParas })
    assert.equal(mask.runInNewContext(p.data), carol)
    assert.equal(p.data.kitReady, false)
    t.mock.timers.tick(0)
    assert.equal(p.data.kitReady, true)
    assert.equal(p.data.chapterParas, chapterParas)
  }
})

test('票夹交接分包不回调时重取，失效的回调不取走下一张票', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const file = require.resolve('../../pages/play/utils/play-order.js')
  const mod = {}, req = createRequire(file), pending = []
  req.async = () => new Promise(done => pending.push(done))
  const app = { globalData: { enter: { since: Date.now(), pic: 'sample' } } }
  new Function('module', 'require', 'getApp', read('utils/play-order.js'))(mod, req, () => app)
  const p = { ...mod.exports.methods, data: { order: 'enter' }, setData(patch) { Object.assign(this.data, patch) }, _diceOpen: () => true }
  p._enterStart()
  await flush()
  t.mock.timers.tick(4000); await flush()
  assert.equal(pending.length, 2)
  assert.equal(p.data.enterIn.pic, 'sample')
  t.mock.timers.tick(4000); await flush()
  assert.equal(p.data.enterIn.on, false)
  assert.equal(p.data.order, 'dice')
  let taken = 0
  pending.forEach(done => done({ take() { taken++ } }))
  await flush()
  assert.equal(taken, 0)
})
