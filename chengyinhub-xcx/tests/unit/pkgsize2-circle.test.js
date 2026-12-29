'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const { compileFunction } = require('node:vm')
const dir = path.resolve(__dirname, '../../pages/play/circle')
const read = file => fs.readFileSync(path.join(dir, file), 'utf8')

function host(t) {
  const seen = [], sent = [], loads = []
  const app = { globalData: {}, sendRequest(o) { sent.push(o) } }
  const wx = { redirectTo(o) { seen.push(o.url) }, showToast() {} }
  const before = global.wx
  global.wx = wx
  t.after(() => { global.wx = before })
  const page = { setData(p) { Object.assign(this.data, p) } }
  function load(file) {
    const own = createRequire(path.join(dir, file))
    const local = id => id === './legacy.js' ? load(id) : own(id)
    local.async = id => new Promise((ok, no) => loads.push({ id, fail: no, ready: () => ok(own(id)) }))
    const mod = { exports: {} }
    compileFunction(read(file), ['getApp', 'Page', 'require', 'module', 'wx'])(
      () => app, api => Object.assign(page, api), local, mod, wx)
    return mod.exports
  }
  load('index.js')
  const action = read('index.wxml').match(/bind:primary="(\w+)"/)[1]
  return { seen, sent, loads, page, retry: () => page[action]() }
}
const tick = () => new Promise(resolve => setImmediate(resolve))

test('圈层旧链接同步转场，不带旧记录和互动代码，不取包', async t => {
  const { page, seen, loads, sent } = host(t)
  page.onLoad({ topicId: '12', inviteCode: 'A', registrationId: '9' })
  await tick()
  assert.deepEqual(seen, ['/pages/play/index?topicId=12&inviteCode=A&registrationId=9'])
  assert.deepEqual(loads, [])
  assert.deepEqual(sent, [])
  assert.doesNotMatch(read('index.js'), /circle-theme\/session|decorateOffers\(|supplyReviewText\(/)
})

test('旧卡重试键立刻反馈，取包失败能重试，连点只读一次，已取包后提交不等', async t => {
  const { page, retry, loads, sent } = host(t)
  page._topicId = '12'
  page.data.loading = false
  page.data.errorText = '重试'
  retry()
  retry()
  assert.equal(page.data.loading, true)
  await tick()
  assert.equal(loads.length, 1)
  assert.equal(sent.length, 0)
  loads[0].fail(Error('断网'))
  await tick()
  assert.equal(page.data.loading, false)
  assert.ok(page.data.errorText)
  retry()
  await tick()
  loads[1].ready()
  await tick()
  assert.equal(sent.length, 1)
  sent[0].fail()
  await tick()
  page._sessionId = 1
  const button = read('index.wxml').match(/class="record-btn"[^>]*bindtap="(\w+)"/)[1]
  page[button]({ currentTarget: { dataset: { id: '2' } } })
  assert.equal(page.data.submitting, true)
  assert.equal(sent.length, 2)
  assert.equal(loads.length, 2)
  sent[1].success({ code: 400 })
  await tick()
  assert.equal(page.data.submitting, false)
})

test('取旧卡中离开，回包不再发请求', async t => {
  const { page, retry, loads, sent } = host(t)
  page._topicId = '12'
  retry()
  await tick()
  page.onUnload()
  loads[0].ready()
  await tick()
  assert.deepEqual(sent, [])
})
