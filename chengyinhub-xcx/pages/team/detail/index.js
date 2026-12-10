const teamSeats = require('../utils/team-seats.js');
const inviteQr = require('../utils/team-invite-qr.js');
const cyToast = require('../../../utils/toast.js');
const { enter, beats } = require('../../../utils/page-motion.js');
const { isLoginRequired, retryLogin } = require('../../../utils/session/login-reload.js');
const { exactId, reader, sameReader } = require('../../../utils/user-character.js');
const { createRecovery } = require('../shared/utils/team-event-command.js');
const { ROAM_SHARE_COVER } = require('../../../utils/roam-menu-share.js');
const { applicantRows } = require('../utils/team-applicant-rows.js');
const invitePill = require('../utils/invite-pill.js');
const { readReducedMotion } = require('../../../utils/motion-preference.js');
const i18n = require('../../../utils/i18n.js');
i18n.register('team', require('../i18n/team.js'));
const tr = (key, params) => i18n.t('team', key, params);
const app = getApp();

// Preserve numeric IDs for existing callers, but never round a Long string.
const requestId = value => {
  const id = exactId(value);
  return id && Number.isSafeInteger(Number(id)) ? Number(id) : id;
};

const STATUS_TEXT = ['stRecruiting', 'stFull', 'stOngoing', 'stEnded', 'stDisbanded']; // i18n/team.js 词条键

// 第十二轮 k7(j4 F15):没起名的队伍按队长昵称叫,与「我的队伍」、附近招募同一口径
function teamTitleOf(team, members) {
  const title = String((team && team.title) || '').trim();
  if (title) return title;
  const lead = (members || []).find((m) => m && Number(m.role) === 1);
  const name = String((lead && (lead.memberName || lead.name)) || '').trim();
  return name ? tr('teamOf', { name }) : tr('defaultTeamTitle');
}

Page({
  data: {
    privacyGateShow: false,
    statusBarHeight: app.globalData.statusBarHeight,
    navBarHeight: app.globalData.navBarHeight,
    commandRecovery: null, recoveryShown: false, commandReject: null,
    applicants: [], applicantsState: '',
    seatChips: [], openSeats: [], inviteText: '', inviteShow: false, inviteCard: null,
    // 邀请码胶囊:0 合着 / 1–3 展开的三拍(节拍见 ../utils/invite-pill.js)
    invitePh: 0, inviteCopied: false, inviteReduced: false,
    board: null,
    boardState: '',
    boardMessage: '',
    boardRanks: [],
    rankingState: '',
    team: null,
    members: [],
    joined: false,
    leader: false,
    // C-02b:队长切换公开招募/仅邀请的回显与提交中状态。
    joinModePublic: false,
    joinModeSaving: false,
    statusText: '',
    expireText: '',
    loading: true,
    refreshing: false,
    error: '',
    errorKind: 'network',
    errorSub: '',
    errorAction: tr('reload'),
    reportShow: false,
    reportTeamId: '',
    // l-misc:队伍小程序码 + 加入码弹层。state: loading | ready(码 + 加入码)| code(微信不可用,只给加入码)| error
    qrSheet: { show: false, state: '', qr: '', code: '', message: '' }
  },

  showPrivacyGate() { this.setData({ privacyGateShow: true }); },
  onPrivacyGateSettled() { this.setData({ privacyGateShow: false }); },

  onLoad(options) {
    this._hidden = false;
    this._disposed = false;
    this._resetReads();
    this.teamId = exactId(options.teamId);
    if (!this.teamId) {
      this.setData({
        loading: false,
        refreshing: false,
        error: tr('linkIncomplete'),
        errorKind: 'missing-param',
        errorSub: '',
        errorAction: tr('backPrev')
      });
    }
  },
  onShow() { this._hidden = false; this._syncSeatBreath(); if (this.teamId && !this._left) { this._openRecovery(); this.load(); } },
  onHide() { this._hidden = true; this._stopSeatBreath(); this._clearEntrance(); this._settleInvitePill(); if (this._recovery) this._recovery.dispose(); this._resetReads(); },
  onUnload() { this._disposed = true; this._unloaded = true; this._stopSeatBreath(); this._clearEntrance(); this._stopInvitePill(); if (this._recovery) this._recovery.dispose(); this._resetReads(); },
  _clearEntrance() {
    const timer = this._seatInTimer;
    this._seatInTimer = null;
    if (timer != null && typeof clearTimeout === 'function') clearTimeout(timer);
    if (!this._unloaded && this.data && this.data.seatIn) this.setData({ seatIn: 0 });
  },

  _syncSeatBreath() {
    if (this._hidden || this._unloaded || !(this.data.openSeats || []).length) { this._stopSeatBreath(); return; }
    if (!this._breath) this._breath = beats(this, 'seatBreath', [[1, 1200], [0, 1200]], { rest: 1 });
  },
  _stopSeatBreath() { if (this._breath) { this._breath(); this._breath = null; } },

  _openRecovery() {
    if (this._recovery) this._recovery.dispose(); this._freshCommand = false;
    this._recovery = createRecovery({ app, platform: wx, domain: 'TEAM', targetId: this.teamId, settle: true,
      // 第十一轮 g2(j4 F1):终态回执由共享层静默归档;恢复卡只留给结果未知(card)。被拒时后端理由贴在对应按钮旁。
      changed: value => { const fresh = this._freshCommand; if (!value.busy) this._freshCommand = false;
        const out = value.outcome && value.outcome.state === 'REJECTED' ? value.outcome : null;
        this.setData({ commandRecovery: value, recoveryShown: !!(value.card || value.busy) && !(fresh && value.busy),
          joinModeSaving: value.busy || value.state === 'UNKNOWN',
          commandReject: out && !value.busy ? { action: out.action, message: out.message || tr('opNotDone') } : null }); },
      terminal: (result, command) => {
        this._resetReads();
        if (result.state === 'APPLIED' && ['quit', 'disband'].includes(command.action)) {
          // j4 F3:已不在队里,不再重读一支看不见的队伍(会留下「已满员 2/2」压着空名单),直接回到上一页 / 我的队伍。
          this._clearMembership();
          this._left = true;
          cyToast(command.action === 'quit' ? tr('quitDone') : tr('disbanded'));
          wx.navigateBack({ delta: 1, fail() { wx.redirectTo({ url: '/subpackageRoam/my-teams/index' }); } });
          return;
        }
        this.load();
      } });
  },
  queryCommand() { if (this._recovery) this._recovery.query(); },
  retryCommand() { if (this._recovery) this._recovery.retry(); },
  cancelCommand() { if (this._recovery) this._recovery.cancel(); },

  _resetReads() {
    this._readEpoch = (this._readEpoch || 0) + 1;
    this._teamLoading = false;
    this.setData({ board: null, boardState: '', boardMessage: '', boardRanks: [], rankingState: '' });
  },
  _clearMembership() {
    const team = this.data.team ? Object.assign({}, this.data.team, { inviteCode: '' }) : null;
    this._stopInvitePill();
    this.setData({ team, members: [], joined: false, leader: false, joinModeSaving: false,
      board: null, boardRanks: [], rankingState: '', invitePh: 0, inviteCopied: false });
  },
  _writeCurrent(context) {
    if (this._hidden || this._disposed || context.teamId !== this.teamId) return false;
    if (!sameReader(app, context.reader)) {
      if (this._readContext && (this._readContext.reader.id !== context.reader.id
          || this._readContext.reader.token !== context.reader.token)) return false;
      this._resetReads();
      this._clearMembership();
      this.setData({ team: null });
      return false;
    }
    return true;
  },
  _readCurrent(context) {
    if (this._hidden || this._disposed || context.epoch !== this._readEpoch
        || context.teamId !== this.teamId) return false;
    if (!sameReader(app, context.reader)) {
      if (this._readContext && (this._readContext.reader.id !== context.reader.id
          || this._readContext.reader.token !== context.reader.token)) return false;
      this._resetReads();
      this.setData({ team: null, members: [], joined: false, leader: false, loading: false,
        error: tr('accountChanged'), errorAction: tr('reload') });
      return false;
    }
    return true;
  },
  onPullDownRefresh() { this.load(true); },
  openReport() { this.setData({ reportTeamId: this.teamId, reportShow: true }); },
  closeReport() { this.setData({ reportShow: false }); },

  load(fromPull) {
    const that = this;
    if (!this.teamId) {
      if (fromPull) wx.stopPullDownRefresh();
      this.onLoad({});
      return;
    }
    if (this._hidden || this._disposed) return;
    if (this._readContext && (!sameReader(app, this._readContext.reader) || this._readContext.teamId !== this.teamId)) {
      this._resetReads();
      this._clearMembership();
      this.setData({ team: null });
    }
    if (this._teamLoading) { if (fromPull) wx.stopPullDownRefresh(); return; }
    this._resetReads();
    const context = { epoch: this._readEpoch, teamId: this.teamId, reader: reader(app) };
    this._readContext = context;
    let settled = false;
    const current = () => !settled && this._readCurrent(context);
    this._teamLoading = true;
    const hasTeam = !!this.data.team;
    this.setData({
      loading: !hasTeam,
      refreshing: hasTeam,
      error: '',
      errorSub: '',
      errorAction: tr('reload')
    });
    app.sendRequest({
      url: '/api/team/info', method: 'POST', hideLoading: true, autoErrorToast: false,
      data: JSON.stringify({ teamId: this.teamId }),
      header: { 'Content-Type': 'application/json' },
      success(res) {
        if (!current()) return;
        settled = true;
        that._teamLoading = false;
        if (fromPull) wx.stopPullDownRefresh();
        if (res && res.code == '200' && res.data && res.data.team && exactId(res.data.team.id) === context.teamId) {
          const team = res.data.team;
          that._seats = !!(res.data.seats && Number.isSafeInteger(res.data.seats.available));
          enter(that, 'seatIn', { once: true });
          that.setData({
            loading: false,
            refreshing: false,
            team: team,
            teamTitle: teamTitleOf(team, res.data.members || []),
            members: res.data.members || [],
            joined: !!res.data.joined,
            leader: !!res.data.leader,
            statusText: STATUS_TEXT[team.status] ? tr(STATUS_TEXT[team.status]) : tr('unknownStatus'),
            expireText: teamSeats.fmt(team.expireTime) || (team.expireTime ? String(team.expireTime) : ''),
            joinModePublic: team.joinMode == 2,
            // U06-01:席位与邀请期限只回放服务端投影;缺字段整行不画
            seatChips: teamSeats.seatChips(res.data.seats),
            openSeats: teamSeats.openSeats(team, res.data.seats),
            inviteText: teamSeats.inviteText(res.data.invite),
            error: '',
            errorSub: ''
          });
          that._syncSeatBreath();
          that._loadBoard(context, team, res.data.joined === true);
          that._loadApplicants(context, !!res.data.leader && team.status == 0);
        } else {
          const authDenied = ['401', '403'].includes(String(res && res.code));
          // j4 F2:服务端明确拒绝(无权查看该队伍、队伍不存在)是业务结论:写出理由并给返回出路,不留白、不留旧队伍。
          const refused = !authDenied && !!res && res.errorCode === 'TEAM_INFO_REFUSED';
          that._clearMembership();
          if (authDenied || refused) that.setData({ team: null, applicants: [], applicantsState: '' });
          // F-W1-12:静默重登后仍 401/403 是身份问题,留可见的登录/权限说明,不按加载失败留白。
          that.setData({
            loading: false,
            refreshing: false,
            error: authDenied ? tr('teamDenied') : refused ? app.getRequestErrorMessage(res, tr('cantView')) : hasTeam ? tr('notUpdated') : tr('unavailable'),
            errorKind: authDenied ? 'no-permission' : refused ? 'missing-param' : 'data',
            errorSub: authDenied ? '' : refused ? '' : app.getRequestErrorMessage(res, hasTeam ? tr('keptLast') : tr('reloadLater')),
            boardState: 'error',
            boardMessage: tr('membershipUnconfirmed'),
            errorAction: refused ? tr('backPrev') : tr('reload')
          });
        }
      },
      fail(res, statusCode) {
        if (!current()) return;
        settled = true;
        that._teamLoading = false;
        if (fromPull) wx.stopPullDownRefresh();
        that.setData({
          loading: false,
          refreshing: false,
          boardState: 'error', boardMessage: tr('membershipUnconfirmed'),
          error: hasTeam ? tr('notUpdated') : tr('offline'),
          errorKind: 'network',
          errorSub: hasTeam ? tr('keptLast') : tr('checkNetwork'),
          errorAction: tr('reload')
        });
      }
    });
  },

  // disabled / not-orient / not-member 不适用看板,页面整段隐藏,不给提示文案。
  _boardFailure(res, status) {
    const code = res && res.errorCode;
    if (code === 'ORIENT_DISABLED') return ['disabled', ''];
    if (code === 'ORIENT_NOT_ORIENTEERING') return ['not-orient', ''];
    if (code === 'ORIENT_TEAM_NOT_MEMBER') return ['not-member', ''];
    if (code === 'ORIENT_LOGIN_REQUIRED' || isLoginRequired(app, res, status)) return ['login', tr('reloginOrient')];
    return ['error', tr('orientUnavailable')];
  },
  _loadBoard(context, team, joined) {
    if (!joined) {
      this.setData({ boardState: 'not-member', boardMessage: '' });
      return;
    }
    if (!context.reader.id || !context.reader.token) {
      this.setData({ boardState: 'login', boardMessage: tr('reloginOrient') });
      return;
    }
    const ownerId = exactId(team.ownerId);
    const ownerType = team.ownerType;
    if (!ownerId || ![1, 2, '1', '2'].includes(ownerType)) {
      this.setData({ boardState: 'error', boardMessage: tr('linkInfoIncomplete') });
      return;
    }
    this.setData({ boardState: 'loading' });
    let settled = false;
    const finish = () => {
      if (settled || !this._readCurrent(context)) return false;
      settled = true;
      return true;
    };
    const reject = (res, status) => {
      const [state, message] = this._boardFailure(res, status);
      if (state === 'not-member' || state === 'login') this._clearMembership();
      this.setData({ board: null, boardState: state, boardMessage: message, boardRanks: [], rankingState: '' });
    };
    app.sendRequest({
      url: '/api/orient/team/detail', method: 'GET', data: { teamId: context.teamId },
      hideLoading: true, autoErrorToast: false,
      success: res => {
        if (!finish()) return;
        if (!res || res.code != '200') { reject(res); return; }
        const d = res.data;
        const count = n => Number.isSafeInteger(n) && n >= 0;
        if (!d || !d.team || exactId(d.team.teamId) !== context.teamId
            || exactId(d.team.ownerId) !== ownerId || String(d.team.ownerType) !== String(ownerType)
            || !d.threshold || !count(d.threshold.required) || !count(d.threshold.activeCount)
            || typeof d.threshold.ratio !== 'number' || !Number.isFinite(d.threshold.ratio)
            || d.threshold.ratio < 0 || d.threshold.ratio > 1
            || !d.summary || !count(d.summary.teamDoneCount) || !count(d.summary.totalTasks)
            || !Array.isArray(d.tasks) || !Array.isArray(d.members)
            || d.tasks.some(t => !t || !exactId(t.taskId) || !count(t.completedCount) || typeof t.teamDone !== 'boolean')
            || d.members.some(m => !m || !exactId(m.memberId) || !Array.isArray(m.doneTaskIds) || m.doneTaskIds.some(id => !exactId(id)))) {
          reject(null); return;
        }
        // The matrix and visible roster must use this same membership snapshot.
        if (!d.members.some(m => exactId(m.memberId) === context.reader.id)) {
          reject({ errorCode: 'ORIENT_TEAM_NOT_MEMBER' }); return;
        }
        const self = d.members.find(m => exactId(m.memberId) === context.reader.id);
        // L08-126: activeCount 是任务板上的活跃人数。席位行的名册人数和空位只认 /api/team/info。
        this.setData({ members: d.members.map(m => ({ memberId: exactId(m.memberId),
          memberName: m.name || tr('defaultPlayer'), memberAvatar: m.avatar || '', role: m.role })),
          teamTitle: teamTitleOf(this.data.team, d.members.map(m => ({ name: m.name, role: m.role }))),
          joined: true, leader: self.role == null ? this.data.leader : self.role == 1 });
        this._syncSeatBreath();
        // Only project server completion facts; never infer team completion from member counts.
        const tasks = d.tasks.map(t => ({ taskId: exactId(t.taskId), name: t.name || tr('untitledTask'),
          completedCount: t.completedCount, teamDone: t.teamDone }));
        this.setData({ boardState: 'ready', boardMessage: '',
          board: { threshold: { required: d.threshold.required, activeCount: d.threshold.activeCount },
            summary: { teamDoneCount: d.summary.teamDoneCount, totalTasks: d.summary.totalTasks }, tasks,
            rows: d.members.map(m => {
              const done = new Set(m.doneTaskIds.map(id => String(exactId(id))));
              return { memberId: exactId(m.memberId), name: m.name || tr('defaultPlayer'),
                cells: tasks.map(t => ({ taskId: t.taskId, done: done.has(String(t.taskId)) })) };
            }) } });
        this._loadRanking(context, ownerType, ownerId);
      },
      fail: (res, status) => { if (finish()) reject(res, status); }
    });
  },
  // j4 F4:队长在队伍详情就能看到并处理入队申请(与地图队伍半屏同一接口、同一行形状、同一条 handle 原请求)。
  _loadApplicants(context, show) {
    if (!show) { this.setData({ applicants: [], applicantsState: '' }); return; }
    if (this.data.applicantsState !== 'ready') this.setData({ applicantsState: 'loading' });
    app.sendRequest({
      url: '/api/team/applications', method: 'POST', hideLoading: true, autoErrorToast: false,
      data: JSON.stringify({ teamId: requestId(context.teamId) }), header: { 'Content-Type': 'application/json' },
      success: res => {
        if (!this._readCurrent(context)) return;
        if (!(res && res.code == 200 && Array.isArray(res.data))) { this.setData({ applicantsState: 'error' }); return; }
        this.setData({ applicants: applicantRows(res.data), applicantsState: 'ready' });
      },
      fail: () => { if (this._readCurrent(context)) this.setData({ applicantsState: 'error' }); }
    });
  },
  retryApplicants() {
    const context = this._readContext;
    if (context && this._readCurrent(context) && this.data.leader && this.data.team && Number(this.data.team.status) === 0) this._loadApplicants(context, true);
    else this.load();
  },
  approveApplicant(e) { this._handleApplicant(e.currentTarget.dataset.id, true); },
  rejectApplicant(e) {
    this._confirmationReader = reader(app);
    const dc = this.selectComponent && this.selectComponent('#dcReject');
    if (dc) dc.open('team.reject', { name: e.currentTarget.dataset.name || tr('thisPlayer'), id: exactId(e.currentTarget.dataset.id) });
  },
  onConfirmReject(e) {
    if (this._confirmationReader && !sameReader(app, this._confirmationReader)) return;
    const dc = this.selectComponent && this.selectComponent('#dcReject');
    if (dc) dc.close();
    this._handleApplicant(e.detail.params.id, false);
  },
  _handleApplicant(id, approved) {
    const memberId = exactId(id);
    if (!memberId || !this.data.leader || this._hidden || this._disposed) return;
    if (!this._recovery) this._openRecovery();
    if (this._recovery.pending()) return;
    this._freshCommand = true; return this._recovery.start('handle', { memberId, approved });
  },
  _loadRanking(context, ownerType, ownerId) {
    this.setData({ rankingState: 'loading', boardRanks: [] });
    let settled = false;
    const finish = () => {
      if (settled || !this._readCurrent(context)) return false;
      settled = true;
      return true;
    };
    const reject = (res, status) => {
      const [state, message] = this._boardFailure(res, status);
      if (state === 'not-member' || state === 'login') this._clearMembership();
      if (state === 'error') {
        this.setData({ rankingState: state, boardRanks: [] });
      } else {
        this.setData({ rankingState: state, boardRanks: [],
          board: null, boardState: state, boardMessage: message });
      }
    };
    app.sendRequest({
      url: '/api/orient/team/ranking', method: 'GET', data: { ownerType, ownerId },
      hideLoading: true, autoErrorToast: false,
      success: res => {
        if (!finish()) return;
        if (!res || res.code != '200') { reject(res); return; }
        const rows = res.data;
        if (!Array.isArray(rows) || rows.some(r => !r || !exactId(r.teamId)
            || !Number.isSafeInteger(r.rank) || r.rank < 1
            || !Number.isSafeInteger(r.teamDoneCount) || r.teamDoneCount < 0
            || !Number.isSafeInteger(r.totalTasks) || r.totalTasks < 0)) { reject(null); return; }
        this.setData({ rankingState: 'ready', boardRanks: rows.map(r => ({ teamId: exactId(r.teamId),
          title: r.title || tr('playerTeam'), rank: r.rank, teamDoneCount: r.teamDoneCount, totalTasks: r.totalTasks, mine: r.mine === true })) });
      },
      fail: (res, status) => { if (finish()) reject(res, status); }
    });
  },
  retryBoard() {
    if (this.data.boardState === 'login') { retryLogin(this, app, function () { this.load(); }); return; }
    this.load();
  },

  onErrorAction() {
    if (this.data.errorKind === 'missing-param') {
      wx.navigateBack({ delta: 1, fail() { wx.switchTab({ url: '/pages/talent/list/index' }); } });
      return;
    }
    if (this.data.errorAction === tr('login')) { retryLogin(this, app, function () { this.load(); }); return; }
    this.load();
  },

  // C-02b:队长改「公开招募 / 仅邀请」。后端 POST /api/team/join-mode 只认队长 +
  // joinMode∈{1,2}(没有满员/进行中的状态闸),所以 UI 只在队伍还在招募中(status=0)时
  // 给这一行:满员/已开始/已结束的队伍本就不在「附近的队伍」里,切换对任何界面都没有效果。
  // 提交失败按服务端文案回滚开关,不本地假设成功。
  onJoinModeChange(e) {
    const that = this;
    const team = this.data.team || {};
    const prevMode = team.joinMode == 2 ? 2 : 1;
    const nextMode = (e && e.detail && e.detail.value) ? 2 : 1;
    if (!this.data.leader || team.status != 0 || this._hidden || this._disposed) {
      this.setData({ joinModePublic: prevMode === 2 });
      return;
    }
    if (nextMode === prevMode) return;
    if (!this._recovery) this._openRecovery();
    this.setData({ joinModePublic: prevMode === 2 });
    if (this._recovery.pending()) return;
    this._freshCommand = true; return this._recovery.start('join-mode', { joinMode: nextMode });
  },


  // l-after:邀请队友 = 统一的 Spotify 式邀请页(队名 + 还有 N 个席位);码由 l-misc 的按邀请码生成小程序码接口补上,这里先不画码
  openInvite() {
    if (!this.data.team || !this.data.team.inviteCode) {
      cyToast(tr('inviteExpired'));
      return;
    }
    const t = this.data.team;
    const open = Array.isArray(this.data.openSeats) ? this.data.openSeats.length : null;
    // 邀请人写队长昵称(服务端 members 里 role 1 的那位);读不到就不写
    const lead = (this.data.members || []).find(m => m && Number(m.role) === 1) || null;
    const inviter = lead ? String(lead.memberName || '').trim() : ''; // PG-010:members 已映射为 memberName
    this.setData({ inviteShow: true, inviteCard: { kind: 'invite', id: '', title: t.title || tr('comeTogether'), cover: t.coverUrl || t.topicCover || '', meta: tr('inviteMeta'), inviter, seatsLeft: open } });
  },
  closeInvite() { this.setData({ inviteShow: false }); },

  // ── 邀请码胶囊:点胶囊掀开成两行,点上面那行收起(原型 promo/invite.*,业主已过) ──
  // 只在「在队 + 招募中 + 服务端给了码」时渲染(见 wxml);位置一开始就留好,三拍都只换类名。
  _canShowInvitePill() {
    const team = this.data.team;
    return !!(this.data.joined && team && team.status == 0 && String(team.inviteCode || '').trim());
  },
  openInvitePill() {
    if (this.data.invitePh || !this._canShowInvitePill() || this._hidden || this._disposed) return;
    const reduced = readReducedMotion();
    const run = this._invitePillRun();
    run.next();
    const plan = invitePill.openPlan(reduced);
    this.setData({ invitePh: plan[0].ph, inviteReduced: reduced });
    plan.slice(1).forEach((beat) => {
      run.later(() => { if (!this._disposed) this.setData({ invitePh: beat.ph }); }, beat.at);
    });
  },
  foldInvitePill() {
    if (!this.data.invitePh) return;
    this._stopInvitePill();
    this.setData({ invitePh: 0, inviteCopied: false, inviteReduced: readReducedMotion() });
  },
  // 系统自带「内容已复制」提示,按钮自己变成「已复制」就是回执,不再补 toast;只在写进剪贴板后才翻。
  copyInvitePill() {
    if (!this.data.invitePh || !this._canShowInvitePill()) return;
    const code = String(this.data.team.inviteCode).trim();
    wx.setClipboardData({
      data: code,
      success: () => {
        if (this._disposed) return;
        const run = this._invitePillCopyRun();
        run.next();
        this.setData({ inviteCopied: true });
        run.later(() => { if (!this._disposed) this.setData({ inviteCopied: false }); }, invitePill.COPIED_MS);
      }
    });
  },
  _invitePillRun() { return this._invitePillBeats || (this._invitePillBeats = invitePill.createBeatRunner()); },
  _invitePillCopyRun() { return this._invitePillCopyBeats || (this._invitePillCopyBeats = invitePill.createBeatRunner()); },
  _stopInvitePill() {
    if (this._invitePillBeats) this._invitePillBeats.next();
    if (this._invitePillCopyBeats) this._invitePillCopyBeats.next();
  },
  // 离开页面:停掉排着的拍,展开到一半的直接落到终态,「已复制」复原 —— 回来时不接着播半截。
  _settleInvitePill() {
    this._stopInvitePill();
    if (!this.data.invitePh && !this.data.inviteCopied) return;
    this.setData({ invitePh: this.data.invitePh ? 3 : 0, inviteCopied: false });
  },

  goJoin() {
    if (!this.data.team || !this.data.team.inviteCode) {
      cyToast(tr('inviteExpired'));
      return;
    }
    wx.navigateTo({ url: '/pages/team/join/index?code=' + encodeURIComponent(this.data.team.inviteCode) });
  },

  // l-misc 队伍小程序码:只有在队成员、招募中才给入口;码与加入码都以服务端 /api/team/invite-qrcode 回包为准。
  openInviteQr() {
    if (!this.teamId || !this.data.joined) return;
    const context = { teamId: this.teamId, reader: reader(app) };
    const epoch = this._qrEpoch = (this._qrEpoch || 0) + 1;
    this.setData({ qrSheet: { show: true, state: 'loading', qr: '', code: '', message: '' } });
    inviteQr.load(app, requestId(this.teamId), (view) => {
      if (epoch !== this._qrEpoch || this._hidden || this._disposed || context.teamId !== this.teamId
          || !sameReader(app, context.reader) || !this.data.qrSheet.show) return;
      this.setData({ qrSheet: Object.assign({ show: true }, view) });
    });
  },
  closeInviteQr() {
    this._qrEpoch = (this._qrEpoch || 0) + 1;
    this.setData({ 'qrSheet.show': false });
  },
  copyJoinCode() {
    const code = this.data.qrSheet && this.data.qrSheet.code;
    if (!code) return;
    wx.setClipboardData({ data: code, success() { cyToast(tr('codeCopied')); } });
  },

  // 三段式第一段:三个危险动作都先过确认弹窗。文案(含后果与「此操作不可撤销」)
  // 在 utils/danger-actions.js,这里只给 key。
  quit() {
    this._confirmationReader = reader(app);
    const dc = this.selectComponent && this.selectComponent('#dcQuit');
    if (!dc) return;
    // j4 F9:队员与队长看各自适用的后果(队员不写「你是队长的话…」,也不写不实的「不可撤销」)
    if (this.data.leader) dc.open('team.quit-leader', {});
    else dc.open('team.quit', {});
  },

  kick(e) {
    this._confirmationReader = reader(app);
    const dc = this.selectComponent && this.selectComponent('#dcKick');
    if (dc) dc.open('team.kick', { name: e.currentTarget.dataset.name || tr('thisMember'), id: requestId(e.currentTarget.dataset.id) });
  },

  disband() {
    this._confirmationReader = reader(app);
    const dc = this.selectComponent && this.selectComponent('#dcDisband');
    if (dc) dc.open('team.disband', {});
  },

  // 三段式第二段:一个危险动作一个确认组件实例、一个确认回调。
  // 不做「一个 onDangerConfirm 按 key 派发」—— 那会让一个控件同时写三个接口,
  // 动作台账(scripts/uiaudit)没法把控件和它真正写的那个接口对上。
  onConfirmQuit() { return this.action('/api/team/quit', { teamId: requestId(this.teamId) }, '#dcQuit'); },
  onConfirmKick(e) { return this.action('/api/team/kick', { teamId: requestId(this.teamId), memberId: e.detail.params.id }, '#dcKick'); },
  onConfirmDisband() { return this.action('/api/team/disband', { teamId: requestId(this.teamId) }, '#dcDisband'); },

  /** 解散的更轻替代:改成只退出,队伍留给最早加入的队员(Revolut 185 的 Freeze 位)。 */
  onDisbandAlt() { this.quit(); },

  action(url, data, dcId) {
    if (this._confirmationReader && !sameReader(app, this._confirmationReader)) return;
    if (!exactId(data.teamId) || (data.memberId != null && !exactId(data.memberId)) || this._hidden || this._disposed) return;
    if (!this._recovery) this._openRecovery();
    if (this._recovery.pending()) return;
    const action = url.substring(url.lastIndexOf('/') + 1);
    const dc = this.selectComponent && this.selectComponent(dcId);
    // The durable result panel owns recovery after confirmation, including re-entry.
    if (dc) dc.close();
    this._freshCommand = true; return this._recovery.start(action, data.memberId == null ? {} : { memberId: exactId(data.memberId) });
  },

  // 第七轮 C 第 3 项:卡片图固定用仓内插画 —— 不给 imageUrl 时微信截本页,成员名单、头像和队伍状态
  // 都会进卡片。链接只带邀请码(加入页按码读,后端只回队伍标题、人数与成员昵称头像),不带队伍 id 或成员信息。
  onShareAppMessage() {
    if (!this.data.team || !this.data.team.inviteCode) {
      return { title: tr('teamInviteExpired'), path: '/pages/index/index', imageUrl: ROAM_SHARE_COVER };
    }
    return {
      title: this.data.team.title || tr('comeTogether'),
      path: '/pages/team/join/index?code=' + encodeURIComponent(this.data.team.inviteCode),
      imageUrl: ROAM_SHARE_COVER
    };
  }
});
