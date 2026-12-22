// cy-team-social · r17 L15 组队社交层面板(同步会话 / 团队指认 / 内鬼模式)。
// 只读 GET /api/team/social/state(6 秒一次,页面隐藏即停);写口都是领队或本人一票,结果以服务端回包为准。
// 不在队伍里(available=false)整块不画;单人永远不受影响。
const { socialView, layerOf, panelBodyHeight } = require('../../utils/team-social.js');
const toast = require('../../../../utils/toast.js');

const POLL_MS = 6000;
const PLAY_ON = 'ts_play_on';   // 本人点过「继续」的那次暂停(只记最近一次);退出重进仍有效,新的暂停编号不同
const JSON_HEADER = { 'content-type': 'application/json' };

Component({
  properties: {
    activityId: { type: Number, value: 0 },
    nodeId: { type: Number, value: 0 },
  },
  data: { v: { show: false }, open: false, peek: false, busy: false, bodyH: 0 },
  observers: {
    activityId() { this._restart(); },
    nodeId(id) {
      // 领队打开哪一站就上报哪一站,队员据此「跟上领队」
      if (id > 0 && this._state && this._state.isLeader && id !== this._lead) { this._lead = id; this._post('/api/team/social/sync', { action: 'LEAD', nodeId: id }, true); }
      if (this._state) this._view(this._social(id));
      if (id > 0 && this._idle) this._restart();   // 单人时已停轮询:开站再问一次,有队友了就恢复
    },
  },
  lifetimes: { attached() { this._restart(); }, detached() { this._stop(); } },
  pageLifetimes: { show() { this._restart(); }, hide() { this._stop(); } },
  methods: {
    _social(nodeId) { return socialView(this._state, nodeId, this._playOn); },
    /** 落视图;层级变了才通知页面换 .ts-host 类 */
    _view(v, open = this.data.open) {
      if (!this._win) try { this._win = wx.getWindowInfo(); } catch (e) { this._win = {}; }
      this.setData({ v, open, bodyH: open && v.show ? panelBodyHeight(v, this._win) : 0 });
      const layer = layerOf(v, open);
      if (layer !== this._layer) this.triggerEvent('layer', { layer: this._layer = layer });
    },
    _stop() { if (this._t) { clearInterval(this._t); this._t = null; } },
    _restart() {
      this._stop();
      if (!(this.data.activityId > 0)) { this._state = null; this._view({ show: false }); return; }
      try { this._playOn = wx.getStorageSync(PLAY_ON) || ''; } catch (e) { this._playOn = ''; }
      this._idle = false;
      this._t = setInterval(() => this._read(), POLL_MS);
      this._read();
    },
    _send(url, method, data, done) {
      const app = getApp();
      app.sendRequest({ url, method, data, header: method === 'POST' ? JSON_HEADER : undefined, hideLoading: true, silentError: true,
        success: (r) => done(r || {}), successStatusAbnormal: () => done({}), fail: () => done({}) });
    },
    _apply(r) {
      if (!(r && (r.code == 200 || r.code == '200') && r.data)) return false;
      this._state = r.data;
      const v = this._social(this.data.nodeId);
      this._view(v);
      this.triggerEvent('state', { available: v.show, isLeader: !!v.isLeader, paused: !!v.mask });   // 页面据此给指认卡挂「全队投票」(新开的卡也能及时拿到)
      if (v.vote && v.vote.closed && v.vote.id !== this._told) { this._told = v.vote.id; this.triggerEvent('vote', { kind: v.vote.kind, choice: v.vote.choice }); }
      return true;
    },
    _read() {
      const id = this.data.activityId;
      this._send('/api/team/social/state?activityId=' + id, 'GET', undefined, (r) => { if (id === this.data.activityId) { this._apply(r); this._solo(); } });
    },
    /** 服务端答「不在队伍」就停轮询;请求失败不算 */
    _solo() {
      if (this._state && this._state.available === false) { this._idle = true; this._stop(); }
    },
    _post(url, body, quiet) {
      if (this.data.busy && !quiet) return;
      if (!quiet) this.setData({ busy: true });
      this._send(url, 'POST', Object.assign({ activityId: this.data.activityId }, body), (r) => {
        if (!quiet) this.setData({ busy: false });
        if (!this._apply(r) && !quiet) toast((r && r.msg) || '没有成功，请重试');
      });
    },
    onToggle() { this._view(this.data.v, !this.data.open); },
    onPeek() { this.setData({ peek: !this.data.peek }); },
    onPause() { this._post('/api/team/social/sync', { action: this.data.v.paused ? 'RESUME' : 'PAUSE' }); },
    /** 队员在自己手机上接着玩:不发请求、不替全队解除;同一次暂停不再盖 */
    onPlayOn() {
      this._playOn = this.data.v.pauseId || '';
      try { wx.setStorageSync(PLAY_ON, this._playOn); } catch (e) { /* 存不下:本次进页仍有效 */ }
      this._view(this._social(this.data.nodeId));
      this.triggerEvent('state', { available: true, isLeader: false, paused: false });
    },
    onImposter() { this._post('/api/team/social/imposter', { on: !this.data.v.imp.on }); },
    onImposterVote() { this._post('/api/team/social/vote/open', { kind: 'IMPOSTER' }); },
    onCast(e) { const v = this.data.v.vote; if (v && !v.closed) this._post('/api/team/social/vote/cast', { voteId: v.id, choice: e.currentTarget.dataset.id }); },
    onClose() { const v = this.data.v.vote; if (v) this._post('/api/team/social/vote/close', { voteId: v.id }); },
    onFollow() { const f = this.data.v.follow; if (f) this.triggerEvent('follow', { nodeId: f.nodeId }); },
    /** 页面转来的「全队指认」:选项就是指认组件里服务端给的嫌疑人。 */
    openAccuse(options, nodeId) { this._view(this.data.v, true); this._post('/api/team/social/vote/open', { kind: 'ACCUSE', nodeId, options }); },
    noop() {},
  },
});
