/* subpackageMember 组件字典(ns: memberCmpChat)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberCmpChat', {
  zh: {
    pendingClear: '上次清除还没确认完成，再点一次「清除」即可', shopNoChat: '这家店暂时不能对话。', roamFirst: '先走几步开始这段漫游，再来问我吧。', exportFail: '对话记录没导出来，请重试', exportNet: '网络没连上，对话记录没导出来，请重试',
    copied: '已复制全部对话文本，可以粘贴到备忘录或发给自己', copyFail: '复制没有成功，可以再试一次', cleared: '已清除 {count} 条对话', noneToClear: '没有需要清除的对话', clearFail: '没清除成功，请重试',
    noAnswer: '这次没有收到有效回答，请稍后再试。', cantAnswer: '这次暂时无法回答，请稍后再试。', notDelivered: '上一条问题没有送达，可以再发一次。', unconfirmed: '上一条问题的结果还没确认，稍后再查看。', cantCheck: '暂时查不到上一条问题的结果，稍后再查看。', netNotSent: '网络异常，这条问题还没有送达，可以再试一次。',
    noTime: '时间未记录', me: '我：', ai: 'AI：', noContent: '（无内容）', noReply: '（没有回复）', exportHead: '城瘾 · 我的 AI 对话记录', exportTotal: '共 {n} 条', retention: '保留说明：',
    itemExport: '导出对话记录', itemClear: '清除对话记录', noRecords: '还没有对话记录', copyFailRetry: '复制没有成功，请重试', netRetry: '网络没连上，请重试'
  },
  en: {
    isEn: true,
    pendingClear: 'Your last clear isn\'t confirmed yet — tap "Clear" again', shopNoChat: 'This shop can\'t chat right now.', roamFirst: 'Take a few steps to start this Roam, then ask me.', exportFail: 'Couldn\'t export your chats — please retry', exportNet: 'No connection — couldn\'t export your chats, please retry',
    copied: 'Copied all chat text — paste it into notes or send it to yourself', copyFail: 'Couldn\'t copy — please try again', 'cleared.one': 'Cleared 1 conversation', 'cleared.other': 'Cleared {count} conversations', cleared: 'Cleared {count} conversations', noneToClear: 'Nothing to clear', clearFail: 'Couldn\'t clear — please retry',
    noAnswer: 'No valid answer this time — please try again later.', cantAnswer: 'Can\'t answer right now — please try again later.', notDelivered: 'Your last question wasn\'t delivered — you can send it again.', unconfirmed: 'Your last question isn\'t confirmed yet — check back later.', cantCheck: 'Can\'t find the result of your last question — check back later.', netNotSent: 'Network error — this question wasn\'t delivered. You can try again.',
    noTime: 'Time not recorded', me: 'Me: ', ai: 'AI: ', noContent: '(empty)', noReply: '(no reply)', exportHead: 'Chein · My AI chats', exportTotal: '{n} total', retention: 'Retention: ',
    itemExport: 'Export chats', itemClear: 'Clear chats', noRecords: 'No chats yet', copyFailRetry: 'Couldn\'t copy — please retry', netRetry: 'No connection — please retry',
    shopFigure: 'Shop character', roamGuide: 'Roam AI guide', aigc: 'AI-generated content, for reference only', aiVoice: 'AI-synthesised voice', exportMine: 'Export my chats', clearMine: 'Clear my chats', myChats: 'My chats', backToChat: 'Back to chat',
    reading: 'Loading all AI chats on your account…', exportNotDone: 'Export not finished', retry: 'Retry', emptyChats: 'No AI chats on your account yet. ', scope: ' total, covering all AI chats on your account (Roam guide and shop characters). ',
    copyAllLabel: 'Copy all chat text', copyAll: 'Copy all text', previewFirst: 'Previewing the first ', previewMid: ' — the copy includes all ', previewEnd: '.',
    shopEmpty: 'Hungry? Ask me.', roamEmpty: 'Wondering where to go next? Ask me.', retryMsg: 'Retry this message', checkResult: 'Check result', shopPh: 'Ask this shop, e.g. "What do you recommend?"', roamPh: 'Ask about this Roam…', sendLabel: 'Send message', send: 'Send', aiRecords: 'AI chat history'
  }
});
