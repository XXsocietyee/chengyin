// 队间交换的动作：填数量、预览、发起、确认、取消、查回执。
// 点了才用，所以放在这个分包；故事页那份 pages/play/utils/theme-trade.js 只留看的部分和同名的桩（play-lazy.js clickMixin），第一次点时取过来。

function payload(form) {
  const result = { tradeKey: form.tradeKey, toTeamId: form.toTeamId, give: [], take: [] };
  for (const row of form.items) for (const side of ['give', 'take']) {
    const raw = String(row[side]).trim();
    if (!/^\d+$/.test(raw) || Number(raw) > 999) throw new Error(row.name + '的数量须为 0–999 的整数');
    if (Number(raw)) result[side].push({ itemId: row.id, quantity: Number(raw) });
  }
  if (!result.give.length && !result.take.length) throw new Error('请填写至少一项交换物资');
  return result;
}
/** req、client：故事页的请求函数和主题命令适配器；itemText、catalogue：物资怎么写、有哪些 */
function methods({ req, client, itemText, catalogue }) {
  const tradeMethods = {
    selectThemeTradeTarget(e) {
      const view = this.data.themeBag;
      const target = view.tradeTargets.find(row => String(row.teamId) === String(e.currentTarget.dataset.id));
      if (!target || !target.enabled || this._themeSending || this._tradePending || this._planPending) return;
      this.setData({ themeTradeError: '', themeTradeForm: { toTeamId: target.teamId, tradeKey: 'trade_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10),
        items: catalogue(view).map(item => ({ id: item.id, name: item.name, give: '0', take: '0' })) }, themeTradePreview: null });
    },
    inputThemeTradeQuantity(e) {
      const form = this.data.themeTradeForm;
      const { index, side } = e.currentTarget.dataset;
      if (!form || this._themeSending || this._tradePending || !form.items[index] || !['give', 'take'].includes(side)) return;
      this.setData({ ['themeTradeForm.items[' + index + '].' + side]: e.detail.value, themeTradePreview: null, themeTradeError: '' });
    },
    closeThemeTradeForm() { if (!this._themeSending && !this._tradePending) this.setData({ themeTradeForm: null, themeTradePreview: null, themeTradeError: '' }); },
    async previewThemeTrade() {
      if (!this._canThemeTrade('TRADE_OPEN')) return false;
      let data;
      try { data = payload(this.data.themeTradeForm); } catch (error) { this.setData({ themeTradeError: error.message }); return false; }
      const view = this.data.themeBag;
      const epoch = this._themeEpoch || 0;
      this._themeSending = true; this.setData({ themeBagBusy: true, themeTradeError: '', themeTradePreview: null });
      try {
        const res = await req('/api/game/session/shared/preview', 'POST', { activityId: view.activityId, action: 'TRADE_OPEN', payload: data }, { 'content-type': 'application/json' }, true);
        if (epoch !== (this._themeEpoch || 0)) return false;
        const preview = res.data || {};
        const result = preview.result || {};
        if (res.code != 200 || preview.previewOnly !== true || result.preview !== true || result.tradeKey !== data.tradeKey
          || String(result.toTeamId) !== String(data.toTeamId) || String(result.fromTeamId) !== String(view.teamId)
          || JSON.stringify(result.give) !== JSON.stringify(data.give) || JSON.stringify(result.take) !== JSON.stringify(data.take)
          || ![result.fromUsed, result.toUsed, result.capacity].every(n => Number.isSafeInteger(n) && n >= 0)
          || !Number.isSafeInteger(preview.expectedRevision) || !Number.isSafeInteger(preview.authorityEpoch)) {
          this.setData({ themeTradeError: res.msg || '交易预览未确认，请重新预览' }); return false;
        }
        if (preview.expectedRevision !== view.revision || preview.authorityEpoch !== view.authorityEpoch) {
          await this.refreshThemeBackpack();
          if (epoch !== (this._themeEpoch || 0)) return false;
          const current = this.data.themeBag;
          if (preview.expectedRevision !== current.revision || preview.authorityEpoch !== current.authorityEpoch) {
            this.setData({ themeTradeError: '状态尚未同步，请刷新后重新预览' }); return false;
          }
        }
        this.setData({ themeTradePreview: { payload: data, revision: preview.expectedRevision, authorityEpoch: preview.authorityEpoch,
          fromUsed: result.fromUsed, toUsed: result.toUsed, capacity: result.capacity, giveText: itemText(result.give, view), takeText: itemText(result.take, view) } });
        return true;
      } catch (_) { this.setData({ themeTradeError: '交易预览未确认，请重新预览' }); return false; }
      finally { this._themeSending = false; if (epoch === (this._themeEpoch || 0)) this.setData({ themeBagBusy: false }); }
    },
    _canThemeTrade(action, tradeKey) {
      const view = this.data.themeBag;
      if (view.scope !== 'TEAM' || this.data.isMock || this.data.isPreview || this._themeSending || this._tradePending || this._themePending || this._gameplayPending || this._planPending) return false;
      if (!(view.availableActions || []).includes(action)) { this.setData({ themeTradeError: '仅当前队长可操作' }); return false; }
      const row = tradeKey ? view.tradeRows.find(row => row.tradeKey === tradeKey) : view.tradeTargets.find(row => this.data.themeTradeForm && String(row.teamId) === String(this.data.themeTradeForm.toTeamId));
      if (!row || tradeKey && (row.status !== 'OPEN' || action === 'TRADE_CONFIRM' && row.confirmed)
        || action !== 'TRADE_CANCEL' && row.disabled !== false) { this.setData({ themeTradeError: row && row.disabledReason || '交易状态已变化，请刷新' }); return false; }
      return true;
    },
    submitThemeTrade() {
      if (!this._canThemeTrade('TRADE_OPEN')) return Promise.resolve(false);
      const preview = this.data.themeTradePreview, view = this.data.themeBag;
      if (!preview || preview.revision !== view.revision || preview.authorityEpoch !== view.authorityEpoch) {
        this.setData({ themeTradePreview: null, themeTradeError: '状态已变化，请重新预览' }); return Promise.resolve(false);
      }
      return this._sendThemeTrade('TRADE_OPEN', preview.payload);
    },
    onThemeTradeAction(e) {
      const { key, action, version } = e.currentTarget.dataset;
      if (!['TRADE_CONFIRM', 'TRADE_CANCEL'].includes(action) || !this._canThemeTrade(action, key)) return Promise.resolve(false);
      const row = this.data.themeBag.tradeRows.find(row => row.tradeKey === key);
      if (Number(version) !== row.version) { this.setData({ themeTradeError: '交易版本已变化，请确认当前清单' }); return Promise.resolve(false); }
      return this._sendThemeTrade(action, { tradeKey: row.tradeKey, version: row.version });
    },
    async _sendThemeTrade(action, payload) {
      const view = this.data.themeBag;
      const command = { activityId: view.activityId, expectedRevision: view.revision, authorityEpoch: view.authorityEpoch,
        requestId: 'trade_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10), action, payload };
      this._tradePending = command; this._themeSending = true;
      const epoch = this._themeEpoch || 0;
      this.setData({ themeBagBusy: true, themeTradeError: '' });
      try { const result = await client().submitAction('player', command); return epoch === (this._themeEpoch || 0) && await this._finishThemeTrade(result, command); }
      finally { this._themeSending = false; if (epoch === (this._themeEpoch || 0)) this.setData({ themeBagBusy: false }); }
    },
    async checkThemeTradeReceipt() {
      const command = this._tradePending;
      if (!command || this._themeSending) return false;
      this._themeSending = true; this.setData({ themeBagBusy: true });
      const epoch = this._themeEpoch || 0;
      try {
        const result = await client().readReceipt(command.activityId, command.requestId);
        if (epoch !== (this._themeEpoch || 0)) return false;
        if (result.receipt && result.receipt.action !== command.action) { this.setData({ themeTradeError: '交易结果暂未确认，请稍后确认' }); return false; }
        return await this._finishThemeTrade(result, command);
      } finally { this._themeSending = false; if (epoch === (this._themeEpoch || 0)) this.setData({ themeBagBusy: false }); }
    },
    async _finishThemeTrade(result, command) {
      const applied = result.status === 'success' || result.status === 'matched';
      if (applied || result.status === 'business-error' && (!this.data.themeTradeUnknown || result.receipt)) {
        this._tradePending = null;
        this.setData({ themeTradeUnknown: false, themeTradeError: applied ? '' : result.message, themeTradePreview: null });
        if (applied && command.action === 'TRADE_OPEN') this.setData({ themeTradeForm: null });
        await this.refreshThemeBackpack(); return applied;
      }
      this.setData({ themeTradeUnknown: true, themeTradeError: result.message || '交易结果待确认，请确认后再操作' }); return false;
    },
  };
  return tradeMethods;
}
module.exports = { payload, methods };
