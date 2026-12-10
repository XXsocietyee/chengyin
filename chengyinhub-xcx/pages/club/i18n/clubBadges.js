/* pages/club 字典(ns: clubBadges)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../../utils/i18n');
module.exports = i18n.register('clubBadges', {
  zh: { listFail: '勋章列表暂时没读到', netRetry: '检查网络连接后重试' },
  en: {
    isEn: true,
    listFail: 'Couldn\'t read the badge list right now', netRetry: 'Check your network and try again',
    title: 'Club badges', loading: 'Loading club badges', back: 'Back', loadFail: 'Couldn\'t load badges', reload: 'Reload',
    refreshing: 'Checking the badge list…', refreshFail: 'Couldn\'t refresh the list', empty: 'No club badges yet'
  }
});
