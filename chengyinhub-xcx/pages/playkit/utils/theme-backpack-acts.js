// 背包里点了才跑的动作:用掉丢掉、任务和工具、选费用、奖励预览、待领奖励。
// 点了才用,所以放在这个分包;故事页那份 pages/play/utils/theme-backpack.js 只留看的部分和同名的桩(play-lazy.js clickMixin),第一次点时取过来。
const DICE_WAIT_MS = 9000;   // 总控 8 秒没等到就自己提示,这边随后松开按钮

/* 背包面板记住打开时是哪一局(账号、登录代次、主题、活动、局号、掷骰局号);点的时候对不上就不做,并关掉面板。圣诞颂歌不管。 */
function panelKey(p) {
  const route = String((p._routeState || {}).sessionId || p._serverRunKey || (p.data.themeBag || {}).sessionId || '');
  const run = String((((p._bagRun || {}).run) || {}).sessionId || '');
  return { who: JSON.stringify([p._playOwner, (p._playLoginContext || {}).generation, String(p.data.topicId), String(p.data.activityId || 0)]),
    route: route || run, run: run || route };
}
/** 面板开合时调:开着且还没记(或记的时候还没有局号)才记;子面板盖住不算关 */
function markPanel(p, shown) {
  if (!p.data.themeBackpackOpen) p._panelKey = null;
  else if (shown && !(p._panelKey && p._panelKey.route)) p._panelKey = panelKey(p);
}
function stalePanel(p) {
  const then = p.data.themeBackpackOpen && !p.data.carol && p._panelKey;
  if (!then) return false;
  const now = panelKey(p);
  if (then.who === now.who && (!then.route || (then.route === now.route && then.run === now.run))) return false;
  p._panelKey = null;
  p.setData({ themeBackpackOpen: false, themeItemDetail: null, themeCostChoice: null, themeQuestChoice: null, themeRewardPreview: null, themePendingClaim: null });
  return true;
}

function diceItems(page) {
  const d = page && page.data;
  return !!(d && d.dice && d.dice.on === true && !d.carol && !d.isPreview && !d.isMock);
}

// 面板可在局号到达前打开。物品按渲染时的路线、掷骰局和背包绑定，按钮只拿编号。
// 重新开骰才替换 dice 对象。同局重连只更新子字段。
const boots = new WeakMap();
let serial = 0;
function itemScope(p, bag = p.data.themeBag) {
  const dice = p.data.dice;
  if (!boots.has(dice)) boots.set(dice, ++serial);
  const { route, run } = panelKey(p);
  return JSON.stringify([boots.get(dice), route, run, String((bag || {}).sessionId || '')]);
}

function pendingKey(row) {
  return JSON.stringify([row.id, row.in, row.itemId, row.name, row.quantity, row.slots, row.slotCost, row.fx, row.canClaim]);
}

function methods({ req, toast, tap, gameplay, rewards, coop }) {
  const api = {
    /** 用掉、丢掉、装进背包都问服务器,数等新的一局状态回来再变 */
    _bagItem(operation, id) {
      const hit = this._bagRun.panel.itemAct(this._bagRun.run, id, operation, this.data.themeBag.names);
      if (!hit) return false;
      if (hit.say) { toast(hit.say); return true; }
      if (this._bagJob || typeof this.onDiceAct !== 'function') return true;
      this._bagJob = { operation, id, name: hit.name, timer: setTimeout(() => this._freeBagJob(), DICE_WAIT_MS) };
      this.setData({ themeBagBusy: true });
      this.onDiceAct({ detail: { type: 'item', payload: hit.payload } });
      return true;
    },
    /** 归零:背包收起,进恢复球 */
    _openBagHeal() {
      if (typeof this.onDiceAct !== 'function') return true;
      this.setData({ themeBackpackOpen: false });
      this.onDiceAct({ detail: { type: 'heal-open', payload: { zero: this._bagRun.run.zero } } });
      return true;
    },
    onCarolTreeCamera(e) {
      const idx = Number((e && e.detail && e.detail.idx) || 0);
      this.setData({ themeBackpackOpen: false, themeItemDetail: null });
      const ct = typeof this.selectComponent === 'function' ? this.selectComponent('#carolTrees') : null;
      if (ct && typeof ct.openCamera === 'function') ct.openCamera(idx);
    },
    onThemeBagAction(e) {
      const d = e.detail && e.detail.operation ? e.detail : e.currentTarget.dataset;   // proto-bag 组件经 bind:action 带 {operation, id}
      const dice = diceItems(this), tagged = d.epoch != null || d.run != null;
      if (!dice && tagged) return Promise.resolve(false);
      if (dice && d.operation !== 'HEAL') {
        const key = this._panelKey, bag = this.data.themeBag, claim = d.operation === 'RECEIVE';
        if (this._themeHidden || this._playDisposed || this.data.themeBagBusy ||
            (this._isPlayAccountCurrent && !this._isPlayAccountCurrent())) return Promise.resolve(false);
        // 从未挂载面板的原直接调用仅处理唯一的局内持有物。关过面板的 key 为 null。
        const direct = key === undefined && !tagged && !claim && !e.type && !e.currentTarget;
        if (!this.data.themeBackpackOpen && !(direct && d.operation === 'USE' && this._plain &&
            this._bagRun && this._plain.run === this._bagRun.run)) return Promise.resolve(false);
        if (!direct && (!key || key.itemScope !== itemScope(this) || !d.epoch || typeof d.run !== 'boolean')) return Promise.resolve(false);
        // 按原格子的来源重查。个人物品的编号也可能以 run: 开头。
        const rows = claim ? bag.pendingRows : bag.items;
        const matches = (rows || []).filter(i => i.id === d.id && (direct || !!i.in === d.run));
        if (matches.length !== 1) return Promise.resolve(false);
        const item = matches[0];
        if (claim) {
          if (!key.pendingTaps || key.pendingTaps.get(pendingKey(item)) !== d.epoch || !item.canClaim) return Promise.resolve(false);
          if (rewards.ended(bag)) return d.run ? Promise.resolve(false) : this.openThemePendingClaim(d.id);
        } else if ((direct ? !item.in : d.epoch !== key.itemEpoch) || !(d.operation === 'USE' ? item.canUse : d.operation === 'DISCARD' && item.canDiscard)) {
          return Promise.resolve(false);
        }
        if (item.in) {
          const run = this._bagRun && this._bagRun.run;
          const held = run && run.enabled && Array.isArray(run.items) && run.items.find(i => 'run:' + i.stop + (i.from || '') === d.id);
          if (!held || held.in !== item.in || item.in !== (claim ? 'wait' : 'bag')) return Promise.resolve(false);
          return Promise.resolve(this._bagItem(d.operation, d.id));
        }
        this.setData({ themeItemDetail: null }); return this._themeCommand(d.operation, d.id);
      }
      if (d.operation === 'USE' && d.id === 'sh-camera') {
        this.setData({ themeBackpackOpen: false, themeItemDetail: null });
        const ct = typeof this.selectComponent === 'function' ? this.selectComponent('#carolTrees') : null;
        if (ct && typeof ct.openCamera === 'function') ct.openCamera(0);
        return Promise.resolve(true);
      }
      if (d.operation === 'RECEIVE' && rewards.ended(this.data.themeBag)) return this.openThemePendingClaim(d.id);
      if (this._bagRun && (d.operation === 'HEAL' ? this._openBagHeal() : this._bagItem(d.operation, d.id))) return Promise.resolve(true);
      const item = this.data.themeBag.items.find(row => row.id === d.id);
      if (item && (d.operation === 'USE' && !item.canUse || d.operation === 'DISCARD' && !item.canDiscard)) return Promise.resolve(false);
      this.setData({ themeItemDetail: null }); return this._themeCommand(d.operation, d.id);
    },
    retryThemeBagAction(e) {
      if (this._themeSending || (e && !this._bagButtonValid(e))) return Promise.resolve(false);
      const gameplay = this._gameplayPending, pending = this._themePending;
      if (gameplay) return gameplay.input.operation.startsWith('QUEST_') ? this._readThemeGameplayReceipt() : this._themeGameplayCommand(gameplay.input);
      return pending ? this._themeCommand(pending.operation, pending.contentId, pending.discardOwned) : this.refreshThemeBackpack();
    },
    onThemeGameplayAction(e) {
      const row = (this.data.themeBag.actionRows || [])[Number(e.currentTarget.dataset.index)];
      const opening = e.currentTarget.dataset.open === true || e.currentTarget.dataset.open === 'true';
      if (!row || (opening ? !row.openable : !row.enabled) || this._themeSending) return Promise.resolve(false);
      if (opening || row.operation === 'OPEN_QUEST' || row.operation === 'OPEN_OPERATION') {
        const node = this._nodeById(Number(row.nodeId));
        if (!node) { this.setData({ themeBagError: '任务节点尚未加载，请稍后重试' }); return Promise.resolve(false); }
        this.setData({ themeBackpackOpen: false });
        if (row.operation === 'OPEN_OPERATION') {
          this.setData({ advancedPlay: { show: true, node }, playKit: { show: false, kit: null } });
        } else if (!node.hasAdvanced && node.vm === 5) {
          this.stopNav(); this.setData({ 'sheet.node': node }); this.onArriveTap();
        } else this.startGame(node);
        return Promise.resolve(true);
      }
      if ((row.operation === 'QUEST_START' || row.operation === 'OPERATION_START' || row.operation === 'FACILITY_USE') && row.costOptions.length && row.frozenIndex < 0) {
        this.setData({ themeCostChoice: { row, selected: -1 } }); return Promise.resolve(true);
      }
      return this._prepareThemeGameplayAction({ operation: row.operation, contentId: row.key }, row);
    },
    onThemeCancelGameplayAction(e) {
      const row = (this.data.themeBag.actionRows || [])[Number(e.currentTarget.dataset.index)];
      if (!row || !row.cancelable) return Promise.resolve(false);
      return this._themeGameplayCommand({ operation: row.kind === 'QUEST' ? 'QUEST_CANCEL' : 'OPERATION_CANCEL', contentId: row.key });
    },
    selectThemeCostOption(e) {
      const choice = this.data.themeCostChoice;
      const index = Number(e.currentTarget.dataset.index);
      if (choice && choice.row.costOptions[index] && choice.row.costOptions[index].affordable) this.setData({ 'themeCostChoice.selected': index });
    },
    confirmThemeCostChoice() {
      const choice = this.data.themeCostChoice;
      if (!choice || choice.selected < 0 || !choice.row.costOptions[choice.selected].affordable) return Promise.resolve(false);
      this.setData({ themeCostChoice: null });
      return this._prepareThemeGameplayAction({ operation: choice.row.operation, contentId: choice.row.key, costOption: choice.selected }, choice.row);
    },
    _prepareThemeGameplayAction(input, row) {
      if (!['QUEST_RESOLVE', 'FACILITY_USE'].includes(input.operation)) return this._themeGameplayCommand(input);
      if (input.operation === 'FACILITY_USE' && row.targetScope === 'PARTICIPANTS') {
        const view = this.data.themeBag;
        const choice = gameplay.participantChoice(view, input);
        const own = choice.rows && choice.rows.find(team => team.teamId === view.teamId && team.eligible === true);
        if (own && choice.payerRequired) return this._readThemeRewardPreview({ ...input, participants: [own.teamId] });
        this.setData({ themeRewardPreview: { input, participantRows: choice.rows, payerRequired: choice.payerRequired, pack: null, loading: false, error: choice.rows ? '参与目录缺少可参与的本队，请刷新后重试' : choice.error } });
        return Promise.resolve(false);
      }
      if (input.operation === 'QUEST_RESOLVE' && row.choices && row.choices.length > 1) {
        this.setData({ themeQuestChoice: { input, choices: row.choices } }); return Promise.resolve(true);
      }
      if (row.choices && row.choices.length === 1) input.choiceKey = row.choices[0].choiceKey;
      return this._readThemeRewardPreview(input);
    },
    selectThemeQuestChoice(e) {
      const sheet = this.data.themeQuestChoice;
      const choice = sheet && sheet.choices[Number(e.currentTarget.dataset.index)];
      if (!choice) return Promise.resolve(false);
      this.setData({ themeQuestChoice: null });
      return this._readThemeRewardPreview({ ...sheet.input, choiceKey: choice.choiceKey });
    },
    selectThemeParticipant(e) {
      const sheet = this.data.themeRewardPreview;
      if (!sheet || this._themeSending || this._gameplayPending) return Promise.resolve(false);
      const id = Number(e.currentTarget.dataset.id);
      const choice = gameplay.participantChoice(this.data.themeBag, sheet.input);
      const target = choice.rows && choice.rows.find(row => row.teamId === id);
      if (!target || target.eligible !== true || target.required) return Promise.resolve(false);
      const ids = choice.participants.includes(id) ? choice.participants.filter(key => key !== id) : choice.participants.concat(id);
      return this._readThemeRewardPreview({ ...sheet.input, participants: ids, discardRewards: [] });
    },
    _readThemeRewardPreview(input) {
      const view = this.data.themeBag;
      if (!view.sessionId || rewards.ended(view) || this._themeSending || this._themePending || this._gameplayPending || this._tradePending || this._planPending || this.data.isMock || this.data.isPreview) return Promise.resolve(false);
      const team = view.scope === 'TEAM';
      const sequence = this._themePreviewSequence = (this._themePreviewSequence || 0) + 1;
      const epoch = this._themeEpoch || 0;
      const participant = gameplay.participantChoice(view, input);
      if (participant.error) {
        this.setData({ themeRewardPreview: { input, participantRows: participant.rows, payerRequired: participant.payerRequired, pack: null, loading: false, error: participant.error } });
        return Promise.resolve(false);
      }
      const previous = this.data.themeRewardPreview;
      this.setData({ themeRewardPreview: { input, participantRows: participant.rows, payerRequired: participant.payerRequired, pack: previous && previous.pack, loading: true, error: '' } });
      const choices = {};
      for (const key of ['choiceKey', 'costOption', 'discardRewards']) if (input[key] !== undefined) choices[key] = input[key];
      if (participant.participants) choices.participants = participant.participants;
      // §26.1:合作局答对待确认的 QUEST_RESOLVE 带原题 runtimeInstance 与 answerRevision(没有真实答对版本就不带)
      if (team && input.operation === 'QUEST_RESOLVE') Object.assign(choices, coop.resolveFields(view.cooperation, input.contentId));
      const command = team ? { activityId: view.activityId, action: input.operation, payload: {
        [input.operation === 'FACILITY_USE' ? 'facilityKey' : 'questKey']: input.contentId, ...choices } }
        : { sessionId: view.sessionId, expectedVersion: view.version, operation: input.operation, contentId: input.contentId, ...choices };
      return req(team ? '/api/game/session/shared/preview' : '/api/play/theme/gameplay-preview', 'POST', command, { 'content-type': 'application/json' }, true).then(res => {
        if (sequence !== this._themePreviewSequence || epoch !== (this._themeEpoch || 0)) return false;
        const pack = res.code == 200 && res.data && rewards.preview(res.data, view);
        const valid = pack && (team ? Number.isSafeInteger(res.data.expectedRevision) && Number.isSafeInteger(res.data.authorityEpoch)
          : String(res.data.sessionId) === String(view.sessionId) && Number.isSafeInteger(res.data.version));
        this.setData({ themeRewardPreview: { input, participantRows: participant.rows, payerRequired: participant.payerRequired, pack: valid ? pack : null, loading: false,
          basis: valid ? { sessionId: view.sessionId, version: res.data.version, revision: res.data.expectedRevision, authorityEpoch: res.data.authorityEpoch } : null,
          error: valid ? '' : res.msg || '奖励预览暂未加载，请重新读取' } });
        return !!valid;
      });
    },
    changeThemeRewardDiscard(e) {
      const sheet = this.data.themeRewardPreview;
      if (!sheet || sheet.loading || !sheet.pack) return Promise.resolve(false);
      const owner = sheet.pack.owners.find(row => row.own);
      const row = owner && owner.rewards.find(item => item.itemId === e.currentTarget.dataset.id);
      const quantity = Number(e.detail.value);
      if (!row || !Number.isSafeInteger(quantity) || quantity < 0 || quantity > row.quantity) {
        this.setData({ 'themeRewardPreview.error': '放弃数量须为 0 到本次奖励数量之间的整数' }); return Promise.resolve(false);
      }
      const rows = owner.rewards.map(item => item === row ? { ...item, discard: quantity } : item);
      return this._readThemeRewardPreview({ ...sheet.input, discardRewards: rewards.selection(rows) });
    },
    rereadThemeRewardPreview() {
      const sheet = this.data.themeRewardPreview;
      if (!sheet || sheet.loading) return Promise.resolve(false);
      const reset = !sheet.pack && sheet.error && sheet.input.discardRewards;
      const input = reset ? { ...sheet.input, discardRewards: [] } : sheet.input;
      return this.refreshThemeBackpack().then(() => this._readThemeRewardPreview(input)).then(ok => {
        if (ok && reset) this.setData({ 'themeRewardPreview.notice': '已重新读取全部奖励，请重新选择要放弃的数量' });
        return ok;
      });
    },
    confirmThemeRewardPreview() {
      const sheet = this.data.themeRewardPreview;
      if (!sheet || sheet.loading || sheet.error || !sheet.pack || sheet.pack.overflow || this._themeSending) return Promise.resolve(false);
      this._themeCommandError = '';
      return tap.wait(this, 'claim', this._themeGameplayCommand({ ...sheet.input, previewVersion: sheet.pack.previewVersion,
        expectedVersion: sheet.basis.version, expectedRevision: sheet.basis.revision, authorityEpoch: sheet.basis.authorityEpoch })).then(ok => {
        if (ok) this.closeThemeRewardPreview();
        else if (!this.data.themeBagUnknown && /预览.*过期|本局已更新|REVISION|STALE/.test(this._themeCommandError || '')) {
          return this._readThemeRewardPreview(sheet.input).then(loaded => {
            this.setData({ 'themeRewardPreview.notice': loaded ? '状态已变化，已重新读取奖励，请再次确认' : '状态已变化，请重新读取并调整放弃选择' }); return false;
          });
        } else this.setData({ 'themeRewardPreview.error': this.data.themeBagError || '操作失败，请确认后重试' });
        return ok;
      });
    },
    openThemePendingClaim(source) {
      const view = this.data.themeBag;
      if (!rewards.ended(view) || !rewards.canClaim(view, source)) return Promise.resolve(false);
      this.setData({ themePendingClaim: { source, reward: { ...view.pending[source], name: view.pending[source].name || rewards.itemName(view.pending[source].itemId, view) },
        owned: (view.items || view.contents || []).filter(row => row.kind === 'ITEM').map(row => ({ ...row, discard: 0 })), error: '' } });
      return Promise.resolve(true);
    },
    changeThemeOwnedDiscard(e) {
      const sheet = this.data.themePendingClaim;
      if (!sheet || this._themeSending || this._themePending || this._gameplayPending) return;
      const index = sheet.owned.findIndex(row => row.id === e.currentTarget.dataset.id);
      const quantity = Number(e.detail.value);
      if (!this.data.themeBag.allowDiscard || index < 0 || !Number.isSafeInteger(quantity) || quantity < 0 || quantity > sheet.owned[index].quantity) {
        this.setData({ 'themePendingClaim.invalid': true, 'themePendingClaim.error': '丢弃数量须为 0 到持有数量之间的整数' }); return;
      }
      this.setData({ ['themePendingClaim.owned.' + index + '.discard']: quantity, 'themePendingClaim.invalid': false, 'themePendingClaim.error': '' });
    },
    confirmThemePendingClaim(e) {
      const sheet = this.data.themePendingClaim;
      if (!sheet || sheet.invalid || this._themeSending || (e && !this._bagButtonValid(e, sheet))) return Promise.resolve(false);
      const turn = this._bagTurn;
      return tap.wait(this, 'claim', this._themeCommand('RECEIVE', sheet.source, rewards.selection(sheet.owned))).then(ok => {
        if (turn !== this._bagTurn || (sheet.epoch && this.data.themePendingClaim !== sheet)) return ok;
        if (ok) this.setData({ themePendingClaim: null });
        else this.setData({ 'themePendingClaim.error': this.data.themeBagError || '领取失败，请确认库存后重试' });
        return ok;
      });
    },
  };
  // 面板和子面板上点得到的动作,先认局
  for (const name of ['onThemeBagAction', 'retryThemeBagAction', 'onThemeGameplayAction', 'onThemeCancelGameplayAction', 'selectThemeCostOption',
    'confirmThemeCostChoice', 'selectThemeQuestChoice', 'selectThemeParticipant', 'changeThemeRewardDiscard', 'rereadThemeRewardPreview',
    'confirmThemeRewardPreview', 'openThemePendingClaim', 'changeThemeOwnedDiscard', 'confirmThemePendingClaim']) {
    const act = api[name];
    api[name] = function (...args) { return stalePanel(this) ? Promise.resolve(false) : act.apply(this, args); };
  }
  return api;
}

module.exports = { methods, markPanel, stalePanel, pendingKey, itemScope, diceItems };
