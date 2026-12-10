/* subpackageP3 字典(ns: p3Album,收集册三段共用的段头/过场 + 集邮册)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('p3Album', {
  zh: { seg_medal: '勋章', seg_stamp: '邮票', seg_object: '藏品' },
  en: {
    isEn: true,
    seg_medal: 'Badges', seg_stamp: 'Stamps', seg_object: 'Collectibles',
    album: 'Album', skipIntro: 'Skip intro', close: 'Close', open: 'Open ', nextPage: 'Next page',
    saUnit: ' stamps', loginToView: 'Log in to see your album', denied: 'Your current role can\'t view this', goLogin: 'Log in', saCantOpen: 'Couldn\'t open the stamp album', reload: 'Reload',
    saEmpty: 'No stamps yet', saOpenCamera: 'Open stamp camera', loadingNext: 'Loading the next page', retryPageLabel: 'Retry loading this page', retryPage: 'This page didn\'t load · Tap to retry', saStamp: 'Stamp'
  }
});
