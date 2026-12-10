/* subpackageRoam 字典(ns: roamCitynode):citynode-code 页 + scene-qr-citynode。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamCitynode', {
  zh: { node: '节点', issueErr: '暂时无法生成核销码，请稍后重试', qrMissing: '核销码二维码没能生成，请重试', ttlUnknown: '核销码有效期未确认，请重新生成', netErr: '网络异常，请稍后重试' },
  en: {
    isEn: true, node: 'Spot', issueErr: 'Can\'t make a redemption code right now — please try later', qrMissing: 'QR code wasn\'t generated — please retry', ttlUnknown: 'Code expiry unconfirmed — please generate again', netErr: 'Network error — please try later',
    back: 'Back', cannotOpen: 'Can\'t open this redemption code', desc: 'Show this to the merchant to get your coupon', refreshIn: 's until refresh', issueFail: 'Couldn\'t generate code'
  }
});
