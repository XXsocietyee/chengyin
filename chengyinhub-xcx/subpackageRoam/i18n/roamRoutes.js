/* subpackageRoam 字典(ns: roamRoutes):official-route(s)、poi-detail 页 + utils/official-route。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamRoutes', {
  zh: { shareTitle: '城瘾官方线路', poiFallback: '这个节点等你到店打卡', poiTitle: '节点详情', km: '{n} 公里', min: '{n} 分钟', hm: '{h} 小时 {m} 分', h: '{h} 小时' },
  en: {
    isEn: true, shareTitle: 'Chein official routes', poiFallback: 'This spot is waiting for your check-in', poiTitle: 'Spot details', km: '{n} km', min: '{n} min', hm: '{h} hr {m} min', h: '{h} hr',
    detailTitle: 'Route details', loadErr: 'Couldn\'t load routes', retry: 'Retry', notFound: 'This route doesn\'t exist or was taken down', nodes: 'Stops', noNodes: 'This route has no stops yet', tapLocation: ', tap to see location', stay: 'Suggested stay',
    listTitle: 'Official routes', listEmpty: 'No official routes yet', xmas: 'Christmas Tree Hunt', xmasSub: 'A Dickens Christmas story', viewRoute: 'View route'
  }
});
