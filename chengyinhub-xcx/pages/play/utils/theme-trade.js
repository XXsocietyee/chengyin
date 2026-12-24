const themeCommand = require('./theme-command.js');
const { clickMixin } = require('./play-lazy.js');

function catalogue(view) {
  return view.world && Array.isArray(view.world.itemCatalog) ? view.world.itemCatalog : (view.contents || []).filter(item => item.kind === 'ITEM');
}
function itemText(rows, view) {
  return (rows || []).map(row => {
    const item = catalogue(view).find(item => item.id === row.itemId);
    return (item ? item.name : '物资 ' + row.itemId) + ' ×' + row.quantity;
  }).join('、') || '无';
}
function present(view, nodes) {
  const world = view.world || {};
  const allowed = action => (view.availableActions || []).includes(action);
  const station = row => {
    const node = (nodes || []).find(node => String(node.nodeId) === String(row.nodeId));
    return node ? node.name : row.nodeId ? '节点资料尚未加载' : '';
  };
  return {
    tradeTargets: (world.tradeTargets || []).map(row => Object.assign({}, row, {
      stationName: station(row), completed: row.completed === true,
      enabled: row.disabled === false && allowed('TRADE_OPEN'),
      reason: row.disabled !== false ? row.disabledReason || '交易暂不可用' : !allowed('TRADE_OPEN') ? '仅当前队长可操作' : '',
    })),
    tradeRows: (world.trades || []).map(row => Object.assign({}, row, {
      stationName: station(row), giveText: itemText(row.give, view), takeText: itemText(row.take, view),
      statusText: { OPEN: '等待双方队长确认', COMPLETED: '已交换', CANCELLED: '已取消' }[row.status] || '状态待确认',
      confirmed: (row.confirmedTeams || []).some(id => String(id) === String(view.teamId)),
      canConfirm: row.status === 'OPEN' && row.disabled === false && allowed('TRADE_CONFIRM') && !(row.confirmedTeams || []).some(id => String(id) === String(view.teamId)),
      canCancel: row.status === 'OPEN' && allowed('TRADE_CANCEL'),
    })),
    tradeLockedText: itemText(Object.keys(world.locked || {}).map(itemId => ({ itemId, quantity: world.locked[itemId] })), view),
  };
}
function recoveryText(result, hpName = '生命值') {
  result = result.facilityResult || result;
  if (result.recoveryKey && Number.isSafeInteger(result.hpDelta)) {
    const effect = result.hpDelta > 0 ? '恢复' + hpName + ' ' + result.hpDelta : hpName + '已满，未产生效果';
    return effect + '，' + (result.consumed === true ? '已消耗一次' : '未消耗')
      + (Number.isSafeInteger(result.remaining) && result.remaining >= 0 ? '，剩余 ' + result.remaining + ' 次' : '');
  }
  const payer = result.paidByOwnerId != null ? '本人' : result.paidByTeamId != null ? '队伍 ' + result.paidByTeamId + ' ' : '';
  if (result.noEffect === true && (result.consumed === false || !payer && result.consumed !== true)) return '已满，未消耗';
  if (payer || result.consumed === true) return (result.noEffect === true ? '未产生效果' : '工具已生效') + '，' + (payer ? '仅' + payer + '支付一次' : '已消耗一次');
  return '';
}
/** 点开交换以后的填数量、预览、发起、确认：动作在 playkit 分包 */
const kit = req => ({ req, client: themeCommand.clientFor(req), itemText, catalogue });   // L02-091:共用一份适配器,一个 methods() 只建一个客户端
const acts = clickMixin(() => require.async('../../playkit/utils/theme-trade-acts.js'), [
  'selectThemeTradeTarget', 'inputThemeTradeQuantity', 'closeThemeTradeForm', 'previewThemeTrade', '_canThemeTrade', 'submitThemeTrade', 'onThemeTradeAction',
  '_sendThemeTrade', 'checkThemeTradeReceipt', '_finishThemeTrade',
]);
const methods = req => acts.methods(kit(req));
module.exports = { itemText, catalogue, present, recoveryText, kit, methods, data: { themeTradeForm: null, themeTradePreview: null, themeTradeError: '', themeTradeUnknown: false, themeRecoveryText: '' } };
