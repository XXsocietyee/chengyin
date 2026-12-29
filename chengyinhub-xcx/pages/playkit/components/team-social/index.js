// cy-team-social · r17 L15 队伍层:点「队伍」看队友走到哪了(只读,业主 12-22:不要快捷动作,要看得到队友的进度)。
// GET /api/team/social/state 6 秒一次,页面隐藏即停;面板打开时带 progress=1 才查队友进度。
// 投票 / 内鬼只在路线配了时由服务端给出;写口都是领队或本人一票,结果以服务端回包为准。
// 不在队伍里(available=false)整块不画;单人永远不受影响。
const { socialView, layerOf, panelBodyHeight } = require('../../utils/team-social.js');
const toast = require('../../../../utils/toast.js');

const POLL_MS = 6000;
const JSON_HEADER = { 'content-type': 'application/json' };

// 请求在后台或拆组件后才返回时，不再持有旧组件，也不能停掉新一轮轮询。
function readTeam(poll, id, data) {
  getApp().sendRequest({ url: '/api/team/social/state', method: 'GET', data, hideLoading: true, silentError: true,
    success(r) {
      const c = poll.owner;
      if (!c || id !== c.data.activityId) return;
      if (c.data.offline) c.setData({ offline: false });
      c._apply(r || {}); c._solo();
    },
    fail(r) {
      const c = poll.owner;
      if (!c || id !== c.data.activityId) return;
      if (r && r.code == 404) { c._idle = true; c._stop(); return; }   // 旧服务没有接口，开下一站再问
      if (!c.data.offline) c.setData({ offline: true });
    } });
}

Component({
  properties: {
    activityId: { type: Number, value: 0 },
    nodeId: { type: Number, value: 0 },
  },
  data: { v: { show: false }, open: false, peek: false, offline: false, bodyH: 0 },
  observers: {
    activityId() { this._state = null; this._restart(); },
    nodeId(id) {
      if (id > 0 && this._idle) this._restart();   // 单人时已停轮询:开站再问一次,有队友了就恢复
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
    _stop() {
      if (this._poll) { this._poll.owner = null; this._poll = null; }
      if (this._t) { clearInterval(this._t); this._t = null; }
    },
    _restart() {
      this._stop();
      if (!(this.data.activityId > 0)) { this._state = null; this._view({ show: false }); return; }
      this._idle = false;
      this._t = setInterval(() => this._read(), POLL_MS);
      this._read();
    },
    _apply(r) {
      if (!(r && (r.code == 200 || r.code == '200') && r.data)) return false;
      // 投票回包 / 收起时的轮询不带 members:留着上一次的,重新打开先看到旧的再刷新
      this._state = Object.assign({}, r.data, { members: r.data.members || (this._state && this._state.members) });
      const v = socialView(this._state);
      this._view(v);
      this.triggerEvent('state', { available: v.show, isLeader: !!v.isLeader });   // 页面据此给指认卡挂「全队投票」(新开的卡也能及时拿到)
      if (v.vote && v.vote.closed && v.vote.id !== this._told) { this._told = v.vote.id; this.triggerEvent('vote', { kind: v.vote.kind, choice: v.vote.choice }); }
      return true;
    },
    _read() {
      const id = this.data.activityId;
      // 轮询:不弹 toast(6 秒一次会刷屏),读失败在面板里写一行「队伍状态稍后更新」,下一轮读到就收;不在队伍由回包 available=false 停轮询
      const data = this.data.open ? { activityId: id, progress: 1 } : { activityId: id };
      const poll = this._poll || (this._poll = { owner: this });
      readTeam(poll, id, data);
    },
    /** 服务端答「不在队伍」就停轮询;请求失败不算 */
    _solo() {
      if (this._state && this._state.available === false) { this._idle = true; this._stop(); }
    },
    _post(url, body) {
      if (this._busy) return;   // 防连点的忙碌位只给逻辑用,不进渲染(死数据字段门禁)
      this._busy = true;
      const done = (r) => {
        this._busy = false;
        if (!this._apply(r || {})) toast((r && r.msg) || '没有成功，请重试');
        else if (this.data.open && !this._state.members) this._read();   // 从指认卡直接打开面板:补上队友进度
      };
      getApp().sendRequest({ url, method: 'POST', data: Object.assign({ activityId: this.data.activityId }, body), header: JSON_HEADER, hideLoading: true, silentError: true,
        success: done, successStatusAbnormal: () => done({}), fail: () => { this._busy = false; toast('网络不稳，请重试'); } });
    },
    onToggle() {
      this._view(this.data.v, !this.data.open);
      if (this.data.open) this._read();
    },
    onPeek() { this.setData({ peek: !this.data.peek }); },
    onImposterVote() { this._post('/api/team/social/vote/open', { kind: 'IMPOSTER' }); },
    onCast(e) { const v = this.data.v.vote; if (v && !v.closed) this._post('/api/team/social/vote/cast', { voteId: v.id, choice: e.currentTarget.dataset.id }); },
    onClose() { const v = this.data.v.vote; if (v) this._post('/api/team/social/vote/close', { voteId: v.id }); },
    /** 页面转来的「全队指认」:选项就是指认组件里服务端给的嫌疑人。 */
    openAccuse(options, nodeId) { this._view(this.data.v, true); this._post('/api/team/social/vote/open', { kind: 'ACCUSE', nodeId, options }); },
    noop() {},
  },
});
