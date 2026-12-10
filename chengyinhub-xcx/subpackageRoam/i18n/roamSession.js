/* subpackageRoam 字典(ns: roamSession):session 页 + scene-roam-session。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamSession', {
  zh: {
    defaultName: '城市漫游足迹', completeFact: '已完成本次漫游', nameMany: '{first}等{n}处足迹回看', nameOne: '{first}周边足迹回看', nameDate: '{month}月{day}日城市漫游足迹',
    cannotCard: '这次漫游记录无法生成足迹卡', loadingCard: '生成足迹卡', mapFail: '地图未生成，请重试', cardFail: '足迹卡生成失败，请重试', cardNotReady: '足迹卡还没生成，请重试',
    saving: '保存中', saveFail: '保存失败，请重试', saved: '已保存到相册', albumDenied: '没有相册权限，允许后再重试保存', albumTitle: '需要相册权限', albumContent: '在设置里允许保存到相册，返回后点“重试保存”。', goSettings: '去设置', back: '返回',
    noTrack: '这次没有记录到轨迹', explore: '探索度', reached: '处到达', brand: '城瘾 · CityFog'
  },
  en: {
    isEn: true,
    defaultName: 'City Roam footprints', completeFact: 'Roam completed', nameMany: '{first} + {more} more places', nameOne: 'Around {first}', nameDate: 'City Roam · {mon} {day}',
    cannotCard: 'This Roam can\'t make a footprint card', loadingCard: 'Making card', mapFail: 'Map not ready — please retry', cardFail: 'Couldn\'t make the card — please retry', cardNotReady: 'Card isn\'t ready yet — please retry',
    saving: 'Saving', saveFail: 'Couldn\'t save — please retry', saved: 'Saved to album', albumDenied: 'No album access — allow it, then retry', albumTitle: 'Album access needed', albumContent: 'Allow saving to album in Settings, then come back and tap "Retry save".', goSettings: 'Settings', back: 'Back',
    noTrack: 'No track recorded this time', explore: 'Explored', reached: 'reached', brand: 'Chein · CityFog',
    ssTitle: 'This Roam', sharedOpening: 'Opening your friend\'s footprints…', sharedErr: 'Couldn\'t open these footprints', retry: 'Retry', sharedGone: 'These footprints are no longer public', goRoam: 'Go Roam',
    shareCard: 'Share footprint card', generating: 'Making your footprint card…', cardAria: 'Footprint card for this Roam', retrySave: 'Retry save',
    linkPrivate: 'Visible to you only — friends will see the Roam home', linkFail: 'No footprint link — friends will see the Roam home', relink: 'Create footprint link again',
    saveAlbum: 'Save to album', wxShare: 'Share on WeChat', regenerate: 'Make again', backToRoam: 'Back to this Roam',
    rsLoading: 'Loading this Roam…', rsErr: 'Couldn\'t open this Roam', rsMissing: 'Can\'t find this Roam', rsBackHistory: 'Back to Roam history', rsRoute: 'This route',
    rsReplayAgainLabel: 'Replay this route again', rsReplayLabel: 'Replay this route', rsReplayAgain: 'Replay', rsReplay: 'Replay route', rsSkipLabel: 'Skip route replay', rsSkip: 'Skip',
    rsNoLocal: 'This route isn\'t on this device — showing recorded stats only', rsNoTrack: 'No continuous track this time', rsPlaying: 'Following your footprints', rsDone: 'Replay finished',
    rsDistance: 'Distance', rsDuration: 'Duration', rsShops: 'Shops', rsReached: 'Reached', rsRewards: 'Rewards unlocked', rsAchievement: 'Achievement', rsNoReward: 'No new rewards this time',
    rsLitPlaces: 'Places lit up', rsLit: 'Lit up', rsNoLit: 'No new places lit up this time'
  }
});
