/* subpackageMember 字典(ns: memberPoints)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberPoints', {
  zh: {
    refreshFail: '刷新失败，稍后再试',
    md: '{m}月{d}日 {t}',
    change: '积分变动',
    balance: '余额 {n}',
    fAll: '全部',
    fIncome: '获得',
    fExpense: '使用',
    ym: '{y}年{m}月',
    unknownTime: '时间未知'
  },
  en: {
    isEn: true,
    refreshFail: 'Refresh failed — try again later',
    md: '{mon} {d}, {t}',
    change: 'Points change',
    balance: 'Balance {n}',
    fAll: 'All',
    fIncome: 'Earned',
    fExpense: 'Used',
    ym: '{mon} {y}',
    unknownTime: 'Unknown time',
    navTitle: 'Points history',
    loadFail: 'Couldn\'t load points history',
    retry: 'Retry',
    empty: 'No points records yet',
    noIncome: 'No points earned yet',
    noExpense: 'No points used yet',
    earned: 'Earned',
    spent: 'Spent',
    points: ' points',
    moreLabel: 'Load more points records',
    more: 'Load more',
    end: 'That\'s everything'
  }
});
