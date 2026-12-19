'use strict'
// 2026-11-26 拍板:提现仍由平台客服线下处理(平台不直接打款)，但客户端不再内置个人微信号。
// 四个入口继续打开这一层，不发 /api/withdrawal/create。
// 12-19 审核要求写清提现规则(业主定);14 天 = FundsHoldPolicy,48 小时 = 客诉补偿冷静期
const modal = require('./modal.js')

const WITHDRAW_RULES = [
  { k: '可提现额度', v: '无最低金额', info: true },
  { k: '每日次数', v: '每人 1 次' },
  { k: '提现时间', v: '每天 9:00–21:00' },
  { k: '到账时间', v: '确认后 3 个工作日内' },
]
const WITHDRAW_HOLD_NOTE = '活动结束 14 天后可提现，客诉补偿 48 小时后可提现'
const WITHDRAW_CS_TIP = WITHDRAW_RULES.map((r) => r.k + '：' + r.v).concat(WITHDRAW_HOLD_NOTE).join('\n')

function showWithdrawCsPopup() {
  modal.show({
    title: '联系平台客服提现',
    content: WITHDRAW_CS_TIP,
    rows: WITHDRAW_RULES,
    note: WITHDRAW_HOLD_NOTE,
    confirmText: '知道了',
    showCancel: false,
    // F2 P1 / F3-5:正文让用户去客服会话确认,这里就地给出入口
    contact: true,
  })
}

module.exports = { WITHDRAW_RULES, WITHDRAW_CS_TIP, showWithdrawCsPopup }
