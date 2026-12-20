const { readPageStyle } = require('../../../utils/font-scale.js');
const session = require('../../../utils/session/login-reload.js');
const app = getApp();
function authorization() {
  const value = typeof app.getAuthorization === 'function' ? app.getAuthorization()
    : typeof app.getToken === 'function' ? app.getToken() : app.globalData && app.globalData.authorization;
  return typeof value === 'string' ? value.trim() : '';
}

Page({
  data: { privacyGateShow: false, fontScaleStyle: '', profileMounts: [] },
  syncProfileSession() {
    const owner = session.memberId(app), token = authorization();
    const changed = owner !== this._profileOwner || token !== this._profileToken;
    if (changed) {
      this._profileEpoch = (this._profileEpoch || 0) + 1;
      this._profileOwner = owner;
      this._profileToken = token;
      this.setData({ profileMounts: owner && token ? [{ id: this._profileEpoch }] : [] });
    }
    if (!owner || !token) {
      session.waitForInitialSession(this, app, this.syncProfileSession);
    }
    return changed;
  },
  loginToRead() {
    if (this._hidden || this._unloaded || this._profileLoginPending) return;
    const epoch = this._profileEpoch || 0, owner = session.memberId(app), token = authorization();
    this._profileLoginPending = true;
    // z25 Q46(业主):启动时已同意当前版本(usage-consent 同一版本号)就不在登录时再问;没同意过才弹原隐私弹窗。
    const usage = app.getUsageConsent && app.getUsageConsent();
    const consent = usage && typeof usage.granted === 'function' && usage.granted() ? Promise.resolve(true)
      : new Promise(resolve => { this._profileConsentResolve = resolve; this.showPrivacyGate(); });
    return consent.then(agreed => {
      if (!agreed) return;
      if (this._hidden || this._unloaded || epoch !== (this._profileEpoch || 0)
          || owner !== session.memberId(app) || token !== authorization()) return;
      return session.retryLogin(this, app, function () {
        if (epoch !== this._profileEpoch || (owner && owner !== session.memberId(app)) || !authorization()) return;
        this.syncProfileSession();
      });
    }, () => {}).finally(() => { this._profileLoginPending = false; });
  },
  onHide() { this._hidden = true; this._profileEpoch = (this._profileEpoch || 0) + 1; if (this._profileConsentResolve) this.onPrivacyGateSettled({ detail: { event: 'disagree' } }); },
  onUnload() { this.onHide(); this._unloaded = true; },
  /* Dynamic Type:放 onShow 而非 onLoad —— 用户可能切到微信设置改完字号再切回来 */
  onShow() {
    const s = { fontScaleStyle: readPageStyle() };
    if (s.fontScaleStyle !== this.data.fontScaleStyle) this.setData({ fontScaleStyle: s.fontScaleStyle });
    this._hidden = false;
    const changed = this.syncProfileSession();
    if (!changed && this.data.profileMounts && this.data.profileMounts.length) {
      var profile = this.selectComponent && this.selectComponent('#profile');
      if (profile && typeof profile.syncIdentityFromGlobal === 'function') profile.syncIdentityFromGlobal();
      if (profile && typeof profile.ensureOrderCardsVisible === 'function') profile.ensureOrderCardsVisible();
    }
  },
  // 一级 tab 页原本一个都不能下拉刷新。本页正文全在 cy-profile 里,
  // 收圈绑 refreshAll 返回的 Promise,不用定时器猜。
  onPullDownRefresh() {
    const changed = this.syncProfileSession();
    if (changed || !this.data.profileMounts.length) { wx.stopPullDownRefresh(); return; }
    var profile = this.selectComponent('#profile');
    if (!profile || typeof profile.refreshAll !== 'function') { wx.stopPullDownRefresh(); return; }
    var done = profile.refreshAll(true, true); // 下拉刷新强制重读项目预览
    if (done && typeof done.then === 'function') {
      done.then(function () { wx.stopPullDownRefresh(); },
                function () { wx.stopPullDownRefresh(); });
    } else {
      wx.stopPullDownRefresh();
    }
  },
  showPrivacyGate() {
    this.setData({ privacyGateShow: true });
  },
  onPrivacyGateSettled(event) {
    this.setData({ privacyGateShow: false });
    const resolve = this._profileConsentResolve;
    this._profileConsentResolve = null;
    if (resolve) resolve(!!(event && event.detail && event.detail.event === 'agree'));
  },
  onShareAppMessage: function (res) {
    var profile = this.selectComponent('#profile');
    return profile && typeof profile.getSharePayload === 'function' ? profile.getSharePayload(res || {}) : {
      title: '城瘾 · 城市探索',
      path: '/pages/member/index/index'
    };
  }
});
