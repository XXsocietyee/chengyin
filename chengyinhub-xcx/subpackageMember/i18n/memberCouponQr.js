/* subpackageMember 字典(ns: memberCouponQr)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberCouponQr', {
  zh: {
    loginExpired: '登录已过期，请重新进入',
    networkLater: '网络异常，请稍后重试',
    qrLater: '二维码暂时没能生成，请稍后重试',
    stateUnknown: '券码状态暂时无法确认，请稍后重试',
    qrTimeout: '二维码生成超时，请重新获取',
    qrFail: '出码失败',
    network: '网络异常，请重试',
    loginPending: '登录状态待确认，请登录后重试',
    revoked: '优惠券已撤销或不存在',
    unavailable: '优惠券出示码暂不可用，请联系管理员',
    pollUnavailable: '核销状态暂不可用，请稍后重试'
  },
  en: {
    isEn: true,
    loginExpired: 'Your login expired — please reopen',
    networkLater: 'Network error — please try again later',
    qrLater: 'Couldn\'t generate the QR code — please try again later',
    stateUnknown: 'Can\'t confirm the code status — please try again later',
    qrTimeout: 'QR code timed out — please get a new one',
    qrFail: 'Couldn\'t generate the code',
    network: 'Network error — please retry',
    loginPending: 'Login not confirmed — please log in and retry',
    revoked: 'This coupon was revoked or doesn\'t exist',
    unavailable: 'Coupon code unavailable — please contact an admin',
    pollUnavailable: 'Redemption status unavailable — please try again later',
    notMine: 'This coupon isn\'t in your wallet',
    back: 'Back',
    notStarted: 'Not usable yet',
    from: ' onwards',
    retry: 'Get again',
    coupon: 'Coupon',
    qrPrefix: 'QR refreshes in ',
    qrSuffix: 's',
    refreshQr: 'Refresh QR code',
    qrNotLoaded: 'QR code not loaded',
    pollStale: 'Redemption status not updated',
    validTo: 'Valid until ',
    redeemed: 'Redeemed',
    expired: 'This coupon has expired',
    invalid: 'This coupon is no longer valid'
  }
});
