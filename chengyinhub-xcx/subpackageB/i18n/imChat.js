/* subpackageB 字典(ns: imChat)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写(审核状态/动作的中文在 audit-detail.js 表里)。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('imChat', {
  zh: {
    reportMsg: '举报这条消息', reportPeer: '举报对方', hideChat: '隐藏会话', block: '拉黑', unblock: '解除拉黑',
    blockLoading: '消息加载中…', blockClosed: '组局已结束，不能继续聊天', blockError: '消息加载失败，点上方「重试」再试', blockDenied: '不能在这个会话发消息',
    noReply: '城瘾小助手不接收回复', assistant: '城瘾小助手', official: '官方消息', chat: '对话', youBlocked: '你已拉黑对方，无法发送消息', peerUnavailable: '对方暂不可联系，无法发送消息',
    closedChat: '该组局已结束，聊天已关闭', loadFail: '消息加载失败，请重试', olderFail: '更早消息加载失败，请重试', eventNotice: '活动通知', notice: '通知', viewDetails: '查看详情',
    sendSaveFail: '原消息请求未能保存，请稍后重试', sendUnknown: '发送状态暂时无法确认，请稍后重试', routeFail: '路线加载失败，请重试',
    cantHide: '无法隐藏该会话', nothingToReport: '暂无可举报的消息', reported: '举报已提交', submitFail: '提交失败，请重试', cantBlock: '无法拉黑该会话，请重试', peerReadFail: '会话对象读取失败，请重试',
    peerNoMsg: '对方还没发过消息，暂不能举报', confirmFail: '无法打开确认，请重试', unblockFail: '解除拉黑失败，请重试', hideFail: '隐藏失败', hideFailRetry: '隐藏失败，请重试', blockFail: '拉黑失败，请重试',
    routeUnavailable: '该路线暂不可用', originalFail: '原单暂时无法打开', auditMismatch: '审核记录与当前通知不一致', auditFail: '审核记录暂时无法读取', auditNetFail: '网络异常，审核记录没有加载',
    yesterdayAt: '昨天 {hm}', dateAt: '{m}月{d}日 {hm}', months: ''
  },
  en: {
    isEn: true,
    reportMsg: 'Report this message', reportPeer: 'Report this person', hideChat: 'Hide chat', block: 'Block', unblock: 'Unblock',
    blockLoading: 'Loading messages…', blockClosed: 'This meetup has ended — chat is closed', blockError: 'Couldn\'t load messages — tap Retry above', blockDenied: 'You can\'t send messages in this chat',
    noReply: 'Chein Assistant doesn\'t take replies', assistant: 'Chein Assistant', official: 'Official messages', chat: 'Chat', youBlocked: 'You blocked this person — messages can\'t be sent', peerUnavailable: 'This person can\'t be reached right now',
    closedChat: 'This meetup has ended — chat is closed', loadFail: 'Couldn\'t load messages — please retry', olderFail: 'Couldn\'t load earlier messages — please retry', eventNotice: 'Event notice', notice: 'Notice', viewDetails: 'View details',
    sendSaveFail: 'Couldn\'t save the message request — please try again later', sendUnknown: 'Can\'t confirm whether it sent — please try again later', routeFail: 'Couldn\'t load routes — please retry',
    cantHide: 'Can\'t hide this chat', nothingToReport: 'No messages to report', reported: 'Report sent', submitFail: 'Couldn\'t send — please retry', cantBlock: 'Can\'t block this chat — please retry', peerReadFail: 'Couldn\'t load the other person — please retry',
    peerNoMsg: 'They haven\'t sent a message yet, so you can\'t report them', confirmFail: 'Couldn\'t open the confirmation — please retry', unblockFail: 'Couldn\'t unblock — please retry', hideFail: 'Couldn\'t hide', hideFailRetry: 'Couldn\'t hide — please retry', blockFail: 'Couldn\'t block — please retry',
    routeUnavailable: 'This route isn\'t available', originalFail: 'Can\'t open the original right now', auditMismatch: 'The review record doesn\'t match this notice', auditFail: 'Can\'t load the review record right now', auditNetFail: 'Network error — review record not loaded',
    yesterdayAt: 'Yesterday {hm}', dateAt: '{mon} {d} {hm}', months: 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec',
    auditS0: 'Pending review', auditS1: 'Approved', auditS2: 'Not approved', auditS3: 'Escalated for re-review', auditS4: 'Withdrawn',
    auditSUBMIT: 'Submitted for review', auditAPPROVE: 'Approved', auditREJECT: 'Not approved', auditREVERT: 'Decision reversed',
    more: 'More', myReports: 'My reports', olderNotLoaded: 'Earlier messages didn\'t load', retry: 'Retry', loadingOlder: 'Loading earlier messages', loadOlder: 'Load earlier messages',
    back: 'Back', closedTitle: 'This meetup has ended', backToList: 'Back to messages', cantOpen: 'This chat can\'t be opened', loadFailTitle: 'Couldn\'t load messages', noMessages: 'No messages yet',
    navTo: 'Navigate to ', sharedLoc: 'shared location', navigate: 'Navigate', routeCardLabel: 'View route or sign-up details', signedUp: 'Signed up', noCover: 'No cover for this topic', stops: 'stops',
    ticketSaved: 'Ticket saved to your wallet — tap to view', cardDetails: 'View card details', viewRecord: 'View original record', viewOriginal: 'View current original',
    sendFailRetry: 'Failed to send — tap to retry', cardSendFailRetry: 'Card failed to send — tap to retry', plusLabel: 'Add a photo, location or route',
    noReplyPh: 'Replies off', messagePh: 'Message…', unavailablePh: 'Chat unavailable', send: 'Send', recordTitle: 'Original record', reason: 'Reason: ', currentAudit: 'Current review record',
    auditLoading: 'Loading the current review record…', auditNotLoaded: 'Review record didn\'t load', auditStatus: 'Current review status: ',
    pickRoute: 'Choose a route', searchRoutes: 'Search routes', routesNotLoaded: 'Routes didn\'t load', noRoutes: 'No routes found', tryOther: 'Try another keyword', pickRouteLabel: 'Choose route '
  }
});
