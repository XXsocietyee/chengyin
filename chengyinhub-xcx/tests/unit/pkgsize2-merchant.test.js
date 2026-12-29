'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { createRequire } = require('node:module')
const { compileFunction } = require('node:vm')
const dir = path.resolve(__dirname, '../../pages/play/merchant')
const read = file => fs.readFileSync(path.join(dir, file), 'utf8')
const tick = () => new Promise(resolve => setImmediate(resolve))
function host(t) {
  const loads = [], sent = [], scans = []
  const prev = {
    data: { nodes: [{ nodeId: 1, vm: 1, arrived: true, question: '甲' }] },
    _isPlayAccountCurrent: () => true, _routeWritePayload: (kind, id, data) => data,
    _sendBasicRouteIntent(url, data) { sent.push({ url, data }); return Promise.resolve({ code: 409 }) },
    _handleRouteConflict() {}
  }
  const wx = { getWindowInfo: () => ({}), scanCode: o => scans.push(o), showToast() {} }
  const before = global.wx
  global.wx = wx
  t.after(() => { global.wx = before })
  let page
  function load(file) {
    const own = createRequire(path.join(dir, file))
    const local = id => id === './actions.js' ? load(id) : own(id)
    local.async = id => new Promise((ok, fail) => loads.push({ id, fail, ready: () => ok(own(id)) }))
    const m = { exports: {} }
    compileFunction(read(file), ['getApp', 'getCurrentPages', 'Page', 'require', 'module', 'wx'])(
      () => ({}), () => [prev, page], p => { page = p }, local, m, wx)
    return m.exports
  }
  load('index.js')
  page.setData = function (patch, cb) {
    for (const [key, value] of Object.entries(patch)) {
      const parts = key.split('.'), last = parts.pop()
      parts.reduce((v, k) => v[k], this.data)[last] = value
    }
    if (cb) cb()
  }
  const tap = name => {
    const binding = read('index.wxml').match(new RegExp('<[^<>]*bindtap="(' + name + ')"[^>]*>'))
    assert.ok(binding, name)
    assert.match(binding[0], /hover-class="/)
    return page[binding[1]]()
  }
  page.onLoad({ nodeId: 1 })
  return { page, prev, tap, loads, sent, scans }
}
test('探店首先显示门店，不等预取；答题未下载好连点也只交一次', async t => {
  const { page, tap, loads, sent } = host(t)
  assert.equal(page.data.node.nodeId, 1)
  await tick()
  assert.equal(loads.length, 1)
  page.openGame()
  page.onGameInput({ detail: { value: '甲' } })
  const a = tap('submitGame'), b = tap('submitGame')
  assert.equal(sent.length, 0)
  loads[0].ready()
  await Promise.all([a, b])
  assert.equal(sent.length, 1)
  assert.equal(sent[0].data.answer, '甲')
  assert.equal(page.data.game.receipt, 'failed')
})

test('探店预取失败再点扫码，下载仍失败不锁按钮，重试只开一次', async t => {
  const { page, loads, scans, tap } = host(t)
  page.data.node.arrived = false
  await tick()
  loads[0].fail(Error('超时'))
  await tick()
  tap('openMore')
  tap('moreScan')
  await tick()
  loads[1].fail(Error('超时'))
  await tick()
  assert.equal(page.data.busy, false)
  assert.equal(scans.length, 0)
  tap('openMore')
  tap('moreScan')
  await tick()
  loads[2].ready()
  await tick()
  assert.equal(scans.length, 1)
})

for (const [label, cancel] of Object.entries({
  退出: p => p.onUnload(),
  关题: p => p.closeGame(),
  改答案: p => p.onGameInput({ detail: { value: '乙' } })
})) test('探店等待下载时' + label + '不替玩家提交', async t => {
  const { page, tap, loads, sent } = host(t)
  page.openGame()
  page.onGameInput({ detail: { value: '甲' } })
  const a = tap('submitGame')
  await tick()
  assert.equal(sent.length, 0)
  cancel(page)
  loads[0].ready()
  await a
  assert.equal(sent.length, 0)
})

test('预取耗时 500 毫秒，打开后第 250 毫秒点扫码只等剩下的一半，下一次同步', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, loads, scans, tap } = host(t)
  page.data.node.arrived = false
  await tick()
  setTimeout(loads[0].ready, 500)
  t.mock.timers.tick(250)
  tap('openMore')
  tap('moreScan')
  t.mock.timers.tick(249)
  await tick()
  assert.equal(scans.length, 0)
  t.mock.timers.tick(1)
  await tick()
  assert.equal(scans.length, 1)
  tap('openMore')
  tap('moreScan')
  assert.equal(scans.length, 2)
  assert.equal(loads.length, 1)
})
