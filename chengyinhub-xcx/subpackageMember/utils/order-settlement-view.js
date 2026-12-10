// U07-04 取消与部分退款的实际影响:只读 /api/registration/info 回带的 settlementSummary。
// - 受理/批准 ≠ 到账:只有 COMPLETED 才写「已退回」。
// - amountsComplete=false:不出合计;单项为 null 写「金额待确认」,不补 0。
// - OR-013(业主定整单退款):不再按票数拆写「已退 N 张 · 有效 N 张」。
// - refundStage=UNKNOWN:写「退款状态待确认」,不当作没有退款。

const moneyFormat = require('../../utils/money-format.js');
const i18n = require('../../utils/i18n');
require('../i18n/memberUtil');
const tt = (k, p) => i18n.t('memberUtil', k, p);

const STAGE_TEXT = {
  UNDER_REVIEW: '退款审核中',
  PAYOUT_PENDING: '已批准，等待原路退回',
  MANUAL_PAYOUT: '人工退款处理中',
  COMPLETED: '已原路退回',
  REJECTED: '退款未通过',
  MANUAL_REVIEW: '售后处理中',
  UNKNOWN: '退款状态待确认'
};

function isNum(v) {
  return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
}

// OR-021:金额只走 utils/money-format.js 一个入口(2026-11-22 起一位小数口径同 yuan),读不出写「金额待确认」。
function money(v) {
  return isNum(v) ? moneyFormat.yuan(v) : tt('amountUnknown');
}

function settlementView(summary) {
  const hidden = { show: false, stage: '', rows: [] };
  if (!summary || typeof summary !== 'object') return hidden;
  const stage = summary.refundStage || 'NONE';
  if (stage === 'NONE') return hidden;

  const rows = [];
  const complete = summary.amountsComplete === true;
  const amountRow = (key, label, value) => {
    // 已知为 0 的分项不占行;未知(null)且分项不全时如实写待确认
    if (isNum(value) && Number(value) === 0) return;
    if (!isNum(value) && complete) return;
    rows.push({ key, label, value: money(value) });
  };
  amountRow('pending', tt('reviewing'), summary.refundPendingAmount);
  amountRow('processing', tt('processing'), summary.refundProcessingAmount);
  amountRow('completed', tt('returned'), summary.refundCompletedAmount);
  if (complete && isNum(summary.refundRequestedAmount) && Number(summary.refundRequestedAmount) > 0
      && rows.length > 1) {
    rows.push({ key: 'total', label: tt('total'), value: money(summary.refundRequestedAmount) });
  }
  if (isNum(summary.entitlementTotal) && Number(summary.entitlementTotal) > 0) {
    rows.push({
      key: 'entitlement',
      label: tt('used'),
      value: (Number(summary.entitlementRedeemed) || 0) + ' / ' + Number(summary.entitlementTotal)
    });
  }
  return {
    show: true,
    stage: STAGE_TEXT[stage] ? tt('stg' + stage) : tt('stgUNKNOWN'),
    stageTone: stage === 'COMPLETED' ? 'done' : (stage === 'REJECTED' ? 'muted' : 'pending'),
    rows
  };
}

module.exports = { settlementView, STAGE_TEXT };
