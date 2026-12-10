/* subpackageRoam 字典(ns: roamTeamCmd):队伍命令恢复(shared/utils/team-event-command + utils/roam-team-recovery)。JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamTeamCmd', {
  zh: {
    approve: '同意入队申请', reject: '拒绝入队申请', unavailable: '当前账号或队伍信息不可用，请重新进入后重试', scanFail: '未能读取待确认的队伍操作，请重试；暂不提交新操作',
    aAttCfg: '保存联络与签到配置', aAttVerify: '核验到场', aAttClaim: '领取签到码', aAttRotate: '更换签到码', aJoin: '接受邀请入队', aApply: '申请入队', aSignup: '报名活动', aQuit: '退出队伍', aKick: '移出队员', aDisband: '解散队伍', aJoinMode: '修改招募方式', aWithdraw: '撤回申请', aHandle: '处理入队申请', aSchedule: '发布活动', aPause: '暂停活动', aResume: '恢复活动', aOrig: '原操作', saving: '正在保存原请求',
    pendingMsg: '原请求结果待确认；输入已保留，请查询或按原请求重试', eOtherPage: '原请求已在其他页面更新，请重新进入后读取', eUnreadable: '原请求记录不可读，请重新进入后查询', eUnsafe: '原请求记录不可读，不能安全提交新操作', eResultSave: '结果保存失败，原请求仍保留；请重进后查询', eSave: '无法保存原请求，尚未发送操作', eArchive: '结果未能归档，请稍后重试'
  },
  en: {
    isEn: true,
    approve: 'Approve join request', reject: 'Decline join request', unavailable: 'Account or team info unavailable — reopen and retry', scanFail: 'Couldn\'t read pending team actions — please retry; no new actions for now',
    aAttCfg: 'Save contact & check-in settings', aAttVerify: 'Verify attendance', aAttClaim: 'Get check-in code', aAttRotate: 'Change check-in code', aJoin: 'Accept team invite', aApply: 'Apply to join', aSignup: 'Sign up for event', aQuit: 'Leave team', aKick: 'Remove member', aDisband: 'Disband team', aJoinMode: 'Change how people join', aWithdraw: 'Withdraw application', aHandle: 'Handle join request', aSchedule: 'Publish event', aPause: 'Pause event', aResume: 'Resume event', aOrig: 'Original action', saving: 'Saving original request',
    pendingMsg: 'Result pending — your input is kept. Check the result or retry the original request', eOtherPage: 'Updated on another page — reopen to load it', eUnreadable: 'Can\'t read the original request — reopen to check', eUnsafe: 'Can\'t read the original request — new actions aren\'t safe yet', eResultSave: 'Couldn\'t save the result; the original request is kept — reopen to check', eSave: 'Couldn\'t save the request — nothing was sent', eArchive: 'Couldn\'t archive the result — please try later'
  }
});
