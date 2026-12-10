/* subpackageP3 字典(ns: p3Growth,成长中心 + 完整排行榜)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('p3Growth', {
  zh: {
    unitPoint: '积分', unitExp: 'EXP', me: '我', badge: '徽章', newBadges: '新徽章已点亮：', listSep: '、', explorer: '探索者', lbLoadFail: '排行榜加载失败', lbDenied: '当前内容无法查看',
    ovTitle: '成长概览', ovExp: '探索值', ovExpUnit: 'EXP', ovBadge: '徽章', ovBadgeUnit: '枚', ovTopic: '完成主题', ovTopicUnit: '个', ovDistance: '累计距离', ovDistanceUnit: 'km'
  },
  en: {
    isEn: true,
    unitPoint: ' pts', unitExp: ' EXP', me: 'Me', badge: 'Badge', newBadges: 'New badges unlocked: ', listSep: ', ', explorer: 'Explorer', lbLoadFail: 'Couldn\'t load the leaderboard', lbDenied: 'This can\'t be viewed right now',
    ovTitle: 'Growth overview', ovExp: 'Exploration XP', ovExpUnit: ' EXP', ovBadge: 'Badges', ovBadgeUnit: ' earned', ovTopic: 'Topics', ovTopicUnit: ' completed', ovDistance: 'Total distance', ovDistanceUnit: ' km',
    gcTitle: 'Growth', gcLoginToView: 'Log in to see your growth', gcDenied: 'Your current role can\'t view growth records', login: 'Log in', refresh: 'Refresh',
    gcLoadingScore: 'Loading points', gcFullBoard: 'View full leaderboard', gcTotalBoard: 'Total points', gcRankNo: 'No.', gcViewBoard: 'Leaderboard', gcFootprints: 'My footprints', gcLoadingFootprints: 'Loading footprints',
    gcCityFootprints: 'My city footprints', gcBadges: 'My badges', gcNoBadges: 'No badges unlocked yet', explore: 'Explore', gcLoadingBadges: 'Loading badges', gcLoadFail: 'Growth data didn\'t load', retry: 'Retry',
    lbTitle: 'Leaderboard', lbWeek: 'Weekly', lbTotal: 'All-time', lbPoints: 'Points', lbExp: 'Growth', reload: 'Reload', lbEmpty: 'No one on this board yet', lbEmptySub: 'Finish a city exploration to earn'
  }
});
