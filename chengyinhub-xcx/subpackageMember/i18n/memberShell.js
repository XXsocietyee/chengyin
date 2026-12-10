/* subpackageMember 字典(ns: memberShell,深链壳页)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberShell', {
  zh: { brand: '城瘾', brandHub: '城瘾Hub' },
  en: { isEn: true, brand: 'Chein', brandHub: 'Chein Hub', orderDetail: 'Order details', partDetail: 'Participation details', invites: 'Invite history', withdrawals: 'Withdrawal history', orders: 'My orders' }
});
