/* subpackageRoam 字典(ns: roamTasks):scene-roam-task-list。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamTasks', {
  zh: {
    startsIn: '距开始 {count} 小时', startingSoon: '即将开始', endsIn: '距结束 {count} 小时', endingSoon: '即将结束', ended: '已结束', joined: '{count} 人参与',
    tabLive: '进行中', tabSoon: '即将', tabMine: '我的', staleErr: '活动列表更新失败，请稍后重试', notOpen: '尚未开放', statusPending: '状态待确认', fromSignup: '来自你的报名',
    results: '「{keyword}」{count} 个结果', tryOther: '换个关键词试试', emptyLive: '暂无进行中的活动', emptySoon: '暂无即将开始的活动', emptyMine: '还没有参与的活动',
    summary: '{tab} · 共 {count} 个活动', noMatch: '没有找到相关活动', loginMine: '登录后查看自己参与的活动'
  },
  en: {
    isEn: true,
    'startsIn.one': 'Starts in {count} hr', 'startsIn.other': 'Starts in {count} hrs', startingSoon: 'Starting soon',
    'endsIn.one': 'Ends in {count} hr', 'endsIn.other': 'Ends in {count} hrs', endingSoon: 'Ending soon', ended: 'Ended',
    'joined.one': '{count} joined', 'joined.other': '{count} joined', 
    tabLive: 'Live', tabSoon: 'Upcoming', tabMine: 'Mine', staleErr: 'Couldn\'t update events — please try again later', notOpen: 'Not open yet', statusPending: 'Status pending', fromSignup: 'You signed up',
    'results.one': '1 result for "{keyword}"', 'results.other': '{count} results for "{keyword}"', tryOther: 'Try another keyword',
    emptyLive: 'No live events', emptySoon: 'No upcoming events', emptyMine: 'You haven\'t joined any events',
    'summary.one': '{tab} · 1 event', 'summary.other': '{tab} · {count} events', noMatch: 'No matching events', loginMine: 'Log in to see events you joined',
    search: 'Search events or cities', loadErr: 'Couldn\'t open events', retry: 'Retry', staleTitle: 'Can\'t update events right now', reload: 'Reload events', refreshing: 'Updating events…',
    open: 'Open ', event: 'Event', noCover: ' — no cover', untitled: 'Untitled event', cityLit: 'City lit up'
  }
});
