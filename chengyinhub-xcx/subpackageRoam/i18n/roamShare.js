/* subpackageRoam 字典(ns: roamShare):share-card 通用分享层。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamShare', {
  zh: {
    k_activity: '活动', k_theme: '主题', k_medal: '勋章', k_shop: '店铺', k_invite: '邀请',
    ch_moments: '朋友圈', ch_xhs: '小红书', ch_save: '保存图片', ch_copy: '复制文案', ch_more: '更多', ch_gift: '送礼',
    seatsLeft: ' · 还有 {count} 个席位', invitesYou: '{who} 邀请你', inviteEyebrow: '邀请 · 和我一起走这条路', inviteFriends: '邀请好友', shareKind: '分享{kind}',
    searchHint: '\n微信搜索「城瘾」小程序', copied: '文案已复制', savedXhs: '图片已保存、文案已复制，去小红书发布', savedMoments: '图片已保存、文案已复制，去朋友圈发布', imgFail: '卡片图没生成，请重试',
    saved: '已保存到相册', albumTitle: '需要相册权限', albumContent: '在设置里允许保存到相册后重试。', goSettings: '去设置', cancel: '取消', saveFail: '保存失败', brand: '城瘾'
  },
  en: {
    isEn: true,
    k_activity: 'Event', k_theme: 'Topic', k_medal: 'Badge', k_shop: 'Shop', k_invite: 'Invite',
    ch_moments: 'Moments', ch_xhs: 'RedNote', ch_save: 'Save image', ch_copy: 'Copy text', ch_more: 'More', ch_gift: 'Gift',
    'seatsLeft.one': ' · 1 seat left', 'seatsLeft.other': ' · {count} seats left', invitesYou: '{who} invited you', inviteEyebrow: 'Invite · walk this route with me', inviteFriends: 'Invite friends', shareKind: 'Share {kind}',
    searchHint: '\nSearch for the Chein mini program in WeChat', copied: 'Text copied', savedXhs: 'Image saved and text copied — post it on RedNote', savedMoments: 'Image saved and text copied — post it on Moments', imgFail: 'Card image wasn\'t made — please retry',
    saved: 'Saved to album', albumTitle: 'Album access needed', albumContent: 'Allow saving to album in Settings, then retry.', goSettings: 'Settings', cancel: 'Cancel', saveFail: 'Couldn\'t save', brand: 'Chein',
    close: 'Close sharing', sendFriend: 'Send to WeChat friend', preparing: 'Preparing next seat'
  }
});
