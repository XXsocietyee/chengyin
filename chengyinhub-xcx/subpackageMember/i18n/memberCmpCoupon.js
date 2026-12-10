/* subpackageMember 组件字典(ns: memberCmpCoupon)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberCmpCoupon', {
  zh: {
    coupon: '优惠券', loginExpired: '登录已过期，请重新进入', netLater: '网络异常，请稍后重试', codeUnknown: '券码状态暂时无法确认，请稍后重试', qrTimeout: '二维码生成超时，请重新获取', loginPending: '登录状态待确认，请登录后重试',
    revoked: '优惠券已撤销或不存在', qrDisabled: '优惠券出示码暂不可用，请联系管理员', qrFail: '二维码暂时没能生成，请稍后重试', pollFail: '核销状态暂不可用，请稍后重试', redeemed: '已核销', expiredC: '该券已过期', invalidC: '该券已失效',
    startFrom: '{d} 起可用', validUntil: '有效期至 {d}', manualInvalid: '该券已被平台手动失效', stUnused: '待使用', stUsed: '已使用', stExpired: '已过期', stInvalid: '已失效', stUnknown: '状态待确认',
    tabAll: '全部', walletFail: '优惠券暂时没能打开，请稍后重试。', svcDown: '服务暂时不可用，请稍后重试。', netRetry: '网络异常，请重试。',
    sceneFail: '场景无法打开', noWithdraw: '暂无提现权限', useForward: '请使用右上角转发'
  },
  en: {
    isEn: true,
    coupon: 'Coupon', loginExpired: 'Login expired — please reopen', netLater: 'Network error — please try again later', codeUnknown: 'Can\'t confirm the code status — please try again later', qrTimeout: 'QR code timed out — please get a new one', loginPending: 'Login not confirmed — please log in and retry',
    revoked: 'Coupon revoked or not found', qrDisabled: 'Coupon code unavailable — please contact an admin', qrFail: 'Couldn\'t generate the QR code — please try again later', pollFail: 'Redemption status unavailable — please try again later', redeemed: 'Redeemed', expiredC: 'This coupon has expired', invalidC: 'This coupon is no longer valid',
    startFrom: 'Usable from {d}', validUntil: 'Valid until {d}', manualInvalid: 'This coupon was invalidated by the platform', stUnused: 'Unused', stUsed: 'Used', stExpired: 'Expired', stInvalid: 'Invalid', stUnknown: 'Status pending',
    tabAll: 'All', walletFail: 'Couldn\'t open coupons — please try again later.', svcDown: 'Service unavailable — please try again later.', netRetry: 'Network error — please retry.',
    sceneFail: 'Couldn\'t open this', noWithdraw: 'No permission to withdraw', useForward: 'Use the share button at the top right',
    cantOpen: 'Can\'t open this code', back: 'Back', notMine: 'This coupon isn\'t in your wallet', notYet: 'Not usable yet', fromSuffix: ' onward', refetch: 'Get again', showMerchant: 'Show this to the merchant to scan',
    qrPrefix: 'QR refreshes in ', qrSuffix: 's', qrNotLoaded: 'QR code not loaded', refreshQr: 'Refresh QR code', syncPending: 'Redemption status not synced yet', validUntilPrefix: 'Valid until ', checking: 'Checking coupon status', statusUnknown: 'Can\'t confirm coupon status — please try again later',
    loginCoupons: 'Log in to view your coupons', login: 'Log in', noAccess: 'This account can\'t view these coupons', retry: 'Retry', walletErr: 'Couldn\'t open coupons', noneYet: 'No coupons yet', noneFiltered: 'No coupons match this filter',
    show: 'Show ', view: 'View ', sep: ', ', openMap: 'Open on map ', navTo: 'Navigate to ', nav: 'Navigate', showCode: 'Show code', viewTime: 'See when it\'s usable',
    confirmWd: 'Confirm withdrawal', saveProfile: 'Save', sendIdea: 'Send feedback', submitMerchant: 'Submit application', submitApply: 'Submit application', submitTpl: 'Submit template', save: 'Save',
    discardTitle: 'Discard changes?', discardBody: 'Your changes aren\'t saved and will be lost.', discard: 'Discard', keepEditing: 'Keep editing'
  }
});
