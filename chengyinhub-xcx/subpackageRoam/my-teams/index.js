// 我的队伍(2026-10-14 漫游原型)。读的接口与地图 P6 同源:
//   已加入 /api/team/my(leaderMemberId = 我 → 带队)、申请中/被拒 /api/team/my-applications、附近招募 /api/team/nearby。
// 写操作只有「撤回申请」,通过地图同一原请求回执协议恢复;进队伍 → 既有队伍详情页。
// 原型 B T-31:从主题详情组队卡带 ownerType/ownerId 进来时,第二格叫「本场招募」,读 /api/orient/team/lobby(不要定位),
//   满员队伍不列出(B3);已在队里的显示「已加入」,其余「申请加入」走与地图同一条 apply 原请求协议。
const T = require('../utils/map-team.js');
const modal = require('../../utils/modal');
const cyToast = require('../../utils/toast.js');
const { readReducedMotion } = require('../../utils/motion-preference.js');
const app = getApp();
const teamOperation = require('../utils/roam-team-operation.js');
const teamRecovery = require('../utils/roam-team-recovery.js');
const i18n = require('../../utils/i18n');
require('../i18n/roamTeams');
const tt = (k, p) => i18n.t('roamTeams', k, p);
const statsOf = (v) => [{ k: tt('stOk'), v: v[0] }, { k: tt('stWait'), v: v[1] }, { k: tt('stLead'), v: v[2] }, { k: tt('stBad'), v: v[3] }];
const JSON_HEADER = { 'Content-Type': 'application/json' };
const TEAM_PAGE = '/pages/team/detail/index';
const RADIUS = 3000;

// 队伍名与地图、队伍详情页同一口径(L05-136:只用 map-team.teamName 一份);场次名放到副标题,不顶替队名
const nameOf = (t) => T.teamName(t);
// 队伍头像叠层:有真头像用真头像,不够的用默认 Memoji 补到成员数(最多 3 个),不再用首字
const FACE = '/images/d_profile.png';
function avatarsOf(list, count) { const real = (list || []).filter(Boolean).slice(0, 3); const n = Math.max(1, Math.min(3, Math.max(real.length, Number(count) || 1))); const out = real.slice(); while (out.length < n) out.push(FACE); return out.map((src, k) => ({ k, src })); }
function members(t) { const j = Number(t && t.joinedCount) || 0; const m = Number(t && t.maxMembers) || 0; return m ? tt('formed', { j, m }) : tt('formedN', { count: j }); }
function dateText(v) { if (!v) return ''; const s = String(v).replace('T', ' '); return s.slice(5, 16).replace('-', '/'); }

const SHOW_REFRESH_MS = 60000;
Page({
  afterTeamCommandTerminal(receipt, command) {
    this._teamScopeEpoch = (this._teamScopeEpoch || 0) + 1;
    // 被拒:后端理由贴在发起这次操作的那张卡下面(j4 F1)
    const rejected = receipt && receipt.state === 'REJECTED' && command;
    this.setData({ openLoading: false, openLoaded: false,
      commandReject: rejected ? { teamId: String(command.targetId), message: String(receipt.message || '') || tt('opFailed') } : null });
    this.reload();
  },
  reloadTeamCommands() { teamRecovery.mount(this, app, wx); },
  onTeamCommandAction(e) {
    const ds = e && e.currentTarget && e.currentTarget.dataset || {};
    teamRecovery.manager(this, app, wx).act(ds.teamId, ds.action);
  },

  data: { guest: false, lobby: null, commandReject: null, pending: {}, teamCommandRows: [], teamCommandError: '', reducedMotion: false, privacyGateShow: false, tab: 'mine', loading: true, mineError: false, groups: [], stats: [{ k: '已通过', v: null }, { k: '审核中', v: null }, { k: '带队', v: null }, { k: '未通过', v: null }], openRows: [], openLoading: false, openLoaded: false, openError: '' }, // MT-01:四格读数先占位(「—」),到数不再把下面整页往下推

  onLoad(options) {
    i18n.attach(this, 'roamTeams');
    this._seq = 0; this.setData({ reducedMotion: readReducedMotion(), stats: statsOf([null, null, null, null]) });
    const o = options || {};
    const ownerId = teamOperation.teamId(o.ownerId);
    if (ownerId && ['1', '2'].includes(String(o.ownerType))) {
      let scope = '';
      try { scope = decodeURIComponent(o.scope || ''); } catch (e) { scope = String(o.scope || ''); }
      this.setData({ lobby: { ownerType: Number(o.ownerType), ownerId, scope } });
    }
    if (o.tab === 'open' || !app.getUserID()) this.setData({ tab: 'open' });
  },
  onShow() {
    this._hidden = false; this.reloadTeamCommands();
    const owner = teamOperation.identity(app);
    if (this._owner !== owner) {
      this._teamScopeEpoch = (this._teamScopeEpoch || 0) + 1;
      this._rows = {};
      this.setData({ groups: [], stats: statsOf([null, null, null, null]), openRows: [], openLoading: false, openLoaded: false });
    }
    const ownerChanged = this._owner !== owner;
    this._owner = owner; this._navigating = false;
    const guest = !app.getUserID();
    if (guest !== this.data.guest) this.setData({ guest });
    if (guest) { this.setData({ loading: false, mineError: false, groups: [] }); if (this.data.tab === 'open' && !this.data.openLoaded) this.loadOpen(); return; }
    // L05-134
    const stale = ownerChanged || !this._loadedOnce || this._refreshOnShow || this.data.mineError
      || (this._hiddenAt && Date.now() - this._hiddenAt > SHOW_REFRESH_MS);
    if (!stale) { if (this.data.tab === 'open' && !this.data.openLoaded && !this.data.openLoading) this.loadOpen(); return; }
    this._refreshOnShow = false; this._loadedOnce = true;
    this.reload();
  },
  onLoginMine() {
    app.ensureLoginFor('team', () => { if (!this._unloaded) this.onShow(); });
  },
  retryReload() { this.reload(); },
  onHide() {
    this._hidden = true; this._hiddenAt = Date.now();
    this._teamScopeEpoch = (this._teamScopeEpoch || 0) + 1;
    // L05-125
    if (this.data.openLoading) this.setData({ openLoading: false, openLoaded: false });
    teamRecovery.dispose(this);
  },
  onUnload() { this._unloaded = true; teamRecovery.dispose(this); },
  // 隐私授权闸:app.js 优先调页内弹窗(定位会触发系统隐私授权),没有这个方法才回退到整页隐私页
  showPrivacyGate() { this.setData({ privacyGateShow: true }); },
  onPrivacyGateSettled() { this.setData({ privacyGateShow: false }); },
  onPullDownRefresh() {
    if (this.data.guest) { if (this.data.tab === 'open') this.loadOpen(); wx.stopPullDownRefresh(); return; }
    this.reload(() => wx.stopPullDownRefresh());
  },

  reload(done) {
    const seq = this._seq = (this._seq || 0) + 1; const that = this;
    const current = teamOperation.capture(this, app);
    let joined = null; let apps = null; let left = 2;
    this.setData({ loading: true, mineError: false });
    const settle = () => {
      if (--left || seq !== that._seq || !current()) return;
      if (joined == null && apps == null) { that.setData({ loading: false, mineError: true, groups: [] }); if (typeof done === 'function') done(); return; }
      that._render(joined || [], apps || [], { joined: joined != null, apps: apps != null }); // MT-02:读失败的那一路显示「—」,不显示假的 0
      if (joined == null || apps == null) that.setData({ mineError: true });
      if (typeof done === 'function') done();
    };
    app.sendRequest({ url: '/api/team/my', method: 'POST', hideLoading: true, silentError: true, data: JSON.stringify({}), header: JSON_HEADER,
      success(res) { if (res && res.code == 200 && Array.isArray(res.data)) joined = res.data; settle(); }, fail() { settle(); }, successStatusAbnormal() { settle(); } });
    app.sendRequest({ url: '/api/team/my-applications', method: 'POST', hideLoading: true, silentError: true, data: JSON.stringify({}), header: JSON_HEADER,
      success(res) { if (res && res.code == 200 && Array.isArray(res.data)) apps = res.data; settle(); }, fail() { settle(); }, successStatusAbnormal() { settle(); } });
  },

  _render(joined, apps, got) {
    const me = String(app.getUserID() || '');
    const lead = []; const ok = []; const wait = []; const bad = []; const seen = {};
    joined.forEach((t) => {
      if (!t || !t.id || Number(t.status) === 3 || Number(t.status) === 4 || seen[t.id]) return;
      seen[t.id] = true;
      const isLead = me && String(t.leaderMemberId) === me;
      const row = { key: 'j' + t.id, teamId: t.id, status: Number(t.status), name: nameOf(t), avatars: avatarsOf([], t.joinedCount), members: members(t),
        sub: (t.expireTime ? dateText(t.expireTime) + tt('starts') : '') || (isLead ? tt('youLead') : tt('inTeam')),
        badge: isLead ? tt('leader') : tt('stOk'), tone: isLead ? 'lead' : 'ok', action: { text: tt('enter'), kind: 'primary', act: 'enter' } };
      (isLead ? lead : ok).push(row);
    });
    apps.forEach((a) => {
      if (!a || !a.teamId || seen[a.teamId]) return;
      seen[a.teamId] = true;
      const base = { teamId: a.teamId, name: nameOf(a), avatars: avatarsOf([a.leaderAvatar], a.joinedCount), members: members(a) };
      if (a.applyStatus === 'PENDING') wait.push(Object.assign(base, { key: 'p' + a.teamId, sub: a.activityName || (tt('leaderPrefix') + (a.leaderName || tt('player'))), badge: tt('stWait'), tone: 'wait', action: { text: tt('withdraw'), kind: 'secondary', act: 'withdraw' } }));
      else if (a.applyStatus === 'REJECTED') bad.push(Object.assign(base, { key: 'r' + a.teamId, sub: tt('cantReapply'), badge: tt('stBad'), tone: 'bad', action: { text: tt('seeNearby'), kind: 'secondary', act: 'nearby' } }));
    });
    const groups = [['lead', tt('myLed'), lead], ['ok', tt('stOk'), ok], ['wait', tt('stWait'), wait], ['bad', tt('stBad'), bad]]
      .filter((g) => g[2].length).map((g) => ({ key: g[0], title: g[1], rows: g[2] }));
    this._rows = { lead, ok, wait, bad };
    this.setData({ loading: false, groups, stats: statsOf([got && !got.joined ? null : ok.length, got && !got.apps ? null : wait.length, got && !got.joined ? null : lead.length, got && !got.apps ? null : bad.length]) });
    // 没有任何队伍时,「我的」下面直接接附近招募,不让页面停在空态
    if (!groups.length || this.data.tab === 'open') this.loadOpen();
    this._loadPending(lead);
  },
  // j4 F4:我带的、还在招募的队伍在卡片上写出待处理的入队申请数;进队伍详情就能处理(与地图半屏同一接口)。
  // 按队伍 id 记在 pending 里(静态字段),读不到时这张卡写「申请数没读到」。
  _loadPending(lead) {
    const current = teamOperation.capture(this, app);
    const seq = this._seq;
    this.setData({ pending: {} });
    lead.forEach((row) => {
      const teamId = teamOperation.teamId(row.teamId);
      if (!teamId || row.status !== 0) return;
      const put = (entry) => { if (current() && seq === this._seq) this.setData({ pending: Object.assign({}, this.data.pending, { [String(row.teamId)]: entry }) }); };
      app.sendRequest({ url: '/api/team/applications', method: 'POST', hideLoading: true, autoErrorToast: false,
        data: JSON.stringify({ teamId }), header: JSON_HEADER,
        success: (res) => {
          if (!(res && res.code == 200 && Array.isArray(res.data))) { put({ error: true, text: '' }); return; }
          const n = res.data.filter((a) => a && a.memberId).length;
          put({ error: false, text: n ? tt('applications', { count: n }) : '' });
        },
        fail: () => put({ error: true, text: '' }) });
    });
  },
  _joinedIds() { const r = this._rows || {}; const ids = {}; (r.lead || []).concat(r.ok || []).forEach((x) => { ids[String(x.teamId)] = true; }); return ids; },

  switchTab(e) { const tab = e.currentTarget.dataset.tab; if (tab === this.data.tab) return; this.setData({ tab }); if (tab === 'open' && !this.data.openLoaded) this.loadOpen(); },

  loadOpen() {
    if (this.data.openLoading) return;
    if (this.data.lobby) { this.loadLobby(); return; }
    const that = this;
    const current = teamOperation.capture(this, app);
    this.setData({ openLoading: true, openError: '' });
    wx.getLocation({ type: 'gcj02',
      success(loc) {
        if (!current()) return;
        app.sendRequest({ url: '/api/team/nearby', method: 'GET', hideLoading: true, silentError: true, data: { lat: loc.latitude, lng: loc.longitude, radius: RADIUS },
          success(res) {
            if (!current()) return;
            if (!(res && res.code == 200 && Array.isArray(res.data))) { that.setData({ openLoading: false, openError: tt('nearbyErr') }); return; }
            const rows = res.data.filter((t) => t && (t.viewerStatus || 'NONE') === 'NONE').map((t) => {
              const d = T.decorateTeam(t, undefined, (u) => app.getImgUrl(u)); // L05-146
              return { key: 'n' + d.teamId, teamId: d.teamId, name: nameOf(t), avatars: avatarsOf(d.faces, t.joinedCount), members: members(t), sub: d.sub || '', badge: d.card && d.card.mode === 'buy' ? tt('needTicket') : tt('canApply') };
            });
            that.setData({ openLoading: false, openLoaded: true, openRows: rows });
          },
          fail() { if (!current()) return; that.setData({ openLoading: false, openError: tt('nearbyErr') }); },
          successStatusAbnormal() { if (!current()) return; that.setData({ openLoading: false, openError: tt('nearbyErr') }); } });
      },
      fail() { if (!current()) return; that.setData({ openLoading: false, openError: tt('needLocation') }); } });
  },

  loadLobby() {
    const that = this; const lobby = this.data.lobby;
    const current = teamOperation.capture(this, app);
    this.setData({ openLoading: true, openError: '' });
    const failed = () => { if (current()) that.setData({ openLoading: false, openError: tt('loadFailed') }); };
    app.sendRequest({ url: '/api/orient/team/lobby', method: 'GET', hideLoading: true, autoErrorToast: false, data: { ownerType: lobby.ownerType, ownerId: lobby.ownerId },
      success(res) {
        if (!current()) return;
        if (!(res && res.code == 200 && Array.isArray(res.data))) { failed(); return; }
        const mine = that._joinedIds();
        const rows = res.data.filter((t) => t && teamOperation.teamId(t.teamId)
            && !(Number(t.maxMembers) > 0 && Number(t.joinedCount) >= Number(t.maxMembers)))
          .map((t) => {
            const joined = !!mine[String(t.teamId)];
            return { key: 'l' + t.teamId, teamId: String(t.teamId), name: nameOf(t), avatars: avatarsOf([t.leaderAvatar], t.joinedCount), members: members(t),
              sub: tt('leaderPrefix') + (t.leaderName || tt('player')), badge: joined ? tt('joined') : tt('canApply'), tone: joined ? 'ok' : 'plain', joined, go: joined ? tt('enter') : tt('applyJoin') };
          });
        that.setData({ openLoading: false, openLoaded: true, openRows: rows });
      }, fail: failed, successStatusAbnormal: failed });
  },
  openLobbyTeam(e) {
    const row = this.data.openRows[Number(e.currentTarget.dataset.index)];
    if (!row || this.data.busy) return;
    if (row.joined) { this._go(TEAM_PAGE + '?teamId=' + encodeURIComponent(row.teamId)); return; }
    if (!app.ensureLoginFor('team', () => { if (!this._unloaded) this.onShow(); })) return;
    const that = this;
    const teamId = teamOperation.teamId(row.teamId);
    if (!teamId) { cyToast(tt('badTeamId')); return; }
    const current = teamOperation.capture(this, app);
    modal.show({ title: tt('applyTitle'), content: tt('applyContent'), confirmText: tt('apply'), cancelText: tt('cancel'), success(r) {
      if (!r.confirm || !current() || that.data.busy || that._hidden) return;
      return teamRecovery.manager(that, app, wx).start(teamId, 'apply', { message: null });
    } });
  },
  _row(e) { const ds = e.currentTarget.dataset; const g = (this._rows || {})[ds.group] || []; return g[Number(ds.index)]; },
  openRow(e) { const row = this._row(e); if (!row) return; if (row.tone === 'bad') { this.openMap(); return; } this._go(TEAM_PAGE + '?teamId=' + encodeURIComponent(row.teamId)); },
  onRowAction(e) {
    const row = this._row(e); if (!row || this.data.busy) return;
    if (row.action.act === 'enter') { this._go(TEAM_PAGE + '?teamId=' + encodeURIComponent(row.teamId)); return; }
    if (row.action.act === 'nearby') { this.openMap(); return; }
    const that = this;
    const teamId = teamOperation.teamId(row.teamId);
    if (!teamId) { cyToast(tt('badTeamId')); return; }
    const current = teamOperation.capture(this, app);
    modal.show({ title: tt('withdrawTitle'), content: tt('withdrawContent'), confirmText: tt('withdrawOk'), cancelText: tt('withdrawNo'), danger: true, success(r) {
      if (!r.confirm || !current() || that.data.busy) return;
      if (that._hidden) return;
      return teamRecovery.manager(that, app, wx).start(teamId, 'withdraw', {});
    } });
  },
  openNearbyTeam(e) { const row = this.data.openRows[Number(e.currentTarget.dataset.index)]; if (row) this._go('/subpackageRoam/nearby/index?radius=' + RADIUS + '&teamId=' + encodeURIComponent(row.teamId)); },
  // 地图带上本页的 3 km,两边看到的是同一片范围(地图默认 1 km)
  openMap() { this._go('/subpackageRoam/nearby/index?radius=' + RADIUS); },
  // l-misc:队伍加入码(队长在队伍详情「二维码」里给的那串)→ 加入页手输
  // L05-135
  _go(url) {
    if (this._navigating) return;
    this._navigating = true; this._refreshOnShow = true;
    wx.navigateTo({ url, complete: () => { this._navigating = false; } });
  },
  openJoinCode() { this._go('/pages/team/join/index?entry=code'); },
});
