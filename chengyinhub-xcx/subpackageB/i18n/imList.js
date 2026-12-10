/* subpackageB 字典(ns: imList)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('imList', {
  zh: {
    assistant: '城瘾小助手', defaultName: '城瘾消息', loadFail: '消息加载失败，请重试', refreshFail: '没刷新成功，显示的是之前的消息', inviteFail: '邀请暂时没读到',
    inbox: '收件箱', outbox: '发件箱', previewImage: '[图片]', previewCard: '[系统卡片]',
    justNow: '刚刚', minAgo: '{n}分钟前', yesterday: '昨天', weekdays: '周日,周一,周二,周三,周四,周五,周六', months: '', monthDay: '{m}月{d}日',
    markReadFail: '标记已读失败', opFail: '操作失败', deleteFail: '删除失败', muteOn: '已开启免打扰', muteOff: '已关闭免打扰'
  },
  en: {
    isEn: true,
    assistant: 'Chein Assistant', defaultName: 'Chein message', loadFail: 'Couldn\'t load messages — please retry', refreshFail: 'Couldn\'t refresh — showing earlier messages', inviteFail: 'Couldn\'t load invites',
    inbox: 'Inbox', outbox: 'Sent', previewImage: '[Photo]', previewCard: '[System card]',
    justNow: 'Just now', minAgo: '{n} min ago', yesterday: 'Yesterday', weekdays: 'Sun,Mon,Tue,Wed,Thu,Fri,Sat', months: 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec', monthDay: '{mon} {d}',
    markReadFail: 'Couldn\'t mark as read', opFail: 'Something went wrong', deleteFail: 'Couldn\'t delete', muteOn: 'Muted', muteOff: 'Unmuted',
    navTitle: 'Messages', refreshing: 'Refreshing messages', retry: 'Retry', coopInvite: 'Collaboration invite: ', invitedYou: 'Invited you to collaborate', youInvited: 'Invite you sent',
    loginToView: 'Log in to see messages', login: 'Log in', loadFailed: 'Couldn\'t load', noMessages: 'No messages yet', noSentInvites: 'No invites sent yet', findPeople: 'Find people in Discover',
    markReadLabel: 'Mark chat as read', markRead: 'Read', unmuteLabel: 'Turn chat notifications back on', muteLabel: 'Mute this chat', unmute: 'Unmute', mute: 'Mute', deleteLabel: 'Delete chat', delete: 'Delete',
    official: 'Official', mutedLabel: 'Muted', openChat: 'Open chat with '
  }
});
