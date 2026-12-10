/* subpackageMember 组件字典(ns: memberCmpReport)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberCmpReport', {
  zh: {
    rNet: '网络异常，暂时不知道举报是否已提交。再试一次不会重复提交。', rBadTarget: '举报对象信息不完整，暂时无法举报', rTaxFail: '举报原因没有读取成功，请稍后再试', rTaxNet: '网络异常，举报原因没有读取成功', rSubmitFail: '举报没有提交成功，请稍后再试',
    min: '{n} 分钟', hr: '{n} 小时', hrMin: '{h} 小时 {m} 分钟', respUrgent: '此类举报会优先处理，平台目标在约 {span}内首次响应。', resp: '平台目标在约 {span}内首次响应。', descEmpty: '请写一下具体发生了什么', descMax: '说明最多 {n} 字',
    trReason0: '广告或营销骚扰', trReason1: '色情低俗或违法内容', trReason2: '诈骗或虚假信息', trReason3: '辱骂或人身攻击', trReason4: '其他问题', trNoTeam: '队伍信息缺失，请返回后重新打开', trNet: '网络异常，举报没有提交成功，可以再试一次',
    cNet: '网络异常，暂时不知道纠错是否已提交。再试一次不会重复提交。', cBadMerchant: '商家信息不完整，暂时无法纠错', cTaxFail: '纠错类型没有读取成功，请稍后再试', cTaxNet: '网络异常，纠错类型没有读取成功', cLogin: '登录后才能提交纠错', cSubmitFail: '纠错没有提交成功，请稍后再试', cReceipt: '受理编号 {id}', cStatus: '当前状态：{s}', cJoin: '，', cEnd: '。',
    issueCLOSED: '已停业或关门', issueADDRESS: '地址不对', issueBUSINESS_TIME: '营业时间不对', issueCONTENT: '介绍内容有误', issueOTHER: '其他问题',
    revPENDING: '待审核', revAPPROVED: '已通过', revREJECTED: '未通过', revNEEDS_EVIDENCE: '需补充说明', revMERGED: '已更新', cDescEmpty: '请写一下哪里不对、正确的信息是什么', cSaveFail: '纠错没能存到本机，请再试一次'
  },
  en: {
    isEn: true,
    rNet: 'Network error — we can\'t tell if your report went through. Retrying won\'t submit it twice.', rBadTarget: 'Report target is incomplete — can\'t report right now', rTaxFail: 'Couldn\'t load report reasons — please try again later', rTaxNet: 'Network error — couldn\'t load report reasons', rSubmitFail: 'Report not submitted — please try again later',
    min: '{n} min', hr: '{n} hr', hrMin: '{h} hr {m} min', respUrgent: 'Reports like this are prioritised — we aim to respond within about {span}.', resp: 'We aim to respond within about {span}.', descEmpty: 'Please describe what happened', descMax: 'Up to {n} characters',
    trReason0: 'Ads or spam', trReason1: 'Sexual, vulgar or illegal content', trReason2: 'Scam or false info', trReason3: 'Abuse or personal attacks', trReason4: 'Other', trNoTeam: 'Team info missing — go back and reopen', trNet: 'Network error — report not submitted. You can try again',
    cNet: 'Network error — we can\'t tell if your correction went through. Retrying won\'t submit it twice.', cBadMerchant: 'Merchant info incomplete — can\'t submit a correction right now', cTaxFail: 'Couldn\'t load correction types — please try again later', cTaxNet: 'Network error — couldn\'t load correction types', cLogin: 'Log in to submit a correction', cSubmitFail: 'Correction not submitted — please try again later', cReceipt: 'Reference {id}', cStatus: 'Status: {s}', cJoin: ', ', cEnd: '. ',
    issueCLOSED: 'Closed or shut down', issueADDRESS: 'Wrong address', issueBUSINESS_TIME: 'Wrong opening hours', issueCONTENT: 'Description is wrong', issueOTHER: 'Other',
    revPENDING: 'Pending review', revAPPROVED: 'Approved', revREJECTED: 'Not approved', revNEEDS_EVIDENCE: 'More details needed', revMERGED: 'Updated', cDescEmpty: 'Tell us what\'s wrong and what the correct info is', cSaveFail: 'Couldn\'t save the correction on this phone — please try again',
    loadingReasons: 'Loading report reasons', cantReport: 'Can\'t report right now', retry: 'Retry', cancel: 'Cancel', next: 'Next', reasonPrefix: 'Reason: ', detail: 'Details', reportPh: 'Describe what happened so we can verify it',
    anon: 'The reported party won\'t see who you are.', changeReason: 'Change reason', submitReport: 'Submit report', submitting: 'Submitting report', submitted: 'Report submitted', receiptPrefix: 'Reference ',
    progressNote: 'We\'ll update you through system messages.', gotIt: 'Got it', notSubmitted: 'Report not submitted', backToEdit: 'Back to edit', unknownTitle: 'Result unknown', tryAgain: 'Try again', later: 'Later',
    reportTeam: 'Report this team', teamHidden: 'While we review it, this team won\'t appear on the map.',
    cLoading: 'Loading correction types', cCant: 'Can\'t submit a correction right now', cWhat: 'What\'s wrong', cTitle: 'Correct info', cIssue: 'Issue: ', cPh: 'What\'s wrong, and what\'s the correct info?', cChange: 'Change type', cSubmit: 'Submit correction', cSubmitting: 'Submitting correction', cDone: 'Correction submitted', cAfter: 'Merchant info is updated only after review.', cFail: 'Correction not submitted'
  }
});
