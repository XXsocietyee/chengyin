const themeCommand = require('./theme-command.js');
const gameplay = require('./theme-gameplay.js');
const { clickMixin } = require('./play-lazy.js');
const definitions = [
  { action: 'ARRIVAL_ISSUE', title: '到场核验', icon: 'pin', summary: '领取到场凭证，交给本站工作人员核验' },
  { action: 'MANUAL_SIGN', title: '签署现场记录', icon: 'edit', summary: '确认实际发生的操作，等待工作人员逐条核验' },
  { action: 'TEAM_EXIT', title: '本队退出本局', icon: 'logout', summary: '退出不可撤销，已持有物品保留' },
];
const actionNames = { QUEST_START: '开始任务', QUEST_RESOLVE: '结算任务', QUEST_CANCEL: '取消任务', OPERATION_START: '开始操作任务', OPERATION_CANCEL: '取消操作任务', RECOVER: '使用恢复方式', VOTE_CAST: '签署首选票', ACCEPT_SET: '签署接受清单', CONSENSUS_CAST: '签署共识票' };
function rows(view) { return view.scope === 'TEAM' ? definitions.filter(row => (view.availableActions || []).includes(row.action)) : []; }
function exitText(view) { return view.run && view.run.exitedTeams && Object.prototype.hasOwnProperty.call(view.run.exitedTeams, String(view.teamId)) ? '本队已退出本局' : ''; }
// 主持人运营状态：只说明服务端实际执行的后果（暂停期间只读；中断/取消后只读、进行中的任务结束），不承诺冻结、顺延或费用处理。
function runText(view) {
  const run = view.scope === 'TEAM' && view.run || {};
  if (run.operationStatus === 'PAUSED' && run.authorityMode === 'ONLINE') return '主持人已暂停本局：暂停期间只能查看，不能提交操作';
  if (run.operationStatus === 'INTERRUPTED') return '主持人已中断本局：只能查看，进行中的任务已结束';
  if (run.operationStatus === 'CANCELLED') return '主持人已取消本局：只能查看，进行中的任务已结束';
  return '';
}
function manualRows(manual) { return (manual && manual.signatures || []).map(row => ({ ...row, title: actionNames[row.action] || '现场操作', statusText: { PENDING: '待核验', VERIFIED: '已核验', REJECTED: '未通过' }[row.status] || '状态尚未更新' })); }
function arrivalTargets(view, nodes) {
  const label = id => ((nodes || []).find(row => String(row.nodeId) === String(id)) || {}).name || '节点资料尚未加载';
  const targets = (view.quests || []).map(row => ({ label: label(row.nodeId), payload: { questKey: row.questKey }, nodeId: row.nodeId }));
  const operation = view.activeOperation;
  if (operation && operation.operationKind && operation.operationKey) targets.push({ label: label(operation.nodeId) + ' · 操作任务', payload: { operationKind: operation.operationKind, operationKey: operation.operationKey }, nodeId: operation.nodeId });
  return targets;
}
/** 点开以后的选目标、填时间、提交、退出、查回执：动作在 playkit 分包 */
const kit = req => ({ client: themeCommand.clientFor(req), definitions, rows, arrivalTargets, options: gameplay.options });   // L02-091:共用一份适配器,一个 methods() 只建一个客户端
const acts = clickMixin(() => require.async('../../playkit/utils/theme-player-ops-acts.js'), [
  'openPlayerOperations', 'closePlayerOperations', 'openPlayerOperation', 'closePlayerOperation', 'choosePlayerOperationTarget', 'inputPlayerOperationTime',
  'inputPlayerOperationReason', '_canPlayerOperation', 'submitPlayerOperation', 'cancelPlayerExit', 'confirmPlayerExit', '_sendPlayerOperation',
  'checkPlayerOperationReceipt', '_finishPlayerOperation', 'copyPlayerArrivalProof',
]);
const views = {
  _applyPlayerOpsView(view) {
    const ops = rows(view);
    const patch = { playerOperationRows: ops, playerManualRows: manualRows(view.run && view.run.manual), playerExitText: exitText(view), playerRunText: runText(view), playerOperationAvailable: !!this.data.playerOperationForm && ops.some(row => row.action === this.data.playerOperationForm.action) };
    const d = this.data;
    if (!d.dice?.on || d.carol || Object.keys(patch).some(k => Array.isArray(patch[k]) ? patch[k].length || d[k]?.length : d[k] !== patch[k])) this.setData(patch);
    if (this.data.playerArrivalProof && this.data.playerArrivalProof.sessionId !== view.sessionId) this.setData({ playerArrivalProof: null });
    if (this._playerOpsPending && this._playerOpsPendingSessionId !== view.sessionId) this.setData({ playerOperationForm: null, playerOperationUnknown: true, playerOperationError: '上一局操作尚未确认，请先确认原操作结果' });
  },
};
const methods = req => ({ ...views, ...acts.methods(kit(req)) });
module.exports = { rows, exitText, runText, manualRows, arrivalTargets, kit, methods,
  data: { playerOperationsOpen: false, playerOperationAvailable: false, playerOperationRows: [], playerManualRows: [], playerExitText: '', playerRunText: '', playerOperationForm: null, playerExitConfirm: false, playerOperationError: '', playerOperationUnknown: false, playerArrivalProof: null } };
