/* subpackageRoam 字典(ns: roamHistory):history 页 + scene-roam-history。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamHistory', {
  zh: { roamSuffix: '漫游', cityRoam: '城市漫游' },
  en: {
    isEn: true, roamSuffix: ' Roam', cityRoam: 'City Roam',
    title: 'Roam history', loadErr: 'Couldn\'t load Roam history', retry: 'Retry', loading: 'Loading Roam history…', remoteErr: 'Couldn\'t load all records — showing what loaded. Tap to retry', localWarn: 'Can\'t read extra records on this device right now',
    trips: 'Roams', shops: 'Shops', time: 'Time', anniv: 'On this day', recap: 'Monthly recap', exportLabel: 'Export exploration records', export: 'Export',
    lit: 'Lit up', fog: 'Still in fog', shopVisits: 'Shops', stamps: 'stamps', inProgress: 'Roaming now', afterEnd: 'Saved when you finish', backMap: 'Back to map',
    empty: 'No Roam history yet', firstRoam: 'Start your first Roam', more: 'Load more'
  }
});
