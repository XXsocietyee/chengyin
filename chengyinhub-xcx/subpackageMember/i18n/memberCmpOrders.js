/* subpackageMember 组件字典(ns: memberCmpOrders)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberCmpOrders', {
  zh: {
    loading: '加载中', linkExpired: '链接已失效', initPending: '初始化未完成', initFail: '初始化失败', loginToView: '登录后查看订单', forbidden: '当前身份不能查看此订单', notFound: '未找到订单', loadFail: '订单暂未加载成功', unavailable: '订单信息暂不可用', loginReason: '登录后即可查看订单',
    tabAll: '全部', tabPending: '待支付', tabNotStarted: '未开始', tabInProgress: '进行中', tabCompleted: '已完成', tabRefunding: '退款中', tabRefunded: '退款成功', tabNonRefundable: '不可退款', tabManual: '人工售后',
    noSelfRefund: '当前订单不可自助退款', infoFail: '获取订单信息失败', processing: '处理中…', cancelled: '已取消', handleFail: '处理失败，请联系客服', cancelUnconfirmed: '取消结果暂未确认，正在刷新订单', netRetry: '网络错误，请重试',
    payParamsBad: '支付参数不完整，请重试', payFail: '支付失败', paying: '支付中…', verifying: '确认支付结果…', payCancelled: '您已取消支付', payPending: '支付结果待确认', payPendingBody: '暂不要重复支付，请稍后刷新订单查看最终状态。', payPendingBody2: '这笔付款还在确认中，请勿重复支付。稍后回到本页即可看到最终状态。',
    paySuccess: '支付成功', paySuccessBody: '票已放入票夹，可随时出示入场码', toWallet: '去票夹', stay: '留在本页',
    wdPending: '提现中', wdOk: '提现成功', wdFail: '提现失败，提现金额已全部退回', wdUnknown: '状态待确认'
  },
  en: {
    isEn: true,
    loading: 'Loading', linkExpired: 'Link expired', initPending: 'Not ready yet', initFail: 'Couldn\'t start', loginToView: 'Log in to view orders', forbidden: 'This account can\'t view this order', notFound: 'Order not found', loadFail: 'Couldn\'t load the order', unavailable: 'Order info unavailable', loginReason: 'Log in to view your orders',
    tabAll: 'All', tabPending: 'Unpaid', tabNotStarted: 'Not started', tabInProgress: 'In progress', tabCompleted: 'Completed', tabRefunding: 'Refunding', tabRefunded: 'Refunded', tabNonRefundable: 'Non-refundable', tabManual: 'Manual support',
    noSelfRefund: 'This order can\'t be refunded by yourself', infoFail: 'Couldn\'t get order info', processing: 'Processing…', cancelled: 'Cancelled', handleFail: 'Something went wrong — please contact support', cancelUnconfirmed: 'Cancellation not confirmed yet — refreshing orders', netRetry: 'Network error — please retry',
    payParamsBad: 'Payment details incomplete — please retry', payFail: 'Payment failed', paying: 'Paying…', verifying: 'Confirming payment…', payCancelled: 'Payment cancelled', payPending: 'Payment pending', payPendingBody: 'Please don\'t pay again — refresh your orders later to see the final status.', payPendingBody2: 'This payment is still being confirmed — please don\'t pay again. Come back later to see the final status.',
    paySuccess: 'Payment successful', paySuccessBody: 'Your ticket is in your wallet — show the entry code any time', toWallet: 'Open wallet', stay: 'Stay here',
    wdPending: 'Processing', wdOk: 'Withdrawn', wdFail: 'Withdrawal failed — the full amount was returned', wdUnknown: 'Status pending',
    amount: 'Amount', orderNo: 'Order no.', created: 'Created', contact: 'Contact support', back: 'Back', login: 'Log in', retry: 'Retry',
    loginOrders: 'Log in to view orders', noAccess: 'This account can\'t view orders', ordersFail: 'Couldn\'t load orders', noRouteOrders: 'No city route orders yet', discover: 'Discover city routes', noFiltered: 'No orders match this filter', refreshFail: 'Couldn\'t refresh orders',
    free: 'Free exploration', orient: 'City orienteering', openMap: 'Open on map ', delisted: 'Removed', due: 'Due', paid: 'Paid', colon: ': ', cancelling: 'Cancelling order', cancelOrder: 'Cancel order', busy: 'Processing', payNow: 'Pay now',
    handling: 'Processing', cancelSignup: 'Cancel sign-up', cancelRefund: 'Cancel & refund', progress: 'View progress', details: 'View details', refundDetails: 'View refund details',
    toBank: 'Withdraw to bank card', more: 'Load more', moreFail: 'Couldn\'t load more withdrawals', loginWd: 'Log in to view withdrawals', noAccessWd: 'This account can\'t view withdrawals', wdLoadFail: 'Couldn\'t load withdrawals', noWd: 'No withdrawals yet'
  }
});
