// cy-privacy-sheet · 隐私与定位设置的半屏弹窗(从设置页发起,不再整页跳走)
//
// ⚠️ 只承接「设置」这一路:说明 + 官方指引入口 + 使用数据 / 照片识别开关 + 撤回漫游定位同意。
//    微信隐私授权待决策那一路(原生 <button open-type="agreePrivacyAuthorization">)
//    仍留在 pages/privacy 路由页 —— wx.onNeedPrivacyAuthorization 回调靠 navigateTo
//    压那一页,而且那个原生按钮不能收编成普通 view,搬进弹窗会让授权彻底失效。
//    故 pages/privacy 路由页保留不删。
const toast = require('../../../../utils/toast.js');
const app = getApp();
const { reader, sameReader } = require('../../../../utils/user-character.js');
const presencePrivacy = require('../../../../utils/roam-presence-privacy.js');
const bgTracker = require('../../../../utils/location/bg-tracker.js');
const { FEATURES: SEPARATE_CONSENTS } = require('../../../../utils/compliance/separate-consent.js');
const PHOTO = SEPARATE_CONSENTS.photo;

Component({
  options: { multipleSlots: true },
  properties: {
    show: { type: Boolean, value: false },
    theme: { type: String, value: 'player' },
  },
  data: {
    submitting: false, submitError: '', presenceError: '',
    // 使用数据开关(/api/privacy/analytics/state 与 /set,docs/api/analytics-opt-out.md):
    // 开关只显示服务端已保存的值;读取或保存中禁用,失败时保持已保存的值并在下面给一句短错误。
    usageKnown: false, usageEnabled: false, usageBusy: false, usageError: '',
    // 照片识别(单独同意 photo_model_processing / object_photo):最新记录是 AGREE 且为服务端当前版本才算开。
    // 与使用数据开关各自计代、各自忙/错,互不阻塞。
    photoKnown: false, photoEnabled: false, photoBusy: false, photoError: '',
  },
  observers: {
    show(value) { if (value) { this.loadUsageData(); this.loadPhotoConsent(); } },
  },
  lifetimes: {
    attached() { this._privacyHidden = false; this.setData({ submitting: false }); },
    detached() { this.invalidatePrivacyAction(); },
  },
  pageLifetimes: {
    hide() { this.invalidatePrivacyAction(); },
    show() { this._privacyHidden = false; this.setData({ submitting: false }); },
  },
  methods: {
    invalidatePrivacyAction() {
      this._privacyHidden = true;
      this._privacyActionEpoch = (this._privacyActionEpoch || 0) + 1;
      this._usageEpoch = (this._usageEpoch || 0) + 1;
      this._photoEpoch = (this._photoEpoch || 0) + 1;
      if (this.data.submitting) this.setData({ submitting: false });
      if (this.data.usageBusy) this.setData({ usageBusy: false });
      if (this.data.photoBusy) this.setData({ photoBusy: false });
    },
    // 使用数据请求单独计代:与撤回/位置分享互不作废;离页、换账号后迟到的回包一律丢弃。
    usageCurrent() {
      const captured = reader(app);
      const epoch = this._usageEpoch = (this._usageEpoch || 0) + 1;
      return () => !this._privacyHidden && epoch === this._usageEpoch && sameReader(app, captured);
    },
    usageRequest(url, data, failure) {
      if (!app || typeof app.sendRequest !== 'function') return;
      const current = this.usageCurrent();
      this.setData({ usageBusy: true, usageError: '' });
      const failed = () => { if (current()) this.setData({ usageBusy: false, usageError: failure }); };
      app.sendRequest({
        hideLoading: true,
        silentError: true,
        url,
        method: 'POST',
        data: JSON.stringify(data || {}),
        header: { 'Content-Type': 'application/json' },
        success: (res) => {
          if (!current()) return;
          // 没登录:服务端没有这个人的开关,不显示开关也不报错。
          if (res && res.errorCode === 'ANALYTICS_LOGIN_REQUIRED') {
            this.setData({ usageKnown: false, usageBusy: false, usageError: '' });
            return;
          }
          const saved = res && (res.code === 200 || res.code === '200') && res.data && typeof res.data.enabled === 'boolean';
          if (!saved) { failed(); return; }
          this.setData({ usageKnown: true, usageEnabled: res.data.enabled, usageBusy: false, usageError: '' });
        },
        fail: failed,
      });
    },
    loadUsageData() {
      if (this.data.usageBusy) return;
      this.usageRequest('/api/privacy/analytics/state', null, '使用数据设置读取失败');
    },
    onUsageDataChange(e) {
      const wanted = !!(e && e.detail && e.detail.value === true);
      const saved = this.data.usageEnabled;
      // 原生开关已经自己翻了:先放回已保存的值,服务端确认后才显示新值。
      this.setData({ usageEnabled: saved });
      if (this.data.usageBusy || !this.data.usageKnown || wanted === saved) return;
      this.usageRequest('/api/privacy/analytics/set', { enabled: wanted }, '使用数据设置未保存，请重试');
    },
    photoCurrent() {
      const captured = reader(app);
      const epoch = this._photoEpoch = (this._photoEpoch || 0) + 1;
      return () => !this._privacyHidden && epoch === this._photoEpoch && sameReader(app, captured);
    },
    loadPhotoConsent() {
      if (this.data.photoBusy || !app || typeof app.sendRequest !== 'function') return;
      // 没登录:没有本人的同意记录,不显示开关也不报错。
      if (!(Number(app.getUserID && app.getUserID()) > 0)) {
        this.setData({ photoKnown: false, photoError: '' });
        return;
      }
      const current = this.photoCurrent();
      this.setData({ photoBusy: true, photoError: '' });
      const failed = () => { if (current()) this.setData({ photoBusy: false, photoError: '照片识别设置读取失败' }); };
      app.sendRequest({
        hideLoading: true,
        silentError: true,
        url: '/api/compliance/consents/latest',
        method: 'POST',
        data: JSON.stringify({ docType: PHOTO.docType, scene: PHOTO.scene }),
        header: { 'Content-Type': 'application/json' },
        success: (res) => {
          if (!current()) return;
          if (!res || Number(res.code) !== 200) { failed(); return; }
          const row = res.data;
          const enabled = !!row && row.docType === PHOTO.docType && row.scene === PHOTO.scene
            && row.eventType === 'AGREE' && row.docVersion === PHOTO.docVersion;
          this.setData({ photoKnown: true, photoEnabled: enabled, photoBusy: false, photoError: '' });
        },
        fail: failed,
      });
    },
    onPhotoConsentChange(e) {
      const wanted = !!(e && e.detail && e.detail.value === true);
      const saved = this.data.photoEnabled;
      this.setData({ photoEnabled: saved });
      if (this.data.photoBusy || !this.data.photoKnown || wanted === saved) return;
      const current = this.photoCurrent();
      this.setData({ photoBusy: true, photoError: '' });
      if (!wanted) {
        // 关:直接撤回,不先问。服务端确认后才显示「关」。
        Promise.resolve()
          .then(() => current() ? app.recordConsent({ docType: PHOTO.docType, scene: PHOTO.scene, eventType: 'REVOKE' })
            : Promise.reject(new Error('账号已变化')))
          .then(() => { if (current()) this.setData({ photoEnabled: false, photoBusy: false }); })
          .catch(() => { if (current()) this.setData({ photoBusy: false, photoError: '照片识别设置未保存，请重试' }); });
        return;
      }
      // 开:走原有的单独同意弹窗;只有服务端记下 AGREE 后按最新记录回读才变「开」。拒绝或失败回到「关」。
      Promise.resolve()
        .then(() => current() ? app.requestSeparateConsent('photo', current) : Promise.reject(new Error('账号已变化')))
        .then(() => {
          if (!current()) return;
          this.setData({ photoBusy: false });
          this.loadPhotoConsent();
        })
        .catch((error) => {
          if (!current()) return;
          const declined = !!(error && /^已拒绝/.test(String(error.message || '')));
          this.setData({ photoEnabled: false, photoBusy: false, photoError: declined ? '' : '照片识别设置未保存，请重试' });
        });
    },
    privacyActionCurrent() {
      const captured = reader(app);
      const epoch = this._privacyActionEpoch = (this._privacyActionEpoch || 0) + 1;
      return () => !this._privacyHidden && epoch === this._privacyActionEpoch && sameReader(app, captured);
    },
    /* ⚠️ 只发事件,**不**自己 setData({show:false}):show 是父级传进来的属性,组件自己改一次,
       父级那份状态并没有跟着变;等父级下次想再打开时 setData(true) 与它自己记着的 true 无差异,
       不会重新下发,弹窗就再也打不开了。开关的所有权留在父级(cy-sheet 本身也是这么做的)。 */
    onClose() {
      // 提交中不让关:撤回请求在途时关掉弹窗,用户看不到成功/失败结果
      if (this.data.submitting) return;
      this.triggerEvent('close');
    },

    openOwnMedia() {
      if (this.data.submitting) return;
      wx.navigateTo({ url: '/pages/privacy/index', success: () => this.triggerEvent('close'),
        fail: () => toast('隐私设置无法打开，请重试') });
    },

    openPrivacyContract() {
      wx.openPrivacyContract({
        fail() {
          toast('隐私保护指引暂不可用');
        },
      });
    },

    disablePresenceSharing() {
      if (this.data.submitting) return;
      this.setData({ submitting: true, presenceError: '' });
      const current = this.privacyActionCurrent();
      Promise.resolve().then(() => current() ? presencePrivacy.setSharing(app, null, false) : Promise.reject(new Error('账号已变化')))
        .then(() => { if (current()) toast('已关闭附近的人位置分享'); })
        .catch(() => { if (current()) this.setData({ presenceError: '附近的人位置分享未能关闭，请重试' }); })
        .finally(() => { if (current()) this.setData({ submitting: false }); });
    },

    withdrawRoamLocationConsent() {
      if (this.data.submitting) return;
      if (!this._roamWithdrawalPending || !this._roamConsentReader || !sameReader(app, this._roamConsentReader)) {
        this._roamConsentReader = reader(app); this._roamAuditConfirmed = false; this._roamStopFailed = false;
      }
      this._roamWithdrawalPending = true;
      const captured = this._roamConsentReader;
      const sameOperation = () => this._roamConsentReader === captured && sameReader(app, captured);
      this.setData({ submitting: true, submitError: '' });
      const current = this.privacyActionCurrent();
      // 撤回先作用于本机用途；审计失败仍由 consent-client 保留原账号/requestId 补传。
      const stop = this._roamStopFailed ? bgTracker.retryStop() : bgTracker.revoke('roam');
      let audit;
      try {
        audit = current() ? (this._roamAuditConfirmed ? Promise.resolve() : app.recordConsent({ docType: 'privacy_policy', scene: 'roam_location', eventType: 'REVOKE' }))
          : Promise.reject(new Error('账号已变化'));
      } catch (error) { audit = Promise.reject(error); }
      const recordedAudit = Promise.resolve(audit).then(() => {
        if (sameOperation()) this._roamAuditConfirmed = true;
        return true;
      }, () => false);
      Promise.all([stop, recordedAudit]).then(([stopped, recorded]) => {
        if (sameOperation()) {
          this._roamStopFailed = !stopped || !stopped.ok;
          if (stopped && stopped.ok && recorded) this._roamWithdrawalPending = false;
        }
        if (!current()) return;
        const message = this._roamStopFailed ? '系统停止定位未确认，请再次点击撤回按钮重试'
          : !recorded ? '本机漫游已停，记录待确认' : '';
        this.setData({ submitError: message });
        if (!message) toast('已撤回漫游定位同意');
      }).finally(() => {
        if (current()) this.setData({ submitting: false });
      });
    },
  },
});
