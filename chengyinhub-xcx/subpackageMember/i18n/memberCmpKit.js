/* subpackageMember 组件字典(ns: memberCmpKit)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberCmpKit', {
  zh: { codeNotReady: '个人码暂时没有生成，请重试', codeNetFail: '网络异常，个人码加载失败' },
  en: {
    isEn: true,
    codeNotReady: 'Your code isn\'t ready yet — please retry', codeNetFail: 'Network error — couldn\'t load your code',
    rbMerchant: 'Merchant', rbOfficial: 'Official',
    skip: 'Skip', inviteCompanion: 'Invite a companion', done: 'Done', next: 'Continue',
    sivPreview: 'Preview my personal mini-program code', sivQr: 'Invite QR code', sivLoading: 'Loading invite QR code', sivLoadingSub: 'Friends can scan it once it loads',
    sivCodeLabel: 'My personal mini-program code — tap to preview, long-press to save', sivCodeFail: 'Couldn\'t load your code', sivRegen: 'Regenerate', sivQrFail: 'Couldn\'t load the QR code', retry: 'Retry',
    sivNone: 'QR code unavailable for now', sivTitle: 'Explore the city with friends', sivDesc: 'Share Chein with friends and discover new ways to play in the city.', sivShare: 'Share link'
  }
});
