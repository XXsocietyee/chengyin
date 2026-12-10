/* subpackageP3 字典(ns: p3Badges,勋章墙 + 3D 徽章 + 转台组件)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写(类别/分段名的中文在 badge-wall/index.js 的表里)。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('p3Badges', {
  zh: { medal: '勋章', badge: '徽章', achievement: '成就徽章', cityMedal: '城市纪念章', cityMedalDesc: '城市节点点亮奖励', unlit: '未点亮', notLitYet: '还没点亮', lit: '已点亮' },
  en: {
    isEn: true,
    medal: 'Badge', badge: 'Badge', achievement: 'Achievement badge', cityMedal: 'City medal', cityMedalDesc: 'Reward for lighting up a city stop', unlit: 'Locked', notLitYet: 'Not unlocked yet', lit: 'Unlocked',
    sec_lit: 'Unlocked', sec_locked: 'Locked', tier_EXPLORE: 'Explore', tier_CREATE: 'Create', tier_ORGANIZE: 'Organize', tier_CONNECT: 'Connect', 'tier_CO-CREATE': 'Co-create',
    ofTotal: 'of', notYetLit: 'Not unlocked yet', loading: 'Loading badges', empty: 'No badges unlocked yet', explore: 'Explore', loginToView: 'Log in to see your badges',
    loadFail: 'Badge data didn\'t arrive', partialFail: 'Some badge data didn\'t arrive — this list is incomplete', login: 'Log in', retry: 'Retry', closeDetail: 'Close badge details',
    spinView: 'Spin to view ', obtainedAt: 'Unlocked on', howToUnlock: 'How to unlock', condition: 'Unlock condition', view3d: 'View 3D badge', turnView: 'Turn to view ',
    back: 'Back', staticPreview: 'Static preview', reducedMotion: 'Reduced motion on', preparingGlow: 'Preparing glowing badge…', preparing3d: 'Preparing 3D badge…', pinHint: 'Tap to spin, drag left or right',
    xrLabel: '3D badge — drag to rotate', pinLabel: 'Badge — tap or drag to rotate'
  }
});
