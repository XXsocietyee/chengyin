/* subpackageRoam 字典(ns: roamTeams):my-teams 页(含 team-recovery-panel)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamTeams', {
  zh: {
    stOk: '已通过', stWait: '审核中', stLead: '带队', stBad: '未通过', formed: '已组 {j}/{m}', formedN: '已组 {count} 人', opFailed: '操作没有完成，请刷新后重试',
    starts: ' 开始', youLead: '你是队长', inTeam: '已在队伍里', leader: '队长', enter: '进入队伍', leaderPrefix: '队长 ', player: '玩家', withdraw: '撤回申请', cantReapply: '不能再申请这支队伍', seeNearby: '看附近队伍', myLed: '我带的队',
    applications: '{count} 条入队申请', nearbyErr: '附近的队伍获取失败', needTicket: '需购票', canApply: '可申请', needLocation: '需要定位才能看附近的队伍', loadFailed: '加载失败', joined: '已加入', applyJoin: '申请加入', badTeamId: '队伍标识无效，请刷新',
    applyTitle: '申请加入这支队伍？', applyContent: '队长同意后会通知你。', apply: '申请', cancel: '取消', withdrawTitle: '撤回申请？', withdrawContent: '撤回后可以重新申请。', withdrawOk: '撤回', withdrawNo: '不撤回'
  },
  en: Object.assign({
    isEn: true,
    stOk: 'Approved', stWait: 'Pending', stLead: 'Leading', stBad: 'Declined', formed: '{j}/{m} joined', 'formedN.one': '{count} member', 'formedN.other': '{count} members', opFailed: 'Didn\'t go through — refresh and retry',
    starts: ' start', youLead: 'You\'re the leader', inTeam: 'You\'re in this team', leader: 'Leader', enter: 'Open team', leaderPrefix: 'Leader: ', player: 'Player', withdraw: 'Withdraw', cantReapply: 'Can\'t apply to this team again', seeNearby: 'Nearby teams', myLed: 'Teams I lead',
    'applications.one': '1 join request', 'applications.other': '{count} join requests', nearbyErr: 'Couldn\'t load nearby teams', needTicket: 'Ticket needed', canApply: 'Open', needLocation: 'Location needed to see nearby teams', loadFailed: 'Couldn\'t load', joined: 'Joined', applyJoin: 'Apply', badTeamId: 'Invalid team — please refresh',
    applyTitle: 'Apply to join this team?', applyContent: 'We\'ll let you know when the leader approves.', apply: 'Apply', cancel: 'Cancel', withdrawTitle: 'Withdraw application?', withdrawContent: 'You can apply again later.', withdrawOk: 'Withdraw', withdrawNo: 'Keep',
    joinCodeLabel: 'Enter join code', joinCode: 'Join code', mapLabel: 'Find teams on the map', map: 'Map', title: 'My teams', mine: 'Mine', lobbyTab: 'This session', nearbyTab: 'Nearby',
    loginView: 'Log in to view', login: 'Log in', mineErrLabel: 'Couldn\'t load teams, tap to retry', mineErr: 'Couldn\'t load teams · tap to retry', pendingErr: 'Request count unavailable', noTeam: 'No teams yet', findOnMap: 'Find teams on the map',
    loading: 'Loading…', loadErrLabel: 'Couldn\'t load, tap to retry', loadErr: 'Couldn\'t load · tap to retry', lobbyEmpty: 'No teams recruiting in this session', findingNearby: 'Finding nearby teams…', tapRetryLabel: ', tap to retry', tapRetry: 'tap to retry', viewOnMap: 'View on map', nearbyEmpty: 'No teams recruiting nearby right now'
  }, require('./roamTeamPanel').en)
});
