'use strict';
const app = getApp();
const view = require('../utils/orient-score-view.js');
const modal = require('../../utils/modal.js');
const i18n = require('../../utils/i18n');
require('../i18n/memberOrient');
const tt = (k, p) => i18n.t('memberOrient', k, p);
const { createVerificationWorkflow } = require('../../utils/verification-readback.js');
const BASE = '/api/orient/scoring';
const ok = response => response && Number(response.code) === 200;

Page({
  data: { statusBarHeight: (app.globalData || {}).statusBarHeight || 20, navBarHeight: (app.globalData || {}).navBarHeight || 44,
    // PG-090:操作类型码映射中文,屏上不露编号与英文码
    kindLabels: { SYNC: '同步任务', SETTLE: '结算本局', APPEAL: '计分申诉', DISPUTE: '成绩争议', STORAGE: '本机记录' },
    state: 'loading', stateTitle: '', score: null, pending: null, busy: false,
    board: null, boardState: '', notice: '', form: '', reason: '', nodeId: '', entryId: '', formError: '', sessions: [], canChoose: false },
  onLoad(options) {
    i18n.attach(this, 'memberOrient');
    this.setData({ kindLabels: { SYNC: tt('kSYNC'), SETTLE: tt('kSETTLE'), APPEAL: tt('kAPPEAL'), DISPUTE: tt('kDISPUTE'), STORAGE: tt('kSTORAGE') } });
    this._scope = view.scope(options); this._epoch = 0; this._hidden = false; },
  onShow() { this._hidden = false; this.load(); },
  onHide() { this.suspend(); },
  onUnload() { this.suspend(); },
  suspend() {
    this._hidden = true; this._epoch += 1;
    this._confirming = false; this._recovering = false;
    if (this._workflow) this._workflow.destroy();
    this._workflow = null;
    this._identity = null;
    this.setData({ score: null, board: null, boardState: '', form: '', reason: '', nodeId: '', entryId: '', busy: false });
  },
  identity() { return { owner: view.id(app.getUserID()), auth: app.getAuthorization() }; },
  current(capture) {
    const now = this.identity();
    return !this._hidden && capture && capture.epoch === this._epoch
      && capture.owner === now.owner && capture.auth === now.auth;
  },
  capture() { return Object.assign({ epoch: this._epoch }, this.identity()); },
  load() {
    if (this._hidden) return;
    const identity = this.identity();
    const changed = !this._identity || this._identity.owner !== identity.owner || this._identity.auth !== identity.auth;
    if (this.data.busy && !changed) return;
    this._epoch += 1;
    this._recovering = false;
    if (!this._scope) { this.setData({ state: 'missing-param', stateTitle: tt('linkInvalid'), score: null }); return; }
    if (!identity.owner || !identity.auth) {
      if (this._workflow) this._workflow.destroy();
      this._workflow = null; this._identity = null;
      this.setData({ state: 'no-permission', stateTitle: tt('loginOwn'), score: null, form: '', reason: '', busy: false, pending: null, sessions: [] }); return;
    }
    if (changed) {
      if (this._workflow) this._workflow.destroy();
      this._workflow = createVerificationWorkflow({ storage: wx, requestIdentity: true, getOwner: () => this.identity().owner });
      this._identity = identity;
      this._sessionId = this._scope.sessionId;
      this._confirming = false;
      this.setData({ score: null, pending: null, form: '', reason: '', nodeId: '', entryId: '', notice: '', busy: false, sessions: [], canChoose: false });
    }
    const capture = this.capture();
    this.setData({ state: 'loading', board: null, boardState: '' });
    if (this._sessionId) this.readScore(capture);
    else this.readSessions(capture);
  },
  readSessions(capture) {
    if (!this._scope.topicId) { this.setData({ state: 'missing-param', stateTitle: tt('linkInvalid') }); return; }
    const data = { topicId: this._scope.topicId };
    if (this._scope.activityId) data.activityId = this._scope.activityId;
    app.sendRequest({ url: '/api/play/orient/session/current', method: 'GET', data, hideLoading: true,
      success: response => {
        if (!this.current(capture)) return;
        const sessions = ok(response) && view.sessions(response.data, this._scope);
        if (!sessions) { this.readFailure(response); return; }
        this.setData({ sessions, canChoose: sessions.length > 1 });
        if (!sessions.length) { this.setData({ state: 'empty', stateTitle: tt('noSessions'), score: null }); return; }
        if (sessions.length === 1) { this._sessionId = sessions[0].sessionId; this.readScore(capture); return; }
        this.setData({ state: 'choosing', score: null, pending: null, form: '', reason: '' });
      }, fail: (body, status) => { if (this.current(capture)) this.readFailure(body, status); },
      successStatusAbnormal: (body, status) => { if (this.current(capture)) this.readFailure(body, status); }
    });
  },
  chooseSession(event) {
    if (!this.current(Object.assign({ epoch: this._epoch }, this._identity || {}))) { this.load(); return; }
    const sessionId = view.id(event && event.currentTarget && event.currentTarget.dataset.sessionId);
    if (this._hidden || this.data.state !== 'choosing' || !this.data.sessions.some(row => row.sessionId === sessionId)) return;
    this._sessionId = sessionId; this._epoch += 1;
    this.setData({ state: 'loading', pending: null, board: null, boardState: '', notice: '', form: '', reason: '' });
    this.readScore(this.capture());
  },
  chooseAnother() {
    if (this.data.busy || this._confirming || !this._scope || this._scope.sessionId || !this._scope.topicId) return;
    this._sessionId = ''; this.load();
  },
  readScore(capture) {
    const target = Object.assign({}, this._scope, { sessionId: this._sessionId });
    app.sendRequest({ url: BASE + '/session/' + this._sessionId, method: 'GET', hideLoading: true,
      success: response => {
        if (!this.current(capture)) return;
        const score = ok(response) && view.normalize(response.data, target);
        if (!score) { this.readFailure(response); return; }
        this.setData({ state: 'ready', score });
        this.restorePending();
      },
      fail: (body, status) => { if (this.current(capture)) this.readFailure(body, status); },
      successStatusAbnormal: (body, status) => { if (this.current(capture)) this.readFailure(body, status); }
    });
  },
  loadLeaderboard() {
    if (this.data.state !== 'ready' || !this.data.score || this.data.boardState === 'loading') return;
    const capture = this.capture(), sessionId = this.data.score.sessionId;
    if (!this.current(capture) || !this._identity || this._identity.owner !== capture.owner || this._identity.auth !== capture.auth) {
      this.load(); return;
    }
    this.setData({ board: null, boardState: 'loading' });
    let finished = false;
    const finish = body => {
      if (finished || !this.current(capture)) return;
      finished = true;
      const board = ok(body) && view.leaderboard(body.data, sessionId);
      this.setData({ board: board || null, boardState: board ? 'ready' : 'error' });
    };
    app.sendRequest({ url: BASE + '/session/' + sessionId + '/leaderboard', method: 'GET', hideLoading: true,
      success: finish, fail: finish, successStatusAbnormal: finish });
  },
  readFailure(body, status) {
    const state = view.failure(body, status);
    this.setData({ state: state.kind, stateTitle: state.title, score: null, form: '', reason: '' });
  },
  restorePending() {
    const score = this.data.score;
    if (!score || !this._workflow) return;
    try {
      const pending = view.KINDS.map(kind => {
        const key = view.writeKey(this._identity.owner, score.sessionId, kind);
        const request = this._workflow.pendingRequest(key);
        return request && Object.assign({ kind, key }, request);
      }).filter(Boolean);
      this._pending = pending;
      this.setData({ pending: pending[0] || null });
      if (pending.length) this.recover();
    } catch (error) {
      this._pending = [];
      this.setData({ pending: { kind: 'STORAGE' }, notice: tt('nStorage') });
    }
  },
  recover() {
    if (this._recovering || this.data.busy || !this._pending || !this._pending.length) return;
    const pending = this._pending[0];
    if (!pending.requestId) {
      this.setData({ notice: tt('nManual') }); return;
    }
    const capture = this.capture(), sessionId = this.data.score && this.data.score.sessionId;
    if (!sessionId) return;
    this._recovering = true;
    const unknown = () => {
      if (!this.current(capture)) return;
      this._recovering = false;
      this.setData({ notice: tt('nNotFound') });
    };
    app.sendRequest({ url: BASE + '/receipt', method: 'GET', data: { kind: pending.kind, sessionId, idempotencyKey: pending.requestId }, hideLoading: true,
      success: response => {
        if (!this.current(capture)) return;
        this._recovering = false;
        if (!ok(response) && view.failure(response).kind !== 'offline') { this.readFailure(response); return; }
        if (!ok(response) || !view.receiptMatches(response.data, pending, capture.owner, sessionId)
            || !this._workflow.confirmRequest(pending.key, pending.requestId)) { unknown(); return; }
        this._pending.shift();
        this.setData({ pending: this._pending[0] || null, form: '', reason: '', entryId: '', nodeId: '',
          notice: pending.kind === 'SYNC' ? tt('nSyncOk') : pending.kind === 'SETTLE' ? tt('nSettleOk') : tt('nReceived') });
        if (this._pending.length) this.recover();
        else this.load();
      }, fail: (body, status) => {
        if (!this.current(capture)) return;
        this._recovering = false;
        if (view.failure(body, status).kind !== 'offline') { this.readFailure(body, status); return; }
        this.setData({ notice: tt('nStillConfirming') });
      }, successStatusAbnormal: (body, status) => {
        if (!this.current(capture)) return;
        if (view.failure(body, status).kind !== 'offline') { this._recovering = false; this.readFailure(body, status); return; }
        unknown();
      }
    });
  },
  requestManualReview() {
    const pending = this.data.pending, score = this.data.score;
    if (!pending || pending.requestId || !view.KINDS.includes(pending.kind) || !score
        || this.data.busy || this._confirming) return;
    const capture = this.capture(), sessionId = score.sessionId, kind = pending.kind;
    if (!this.current(capture) || !this._identity || this._identity.owner !== capture.owner || this._identity.auth !== capture.auth) {
      this.load(); return;
    }
    this._confirming = true;
    let confirmed = false;
    modal.show({ title: tt('mRecTitle'), content: tt('mRecContent'),
      confirmText: tt('mRecOk'), cancelText: tt('cancel'), success: result => {
        if (confirmed || !this.current(capture)) return;
        confirmed = true; this._confirming = false;
        if (!result.confirm) return;
        this.setData({ busy: true });
        let finished = false;
        const finish = body => {
          if (finished || !this.current(capture)) return;
          finished = true; this.setData({ busy: false });
          const row = body && body.data;
          if (ok(body) && row && view.id(row.id) && view.id(row.sessionId) === sessionId
              && view.id(row.memberId) === capture.owner && row.kind === kind && [0, 1].includes(row.status)) {
            this.load();
          } else this.setData({ notice: tt('nRecPending') });
        };
        app.sendRequest({ url: BASE + '/session/' + sessionId + '/recovery', method: 'POST', write: true,
          data: { kind }, header: { 'content-type': 'application/x-www-form-urlencoded' }, hideLoading: true,
          success: finish, fail: finish, successStatusAbnormal: finish });
      }, fail: () => { if (!confirmed && this.current(capture)) { confirmed = true; this._confirming = false; } }
    });
  },
  resumeSync() {
    const pending = this.data.pending, score = this.data.score;
    if (!pending || pending.kind !== 'SYNC' || !pending.requestId || !score
        || this.data.busy || this._recovering || this._confirming) return;
    const capture = this.capture(), sessionId = score.sessionId;
    if (!this.current(capture) || !this._identity || this._identity.owner !== capture.owner
        || this._identity.auth !== capture.auth) { this.load(); return; }
    this._confirming = true;
    let confirmed = false;
    modal.show({ title: tt('mResTitle'), content: tt('mResContent'),
      confirmText: tt('mResOk'), cancelText: tt('cancel'), success: result => {
        if (confirmed || !this.current(capture)) return;
        confirmed = true;
        this._confirming = false;
        if (!result.confirm) return;
        this.setData({ busy: true });
        let finished = false;
        const finish = (body, success) => {
          if (finished || !this.current(capture)) return;
          finished = true;
          this.setData({ busy: false });
          if (success && ok(body) && view.receiptMatches(body.data, pending, capture.owner, sessionId)
              && this._workflow.confirmRequest(pending.key, pending.requestId)) {
            this.setData({ pending: null, notice: tt('nSyncOk') });
            this.load();
          } else {
            this.setData({ notice: tt('nResPending') });
          }
        };
        app.sendRequest({ url: BASE + '/session/' + sessionId + '/sync', method: 'POST', write: true,
          data: { sessionId, idempotencyKey: pending.requestId },
          header: { 'content-type': 'application/x-www-form-urlencoded' }, hideLoading: true,
          success: body => finish(body, true), fail: body => finish(body, false),
          successStatusAbnormal: body => finish(body, false) });
      }, fail: () => { if (!confirmed && this.current(capture)) { confirmed = true; this._confirming = false; } }
    });
  },
  allowed(kind) {
    if (!this.current(Object.assign({ epoch: this._epoch }, this._identity || {}))) { this.load(); return false; }
    const score = this.data.score;
    return this.data.state === 'ready' && score && !this.data.busy && !this.data.pending && !this._confirming
      && ({ SYNC: score.canSync, SETTLE: score.canSettle, APPEAL: score.canAppeal, DISPUTE: score.canDispute })[kind];
  },
  sync() { this.confirmWrite('SYNC', {}); },
  settle() { this.confirmWrite('SETTLE', {}); },
  openAppeal(event) {
    if (!this.allowed('APPEAL')) return;
    const entryId = view.id(event && event.currentTarget && event.currentTarget.dataset.entryId);
    if (entryId && (!this.data.score.timeline.some(row => row.entryId === entryId && !row.appealPending))) return;
    this.setData({ form: 'APPEAL', reason: '', nodeId: '', entryId, formError: '' });
  },
  openDispute() { if (this.allowed('DISPUTE')) this.setData({ form: 'DISPUTE', reason: '', entryId: '', nodeId: '', formError: '' }); },
  onReasonInput(event) { if (!this.data.pending && !this.data.busy && !this._confirming) this.setData({ reason: event.detail.value, formError: '' }); },
  onNodeInput(event) { if (!this.data.pending && !this.data.busy && !this._confirming) this.setData({ nodeId: event.detail.value, formError: '' }); },
  closeForm() { if (!this.data.pending && !this.data.busy && !this._confirming) this.setData({ form: '', reason: '', nodeId: '', entryId: '' }); },
  submitReview() {
    const kind = this.data.form, reason = this.data.reason.trim();
    if (!['APPEAL', 'DISPUTE'].includes(kind) || !this.allowed(kind)) return;
    if (!reason || reason.length > 500) { this.setData({ formError: tt('eReason') }); return; }
    const data = { reason };
    if (kind === 'APPEAL') {
      if (this.data.entryId) data.entryId = this.data.entryId;
      else if (view.id(this.data.nodeId)) data.nodeId = view.id(this.data.nodeId);
      else { this.setData({ formError: tt('eTarget') }); return; }
      if (this.data.score.appeals.some(row => row.status === 0
          && (data.entryId ? row.entryId === data.entryId : row.nodeId === data.nodeId))) {
        this.setData({ formError: tt('eDup') }); return;
      }
    }
    this.confirmWrite(kind, data);
  },
  confirmWrite(kind, data) {
    if (!this.allowed(kind)) return;
    const capture = this.capture();
    this._confirming = true;
    const titles = { SYNC: tt('tSYNC'), SETTLE: tt('tSETTLE'), APPEAL: tt('tAPPEAL'), DISPUTE: tt('tDISPUTE') };
    modal.show({ title: titles[kind], content: kind === 'SETTLE' ? tt('cSETTLE')
      : kind === 'SYNC' ? tt('cSYNC') : tt('cReview') + data.reason,
    confirmText: tt('confirmSubmit'), cancelText: tt('cancel'), success: result => {
      this._confirming = false;
      if (this.current(capture) && result.confirm && this.allowed(kind)) this.write(kind, data);
    }, fail: () => { this._confirming = false; } });
  },
  write(kind, payload) {
    const sessionId = this.data.score.sessionId, owner = this._identity.owner;
    const key = view.writeKey(owner, sessionId, kind);
    this._epoch += 1;
    const capture = this.capture();
    this.setData({ busy: true, notice: '' });
    this._workflow.run(key, (done, identity) => {
      const pending = { kind, key, requestId: identity.requestId };
      const data = Object.assign({ sessionId, idempotencyKey: identity.requestId }, payload);
      const path = kind === 'SYNC' || kind === 'SETTLE' ? '/session/' + sessionId + '/' + kind.toLowerCase() : '/' + kind.toLowerCase();
      const finish = (body, status, channel) => {
        if (!this.current(capture)) return;
        const success = channel === 'success' && ok(body) && (kind === 'SYNC'
          ? view.precise(body.data) && body.data && view.id(body.data.sessionId) === sessionId && !!view.integer(body.data.totalCenti)
            && /^\d+$/.test(view.integer(body.data.added))
            && (body.data.state == null || view.receiptMatches(body.data, pending, owner, sessionId))
          : view.receiptMatches(body.data, pending, owner, sessionId, payload));
        done({ status: success ? 'success' : view.rejected(body, status) ? 'failed' : 'unknown', response: body, httpStatus: status });
      };
      return app.sendRequest({ url: BASE + path, method: 'POST', write: true, data,
        header: { 'content-type': 'application/x-www-form-urlencoded' }, hideLoading: true,
        success: body => finish(body, 200, 'success'), fail: (body, status) => finish(body, status, 'fail'),
        successStatusAbnormal: (body, status) => finish(body, status, 'abnormal') });
    }, result => {
      if (!this.current(capture)) return;
      this.setData({ busy: false });
      if (result.status === 'success') {
        this.setData({ form: '', reason: '', entryId: '', nodeId: '', notice: kind === 'SETTLE' ? tt('dSETTLE') : kind === 'SYNC' ? tt('dSYNC') : tt('dReview') });
        this.load();
      } else if (result.status === 'failed') {
        const state = view.failure(result.response, result.httpStatus);
        if (state.kind !== 'offline') this.readFailure(result.response, result.httpStatus);
        else this.setData({ notice: tt('nFail') });
      } else {
        this.setData({ notice: result.status === 'blocked' ? tt('nBlocked') : tt('nUnknown') });
        this.restorePending();
      }
    });
  },
  retry() { this.load(); },
  // 链接本身缺参时重读不会变,给「返回」(R11 p1 F-14)
  onStateCta() { if (this.data.state === 'missing-param') { wx.navigateBack({ fail() { wx.switchTab({ url: '/pages/member/index/index' }); } }); return; } this.retry(); },
  onPullDownRefresh() { this.load(); wx.stopPullDownRefresh(); }
});
