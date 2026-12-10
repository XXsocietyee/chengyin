/* subpackageMember 字典(ns: memberMycanyu)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberMycanyu', {
  zh: {
    tabAll: '全部',
    tabNot: '未开始',
    tabIn: '进行中',
    tabDone: '已完成',
    tbd: '时间待定',
    verified: '已核销',
    unverified: '未核销',
    noName: '活动信息待补充',
    noPlace: '地点待定',
    freeExplore: '自由探索',
    orient: '城市定向',
    offline: '线下活动',
    loadFail: '参与记录加载失败，请重试',
    svcDown: '服务暂不可用，请稍后重试',
    network: '网络异常，请重试'
  },
  en: {
    isEn: true,
    tabAll: 'All',
    tabNot: 'Upcoming',
    tabIn: 'In progress',
    tabDone: 'Completed',
    tbd: 'Time TBD',
    verified: 'Checked in',
    unverified: 'Not checked in',
    noName: 'Event details coming soon',
    noPlace: 'Place TBD',
    freeExplore: 'Free exploration',
    orient: 'City orienteering',
    offline: 'In-person event',
    loadFail: 'Couldn\'t load your participation — please retry',
    svcDown: 'Service unavailable — please try again later',
    network: 'Network error — please retry',
    navTitle: 'My participation',
    openFail: 'Couldn\'t open your participation',
    empty: 'No participation yet',
    emptyFiltered: 'Nothing matches this filter',
    refreshing: 'Updating…',
    voucher: 'View sign-up pass'
  }
});
