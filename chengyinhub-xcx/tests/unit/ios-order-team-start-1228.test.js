'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

test('订单详情：严格时间解析下，未来场次不误判成只能邀请入队', t => {
  const prior = { getApp: global.getApp, Component: global.Component, wx: global.wx }
  const requests = []
  const app = { globalData: {}, getUserID: () => 9, sendRequest(r) { requests.push(r) } }
  let view
  global.getApp = () => app
  global.wx = { getStorageSync: () => '', setStorageSync() {} }
  global.Component = c => {
    view = { ...c, ...c.methods, data: { ...c.data, orderId: '88' },
      setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb() }, triggerEvent() {} }
  }
  t.after(() => { view?.lifetimes.detached.call(view); Object.assign(global, prior) })
  const parse = Date.parse
  t.mock.method(Date, 'parse', text => /[\/ ]/.test(text) ? NaN : parse(text))
  require('../../subpackageMember/components/cy/scene-member-order-detail/index.js')
  const wxml = fs.readFileSync(require.resolve('../../subpackageMember/components/cy/scene-member-order-detail/index.wxml'), 'utf8')
  assert.match(wxml, /wx:if="\{\{!info.teamStarted\}\}">\s*<text class="link-label">仅邀请可加入/)
  view.lifetimes.attached.call(view)
  for (const [startDate, started] of [['2099-09-18 10:00:00', false], ['2099-09-18T02:00:00Z', false],
    ['2020-01-01 10:00:00', true], ['bad', true]]) {
    const r = requests.find(q => q.url === '/api/registration/info')
    assert.ok(r)
    requests.length = 0
    r.success({ code: 200, data: {
      id: 88, registrationStatus: 2, paymentStatus: 2, verificationStatus: 0,
      wechatPaymentAmount: 0, pointPaymentAmount: 0, ownerType: 2, ownerId: 23,
      cmsActivity: { name: 'A', teamMode: 2, startDate, endDate: '2099-09-18 18:00:00' }
    } })
    r.complete?.()
    assert.equal(view.data.info.teamOpen, true)
    assert.equal(view.data.info.teamStarted, started, startDate)
    if (startDate !== 'bad') view.pageLifetimes.show.call(view)
  }
})
