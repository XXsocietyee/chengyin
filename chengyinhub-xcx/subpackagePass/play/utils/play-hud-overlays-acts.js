'use strict';
// Late-used HUD overlay / menu / score / dispute actions loaded on demand from playkit.
const cyModal = require('../../../utils/modal.js');
const cyToast = require('../../../utils/toast.js');

function methods(deps) {
  const { req, keyFactory, scoreView, REASON_MAX, reasonError, scoringOff, shut, scoreScreen, contact, charView, diceCharView, CHAR_ACTS, CHAR_ACTS_BAG } = deps;
  const api = {
    onHudCharTap() {
      if (this.data.hudChar && this.data.hudChar.state === 'error') { this.loadHudCharacter(true); return; }
      this.openCharOverlay();
    },
    openCharOverlay() {
      if (!this._overlayLive()) return;
      if (this.data.sessionToolsOpen) this.toggleSessionTools();
      if (this._runPanels) { if (this._runPanels.run.stat) this.setData({ charOv: { show: true, state: 'ok', view: this._charView() } }); return; }   // 掷骰局:分点以前还没有数
      // L02-069: 状态栏已读好这张卡(同一主题)就直接摆出来,不再发一次 GET
      const cached = this._hudCard;
      if (cached && cached.attributes && cached.attributes.length && this.data.hudChar && this.data.hudChar.state === 'ok') {
        this.setData({ charOv: { show: true, state: 'ok', view: this._charView(cached) } });
        return;
      }
      this.setData({ charOv: { show: true, state: 'loading', view: null } });
      this.loadHudCharacter(true).then(card => {
        if (!this.data.charOv.show) return;
        if (!card || !card.attributes.length) { this.setData({ 'charOv.state': 'error' }); return; }
        this.setData({ charOv: { show: true, state: 'ok', view: this._charView(card) } });
      });
    },
    _charView(card) {
      const dice = this._runPanels, bag = this.data.themeBag || {};
      const v = dice ? diceCharView(dice, this.data.topicName, { names: bag.names, actions: bag.actions, total: (this.data.nodes || []).length }, this._charYou())
        : charView(card, this.data.topicName, this._charProg(), this._charYou());
      v.pop.acts = dice || bag.inventoryEnabled ? CHAR_ACTS_BAG : CHAR_ACTS;
      return v;
    },
    _charProg() {
      const d = this.data, nodes = Array.isArray(d.nodes) ? d.nodes : [];
      return { done: d.doneCount || 0, total: d.total || nodes.length, act: Number((d.themeBag || {}).actions) || 0,
        right: nodes.filter(n => n && n.done && (n.vm === 1 || n.vm === 3) && !(n.usedHints || []).length).length };
    },
    _charYou() { return (this._castProfile && this._castProfile.name) || ''; },
    /* 原型 charCard acts:打开背包(ghost)/ 好的 */
    onCharAct(e) { const v = e && e.detail && e.detail.value; this.closeCharOverlay(); if (v === 'bag' && typeof this.openThemeBackpack === 'function') this.openThemeBackpack(); },
    /** 「…」本局用时 · 当前得分;章节结算「本局成绩」右边的名次。城市定向且已有对局时才读。 */
    loadSessionStats(asked) {
      const sessionId = this._orientSessionId(), owner = this._playOwner, boardKey = owner + ':' + sessionId + ':board';
      if (!sessionId || !this._overlayLive() || scoringOff(owner, sessionId)) { this.setData({ sessStats: null }); return Promise.resolve(null); }
      const seq = this._sessSeq = (this._sessSeq || 0) + 1;
      const current = () => this._overlayLive() && seq === this._sessSeq && this._orientSessionId() === sessionId;
      if (!this.data.sessStats || this.data.sessStats.state !== 'ok') this.setData({ sessStats: { state: 'loading' } });
      const base = '/api/orient/scoring/session/' + sessionId;
      // 先问得分:得分没开就不问排名。主理人没开排名的,自动读时不再问;玩家自己打开成绩(asked)才再问一次。
      let score = null;
      return req(base, 'GET', {}, undefined, true, asked === true ? 0 : 1).then(res => {
        score = res;
        scoringOff(owner, sessionId, res);
        if (!current() || !res || Number(res.code) !== 200 || !res.data || (shut[boardKey] && asked !== true)) return null;
        return req(base + '/leaderboard', 'GET', {}, undefined, true, asked === true ? 0 : 1).catch(() => null);
      }).then(board => {
        if (board) shut[boardKey] = Number(board.code) !== 200 && /暂未开放/.test(board.msg || '');
        if (!current()) return null;
        if (!score || Number(score.code) !== 200 || !score.data) {
          // 计分没开 / 不适用:三行都不出,不是错误
          if (scoringOff(owner, sessionId)) {
            this.setData({ sessStats: null }); return null;
          }
          this.setData({ sessStats: { state: 'error' } }); return null;
        }
        const boardData = board && Number(board.code) === 200 && board.data && scoreView.id(board.data.sessionId) === sessionId ? board.data : null;
        const view = scoreScreen(score.data, boardData, { done: this.data.doneCount, nodes: this.data.total });
        if (!view) { this.setData({ sessStats: { state: 'error' } }); return null; }
        this.setData({ sessStats: { state: 'ok', elapsed: view.elapsed, score: view.total, rank: view.rank, provisional: !view.final } });
        return view;
      }).catch(() => { if (current()) this.setData({ sessStats: { state: 'error' } }); return null; });
    },
    /** 联系主办 / 联系商家(L8 契约 §4 GET /api/play/contact):菜单打开时按当前站读一次;data=null 时整行不出。 */
    loadPlayContact() {
      if (!this._overlayLive() || this.data.isPreview || this.data.isMock) return Promise.resolve(null);
      const nodeId = (this._routeState || {}).currentNodeId;
      const params = this.data.activityId ? { activityId: this.data.activityId } : Object.assign({ topicId: this.data.topicId }, nodeId ? { nodeId } : {});
      // L02-069: 联系方式按(活动 / 主题 + 站)不变,读到过就不再每次开菜单都读
      const contactKey = JSON.stringify(params);
      if (this._contactKey === contactKey) return Promise.resolve(null);
      const seq = this._contactSeq = (this._contactSeq || 0) + 1;
      return req('/api/play/contact', 'GET', params, undefined, true).then(res => {
        if (seq !== this._contactSeq || !this._overlayLive()) return null;
        if (res && Number(res.code) === 200) { this._contactKey = contactKey; this.setData({ playContact: contact(res.data) }); }
        return null;
      }).catch(() => null);
    },
    openScoreOverlay() {
      if (!this._overlayLive() || !this._orientSessionId()) return;
      if (this.data.sessionToolsOpen) this.toggleSessionTools();
      this.setData({ scoreOv: { show: true, state: 'loading', view: null, shown: '' } });
      this.loadSessionStats(true).then(view => {
        if (!this.data.scoreOv.show) return;
        if (!view) { this.setData({ 'scoreOv.state': 'error' }); return; }
        this.setData({ scoreOv: { show: true, state: 'ok', view, shown: this.data.reducedMotion ? view.total : '0' } });
        if (!this.data.reducedMotion) this._countScore(view.total);
      });
    },
    _countScore(total) {
      clearInterval(this._scoreCountTimer);
      const target = Number(total);
      if (!Number.isFinite(target) || target <= 0) { this.setData({ 'scoreOv.shown': total }); return; }
      let step = 0;
      this._scoreCountTimer = setInterval(() => {
        if (this._playDisposed || this._unloaded || this._detached || !this.data.scoreOv || !this.data.scoreOv.show) {
          clearInterval(this._scoreCountTimer); this._scoreCountTimer = 0; return;
        }
        step += 1;
        const done = step >= 13;
        this.setData({ 'scoreOv.shown': done ? total : String(Math.round(target * step / 13)) });
        if (done) { clearInterval(this._scoreCountTimer); this._scoreCountTimer = 0; }
      }, 50);   // 13 × 50ms ≈ 原 16 × 40ms;官方 setData ≤ 20 次/秒(audits/performance.html)
    },
    /** 成绩争议(X8):原生带输入框的确认框,理由必填 1–500 字;同一意图复用同一个幂等键。 */
    disputeScore() {
      const view = this.data.scoreOv.view;
      if (!this._overlayLive() || !view || !view.canDispute) return;
      const sessionId = view.sessionId;
      cyModal.show({ title: '申诉成绩', content: '结果会显示在「我的申诉」。', editable: true, multiline: true, maxlength: REASON_MAX,
        placeholderText: '写下你认为有误的地方', confirmText: '提交', cancelText: '取消',
        validate: content => reasonError(content, '请填写申诉理由'),
        success: result => {
          if (!result.confirm || !this._overlayLive() || this._orientSessionId() !== sessionId) return;
          const reason = String(result.content || '').trim();
          if (reasonError(reason, '请填写申诉理由')) return;
          const pending = this._disputeIntent && this._disputeIntent.sessionId === sessionId && this._disputeIntent.reason === reason
            ? this._disputeIntent : { sessionId, reason, key: keyFactory() };
          this._disputeIntent = pending;
          req('/api/orient/scoring/dispute', 'POST', { sessionId, reason, idempotencyKey: pending.key },
            { 'content-type': 'application/x-www-form-urlencoded' }, true).then(res => {
            if (!this._overlayLive()) return;
            if (res && Number(res.code) === 200) {
              this._disputeIntent = null;
              cyToast('已提交');
              this.setData({ 'scoreOv.view.canDispute': false, 'scoreOv.view.disputed': true });
              return;
            }
            cyToast((res && res.msg) || '结果未确认，稍后在我的申诉查看');
          }).catch(() => { if (this._overlayLive()) cyToast('结果未确认，稍后在我的申诉查看'); });
        } });
    },
    callPlayContact() {
      const c = this.data.playContact;
      if (!c) return;
      cyModal.show({ title: '', content: '拨打「' + (c.name || (c.label === '联系商家' ? '商家' : '主办')) + '」的电话？', confirmText: '拨打', cancelText: '取消',
        success: result => { if (result.confirm) wx.makePhoneCall({ phoneNumber: c.phone, fail: () => {} }); } });
    },
    openBoardFromTools() {
      if (this.data.sessionToolsOpen) this.toggleSessionTools();
      this.openBoard();
    },
    /** 站点卡「本次到达未记录 · 申诉」(X8):读资格后弹带输入框的确认框。 */
    async appealArrivalFromSheet() {
      if (!this._isPlayAccountCurrent()) return;
      const flow = this._ensureGuardAppeal();
      await flow.read();
      const view = flow.view();
      if (!this._isPlayAccountCurrent() || !view || view.command) return;
      if (!view.eligibility || !view.eligibility.canSubmit) { cyToast(view.message || '这次到达暂时不能申诉'); return; }
      const session = this._sessionKey();
      cyModal.show({ title: '申诉这次到达', content: '24 小时内给出结论。', editable: true, multiline: true, maxlength: REASON_MAX,
        placeholderText: '写下当时的情况，例如：定位跳了一下', confirmText: '提交', cancelText: '取消',
        validate: content => reasonError(content, '请填写申诉理由'),
        success: async result => {
          if (!result.confirm || !this._isPlayAccountCurrent() || session !== this._sessionKey()) return;
          try { await flow.submit(result.content); cyToast('已提交'); } catch (error) { if (this._isPlayAccountCurrent()) cyToast(error.message); }
        } });
    },
  };
  return api;
}

module.exports = { methods };
