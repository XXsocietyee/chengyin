'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')

function launch(t, active) {
  const requests = []
  const app = {
    globalData: { statusBarHeight: 47, navBarHeight: 44 },
    getNickname: () => '测试持卡人',
    getUserID: () => active ? 1 : 0,
    getAuthorization: () => active ? 'test' : '',
    sendRequest: opts => requests.push(opts)
  }
  const path = require.resolve('../../subpackageMember/market/membership/index')
  let page
  global.wx = { getDeviceInfo: () => ({ platform: 'devtools' }), getStorageSync: () => '' }
  global.Page = definition => { page = definition }
  global.getApp = () => app
  t.after(() => {
    page.onUnload()
    delete require.cache[path]
    delete global.Page
    delete global.wx
    delete global.getApp
  })
  require(path)
  page.setData = patch => Object.assign(page.data, patch)
  page.onLoad({ arrived: '1' })
  const reply = (url, data) => {
    const request = requests.find(r => r.url === url)
    assert.ok(request, url)
    assert.equal(request.method, 'GET')
    request.success({ code: 200, data })
  }
  return { page, app, requests, reply }
}

const next = () => new Promise(resolve => setImmediate(resolve))
const rows = [
  { topicId: 1, name: '包含', passIncluded: true, passCovered: true },
  { topicId: 2, name: '个人未覆盖', passIncluded: true, passCovered: false },
  { topicId: 3, name: '字段无效', passIncluded: 'true', passCovered: true },
  { topicId: 4, name: '范围外', passIncluded: false, passCovered: true }
]

test('游客只看公开范围，打开带到账参数的链接不能解锁或读取本人数据', async t => {
  const { page, requests, reply } = launch(t, false)
  assert.deepEqual(requests.map(r => r.url), ['/api/platform-pass'])
  assert.equal(requests[0].data.library, true)
  reply('/api/platform-pass', { enabled: true, library: { rows }, holding: { active: false, cardNo: 'X' } })
  await next()
  assert.deepEqual(page.data.covers.map(c => c.id), ['1', '2'])
  assert.equal(page.data.arrived, false)
  assert.equal(page.data.cardNo, '')
  assert.equal(page.data.holder, '')
  assert.equal(page.data.view.buyOff, true)
  assert.equal(page.data.sheet, '')
  assert.equal(requests.length, 1)
})

test('已开通读本人覆盖，只有包含且对本人免费的主题可以标免费玩', async t => {
  const { page, reply } = launch(t, true)
  reply('/api/platform-pass', { enabled: true, library: { rows }, holding: { active: true, cardNo: '012' } })
  await next()
  assert.equal(page.data.arrived, true)
  assert.equal(page.data.cardNo, '012')
  assert.equal(page.data.holder, '测试持卡人')
  assert.deepEqual(page.data.covers, [])
  reply('/api/platform-pass/library', { rows })
  await next()
  assert.deepEqual(page.data.covers.map(c => c.id), ['1'])
  page.openBenefits()
  assert.equal(page.data.sheet, 'benefits')
  page.closeSheet()
  assert.equal(page.data.sheet, '')
})

test('切换账号后迟到的个人权益响应不显示，不回退到公开主题', async t => {
  const { page, reply, app } = launch(t, true)
  reply('/api/platform-pass', { enabled: true, holding: { active: true }, library: { rows } })
  await next()
  assert.equal(page.data.cardNo, '')
  app.getUserID = () => 2
  reply('/api/platform-pass/library', { rows })
  await next()
  assert.deepEqual(page.data.covers, [])
  page.onShow()
  assert.equal(page.data.holder, '')
  assert.equal(page.data.arrived, false)
  assert.equal(page.data.sheet, '')
})
