// Apple 收款的单(iPhone)平台退不了:点退款时只说清去哪里申请,不提交退款。文案由服务端下发。
const modal = require('../../utils/modal.js')

function showAppleRefund(text) {
  modal.show({ title: '向 Apple 申请退款', content: text, showCancel: false, confirmText: '知道了' })
}

module.exports = { showAppleRefund }
