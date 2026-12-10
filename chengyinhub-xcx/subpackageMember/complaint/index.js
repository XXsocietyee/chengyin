const toast = require('../../utils/toast.js');
const { memberId, failureStatus, waitForInitialSession, recoverReadSession } = require('../../utils/session/login-reload.js');
const app = getApp();
const i18n = require('../../utils/i18n');
require('../i18n/memberComplaint');
const tt = (k, p) => i18n.t('memberComplaint', k, p);
function readAuthorization() {
  const value = typeof app.getAuthorization === 'function' ? app.getAuthorization() : app.globalData && app.globalData.authorization;
  return typeof value === 'string' ? value.trim() : '';
}

// 后端 /api/coop/complaint/report 仅信任 topicId + reason(过错方/垫付额/状态等一律客服后台设)。
// 投诉类型 / 联系方式后端无独立列,统一并入 reason 文本,避免信息静默丢失。
const COMPLAINT_TYPES = ['服务与履约', '费用与退款', '安全与纠纷', '虚假宣传', '其他'];

Page({
  data: {
    loading: true,
    errorMsg: '',
    topics: [],        // 可投诉对象 [{ id, name }]
    topicIndex: -1,
    types: COMPLAINT_TYPES,
    typeIndex: -1,
    pickerSheet: '',
    reason: '',
    contact: '',
    submitting: false,
    submitError: '',
    submitErrorKind: 'data',
    canSubmit: false,
    history: [],
    historyLoading: false,
    historyAccessError: '',
    historyError: '',
    readAccess: '',
    readLoginPending: false,
    readAccessMessage: '',
  },

  onLoad() {
    i18n.attach(this, 'memberComplaint');
    // 展示用类型名;提交进 reason 的类型仍用中文 COMPLAINT_TYPES(后台客服读)
    this.setData({ types: COMPLAINT_TYPES.map((_, i) => tt('type' + i)) });
    this._hidden = false;
    this.reloadReads();
  },

  onShow() {
    const resume = this._hidden;
    this._hidden = false;
    this._syncReadOwner();
    if (resume || this._pageReadIdentity !== this._readIdentity()) this.reloadReads();
  },

  onRetry() {
    if (this.data.readAccess === 'login') return this.loginToRead();
    this.reloadReads();
  },

  _readIdentity() { return memberId(app) + '|' + readAuthorization(); },

  _syncReadOwner() {
    const owner = memberId(app);
    const changed = owner && this._formOwner && owner !== this._formOwner;
    if (changed) {
      this._invalidateReads();
      this._loginEpoch = (this._loginEpoch || 0) + 1;
      this._loginPending = false;
      this.setData({ reason: '', contact: '', typeIndex: -1, topicIndex: -1, canSubmit: false,
        topics: [], history: [], pickerSheet: '', submitError: '', readAccess: '', errorMsg: '', readLoginPending: false });
    }
    if (owner) this._formOwner = owner;
    return !!changed;
  },

  _invalidateReads() {
    this._topicsEpoch = (this._topicsEpoch || 0) + 1;
    this._historyEpoch = (this._historyEpoch || 0) + 1;
    for (const task of [this._topicsTask, this._historyTask]) {
      if (task && typeof task.abort === 'function') task.abort();
    }
  },

  _showReadLogin(message) {
    this._invalidateReads();
    this.setData({ readAccess: 'login', readAccessMessage: message || tt('loginHint'),
      loading: false, errorMsg: '', topics: [], topicIndex: -1, canSubmit: false,
      history: [], historyLoading: false, historyAccessError: message || tt('loginHistory') });
  },

  _ensureReadSession() {
    if (this._hidden || this._unloaded) return false;
    this._syncReadOwner();
    if (!memberId(app) || !readAuthorization()) {
      this._showReadLogin();
      waitForInitialSession(this, app, this.reloadReads);
      return false;
    }
    return true;
  },

  reloadReads() {
    if (this._hidden || this._unloaded) return;
    this._syncReadOwner();
    this._pageReadIdentity = this._readIdentity();
    this.loadTopics();
    this.loadHistory();
  },

  loginToRead() {
    if (this._loginPending || this._hidden || this._unloaded) return;
    const epoch = this._loginEpoch = (this._loginEpoch || 0) + 1;
    const owner = memberId(app);
    this._loginPending = true;
    this.setData({ readLoginPending: true, readAccessMessage: '' });
    let pending;
    try { pending = owner && typeof app.reLogin === 'function' ? app.reLogin() : app.firstLogin(); }
    catch (error) {
      this._loginPending = false;
      this.setData({ readLoginPending: false, readAccess: 'login', readAccessMessage: tt('loginRetry') });
      return;
    }
    const finish = result => {
      if (epoch !== this._loginEpoch) return;
      this._loginPending = false;
      if (this._hidden || this._unloaded) return;
      this.setData({ readLoginPending: false });
      if (!result || result.ok !== true || !memberId(app) || !readAuthorization()
          || owner && owner !== memberId(app)
          || typeof result.isCurrentSession === 'function' && !result.isCurrentSession()) {
        this.setData({ readAccess: 'login', readAccessMessage: tt('loginRetry') });
        return;
      }
      this.reloadReads();
    };
    return Promise.resolve(pending).then(finish, () => finish(null));
  },

  _currentRead(kind, epoch, owner, authorization, res, statusCode) {
    if (this._hidden || this._unloaded || epoch !== this[kind]) return false;
    if (recoverReadSession(this, app, res, function (anonymous) {
      this._syncReadOwner();
      if (anonymous || !readAuthorization()) this._showReadLogin(app.getRequestErrorMessage(res, tt('loginHistory')));
      else this._invalidateReads();
    }, this.reloadReads, statusCode)) return false;
    if (owner !== memberId(app) || authorization !== readAuthorization()) return false;
    return true;
  },

  // R3-C04:导航条返回由页面接管。裸 cy-nav-bar 的内建 onBack 只在栈长 > 1 时 navigateBack,
  // 直达/reLaunch 进来时栈长为 1 ⇒ chevron 看得见、点不动(复拍 10 实证)。
  // 兜底页取同域姊妹页既有写法(mycanyu.js 同一句):会员中心是 tabBar 页,必须用 switchTab。
  onBack() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack({ delta: 1 });
      return;
    }
    wx.switchTab({ url: '/pages/member/index/index' });
  },

  // 可投诉对象 = 我已支付参与的主题。★ 判据在服务端,和受理口
  // /api/coop/complaint/report 读同一份(ICmsRegistrationService.selectComplainableTopics),
  // 前端只负责把 topicId/topicName 铺成下拉项,不再自己拼主题 id。
  //
  // 2026-08-18 换掉了原来的 /api/registration/list?owner_type=3:真库实测坐实它有两个缺陷 ——
  // ① 它末端会过「我参与的」列表的 7 天视觉收纳规则(filterEndedOverWeek),结束超过 7 天的主题
  //    直接从选择源消失,而受理口根本没有时间窗,投诉本就是事后行为;
  // ② 活动单(owner_type=2)既不挂 cmsTopic、registration.topic_id 又恒 null ⇒ 下面这段
  //    `t.id != null ? t.id : item.topicId` 两个来源全空,整行被丢掉,
  //    ③ 自由探索玩家(买活动票、活动 topic_id 指向主题)因此整条选不到对象。
  loadTopics() {
    if (!this._ensureReadSession()) return;
    const owner = memberId(app), authorization = readAuthorization();
    const epoch = this._topicsEpoch = (this._topicsEpoch || 0) + 1;
    const current = (res, statusCode) => this._currentRead('_topicsEpoch', epoch, owner, authorization, res, statusCode);
    const that = this;
    // L09-035:已有列表时静默重读,不切骨架
    this.setData({ loading: !(this.data.topics && this.data.topics.length), readAccess: '', errorMsg: '' });
    const finishLoadError = (res, fallback, statusCode) => {
      if (!current(res, statusCode)) return;
      const code = failureStatus(res, statusCode);
      if (code === 401 || code === 2) { this._showReadLogin(app.getRequestErrorMessage(res, tt('relogin'))); return; }
      if (code === 403) {
        this.setData({ loading: false, readAccess: 'denied', readAccessMessage: app.getRequestErrorMessage(res, tt('denied')),
          topics: [], topicIndex: -1, canSubmit: false });
        return;
      }
      that.setData({ loading: false, errorMsg: app.getRequestErrorMessage(res, fallback) });
    };
    this._topicsTask = app.sendRequest({
      hideLoading: true,
      silentError: true,
      url: '/api/coop/complaint/topics',
      method: 'POST',
      success(res) {
        if (!current(res)) return;
        if (res.code == 200 || res.code == '200') {
          const rows = res.data || [];
          // 服务端已经去过重、已经 fail-closed 过(反查不出主题的单不会下发);
          // 这里只兜一次 topicId 为空,不自己造兜底 id —— 投错对象会冻结别人的结算。
          const topics = rows
            .filter(function (item) { return item && item.topicId != null; })
            .map(function (item) {
              return { id: item.topicId, name: item.topicName || tt('unnamed') }; // PG-090:不露活动编号
            });
          // L09-035:重读后按「选中的活动 id」重新定位,不能沿用旧下标(会把投诉投到别的活动上)
          const prev = (that.data.topics || [])[that.data.topicIndex];
          const topicIndex = prev ? topics.findIndex(function (t) { return String(t.id) === String(prev.id); }) : -1;
          that.setData({ topics: topics, topicIndex: topicIndex, loading: false, errorMsg: '' }, () => that.refreshSubmitState());
        } else {
          finishLoadError(res, tt('loadFail'));
        }
      },
      successStatusAbnormal(res, statusCode) {
        finishLoadError(res, tt('expired'), statusCode);
      },
      fail(res, statusCode) {
        finishLoadError(res, tt('network'), statusCode);
      },
    });
  },

  loadHistory() {
    if (!this._ensureReadSession()) return;
    const owner = memberId(app), authorization = readAuthorization();
    if (owner !== this._historyOwner) this.setData({ history: [] });
    this._historyOwner = owner;
    const epoch = (this._historyEpoch || 0) + 1;
    this._historyEpoch = epoch;
    if (this._historyTask && typeof this._historyTask.abort === 'function') this._historyTask.abort();
    const current = (res, statusCode) => this._currentRead('_historyEpoch', epoch, owner, authorization, res, statusCode);
    this.setData({ historyLoading: true, historyAccessError: '', historyError: '' });
    // L09-105
    // 成功 / 失败分开走:只判一次当前读取;401 落登录,4xx 说不能查看,5xx / 网络 / 坏回包给一行失败提示(不再像「没有投诉」)
    const settle = (res, statusCode) => {
      if (!current(res, statusCode)) return;
      const code = Number(statusCode || res && (res.code || res.statusCode));
      if (code === 200 && Array.isArray(res.data) && !res.data.some(row => !row || typeof row !== 'object' || !row.id)) {
        // 服务端只返回本人进展字段；不推算责任、内部扣款或最终退款。
        const history = res.data.map(row => ({ id: row.id, topicName: row.topicName || '',
          statusText: row.statusText || '', reason: row.reason || '', handleNote: row.handleNote || '' }));
        this.setData({ history });
        return;
      }
      if (code === 401 || code === 2) { this._showReadLogin(app.getRequestErrorMessage(res, tt('relogin'))); return; }
      if ([400, 403, 422].indexOf(code) >= 0) {
        this.setData({ history: [], historyAccessError: (res && res.msg) || tt('historyDenied') });
        return;
      }
      this.setData({ historyError: tt('historyRetry') });
    };
    this._historyTask = app.sendRequest({
      hideLoading: true,
      silentError: true,
      url: '/api/coop/complaint/mine',
      method: 'POST',
      success: res => settle(res || {}),
      successStatusAbnormal: (res, statusCode) => settle(res || {}, statusCode),
      fail: (res, statusCode) => settle(res || {}, statusCode),
      complete: () => { if (current()) this.setData({ historyLoading: false }); },
    });
  },

  onHide() {
    this._hidden = true;
    this._loginEpoch = (this._loginEpoch || 0) + 1;
    this._loginPending = false;
    this._invalidateReads();
    this.setData({ loading: false, historyLoading: false, readLoginPending: false });
  },

  onUnload() { this.onHide(); this._unloaded = true; if (this._backTimer) { clearTimeout(this._backTimer); this._backTimer = null; } },

  openPickerSheet(e) {
    this.setData({ pickerSheet: e.currentTarget.dataset.picker || '' });
  },

  closePickerSheet() {
    this.setData({ pickerSheet: '' });
  },

  selectPickerOption(e) {
    const picker = e.currentTarget.dataset.picker;
    const index = Number(e.currentTarget.dataset.index);
    if (picker === 'topic') this.setData({ topicIndex: index, pickerSheet: '', submitError: '' }, () => this.refreshSubmitState());
    if (picker === 'type') this.setData({ typeIndex: index, pickerSheet: '', submitError: '' });
  },

  onReasonInput(e) {
    this.setData({ reason: e.detail.value || '', submitError: '' }, () => this.refreshSubmitState());
  },

  onContactInput(e) {
    this.setData({ contact: e.detail.value || '', submitError: '' });
  },

  refreshSubmitState() {
    const d = this.data;
    const canSubmit = d.topicIndex >= 0 && !!d.topics[d.topicIndex] && (d.reason || '').trim().length >= 5;
    if (canSubmit !== d.canSubmit) this.setData({ canSubmit });
  },

  submit() {
    if (this._syncReadOwner() || !this._ensureReadSession()) return;
    if (this.data.submitting) return;
    const d = this.data;
    if (d.topicIndex < 0 || !d.topics[d.topicIndex]) {
      toast(tt('pickEvent'));
      return;
    }
    const content = (d.reason || '').trim();
    if (content.length < 5) {
      toast(tt('min5'));
      return;
    }
    // 组装 reason:后端仅存 reason 单字段,把类型/联系方式并入,防信息丢失
    let reason = content;
    if (d.typeIndex >= 0) reason = '【' + COMPLAINT_TYPES[d.typeIndex] + '】' + reason;
    const contact = (d.contact || '').trim();
    if (contact) reason = reason + '\n联系方式：' + contact;

    const that = this;
    this.setData({ submitting: true, submitError: '', submitErrorKind: 'data' });
    // 后端 /api/coop/complaint/report 是 @RequestBody 端点,必须发 JSON;缺 header 会被当 urlencoded 导致投诉提交不上去
    app.sendRequest({
      hideLoading: true,
      silentError: true,
      url: '/api/coop/complaint/report',
      method: 'POST',
      data: JSON.stringify({ topicId: d.topics[d.topicIndex].id, reason: reason }),
      header: { 'Content-Type': 'application/json' },
      success(res) {
        if (res.code == 200 || res.code == '200') {
          toast.success(tt('submitted'));
          // R4-C04:原为裸 wx.navigateBack() —— 直达/reLaunch 进来时栈长为 1,提交成功后
          // 那一跳什么都不会发生,用户被留在已提交的表单上。复用 onBack() 的栈长兜底,
          // 让栈首也有出口(与导航条返回同一条路径,不再有两套返回语义)。
          // L09-036:计时器留住,卸载时清掉,避免离页后再触发返回
          that._backTimer = setTimeout(function () { that.onBack(); }, 1200);
        } else {
          that.setData({ submitting: false, submitError: res.msg || tt('submitFail'), submitErrorKind: 'data' });
        }
      },
      successStatusAbnormal(res) {
        that.setData({
          submitting: false,
          submitError: app.getRequestErrorMessage(res, tt('expired')),
          submitErrorKind: 'data',
        });
      },
      fail() {
        that.setData({ submitting: false, submitError: tt('network'), submitErrorKind: 'network' });
      },
    });
  },
});
