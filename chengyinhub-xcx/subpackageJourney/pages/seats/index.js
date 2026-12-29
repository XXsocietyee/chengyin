const api = require('../../utils/journey-api.js');
const view = require('../../utils/journey-view.js');
const modal = require('../../../utils/modal.js');
const { resolveTopicCover } = require('../../../utils/topic-share.js');
const illus = require('../../components/cy-illus/art.js');
const joinView = require('../../utils/join-view.js');
const lobby = require('../../utils/lobby-view.js');
const app = getApp();

/* P5 票内席位：仅购票人可见。数量、状态、有效期全读服务端；写动作只在服务端声明支持时出现。
 * 释放已领取席位按清单 §24.3 暂不开放（已结束局/并发保护仍在补证）。
 * r2-store 2026-11-10:按 refs3/STRUCTURE.md §2 重排成「开局大厅」—— 主题头 → 以谁身份游玩 → 一起玩的人 N/M →
 * 怎么玩(服务端 choices,≥2 席才出)→ 底部「去起点」;邀请收进半屏(发给微信好友 + 已邀请/撤回)。
 * 二维码、加入码、玩法选择写接口、同时开始/各自时间服务端都没有,不画。 */

const INVITE_KEY = 'journey-seat-invite:';

Page({
  data: { state: 'loading', stateKind: 'loading', stateTitle: '加载中', stateCta: '',
    actionError: '',
    lobby: null, head: null, me: null, tiles: [], inviteShow: false, inviteShareReady: true, inviteCard: null, playUrl: '', privacyGateShow: false,
    transfer: { show: false, no: 0, name: '', phone: '', nameError: '', phoneError: '', busy: false, error: '' } },

  showPrivacyGate() { this.setData({ privacyGateShow: true }); },
  onPrivacyGateSettled() { this.setData({ privacyGateShow: false }); },

  onLoad(options) {
    this._registrationId = view.isId(options && options.registrationId) ? String(options.registrationId) : '';
    if (!this._registrationId) { this.setData({ state: 'missing', stateKind: 'missing-param', stateTitle: '链接已失效', stateCta: '返回' }); return; }
    // 首次 onShow 紧跟 onLoad,不连打两次席位接口
    this._deferShowRefresh = true;
    this.load();
  },

  // 从资料页或后台回来:席位可能已被领取,昵称也可能刚改过。转赠半屏里已填的称呼和手机号留着。
  onShow() {
    if (!this._registrationId || this._unloaded) return;
    if (this._deferShowRefresh) { this._deferShowRefresh = false; return; }
    this.load();
    if (this._extrasRead) this._loadMe();
  },

  onUnload() {
    this._unloaded = true;
    this._epoch = (this._epoch || 0) + 1;
    this._meEpoch = (this._meEpoch || 0) + 1;
  },

  _pending() { try { return wx.getStorageSync(INVITE_KEY + this._registrationId) || ''; } catch (e) { return ''; } },
  _setPending(id) { try { if (id) wx.setStorageSync(INVITE_KEY + this._registrationId, id); else wx.removeStorageSync(INVITE_KEY + this._registrationId); } catch (e) { /* 本页仍保留 */ } this._pendingId = id; },

  onStateCta() {
    if (this.data.state !== 'missing') { this.load(); return; }
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 }); else wx.switchTab({ url: '/pages/index/index' });
  },

  load() {
    const epoch = this._epoch = (this._epoch || 0) + 1;
    if (this.data.state !== 'ready') this.setData({ state: 'loading', stateKind: 'loading', stateTitle: '加载中', stateCta: '' });
    api.seats(app, this._registrationId).then(res => {
      if (epoch !== this._epoch || this._unloaded) return;
      if (!api.ok(res) || !res.data) {
        const denied = Number(res && res.code) === 403 || (res && res.httpStatus === 403);
        this.setData({ state: denied ? 'denied' : 'error', stateKind: denied ? 'no-permission' : 'data',
          stateTitle: denied ? (res.msg || '席位管理仅购票人可看') : '席位暂未加载', stateCta: denied ? '' : '重新加载' });
        return;
      }
      this._summary = res.data;
      const seats = view.seatsView(res.data);
      this._seats = seats;
      // L09-058:邀请对应的席位已不在「等待领取」(被领 / 过期 / 撤销)⇒ 旧邀请令牌作废,不再拿去分享
      if (this._invite) {
        const invited = (seats && seats.seats || []).find(seat => seat.invitationId === String(this._invite.invitationId));
        if (!invited || invited.state !== 'INVITED') { this._invite = null; this._inviteToken = ''; this._tokenShared = false; }
      }
      this.setData({ state: 'ready', lobby: lobby.lobbyView(seats, res.data, this.data.me), playUrl: lobby.playUrl(seats), inviteShareReady: this._inviteShareReady() });
      if (!this._extrasRead) { this._extrasRead = true; this._loadExtras(seats); }
    });
  },

  // 主题头 / 本人昵称头像 / 怎么玩:三路只读,任一失败只是那一块不出,不挡大厅
  _loadExtras(seats) {
    if (seats.topicId) {
      app.sendRequest({ url: '/api/topic/info-to-user', method: 'POST', data: { id: seats.topicId }, hideLoading: true, autoErrorToast: false,
        success: res => {
          const d = res && String(res.code) === '200' && res.data;
          if (d && d.name) this.setData({ head: { name: d.name, cover: resolveTopicCover(d, path => app.getImgUrl(path)) } });
          if (d && !this._dicePre && typeof require.async === 'function') {
            require.async('../../../pages/topic/utils/dice-ahead.js').then(m => {
              if (!this._unloaded && !this._dicePre && m) this._dicePre = m.diceAhead(m.diceOn(d));
            }).catch(() => {});
          }
        } });
      const q = Number(seats.ownerType) === 2 && seats.ownerId ? { activityId: seats.ownerId } : { topicId: seats.topicId };
      api.choices(app, q).then(res => {
        if (!api.ok(res)) return;
        const m = joinView.modeTiles(res.data);
        if (m) this.setData({ tiles: m.tiles });
      });
    }
    this._loadMe();
  },

  _loadMe() {
    const epoch = this._meEpoch = (this._meEpoch || 0) + 1;
    app.sendRequest({ url: '/api/user/info', method: 'POST', hideLoading: true, autoErrorToast: false,
      success: res => {
        if (epoch !== this._meEpoch || this._unloaded || this.data.state !== 'ready') return;
        const u = res && String(res.code) === '200' && res.data;
        if (!u) return;
        const name = String(u.nickname || '').trim();
        const me = { name, avatar: u.avatar || '', initial: name ? name.slice(0, 1) : '我' };
        this.setData({ me, lobby: lobby.lobbyView(this._seats, this._summary, me) });
      } });
  },

  // l-after:邀请同行走统一的 Spotify 式邀请页(cy-share-card kind=invite):主题封面 + 名称、邀请人、还有 N 个席位、信封插图
  onOpenInvite() {
    const l = this.data.lobby;
    if (!l || !l.canInvite) return;
    const head = this.data.head || {};
    const me = this.data.me || {};
    const s = this._summary || {};
    // 已经发出去的邀请占着那个席位。还有空席时另开一条，不把同一枚码再交给下一位。
    if (this._spentInvitedToken() && this._freeSeatsRemain()) this._dropSharedInvite();
    this.setData({ inviteShow: true, inviteShareReady: this._unusedInviteToken(), inviteCard: {
      kind: 'invite', id: String(s.topicId || ''), title: head.name || '一起来玩', cover: head.cover || '',
      inviter: me.name || '', seatsLeft: l.openCount, art: illus.layers('envelope').fg
    } });
    if (!this._inviteToken && !this._busy) this.onInvite();
  },
  onSeatTap(e) { if (e.currentTarget.dataset.tappable) this.onOpenInvite(); },
  onCloseInvite() { this.setData({ inviteShow: false }); },
  onEditMe() { wx.navigateTo({ url: '/pages/gerenziliao/gerenziliao' }); },
  onGoStart() {
    if (!this.data.playUrl || this._navigating) return;
    this._navigating = true;
    wx.navigateTo({ url: this.data.playUrl, complete: () => { this._navigating = false; } });
  },

  onInvite() {
    if (this._busy) return;
    const requestId = this._pendingId || this._pending() || view.newRequestId('seatinv');
    this._setPending(requestId);
    this._busy = true; // 只防连点,不渲染
    this.setData({ actionError: '', inviteShareReady: this._inviteShareReady() });
    api.seatInvite(app, this._registrationId, requestId).then(res => {
      this._busy = false;
      if (res.netFail || res.code === 'fail' || Number(res.code) >= 500) {
        this.setData({ actionError: '结果还没确认，请稍后查询' });
        return;
      }
      this._setPending('');
      if (!api.ok(res) || !res.data || !res.data.token) { this.setData({ actionError: res.msg || '邀请失败' }); this.load(); return; }
      this._invite = res.data;
      this._inviteToken = res.data.token; // 只给分享路径用,不渲染
      this._tokenShared = false;
      this._markInviteShareReady();
      this.load();
    });
  },

  onCancel(e) {
    const id = e.currentTarget.dataset.id;
    const seat = ((this._seats || {}).seats || []).find(s => s.invitationId === String(id));
    if (!seat || this._busy) return;
    modal.show({ dangerKey: 'seat.invite-cancel', dangerParams: { name: seat.no }, success: r => {
      if (!r || !r.confirm) return;
      const requestId = view.newRequestId('seatcxl');
      this._busy = true;
      this.setData({ actionError: '' });
      api.seatCancel(app, id, requestId).then(res => {
        this._busy = false;
        if (!api.ok(res) && !res.netFail) this.setData({ actionError: res.msg || '撤销失败' });
        if (this._invite && String(this._invite.invitationId) === String(id)) { this._invite = null; this._inviteToken = ''; this._tokenShared = false; this._markInviteShareReady(); }
        this.load();
      });
    } });
  },

  /* DEC-F12 B 按手机号转赠:空闲席位 → 半屏填称呼 + 手机号 → 确认。号码只在这次请求里明文出现,回来的只有脱敏号。 */
  onOpenTransfer(e) {
    const no = Number(e.currentTarget.dataset.no);
    const ok = ((this.data.lobby || {}).transferable || []).some(t => t.no === no);
    if (!ok) return;
    this._transferReqId = '';
    this.setData({ transfer: { show: true, no, name: '', phone: '', nameError: '', phoneError: '', busy: false, error: '' } });
  },
  onCloseTransfer() { if (!this.data.transfer.busy) this.setData({ 'transfer.show': false }); },
  onTransferName(e) { this._transferReqId = ''; this.setData({ 'transfer.name': e.detail.value, 'transfer.nameError': '', 'transfer.error': '' }); },
  onTransferPhone(e) { this._transferReqId = ''; this.setData({ 'transfer.phone': e.detail.value, 'transfer.phoneError': '', 'transfer.error': '' }); },
  onTransferConfirm() {
    const t = this.data.transfer;
    if (t.busy) return;
    const err = view.transferErrors(t.name, t.phone);
    if (err.name || err.phone) { this.setData({ 'transfer.nameError': err.name, 'transfer.phoneError': err.phone }); return; }
    // 同一次填写重点「确认」沿用同一 requestId:网络未知时由服务端重放,不会多占一席
    const requestId = this._transferReqId || (this._transferReqId = view.newRequestId('seatphone'));
    this.setData({ 'transfer.busy': true, 'transfer.error': '' });
    api.seatTransferPhone(app, Number(this._registrationId), t.no, String(t.name).trim(), view.normalizePhone(t.phone), requestId).then(res => {
      if (res.netFail || res.code === 'fail' || Number(res.code) >= 500) {
        this.setData({ 'transfer.busy': false, 'transfer.error': '结果还没确认，请再点一次' });
        return;
      }
      this._transferReqId = '';
      if (!api.ok(res)) { this.setData({ 'transfer.busy': false, 'transfer.error': res.msg || '转赠失败' }); return; }
      this.setData({ transfer: { show: false, no: 0, name: '', phone: '', nameError: '', phoneError: '', busy: false, error: '' } });
      this.load();
    });
  },

  _freeSeatsRemain() {
    const lobby = this.data.lobby;
    return !!(lobby && lobby.canInvite && Number(lobby.openCount) > 0);
  },
  _inviteSeat() {
    if (!this._invite || !this._invite.invitationId) return null;
    const id = String(this._invite.invitationId);
    return ((this._seats && this._seats.seats) || []).find(seat => String(seat.invitationId) === id) || null;
  },
  // 这枚码对应的席位已经是「等待领取」,并且已经分享过一次。还有空席时不能再发它。
  _spentInvitedToken() {
    const seat = this._inviteSeat();
    return !!(this._tokenShared && this._inviteToken && seat && seat.state === 'INVITED');
  },
  _unusedInviteToken() {
    return !!(this._inviteToken && !this._tokenShared);
  },
  // 半屏开着且没有未使用的席位码(含下一席请求还在飞)时,主按钮不能是分享。
  _inviteShareReady() {
    return !this.data.inviteShow || this._unusedInviteToken();
  },
  _markInviteShareReady() {
    this.setData({ inviteShareReady: this._inviteShareReady() });
  },
  _dropSharedInvite() {
    this._invite = null;
    this._inviteToken = '';
    this._tokenShared = false;
    // 与清掉令牌同一次 setData。微信会同步写回 this.data,下一次点击读到的已是普通按钮。
    this._markInviteShareReady();
  },
  _topicShare() {
    const s = this._summary || {};
    return { title: '一起来玩', path: s.topicId ? '/pages/topic/index/index?id=' + s.topicId : '/pages/index/index' };
  },
  _inviteShare(token) {
    const s = this._summary || {};
    const target = Number(s.ownerType) === 2 ? 'aid=' + s.ownerId + '&tid=' + (s.topicId || '') : 'tid=' + (s.topicId || '');
    return {
      title: '一起来玩',
      path: '/subpackageJourney/pages/landing/index?k=s&t=' + encodeURIComponent(token) + '&' + target
    };
  },

  onShareAppMessage() {
    // 已经分享过、席位仍在等待领取：还有空席就作废这枚码，给下一位另开一条。
    if (this._spentInvitedToken() && this._freeSeatsRemain()) {
      this._dropSharedInvite();
      if (!this._busy) this.onInvite();
    }
    const token = this._inviteToken;
    if (token && this._freeSeatsRemain()) {
      // 这次分享用掉当前空席的码。下一席另发，不把同一枚再交给下一位。
      this._tokenShared = true;
      this._dropSharedInvite();
      if (!this._busy) this.onInvite();
    } else if (token && this._inviteSeat() && this._inviteSeat().state === 'INVITED') {
      this._tokenShared = true;
      this._markInviteShareReady();
    } else if (!token && this._freeSeatsRemain() && !this._busy) {
      this.onInvite();
    }
    // L09-058:半屏关着、还没有有效邀请令牌(右上角菜单、令牌已被领走)⇒ 分享主题页,不发一条领不了的席位链接。
    // 半屏还开着且没有未使用的码:不能把主题页交给下一位。主按钮此时也不是 open-type=share。
    if (!token) {
      if (this.data.inviteShow) {
        this._markInviteShareReady();
        return;
      }
      return this._topicShare();
    }
    return this._inviteShare(token);
  }
});
