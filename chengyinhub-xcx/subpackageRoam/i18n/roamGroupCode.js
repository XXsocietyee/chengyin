/* subpackageRoam 字典(ns: roamGroupCode):scene-qr-group-code。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamGroupCode', {
  zh: { thisGroup: '本团', missingGroup: '链接缺少团信息', loginExpired: '登录已过期，请重新进入', netErr: '网络异常，请稍后重试', sessionLoadErr: '场次加载失败，请重试', sessionIncomplete: '场次信息不完整，请稍后重试', pickSession: '选择场次', pickOne: '请选择具体场次', issueErr: '团码暂时没能生成，请稍后重试', ttlUnknown: '团码有效期未确认，请重新生成', qrMissing: '团码二维码没能生成，请重试' },
  en: {
    isEn: true, thisGroup: 'This group', missingGroup: 'Link is missing group info', loginExpired: 'Login expired — please reopen', netErr: 'Network error — please try later', sessionLoadErr: 'Couldn\'t load sessions — please retry', sessionIncomplete: 'Session info incomplete — please try later', pickSession: 'Choose a session', pickOne: 'Please choose a session', issueErr: 'Couldn\'t make the group code — please try later', ttlUnknown: 'Code expiry unconfirmed — please generate again', qrMissing: 'QR code wasn\'t generated — please retry',
    thisOnly: 'This session only', choose: 'Choose ', noSession: 'No sessions you can lead', back: 'Back', cannotOpen: 'Can\'t open the group code', retry: 'Retry', groupCode: 'Group code', desc: 'Partner merchant scans to check in', refreshIn: 's until refresh'
  }
});
