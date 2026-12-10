/* subpackageMember 字典(ns: memberUtil)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberUtil', {
  zh: {
    noRefundRule: '已核销或已过开始时间不可退',
    refundBack: '本次取消将原路退回 ¥{n}，{rule}',
    payFail: '支付未完成，请重试',
    stgUNDER_REVIEW: '退款审核中',
    stgPAYOUT_PENDING: '已批准，等待原路退回',
    stgMANUAL_PAYOUT: '人工退款处理中',
    stgCOMPLETED: '已原路退回',
    stgREJECTED: '退款未通过',
    stgMANUAL_REVIEW: '售后处理中',
    stgUNKNOWN: '退款状态待确认',
    amountUnknown: '金额待确认',
    reviewing: '审核中',
    processing: '退款处理中',
    returned: '已退回',
    total: '退款合计',
    used: '已使用',
    teamFail: '创建队伍失败，请稍后重试',
    network: '网络异常，请稍后重试',
    teamOf: '{n} 人队伍'
  },
  en: {
    isEn: true,
    noRefundRule: 'No refund once checked in or after the start time',
    refundBack: 'Cancelling refunds ¥{n} to your original payment. {rule}',
    payFail: 'Payment not completed — please retry',
    stgUNDER_REVIEW: 'Refund under review',
    stgPAYOUT_PENDING: 'Approved — waiting for refund to original payment',
    stgMANUAL_PAYOUT: 'Manual refund in progress',
    stgCOMPLETED: 'Refunded to original payment',
    stgREJECTED: 'Refund declined',
    stgMANUAL_REVIEW: 'After-sales in progress',
    stgUNKNOWN: 'Refund status pending',
    amountUnknown: 'Amount pending',
    reviewing: 'Under review',
    processing: 'Refund in progress',
    returned: 'Refunded',
    total: 'Refund total',
    used: 'Used',
    teamFail: 'Couldn\'t create the team — please try again later',
    network: 'Network error — please try again later',
    teamOf: 'Team of {n}'
  }
});
