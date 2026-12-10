const app = getApp();
const character = require('../../utils/user-character.js');
const { requireLogin } = require('../../utils/auth/require-login.js');
const i18n = require('../../utils/i18n');
require('../i18n/memberCharacter');
const tt = (k, p) => i18n.t('memberCharacter', k, p);

const STATES = {
  loading: { kind: 'loading', title: '正在读取角色卡', sub: '', action: '' },
  login: { kind: 'no-permission', title: '登录后查看本人角色卡', sub: '', action: '微信登录' },
  forbidden: { kind: 'no-permission', title: '无权查看角色卡', sub: '', action: '重新加载' },
  unavailable: { kind: 'not-found', title: '暂时无法查看该主题', sub: '', action: '' },
  'missing-param': { kind: 'missing-param', title: '链接已失效', sub: '', action: '返回' },
  'session-changed': { kind: 'no-permission', title: '登录状态已变更', sub: '', action: '重新加载' },
  upgrade: { kind: 'not-started', title: '请更新小程序', sub: '', action: '' },
  error: { kind: 'data', title: '角色卡暂时无法读取', sub: '', action: '重新加载' },
};
const ACTIONS = { '微信登录': 'wxLogin', '重新加载': 'reload', '返回': 'back' };
// 展示用:标题/按钮按当前语言取;STATES 里的中文仍是 zh 原文
function localStatus(state) {
  const s = STATES[state] || STATES.error;
  return Object.assign({}, s, { title: tt('st' + (STATES[state] ? state : 'error').replace(/-/g, '')), action: s.action ? tt(ACTIONS[s.action]) : '' });
}

Page({
  data: {
    statusBarHeight: (app.globalData || {}).statusBarHeight || 20,
    navBarHeight: (app.globalData || {}).navBarHeight || 44,
    state: 'loading', status: STATES.loading, card: null, privacyGateShow: false,
  },
  onLoad(options) {
    i18n.attach(this, 'memberCharacter');
    this.setData({ status: localStatus(this.data.state) });
    this._disposed = false;
    this._visible = false;
    this._invalidate();
    this._topicId = character.exactId(options && options.topicId);
    this.setData({ card: null });
  },
  onShow() {
    this._visible = true;
    this.loadCharacter();
  },
  onHide() {
    this._visible = false;
    this._invalidate();
    this.setData({ card: null, state: 'loading', status: localStatus('loading') });
  },
  onUnload() { this._disposed = true; this._visible = false; this._invalidate(); },
  _invalidate() {
    this._epoch = (this._epoch || 0) + 1;
    if (this._request && typeof this._request.abort === 'function') this._request.abort();
    this._request = null;
  },
  _status(state) {
    this.setData({ state: STATES[state] ? state : 'error', status: localStatus(state), card: null });
  },
  loadCharacter() {
    if (this._disposed || !this._visible) return;
    this._invalidate();
    const topicId = character.exactId(this._topicId);
    if (!topicId) { this._status('missing-param'); return; }
    const owner = character.reader(app);
    if (!owner.id || !owner.token || owner.token === app.DEV_TOKEN) { this._status('login'); return; }
    this._status('loading');
    const epoch = this._epoch;
    let settled = false;
    const current = () => {
      if (this._disposed || !this._visible || this._epoch !== epoch || this._topicId !== topicId || settled) return false;
      if (!character.sameReader(app, owner)) { settled = true; this._status('session-changed'); return false; }
      return true;
    };
    const failed = (res, status) => {
      if (!current()) return;
      settled = true;
      this._status(character.failure(res, status));
    };
    try {
      this._request = app.sendRequest({
        url: '/api/play/character', method: 'GET', data: { topicId },
        hideLoading: true,
        success: res => {
          if (!current()) return;
          if (character.responseCode(res && res.code) !== 200) { failed(res); return; }
          const card = character.projectCard(res.data, topicId);
          if (!card) { failed(null); return; }
          settled = true;
          this.setData({ card, state: card.created ? 'ready' : 'template' });
        },
        fail: (res, status) => failed(res, status),
        successStatusAbnormal: (res, status) => failed(res, status),
      });
    } catch (error) { failed(null); }
  },
  onStateAction() {
    if (this.data.state === 'missing-param') { this.backToParticipation(); return; }
    if (this.data.state !== 'login') { this.loadCharacter(); return; }
    const epoch = this._epoch;
    requireLogin({ reason: tt('stlogin') }).then(ok => {
      if (ok && !this._disposed && this._visible && epoch === this._epoch) this.loadCharacter();
    });
  },
  backToParticipation() {
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    else wx.redirectTo({ url: '/subpackageMember/mycanyu/mycanyu' });
  },
  showPrivacyGate() { this.setData({ privacyGateShow: true }); },
  onPrivacyGateSettled() { this.setData({ privacyGateShow: false }); },
});
