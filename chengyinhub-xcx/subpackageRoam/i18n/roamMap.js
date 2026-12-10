/* subpackageRoam 字典(ns: roamMap):地图纯函数 utils/map-team、map-layers、map-pins 的文案。JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamMap', {
  zh: {
    leaderTeam: '{name}的队伍', defaultTeam: '一起出发的玩家队伍', inTeam: '✓ 你已在这支队伍里', enter: '进入队伍', pending: '◷ 已申请 · 等队长同意', withdraw: '撤回申请', expiresIn: '{left}后自动失效', expiresBefore: '开场前未处理会自动失效',
    cantReapply: '不能再申请这支队伍', hasTicket: '✓ 你已持有这一场的票', applyJoin: '申请加入', needTicket: '加入队伍需要先持有这一场的票', buyTicket: '去买这场的票',
    meetAt: '{name}集合', near: '{name}附近', free: '自由探索', orient: '城市定向', away: '距你 {d}', leaderPrefix: '队长 ', player: '玩家', joinedN: '已组 {count} 人', leftN: '还差 {count} 人满员', full: '已满员', rangePrefix: '范围 ',
    eGone: '这支队伍现在申请不了', eGoneWhy: '队伍已满、活动已开始或正在审核，地图上已经刷新', eTicket: '要先买这一场的票', eBuy: '去买票', eNotNow: '先不买', eApplied: '你已经申请过了', eJoined: '你已在这支队伍里', eInviteOnly: '这支队伍只接受邀请', eInviteOnlyWhy: '队长已把它改成邀请制，地图上已经刷新', eBlocked: '暂时不能申请这支队伍',
    eHandled: '这条申请已经处理或失效', eRefunded: '对方已经退票', eFull: '队伍已经满员', eCantApprove: '不能同意这条申请',
    fApply: '申请没发出去', fWithdraw: '撤回没成功', fHandle: '处理没成功', fMy: '我的队伍没读到', fApplications: '申请列表没读到', fOp: '操作没成功', tryLater: '请稍后再试',
    ratio: '{j}/{m} 人', joined: '已加入', expires: '{left}后失效', applying: '申请中', notApproved: '队长未同意', seeNearby: '看附近队伍',
    shop: '商家', unnamed: '未命名地点', place: '地点', pinFree: '自由探索', pinOrient: '城市定向', pinTeam: '组队'
  },
  en: {
    isEn: true,
    leaderTeam: '{name}\'s team', defaultTeam: 'Players heading out together', inTeam: '✓ You\'re in this team', enter: 'Open team', pending: '◷ Applied · waiting for the leader', withdraw: 'Withdraw', expiresIn: 'Expires in {left}', expiresBefore: 'Expires if not handled before it starts',
    cantReapply: 'Can\'t apply to this team again', hasTicket: '✓ You have a ticket for this session', applyJoin: 'Apply to join', needTicket: 'You need a ticket for this session to join', buyTicket: 'Get a ticket',
    meetAt: 'Meet at {name}', near: 'Near {name}', free: 'Free exploration', orient: 'City orienteering', away: '{d} away', leaderPrefix: 'Leader: ', player: 'Player',
    'joinedN.one': '{count} joined', 'joinedN.other': '{count} joined', 'leftN.one': '1 spot left', 'leftN.other': '{count} spots left', full: 'Full', rangePrefix: 'Range ',
    eGone: 'Can\'t apply to this team now', eGoneWhy: 'The team is full, the event started, or it\'s under review — the map has been refreshed', eTicket: 'Get a ticket for this session first', eBuy: 'Get ticket', eNotNow: 'Not now', eApplied: 'You already applied', eJoined: 'You\'re already in this team', eInviteOnly: 'This team is invite-only', eInviteOnlyWhy: 'The leader made it invite-only — the map has been refreshed', eBlocked: 'Can\'t apply to this team right now',
    eHandled: 'This request was already handled or expired', eRefunded: 'They refunded their ticket', eFull: 'The team is full', eCantApprove: 'Can\'t approve this request',
    fApply: 'Application didn\'t go through', fWithdraw: 'Couldn\'t withdraw', fHandle: 'Couldn\'t handle it', fMy: 'Couldn\'t load your teams', fApplications: 'Couldn\'t load requests', fOp: 'That didn\'t work', tryLater: 'Please try again later',
    ratio: '{j}/{m}', joined: 'Joined', expires: 'expires in {left}', applying: 'Applied', notApproved: 'Not approved', seeNearby: 'Nearby teams',
    shop: 'Shop', unnamed: 'Unnamed place', place: 'Place', pinFree: 'Explore', pinOrient: 'Orient', pinTeam: 'Team'
  }
});
