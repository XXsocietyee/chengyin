// Apple 收款的单(iPhone):点退款只弹一句「去哪里向 Apple 申请」,绝不提交退款请求。
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { flattenComponentToPage } = require('../helpers/component-as-page.js')

const ROOT = path.resolve(__dirname, '../..')
const MEMBER = path.join(ROOT, 'subpackageMember')
const TEXT = '这笔订单由 Apple 收款，请向 Apple 申请退款'

function mount(rel) {
  const modals = []
  const requests = []
  let def = null
  global.getApp = () => ({
    globalData: {}, getPageSize: () => 10, getUserID: () => 7,
    getRequestErrorMessage: (res, fallback) => (res && res.msg) || fallback,
    sendRequest: (o) => requests.push(o),
  })
  global.Component = (config) => { def = flattenComponentToPage(config) }
  global.Page = (config) => { def = config }
  global.wx = { showModal() {}, showLoading() {}, hideLoading() {}, showToast() {} }
  const modalPath = path.join(ROOT, 'utils/modal.js')
  const helper = path.join(MEMBER, 'utils/apple-refund.js')
  const file = path.join(MEMBER, rel)
  for (const p of [modalPath, helper, file]) delete require.cache[p]
  require.cache[modalPath] = { id: modalPath, filename: modalPath, loaded: true, exports: { show: (o) => { modals.push(o); return true } } }
  require(file)
  require(helper)   // 参与详情在点击时才 require,先用替身弹窗装好
  delete require.cache[modalPath]
  const vm = Object.assign({}, def, {
    data: JSON.parse(JSON.stringify(def.data)),
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb.call(this) },
    triggerEvent() {},
  })
  return { vm, modals, requests }
}

function assertAppleOnly({ modals, requests }) {
  assert.equal(modals.length, 1)
  assert.equal(modals[0].content, TEXT)
  assert.equal(modals[0].showCancel, false)
  assert.equal(modals[0].dangerKey, undefined, '不能先弹「将原路退回」的确认框')
  assert.equal(modals[0].success, undefined, '点「知道了」不触发任何写操作')
  assert.equal(requests.length, 0)
}

const apple = { id: 1, registrationStatus: 2, paymentStatus: 2, verificationStatus: 0, purchaseKind: 2, ownerType: 1,
  appleRefund: true, refundInfo: { refundable: false, reason: TEXT } }

test('订单列表:取消并退款 → 只告知去找 Apple', () => {
  const m = mount('components/cy/scene-member-order-history/index.js')
  m.vm.data.list = [apple]
  m.vm.cancelOrder({ currentTarget: { dataset: { index: 0, id: 1, status: 2 } } })
  assertAppleOnly(m)
})

test('订单详情:取消并退款 → 只告知去找 Apple', () => {
  const m = mount('components/cy/scene-member-order-detail/index.js')
  m.vm.data.info = apple
  m.vm.cancelRegistration()
  assertAppleOnly(m)
})

test('参与详情:按钮还在,点了只告知去找 Apple', () => {
  const m = mount('components/scene-member-participation-detail/index.js')
  assert.equal(m.vm.prepareDisplayData(apple).canCancel, true)
  assert.equal(m.vm.prepareDisplayData(Object.assign({}, apple, { appleRefund: undefined })).canCancel, false)
  m.vm.data.id = 1
  m.vm.data.info = apple
  m.vm.cancelParticipation()
  assertAppleOnly(m)
})

test('通行证订单:申请退款 → 只告知去找 Apple,不打开申请表单;其它单照旧', () => {
  const pp = require('../../subpackageMember/utils/platform-pass.js')
  const order = { orderNo: 'PPO1', status: 'PAID', priceFen: 3900, validDays: 30, refund: { reviewStatus: 'NONE', appleNotice: TEXT } }
  const m = mount('market/pass-order/index.js')
  m.vm.data.row = pp.orderRow(order)
  assert.equal(m.vm.data.row.canRefund, true)
  m.vm.onRefund()
  assertAppleOnly(m)
  assert.equal(m.vm.data.refunding, false)
  m.vm.data.row = pp.orderRow(Object.assign({}, order, { refund: { reviewStatus: 'NONE', appleNotice: null } }))
  m.vm.onRefund()
  assert.equal(m.vm.data.refunding, true)
  assert.equal(m.modals.length, 1)
})

test('列表与详情的退款按钮对 Apple 单仍然可见', () => {
  for (const rel of ['scene-member-order-history', 'scene-member-order-detail']) {
    const wxml = fs.readFileSync(path.join(MEMBER, 'components/cy', rel, 'index.wxml'), 'utf8')
    assert.match(wxml, /canRequestRefund \|\| (item|info)\.appleRefund/)
  }
})
