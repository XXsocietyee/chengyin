'use strict';
const i18n = require('../../utils/i18n');
require('../i18n/memberUtil');
const tt = (k, p) => i18n.t('memberUtil', k, p);
// 支付失败提示(OR-033):SDK 原文(requestPayment:fail …、英文)不给用户看,统一成可读文案。
// 订单列表与订单详情共用(L09-016)。
function payFailText(res) {
  const raw = String((res && res.errMsg) || '');
  if (!raw || /^[\x00-\x7F]*$/.test(raw) || /:fail/.test(raw)) return tt('payFail');
  return raw;
}
module.exports = { payFailText };
