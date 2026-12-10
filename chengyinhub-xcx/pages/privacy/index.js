const toast = require('../../utils/toast.js');
const modal = require('../../utils/modal.js');
const { VERSIONS } = require('../../utils/compliance/usage-consent.js');
const app = getApp();
const presencePrivacy = require('../../utils/roam-presence-privacy.js');
const bgTracker = require('../../utils/location/bg-tracker.js');
const { reader, sameReader } = require('../../utils/user-character.js');
const i18n = require('../../utils/i18n.js');
i18n.register('privacy', require('./i18n/privacy.js'));
const tr = (key) => i18n.t('privacy', key);

// OR-042:本人媒体行显示上传日期。服务端 createdAt 可能是毫秒数、ISO 串或「yyyy-MM-dd HH:mm:ss」;读不出就不显示。
function uploadTimeText(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:[ ]|$)/.test(value)) return value.slice(0, 10);
  const date = new Date(typeof value === 'number' ? value : String(value));
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => (n < 10 ? '0' : '') + n;
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

Page({
  _mediaBeforeId: '',
  _failedAction: '',
  data: {
    submitting: false,
    homeCityBusy: false,
    homeCityError: '',
    mediaRows: [],
    mediaLoading: false,
    mediaHasMore: false, mediaOpen: false, // 设置态「我的待审媒体」默认收起
    mediaBusyId: '',
    mediaError: '',
    mediaAuthRequired: false,
    mediaAccessDenied: false,
    mediaPreviewUrl: '',
    mediaPreviewType: '',
    presenceError: '',

    serviceAgreed: false, // 进入弹窗:一行勾选同意两份文件后才能点「同意并继续」
    showServiceSheet: false,
    submitError: '',
    roamCollectionText: '',
    pendingAuthorization: false,
  },

  onLoad() {
    i18n.attach(this, 'privacy', { onLang: () => this.syncRoamCollection() });
    this.setData({ pendingAuthorization: app.hasPendingPrivacyAuthorization() });
  },

  onShow() {
    this._roamRevokeHidden = false;
    if (this._roamRevokeReader && (this._roamRevokeInFlight || ['revoke', 'stop'].indexOf(this._failedAction) >= 0)
        && !sameReader(app, this._roamRevokeReader)) {
      this._roamRevokeEpoch = (this._roamRevokeEpoch || 0) + 1;
      this._roamRevokeReader = null;
      this._roamRevokeInFlight = false;
      this._failedAction = '';
      this.setData({ submitting: false, submitError: '' });
    } else if (this._roamRevokeInFlight) {
      this._roamRevokeEpoch = (this._roamRevokeEpoch || 0) + 1;
      this._roamRevokeInFlight = false;
      const stopped = bgTracker.stopState() === 'confirmed';
      this._failedAction = this._roamAuditConfirmed ? (stopped ? '' : 'stop') : 'revoke';
      this.setData({ submitting: false,
        submitError: this._roamAuditConfirmed ? (stopped ? '' : tr('stopUnconfirmed'))
          : stopped ? tr('stoppedRecordPending') : tr('stopAndRecordPending') });
    }
    this.syncRoamCollection();
    this._homeCityConsentEpoch = (this._homeCityConsentEpoch || 0) + 1;
    this.setData({ homeCityBusy: false, homeCityError: '' });
    this._mediaHidden = false;
    if (this._presenceFlight != null && this._presenceFlight !== (this._presenceEpoch || 0)) {
      this._presenceFlight = null;
      this.setData({ submitting: false });
    }
    // L10-044:收起时不读。换了账号才丢掉上一份;同一趟离开再回来留着已读的行,不在 onShow 重拉。
    const held = this._mediaRowsScope;
    const now = this.mediaScope();
    if (held && (held.owner !== now.owner || held.token !== now.token)) {
      this.clearMediaState();
      this._mediaHidden = false;
    }
    if (!this.data.pendingAuthorization && this.data.mediaOpen && !this._mediaVisitLoaded) this.loadOwnMedia();
  },
  onHide() { this.invalidateRoamRevoke(); this.retainMediaAcrossHide(); this.releasePresenceRequest(); },
  // 离开或新一次关闭都作废在途回包。转圈在离开时解开，不留给迟到的成功/失败回调。
  releasePresenceRequest() {
    this._presenceEpoch = (this._presenceEpoch || 0) + 1;
    if (this._presenceFlight == null) return;
    this._presenceFlight = null;
    this.setData({ submitting: false });
  },

  invalidateRoamRevoke() {
    this._roamRevokeHidden = true;
    this._roamRevokeEpoch = (this._roamRevokeEpoch || 0) + 1;
  },

  clearMediaState() {
    this._mediaHidden = true;
    this._mediaEpoch = (this._mediaEpoch || 0) + 1;
    this._mediaVisitLoaded = false;
    if (this._mediaDownload && this._mediaDownload.abort) this._mediaDownload.abort();
    this._mediaDownload = null;
    this._mediaRowsScope = null;
    this._mediaBeforeId = '';
    this.setData({ mediaRows: [], mediaLoading: false, mediaHasMore: false, mediaBusyId: '', mediaError: '', mediaPreviewUrl: '', mediaPreviewType: '' });
  },
  // 同一趟里离开页面:作废在途回包和本人预览链接,已读列表留下次回来接着看。
  retainMediaAcrossHide() {
    this._mediaHidden = true;
    this._mediaEpoch = (this._mediaEpoch || 0) + 1;
    if (this._mediaDownload && this._mediaDownload.abort) this._mediaDownload.abort();
    this._mediaDownload = null;
    if (this._mediaRowsScope) {
      this._mediaRowsScope = {
        epoch: this._mediaEpoch,
        owner: this._mediaRowsScope.owner,
        token: this._mediaRowsScope.token
      };
    }
    this.setData({ mediaLoading: false, mediaBusyId: '', mediaPreviewUrl: '', mediaPreviewType: '' });
  },
  mediaScope() {
    return { epoch: this._mediaEpoch || 0, owner: String(app.getUserID ? app.getUserID() || '' : ''),
      token: app.getAuthorization ? app.getAuthorization() || '' : '' };
  },
  mediaScopeLive(scope) {
    const now = this.mediaScope();
    return !this._mediaHidden && scope.epoch === now.epoch && scope.owner === now.owner && scope.token === now.token;
  },
  requestOwnMedia(url, method, scope, done) {
    let settled = false;
    const receive = (res, status) => {
      if (settled) return;
      if (!this.mediaScopeLive(scope)) {
        if (!this._mediaHidden && scope.epoch === (this._mediaEpoch || 0)) {
          this.clearMediaState(); this._mediaHidden = false;
          this.setData({ mediaAuthRequired: !Number(this.mediaScope().owner) || !this.mediaScope().token });
        }
        return;
      }
      settled = true;
      const code = Number(status == null ? res && res.code : status);
      if (code === 401 || code === 2 || code === 403) {
        this._mediaEpoch = (this._mediaEpoch || 0) + 1;
        this._mediaBeforeId = '';
        this.setData({ mediaRows: [], mediaLoading: false, mediaHasMore: false, mediaBusyId: '', mediaPreviewUrl: '', mediaPreviewType: '',
          mediaAuthRequired: code !== 403, mediaAccessDenied: code === 403,
          mediaError: code === 403 ? tr('mediaNoAccess') : tr('mediaLogin') });
        return;
      }
      done(res && Number(res.code) === 200 ? null : new Error(tr('mediaLoadFail')), res && res.data);
    };
    try { app.sendRequest({ url, method, hideLoading: true, silentError: true,
      success: receive, fail: (res, status) => {
        receive(res, status);
        if (this.mediaScopeLive(scope)) this.setData({ mediaError: tr('mediaReqFail') });
      } }); }
    catch (error) { receive({ code: 500 }); }
  },
  loadOwnMedia() {
    const scope = this.mediaScope();
    if (this._mediaHidden || this.data.pendingAuthorization) return;
    this._mediaEpoch = (this._mediaEpoch || 0) + 1;
    scope.epoch = this._mediaEpoch;
    if (!Number(scope.owner) || !scope.token) {
      this._mediaVisitLoaded = false;
      this._mediaBeforeId = '';
      this.setData({ mediaRows: [], mediaLoading: false, mediaHasMore: false, mediaAuthRequired: true, mediaAccessDenied: false });
      return;
    }
    this._mediaVisitLoaded = false;
    this._mediaBeforeId = '';
    this.setData({ mediaRows: [], mediaLoading: true, mediaHasMore: false, mediaError: '', mediaAuthRequired: false, mediaAccessDenied: false,
      mediaPreviewUrl: '', mediaPreviewType: '' });
    this.requestOwnMedia('/api/media/asset/list', 'GET', scope, (error, rows) => {
      this.receiveOwnMediaPage(error, rows, false, '', scope);
    });
  },
  validMediaId(id) {
    const value = String(id);
    return /^[1-9][0-9]{0,18}$/.test(value) && (value.length < 19 || value <= '9223372036854775807');
  },
  mediaIdBefore(id, cursor) {
    return id.length < cursor.length || (id.length === cursor.length && id < cursor);
  },
  receiveOwnMediaPage(error, rows, append, cursor, scope) {
    if (error || !Array.isArray(rows) || rows.length > 50 || rows.some((row, index) => {
      const id = String(row && row.assetId);
      return !row || (typeof row.assetId === 'number' && !Number.isSafeInteger(row.assetId)) || !this.validMediaId(id) || !['HOLD', 'APPROVED', 'REJECTED', 'UNAVAILABLE'].includes(row.reviewState)
        || (append && !this.mediaIdBefore(id, cursor)) || (index > 0 && !this.mediaIdBefore(id, String(rows[index - 1].assetId)));
    })) {
      this.setData({ mediaLoading: false, mediaError: tr('mediaListFail') }); return;
    }
    this._mediaRowsScope = scope;
    this._mediaVisitLoaded = true;
    const labels = { HOLD: tr('stHold'), APPROVED: tr('stApproved'), REJECTED: tr('stRejected'), UNAVAILABLE: tr('stUnavailable') };
    const types = { IMAGE: tr('tImage'), AUDIO: tr('tAudio'), MODEL3D: tr('tModel') };
    const mapped = rows.map(row => ({ assetId: String(row.assetId), reviewState: row.reviewState,
      reviewReason: String(row.reviewReason || ''), stateLabel: labels[row.reviewState], typeLabel: types[row.mediaType] || tr('tMedia'),
      mediaType: row.mediaType, uploadTimeText: uploadTimeText(row.createdAt) }));
    this._mediaBeforeId = mapped.length ? mapped[mapped.length - 1].assetId : cursor;
    this.setData({ mediaLoading: false, mediaRows: append ? this.data.mediaRows.concat(mapped) : mapped,
      mediaHasMore: rows.length === 50 });
  },
  loadOlderMedia() {
    if (this._mediaHidden || this.data.pendingAuthorization || this.data.mediaLoading || this.data.mediaBusyId
        || !this.data.mediaHasMore || !this.validMediaId(this._mediaBeforeId)) return;
    if (!this._mediaRowsScope || !this.mediaScopeLive(this._mediaRowsScope)) {
      this.clearMediaState(); this._mediaHidden = false; this.loadOwnMedia(); return;
    }
    const scope = this.mediaScope();
    if (!Number(scope.owner) || !scope.token) { this.clearMediaState(); this._mediaHidden = false; this.setData({ mediaAuthRequired: true }); return; }
    const cursor = this._mediaBeforeId;
    this.setData({ mediaLoading: true, mediaError: '' });
    this.requestOwnMedia('/api/media/asset/list?beforeId=' + encodeURIComponent(cursor), 'GET', scope, (error, rows) => {
      this.receiveOwnMediaPage(error, rows, true, cursor, scope);
    });
  },
  onMediaLogin() {
    if (this._mediaLoginPending) return;
    const epoch = this._mediaEpoch || 0;
    this._mediaLoginPending = true;
    let login;
    try { login = Number(app.getUserID()) > 0 ? app.reLogin() : app.firstLogin(); }
    catch (error) { this._mediaLoginPending = false; return; }
    Promise.resolve(login).then(result => {
      this._mediaLoginPending = false;
      if (!this._mediaHidden && epoch === (this._mediaEpoch || 0) && !(result && result.ok === false)) this.loadOwnMedia();
    }).catch(() => { this._mediaLoginPending = false; });
  },
  ownMediaFromEvent(event) {
    const id = String(event && event.currentTarget && event.currentTarget.dataset.id || '');
    return this.data.mediaRows.find(row => row.assetId === id);
  },
  retryOwnMedia(event) {
    const row = this.ownMediaFromEvent(event);
    if (!row || this.data.mediaBusyId || !['REJECTED', 'UNAVAILABLE'].includes(row.reviewState)) return;
    const scope = this.mediaScope();
    this.setData({ mediaBusyId: row.assetId, mediaError: '' });
    this.requestOwnMedia('/api/media/asset/' + row.assetId + '/retry', 'POST', scope, (error, result) => {
      this.setData({ mediaBusyId: '' });
      if (error || !result || result.reviewState !== 'HOLD') { this.setData({ mediaError: tr('resubmitFail') }); return; }
      this.loadOwnMedia();
    });
  },
  checkOwnMedia(event) {
    const row = this.ownMediaFromEvent(event);
    if (!row || this.data.mediaBusyId) return;
    const scope = this.mediaScope();
    this.setData({ mediaBusyId: row.assetId, mediaError: '' });
    this.requestOwnMedia('/api/media/asset/' + row.assetId, 'GET', scope, (error, result) => {
      this.setData({ mediaBusyId: '' });
      if (error || !result || !['HOLD', 'APPROVED', 'REJECTED', 'UNAVAILABLE'].includes(result.reviewState)) {
        this.setData({ mediaError: tr('statusFail') }); return;
      }
      this.loadOwnMedia();
    });
  },
  previewOwnMedia(event) {
    const row = this.ownMediaFromEvent(event);
    if (!row || this.data.mediaBusyId) return;
    const scope = this.mediaScope();
    this.setData({ mediaBusyId: row.assetId, mediaError: '', mediaPreviewUrl: '', mediaPreviewType: '' });
    this.requestOwnMedia('/api/media/asset/' + row.assetId + '/preview', 'GET', scope, (error, result) => {
      this.setData({ mediaBusyId: '' });
      const url = result && result.authorPreviewUrl;
      if (error || typeof url !== 'string' || !/^https?:\/\//.test(url)) {
        this.setData({ mediaError: tr('previewLoadFail') }); return;
      }
      this.setData({ mediaPreviewUrl: url, mediaPreviewType: row.mediaType });
    });
  },
  mediaPreviewFailed() {
    if (this._mediaHidden) return;
    this.setData({ mediaPreviewUrl: '', mediaPreviewType: '', mediaError: tr('previewFail') });
  },
  rotateMediaModel() {
    const viewer = this.selectComponent('#authorMediaModel');
    if (viewer && typeof viewer.rotate === 'function') viewer.rotate();
  },
  closeMediaPreview() { this.setData({ mediaPreviewUrl: '', mediaPreviewType: '' }); }, toggleMediaPanel() {
    const open = !this.data.mediaOpen;
    this.setData({ mediaOpen: open });
    // L10-044:第一次展开才读;这一趟已经读过就留着
    if (open && !this.data.pendingAuthorization && !this._mediaVisitLoaded && !this.data.mediaLoading) this.loadOwnMedia();
  },
  copyApprovedMedia(event) {
    const row = this.ownMediaFromEvent(event);
    if (!row || row.reviewState !== 'APPROVED' || this.data.mediaBusyId) return;
    const scope = this.mediaScope();
    this.setData({ mediaBusyId: row.assetId, mediaError: '' });
    this.requestOwnMedia('/api/media/asset/' + row.assetId, 'GET', scope, (error, result) => {
      this.setData({ mediaBusyId: '' });
      if (error || !result || result.reviewState !== 'APPROVED' || typeof result.url !== 'string' || !/^https?:\/\//.test(result.url)) {
        this.setData({ mediaError: tr('linkUnavailable') }); return;
      }
      wx.setClipboardData({ data: result.url });
    });
  },

  // ⚠️ 这是一个「伪弹窗」——它是被 navigateTo 压进来的独立页面,不是页内组件。
  // 后果:页面上那个「待决策态不给关闭叉号」的强制闸只挡得住叉号,挡不住**系统返回**
  // (左滑 / 物理返回键 / 微信胶囊返回)。系统退页时既不走 onClose 也不走同意按钮,
  // 于是 app._privacyResolvers 里的 resolve 一个都不会被调用 ⇒ 那个 Promise 永不 settle
  // ⇒ 之后所有需要隐私授权的接口静默挂起,无报错无提示。
  // 页内真弹窗没有这个出口,所以不存在这个洞;在迁成真弹窗之前,这里必须兜底。
  onUnload() {
    this.invalidateRoamRevoke();
    this.clearMediaState();
    this.releasePresenceRequest();
    if (!app.hasPendingPrivacyAuthorization()) return;
    // 用户用系统返回离开了授权闸 = 没有作出同意。按「不同意」结算,让调用方拿到确定结果,
    // 而不是永远等下去。不同意不是猜测,是这个动作唯一安全的解释。
    app.declineUsageConsent();
    app.resolvePrivacyAuthorization({ event: 'disagree', reason: 'page_unload' });
  },

  // 撤回态弹窗右上角关闭:等价于原来 cy-nav-bar 默认返回箭头的行为,不触发任何同意/撤回记录
  onClose() {
    wx.navigateBack({
      fail() { wx.reLaunch({ url: '/pages/shezhi/shezhi' }); },
    });
  },

  toggleService(event) { this.setData({ serviceAgreed: !!event.detail.value.length }); },
  openService() { this.setData({ showServiceSheet: true }); },
  closeService() { this.setData({ showServiceSheet: false }); },
  openPrivacyContract() {
    wx.openPrivacyContract({
      fail() {
        toast(tr('privacyUnavailable'));
      },
    });
  },

  agreePrivacy(event) {
    if (this.data.submitting) return;
    this._lastPrivacyButtonId = event && event.detail && event.detail.buttonId;
    this._failedAction = '';
    this.setData({ submitting: true, submitError: '' });
    app.agreeUsageConsent(event, this.data.serviceAgreed).then(() => {
      wx.navigateBack({
        fail() { wx.switchTab({ url: '/pages/index/index' }); },
      });
    }).catch(() => {
      // F-L5C-10:同 cy-privacy-gate —— 本机已记下明确同意时,留痕待登录后自动补传,不把用户卡在本页。
      if (app.getUsageConsent && app.getUsageConsent().granted()) {
        toast(tr('agreedOffline'));
        wx.navigateBack({
          fail() { wx.switchTab({ url: '/pages/index/index' }); },
        });
        return;
      }
      this._failedAction = 'agree';
      this.setData({
        submitting: false,
        submitError: tr('consentFail'),
      });
    });
  },

  disagreePrivacy() {
    // 防重复:按钮收编 cy-btn 后视觉 disabled 不拦点击,提交中须早退(原靠原生 <button disabled> 拦)
    if (this.data.submitting) return;
    app.declineUsageConsent();
    app.resolvePrivacyAuthorization({ event: 'disagree' });
    wx.navigateBack({
      fail() { wx.switchTab({ url: '/pages/index/index' }); },
    });
  },

  enableHomeCityLocation() { this.setHomeCityLocation(true); },
  disableHomeCityLocation() { this.setHomeCityLocation(false); },
  setHomeCityLocation(enabled) {
    if (this._mediaHidden || this.data.pendingAuthorization || this.data.homeCityBusy || this.data.submitting) return;
    const scope = this.mediaScope();
    if (!(Number(scope.owner) > 0) || !scope.token || scope.token === 'dev-token') {
      this.setData({ homeCityError: tr('loginForHomeCity') }); return;
    }
    const epoch = this._homeCityConsentEpoch || 0;
    const current = () => {
      const now = this.mediaScope();
      return !this._mediaHidden && !this.data.pendingAuthorization
        && epoch === (this._homeCityConsentEpoch || 0)
        && scope.owner === now.owner && scope.token === now.token;
    };
    const finish = () => {
      if (!this._mediaHidden && epoch === (this._homeCityConsentEpoch || 0)) this.setData({ homeCityBusy: false });
    };
    const failed = () => {
      if (current()) this.setData({ homeCityError: tr('homeCityNotSaved') });
      finish();
    };
    const eventType = enabled ? 'AGREE' : 'REVOKE';
    const save = () => {
      Promise.resolve().then(() => {
        if (!current()) return null;
        return app.recordConsent({ docType: 'privacy_policy', scene: 'home_city_location', eventType });
      }).then(saved => {
        if (!current()) return;
        const row = saved && saved.response && saved.response.data;
        if (!row || !saved.response || Number(saved.response.code) !== 200
            || typeof saved.requestId !== 'string' || !saved.requestId.trim() || saved.requestId !== row.requestId
            || row.scopeType != null || row.scopeId != null
            || row.docType !== 'privacy_policy' || row.scene !== 'home_city_location'
            || row.docVersion !== VERSIONS.privacy_policy || row.eventType !== eventType) {
          throw new Error('首页定位同意记录未完成');
        }
        toast(enabled ? tr('homeCityOn') : tr('homeCityOff'));
      }).catch(failed).finally(finish);
    };
    this.setData({ homeCityBusy: true, homeCityError: '' });
    if (!enabled) { save(); return; }
    try {
      modal.show({
        title: tr('homeCityTitle'),
        content: tr('homeCityBody'),
        confirmText: tr('agreeLocate'),
        cancelText: tr('notLocate'),
        success: result => { if (result.confirm && current()) save(); else finish(); },
        fail: failed,
      });
    } catch (error) { failed(); }
  },

  disablePresenceSharing() {
    if (this._mediaHidden || this.data.submitting) return;
    const epoch = this._presenceEpoch = (this._presenceEpoch || 0) + 1;
    this._presenceFlight = epoch;
    const live = () => !this._mediaHidden && epoch === (this._presenceEpoch || 0);
    this.setData({ submitting: true, presenceError: '' });
    presencePrivacy.setSharing(app, null, false)
      .then(() => { if (live()) toast(tr('presenceOff')); })
      .catch(() => { if (live()) this.setData({ presenceError: tr('presenceOffFail') }); })
      .finally(() => {
        if (!live()) return;
        this._presenceFlight = null;
        this.setData({ submitting: false });
      });
  },

  // PC-168:只读本机按用途的持有状态(bg-tracker),不改撤回核心(#439)。
  syncRoamCollection() {
    const text = bgTracker.stopState() === 'failed' ? tr('stopUnconfirmed')
      : bgTracker.stopState() === 'stopping' ? tr('stopping')
      : bgTracker.hasOwner('roam') ? tr('roamCollecting')
      : bgTracker.isRunning() ? tr('roamStoppedOthers')
        : tr('roamNotCollecting');
    this.setData({ roamCollectionText: text });
  },

  withdrawRoamLocationConsent() {
    if (this.data.submitting) return;
    this._failedAction = '';
    this.setData({ submitting: true, submitError: '' });
    const captured = this._roamRevokeReader = reader(app);
    this._roamAuditConfirmed = false;
    this._roamRevokeInFlight = true;
    const epoch = this._roamRevokeEpoch = (this._roamRevokeEpoch || 0) + 1;
    const current = () => !this._roamRevokeHidden && epoch === this._roamRevokeEpoch
      && sameReader(app, captured);
    // 撤回先作用于本机用途；审计失败仍由 consent-client 保留原账号/requestId 补传。
    const stop = bgTracker.revoke('roam');
    this.syncRoamCollection();
    let audit;
    try {
      audit = current() ? app.recordConsent({ docType: 'privacy_policy', scene: 'roam_location', eventType: 'REVOKE' })
        : Promise.reject(new Error('账号已变化'));
    } catch (error) { audit = Promise.reject(error); }
    const recordedAudit = Promise.resolve(audit).then(() => {
      if (this._roamRevokeReader === captured && sameReader(app, captured)) this._roamAuditConfirmed = true;
      return true;
    }, () => false);
    Promise.all([stop, recordedAudit]).then(([stopped, recorded]) => {
      if (!current()) return;
      this.syncRoamCollection();
      if (!stopped || !stopped.ok) {
        this._failedAction = recorded ? 'stop' : 'revoke';
        this.setData({
          submitError: recorded ? tr('withdrawnStopPending')
            : tr('stopAndRecordPending') });
      } else if (!recorded) {
        this._failedAction = 'revoke';
        this.setData({ submitError: tr('stoppedRecordPending') });
      } else {
        toast(tr('roamWithdrawn'));
        this._failedAction = '';
        this.setData({ submitError: '' });
      }
    }).finally(() => {
      if (current()) {
        this._roamRevokeInFlight = false;
        this.setData({ submitting: false });
      }
    });
  },

  retryRoamNativeStop() {
    const captured = this._roamRevokeReader;
    if (!captured || !sameReader(app, captured)) return;
    const epoch = this._roamRevokeEpoch = (this._roamRevokeEpoch || 0) + 1;
    const current = () => !this._roamRevokeHidden && epoch === this._roamRevokeEpoch && sameReader(app, captured);
    this._roamRevokeInFlight = true;
    this.setData({ submitting: true, submitError: '' });
    bgTracker.retryStop().then(result => {
      if (!current()) return;
      this.syncRoamCollection();
      this._failedAction = result.ok ? '' : 'stop';
      this.setData({ submitError: result.ok ? '' : tr('stopStillPending') });
    }).finally(() => { if (current()) { this._roamRevokeInFlight = false; this.setData({ submitting: false }); } });
  },

  retrySubmit() {
    if (this.data.submitting) return;
    if (this._failedAction === 'agree') {
      this.agreePrivacy({ detail: { buttonId: this._lastPrivacyButtonId } });
      return;
    }
    if (this._failedAction === 'stop') this.retryRoamNativeStop();
    else if (this._failedAction === 'revoke') this.withdrawRoamLocationConsent();
  },
});
