// cy-team-social · r17 L15 组队社交层面板(同步会话 / 团队指认 / 内鬼模式)。
// 只读 GET /api/team/social/state(6 秒一次,页面隐藏即停);写口都是领队或本人一票,结果以服务端回包为准。
// 不在队伍里(available=false)整块不画;单人永远不受影响。
const { socialView, layerOf, panelBodyHeight } = require('../../utils/team-social.js');
const toast = require('../../../../utils/toast.js');

const POLL_MS = 6000;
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
      if (id > 0 && this._state && this._state.isLeader && id !== this._lead) { this._lead = id; this._post('/sync', { action: 'LEAD', nodeId: id }, true); }
      if (this._state) this._view(socialView(this._state, id));
    },
  },
  lifetimes: { attached() { this._restart(); }, detached() { this._stop(); } },
  pageLifetimes: { show() { this._restart(); }, hide() { this._stop(); } },
  methods: {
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
      this._read();
      this._t = setInterval(() => this._read(), POLL_MS);
    },
    _send(path, method, data, done) {
      const app = getApp();
      app.sendRequest({ url: '/api/team/social' + path, method, data, header: method === 'POST' ? JSON_HEADER : undefined, hideLoading: true, silentError: true,
        success: (r) => done(r || {}), successStatusAbnormal: () => done({}), fail: () => done({}) });
    },
    _apply(r) {
      if (!(r && (r.code == 200 || r.code == '200') && r.data)) return false;
      this._state = r.data;
      const v = socialView(r.data, this.data.nodeId);
      this._view(v);
      this.triggerEvent('state', { available: v.show, isLeader: !!v.isLeader, paused: !!v.paused });   // 页面据此给指认卡挂「全队投票」(新开的卡也能及时拿到)
      if (v.vote && v.vote.closed && v.vote.id !== this._told) { this._told = v.vote.id; this.triggerEvent('vote', { kind: v.vote.kind, choice: v.vote.choice }); }
      return true;
    },
    _read() {
      const id = this.data.activityId;
      this._send('/state?activityId=' + id, 'GET', undefined, (r) => { if (id === this.data.activityId) this._apply(r); });
    },
    _post(path, body, quiet) {
      if (this.data.busy && !quiet) return;
      if (!quiet) this.setData({ busy: true });
      this._send(path, 'POST', Object.assign({ activityId: this.data.activityId }, body), (r) => {
        if (!quiet) this.setData({ busy: false });
        if (!this._apply(r) && !quiet) toast((r && r.msg) || '没有成功，请重试');
      });
    },
    onToggle() { this._view(this.data.v, !this.data.open); },
    onPeek() { this.setData({ peek: !this.data.peek }); },
    onPause() { this._post('/sync', { action: this.data.v.paused ? 'RESUME' : 'PAUSE' }); },
    onImposter() { this._post('/imposter', { on: !this.data.v.imp.on }); },
    onImposterVote() { this._post('/vote/open', { kind: 'IMPOSTER' }); },
    onCast(e) { const v = this.data.v.vote; if (v && !v.closed) this._post('/vote/cast', { voteId: v.id, choice: e.currentTarget.dataset.id }); },
    onClose() { const v = this.data.v.vote; if (v) this._post('/vote/close', { voteId: v.id }); },
    onFollow() { const f = this.data.v.follow; if (f) this.triggerEvent('follow', { nodeId: f.nodeId }); },
    /** 页面转来的「全队指认」:选项就是指认组件里服务端给的嫌疑人。 */
    openAccuse(options, nodeId) { this._view(this.data.v, true); this._post('/vote/open', { kind: 'ACCUSE', nodeId, options }); },
    noop() {},
  },
});
