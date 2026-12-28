const themeCommand = require('./theme-command.js');
const trade = require('./theme-trade.js');
const gameplayReasons = require('./theme-gameplay.js');
const { clickMixin } = require('./play-lazy.js');

// L02-089:原因码文案用 theme-gameplay 那一张表;共同方案里措辞不同的几条在这里覆盖(显示与原来逐字一致)
const PLAN_WORDING = { NOT_CAPTAIN: '仅当前队长可操作', RULE_BLOCKED: '方案前置条件尚未满足', NOT_ARRIVED: '尚未到达操作节点', PROOF_PENDING: '操作任务尚未通过', WORLD_LOCKED: '当前票轮已锁定，请先改案', INSUFFICIENT_RESOURCES: '可用物资不足', LIMIT_REACHED: '该操作已完成', CHALLENGE_LIMIT: '挑战次数已达上限' };
const reasonText = reason => gameplayReasons.reasonText(reason, PLAN_WORDING, '信息尚未更新');
const phaseText = phase => ({ FUNDING: '讨论与投入', VOTING: '首选表决', ACCEPTANCE: '接受方案轮', SELECTED: '方案已选定', EXECUTED: '操作已执行', FALLBACK: '默认结局收尾', TIED: '等待重投', CONSENSUS: '共识表决' }[phase] || phase || '信息尚未更新');
const policyText = policy => ({ MAJORITY: '多数通过', UNANIMOUS: '全体同意', MAJORITY_ACCEPTANCE: '多数通过 · 接受轮恢复' }[policy] || '信息尚未更新');
function present(view, nodes) {
  const world = view.world || {}, tools = (view.interactionTools || []).filter(row => row.kind === 'PLAN');
  const readback = Array.isArray(world.plans) && typeof world.votePolicy === 'string' && typeof world.votePhase === 'string';
  const allowed = action => readback && (view.availableActions || []).includes(action);
  const rows = [];
  for (const plan of readback ? world.plans : tools) {
    const tool = tools.find(row => row.endingKey === plan.endingKey) || {};
    const proposals = readback ? [(world.proposals || []).find(row => row.proposalKey === plan.proposalKey) || {}] : (world.proposals || []).filter(row => row.endingKey === plan.endingKey);
    for (const proposal of proposals.length ? proposals : [{}]) {
      const row = { ...tool, ...proposal, ...plan, actions: plan.actions || {} };
      row.uiKey = row.proposalKey || row.endingKey;
      row.title = row.title || '共同方案'; row.summary = row.summary || '';
      row.requirementText = trade.itemText(row.materialCost, view);
      row.confirmedText = Object.keys(proposal.confirmed || {}).map(teamId => '队伍 ' + teamId + '：' + trade.itemText(proposal.confirmed[teamId], view)).join('；') || '尚无确认';
      row.intentText = proposal.ownIntent ? trade.itemText(proposal.ownIntent.amounts, view) : '未填写';
      row.signatureText = proposal.ownIntent && proposal.ownIntent.signatureCurrent === false ? '队长已变更，旧意向签名失效，请由当前队长重新签署' : proposal.ownConfirmed === true ? '本队当前队长已确认托管' : proposal.ownIntent ? '本队当前队长已签署意向，尚未托管' : '';
      row.selected = row.proposalKey && row.proposalKey === world.selected;
      // 服务端只回读缺少的公开线索名称（主题登记名），不含内容或他队私有状态
      row.conditionText = Array.isArray(row.missingClues) && row.missingClues.length ? '还缺线索：' + row.missingClues.join('、')
        : row.conditionsMet === true ? '前置条件已满足' : row.conditionsMet === false ? '前置条件未满足' : '前置条件状态尚未更新';
      row.reason = row.actions.disabledReason ? reasonText(row.actions.disabledReason) : readback ? '' : '信息尚未更新';
      row.operationNodeName = ((nodes || []).find(node => String(node.nodeId) === String(row.operationNodeId)) || {}).name || '节点资料尚未加载';
      row.operationStarted = view.activeOperation && view.activeOperation.operationKind === 'PLAN' && view.activeOperation.operationKey === row.endingKey;
      row.canEditFunding = !!row.proposalKey && allowed('PLAN_INTENT') && row.actions.canFund === true;
      row.commandButtons = [];
      const add = (action, label, eligible) => { if (allowed(action) && eligible) row.commandButtons.push({ action, label }); };
      add('PLAN_PROPOSE', '提出此方案', !row.proposalKey && row.actions.canFund === true);
      add('PLAN_WITHDRAW', '撤回本队提案', !!row.proposalKey && String(row.teamId) === String(view.teamId));
      add('VOTE_CAST', '签署本队首选票', !!row.proposalKey && row.actions.canVote === true);
      add('CONSENSUS_CAST', '签署共识票', !!row.proposalKey && row.actions.canVote === true);
      add('PLAN_CONFIRM', '确认并锁定本队物资', row.selected && proposal.ownIntent && proposal.ownIntent.signatureCurrent === true && proposal.ownConfirmed !== true);
      add('OPERATION_START', '开始操作任务', row.selected && row.enabled === true && row.operation === 'OPERATION_START');
      add('OPERATION_CANCEL', '取消本队操作', row.selected && row.operationStarted);
      add('PLAN_EXECUTE', '执行已选方案', row.selected && row.actions.canExecute === true);
      rows.push(row);
    }
  }
  const planName = key => key === 'REJECT' ? '本轮不选任何方案' : (rows.find(row => row.proposalKey === key) || {}).title || '方案 ' + key;
  const ballot = [];
  if (world.ownVote) ballot.push('本队首选：' + planName(world.ownVote.planKey) + (world.ownVote.ownSignatureCurrent ? '（当前队长已签署）' : '（队长已变更，须重新签署）'));
  if (world.ownAcceptance) ballot.push('本队接受：' + (world.ownAcceptance.planKeys.map(planName).join('、') || '不接受任何方案') + (world.ownAcceptance.ownSignatureCurrent ? '（当前队长已签署）' : '（队长已变更，须重新签署）'));
  return { planBallotText: ballot.join('；'), planReadback: readback, planRows: rows, planPolicyText: policyText(world.votePolicy), planPhaseText: phaseText(world.votePhase),
    planMaterials: (world.ownMaterials || []).map(row => ({ ...row, name: (trade.catalogue(view).find(item => item.id === row.itemId) || {}).name || '物资 ' + row.itemId })),
    planGlobalActions: [['VOTE_OPEN', '开启首选表决'], ['VOTE_NEXT', '开启下一轮'], ['PLAN_CHANGE', '改案并重新签署'], ['PLAN_REJECT_ALL', world.ownRejectedAll ? '重新签署拒绝全部' : '拒绝全部剩余方案']].filter(([action]) => allowed(action)).map(([action, label]) => ({ action, label })),
    planCanAccept: allowed('ACCEPT_SET'), planCanRejectVote: allowed('VOTE_CAST'), planResult: world.result || world.lastOperationResult || null };
}
/** 点开方案以后的提案、投入、投票、执行：动作在 subpackagePass 分包 */
const kit = req => ({ client: themeCommand.clientFor(req), itemText: trade.itemText });   // L02-091:共用一份适配器,一个 methods() 只建一个客户端
const acts = clickMixin(() => require.async('../../../subpackagePass/play/utils/theme-plan-acts.js'), [
  'openThemePlan', 'closeThemePlan', 'editThemePlanFunding', 'inputThemePlanFunding', 'cancelThemePlanFunding', 'saveThemePlanFunding', '_currentThemePlan',
  '_canThemePlan', 'onThemePlanCommand', 'rejectThemePlanVote', 'toggleThemePlanAcceptance', 'submitThemePlanAcceptance', 'openThemePlanOperation', '_sendThemePlan',
  'checkThemePlanReceipt', '_finishThemePlan',
]);
const methods = req => acts.methods(kit(req));
module.exports = { present, reasonText, phaseText, policyText, kit, methods,
  data: { themePlanKey: '', themePlanForm: null, themePlanAcceptKeys: [], themePlanError: '', themePlanUnknown: false, themePlanResult: null } };
