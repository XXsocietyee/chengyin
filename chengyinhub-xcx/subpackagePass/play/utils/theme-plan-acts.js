// 共同方案的动作：填投入、提案、投票、接受、执行、查回执。
// 点了才用，所以放在这个分包；故事页那份 pages/play/utils/theme-plans.js 只留看的部分和同名的桩（play-lazy.js clickMixin），第一次点时取过来。
const modal = require('../../../utils/modal.js');

function fundingPayload(form) {
  const amounts = [];
  for (const row of form.items) {
    const raw = String(row.quantity).trim();
    if (!/^\d+$/.test(raw) || Number(raw) > 999) throw new Error(row.name + '的投入须为 0–999 的整数');
    if (Number(raw)) amounts.push({ itemId: row.itemId, quantity: Number(raw) });
  }
  return { proposalKey: form.proposalKey, version: form.version, amounts };
}
function endingResult(receipt) {
  const result = receipt && receipt.result || {};
  const value = result.result || result;
  return value.endingKey ? { endingKey: value.endingKey, title: value.title || '操作结果', summary: value.summary || '', terminal: value.terminal === true, fallback: value.fallback === true } : null;
}
/** client：故事页的主题命令适配器；itemText：物资清单怎么写 */
function methods({ client, itemText }) {
  const handlers = {
    openThemePlan(e) {
      const row = this.data.themeBag.planRows.find(row => row.uiKey === e.currentTarget.dataset.key);
      if (!row) return;
      this.setData({ themePlanKey: row.uiKey, themePlanForm: null, themePlanError: '' });
    },
    closeThemePlan() { if (!this._themeSending) this.setData({ themePlanKey: '', themePlanForm: null }); },
    editThemePlanFunding() {
      const row = this._currentThemePlan();
      if (!row || !this._canThemePlan('PLAN_INTENT', row)) return;
      this.setData({ themePlanError: '', themePlanForm: { proposalKey: row.proposalKey, version: row.version,
        items: (row.materialCost || []).map(cost => ({ itemId: cost.itemId, name: itemText([{ itemId: cost.itemId, quantity: cost.quantity }], this.data.themeBag),
          quantity: String(((row.ownIntent || {}).amounts || []).find(amount => amount.itemId === cost.itemId)?.quantity || 0) })) } });
    },
    inputThemePlanFunding(e) {
      const index = Number(e.currentTarget.dataset.index);
      if (this._themeSending || this._planPending || !this.data.themePlanForm || !this.data.themePlanForm.items[index]) return;
      this.setData({ ['themePlanForm.items[' + index + '].quantity']: e.detail.value, themePlanError: '' });
    },
    cancelThemePlanFunding() { if (!this._themeSending && !this._planPending) this.setData({ themePlanForm: null, themePlanError: '' }); },
    saveThemePlanFunding() {
      const row = this._currentThemePlan(), form = this.data.themePlanForm;
      if (!form || !row || !this._canThemePlan('PLAN_INTENT', row)) return Promise.resolve(false);
      if (form.proposalKey !== row.proposalKey || form.version !== row.version) { this.setData({ themePlanError: '方案版本已变化，请重新打开投入清单' }); return Promise.resolve(false); }
      let payload;
      try { payload = fundingPayload(form); } catch (error) { this.setData({ themePlanError: error.message }); return Promise.resolve(false); }
      return this._sendThemePlan('PLAN_INTENT', payload);
    },
    _currentThemePlan() { return this.data.themeBag.planRows.find(row => row.uiKey === this.data.themePlanKey); },
    _canThemePlan(action, row) {
      const view = this.data.themeBag;
      if (view.scope !== 'TEAM' || !view.sessionId || this.data.isPreview || this.data.isMock || this._themeSending || this._planPending || this._tradePending || this._themePending || this._gameplayPending) return false;
      if (!view.planReadback || !(view.availableActions || []).includes(action)) { this.setData({ themePlanError: view.planReadback ? '当前操作不可用，请确认队长身份与票轮' : '信息尚未更新' }); return false; }
      const gate = { PLAN_PROPOSE: 'canFund', PLAN_INTENT: 'canFund', VOTE_CAST: 'canVote', CONSENSUS_CAST: 'canVote', ACCEPT_SET: 'canAccept', PLAN_EXECUTE: 'canExecute' }[action];
      if (gate && row && row.actions[gate] !== true) { this.setData({ themePlanError: row.reason }); return false; }
      return true;
    },
    onThemePlanCommand(e) {
      const action = e.currentTarget.dataset.action;
      const row = this._currentThemePlan(), world = this.data.themeBag.world || {};
      if (!['PLAN_PROPOSE', 'PLAN_WITHDRAW', 'PLAN_CHANGE', 'PLAN_CONFIRM', 'PLAN_EXECUTE', 'VOTE_OPEN', 'VOTE_NEXT', 'VOTE_CAST', 'CONSENSUS_CAST', 'PLAN_REJECT_ALL', 'OPERATION_START', 'OPERATION_CANCEL'].includes(action) || !this._canThemePlan(action, row)) return Promise.resolve(false);
      const round = world.round, revision = this.data.themeBag.revision, epoch = this.data.themeBag.authorityEpoch;
      let payload = {};
      if (action === 'PLAN_PROPOSE') {
        if (!row || row.proposalKey) return Promise.resolve(false);
        payload = { proposalKey: 'plan_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8), endingKey: row.endingKey };
      } else if (action === 'PLAN_WITHDRAW') {
        if (!row || !row.proposalKey) return Promise.resolve(false);
        payload = { proposalKey: row.proposalKey, version: row.version };
      } else if (['PLAN_CONFIRM', 'PLAN_EXECUTE', 'VOTE_CAST', 'CONSENSUS_CAST'].includes(action)) {
        if (!row || !row.proposalKey) return Promise.resolve(false);
        payload = { round, proposalKey: row.proposalKey };
      } else if (action === 'OPERATION_START') {
        if (!row || row.operation !== 'OPERATION_START' || row.enabled !== true) return Promise.resolve(false);
        payload = { operationKind: 'PLAN', operationKey: row.endingKey };
      }
      const send = () => this._sendThemePlan(action, payload);
      if (['PLAN_CHANGE', 'PLAN_WITHDRAW', 'PLAN_EXECUTE', 'PLAN_REJECT_ALL'].includes(action)) {
        modal.show({ title: { PLAN_CHANGE: '改案并重新签署', PLAN_WITHDRAW: '撤回本队提案', PLAN_EXECUTE: '执行已选方案', PLAN_REJECT_ALL: '拒绝全部剩余方案' }[action],
          content: action === 'PLAN_EXECUTE' ? '操作通过后才会消耗已确认物资，结果以确认的操作记录为准。'
            : action === 'PLAN_CHANGE' ? '改案只释放方案锁定的物资和本轮投票、签名；交易锁定的物资不会释放。请确认后确认。'
              : '这次操作会影响当前票轮与签名，请确认后确认。', confirmText: '确认', success: result => {
            if (!result.confirm) return;
            if (revision !== this.data.themeBag.revision || epoch !== this.data.themeBag.authorityEpoch) { this.setData({ themePlanError: '状态已变化，请重新确认后确认' }); return; }
            if (this._canThemePlan(action, this._currentThemePlan())) send();
          } });
        return Promise.resolve(false);
      }
      return send();
    },
    rejectThemePlanVote() {
      if (!this._canThemePlan('VOTE_CAST')) return Promise.resolve(false);
      return this._sendThemePlan('VOTE_CAST', { round: this.data.themeBag.world.round, proposalKey: 'REJECT' });
    },
    toggleThemePlanAcceptance(e) {
      const row = this.data.themeBag.planRows.find(row => row.proposalKey === e.currentTarget.dataset.key);
      if (!row || !this._canThemePlan('ACCEPT_SET', row)) return;
      this._themePlanAcceptanceDirty = true;
      const selected = this.data.themePlanAcceptKeys;
      const next = selected.includes(row.proposalKey) ? selected.filter(key => key !== row.proposalKey) : selected.concat(row.proposalKey);
      this.setData({ themePlanAcceptKeys: next, themeBag: { ...this.data.themeBag, planRows: this.data.themeBag.planRows.map(plan => ({ ...plan, acceptSelected: next.includes(plan.proposalKey) })) } });
    },
    submitThemePlanAcceptance() {
      if (!this._canThemePlan('ACCEPT_SET')) return Promise.resolve(false);
      const rows = this.data.themeBag.planRows;
      if (this.data.themePlanAcceptKeys.some(key => !rows.some(row => row.proposalKey === key && row.actions.canAccept === true))) { this.setData({ themePlanError: '接受轮已变化，请重新选择' }); return Promise.resolve(false); }
      return this._sendThemePlan('ACCEPT_SET', { round: this.data.themeBag.world.round, proposalKeys: this.data.themePlanAcceptKeys.slice() });
    },
    openThemePlanOperation() {
      const row = this._currentThemePlan();
      if (!row || !row.operationNodeId || !row.operationStarted) return false;
      const node = this._nodeById(Number(row.operationNodeId));
      if (!node) { this.setData({ themePlanError: '操作节点资料尚未加载' }); return false; }
      this.setData({ themeBackpackOpen: false, themePlanKey: '', advancedPlay: { show: true, node }, playKit: { show: false, kit: null } }); return true;
    },
    async _sendThemePlan(action, payload) {
      const view = this.data.themeBag;
      if (this._themeSending || this._planPending) return false;
      const command = { activityId: view.activityId, requestId: 'plan_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10),
        expectedRevision: view.revision, authorityEpoch: view.authorityEpoch, action, payload };
      this._planPending = command; this._themeSending = true;
      this.setData({ themeBagBusy: true, themePlanError: '' });
      const epoch = this._themeEpoch || 0;
      try {
        let result = await client().submitAction('player', command);
        if (result.status === 'unknown' || result.receipt && result.receipt.replayed) {
          this.setData({ themePlanUnknown: true });
          result = await client().readReceipt(command.activityId, command.requestId);
        }
        return epoch === (this._themeEpoch || 0) && await this._finishThemePlan(result, command);
      } finally { this._themeSending = false; if (epoch === (this._themeEpoch || 0)) this.setData({ themeBagBusy: false }); }
    },
    async checkThemePlanReceipt() {
      const command = this._planPending;
      if (!command || this._themeSending) return false;
      this._themeSending = true; this.setData({ themeBagBusy: true });
      const epoch = this._themeEpoch || 0;
      try { const result = await client().readReceipt(command.activityId, command.requestId); return epoch === (this._themeEpoch || 0) && await this._finishThemePlan(result, command); }
      finally { this._themeSending = false; if (epoch === (this._themeEpoch || 0)) this.setData({ themeBagBusy: false }); }
    },
    async _finishThemePlan(result, command) {
      if (result.receipt && (result.receipt.action !== command.action || result.receipt.requestId !== command.requestId || String(result.receipt.activityId) !== String(command.activityId))) result = { status: 'unknown', message: '操作记录异常，请刷新后再试' };
      const applied = result.status === 'success' || result.status === 'matched';
      if (applied || result.status === 'business-error' && (!this.data.themePlanUnknown || result.receipt)) {
        this._planPending = null;
        const patch = { themePlanUnknown: false, themePlanError: applied ? '' : result.message };
        if (applied && command.action === 'PLAN_INTENT') patch.themePlanForm = null;
        if (applied && command.action === 'ACCEPT_SET') this._themePlanAcceptanceDirty = false;
        const ending = applied && endingResult(result.receipt);
        if (ending) patch.themePlanResult = ending;
        this.setData(patch); await this.refreshThemeBackpack(); return applied;
      }
      this.setData({ themePlanUnknown: true, themePlanError: result.message || '结果待确认，请刷新后再试' });
      await this.refreshThemeBackpack(); return false;
    },
  };
  return handlers;
}
module.exports = { fundingPayload, endingResult, methods };
