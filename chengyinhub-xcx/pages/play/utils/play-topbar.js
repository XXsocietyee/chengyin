// 故事流顶栏(2026-10-30 业主定稿原型 claude.ai/artifact/KaK7pWb3P2XeSkxs6oc2rh):
//   左上角两种显示 —— 罗盘 / 地图(GTA III 式雷达:人在正中、地图随朝向转、北针在边上、下一站超出范围钉在边上);
//     罗盘点一下切地图,地图点一下进大地图(openStoryMap),右下角收回罗盘;选过的显示记在本机。
//   右上角:背包(打开既有的定稿背包,不改它)、案件册(主题有内容才出现)、游玩工具。
//   「…」里新增「各站奖励」:本主题各站的奖励与领取状态。
// 新接口:GET /api/play/journey/casebook、GET /api/play/journey/backpack(后端早已有,小程序此前没有入口)。

const NAV_KEY = 'cy_play_nav_mode';     // 'compass' | 'map'
const RIM_METERS = 150;                 // 雷达半径大约覆盖的距离(地图 scale 16 时),下一站更远就钉在边上
const FAR_METERS = 30000;               // 人离下一站这么远(在家先看、外地打开):圆里以下一站为中心,不然是一片没有路的底
const HEADING_STEP = 4;                 // 朝向变化小于这个角度不 setData

const { chinaParts } = require('../../../utils/datetime.js');
const PF = require('./perf-flags.js');   // radar / hud 构建期开关
const compassRef = require('./compass-ref.js');   // 同包副本(scripts/shared-copies.json compass-ref;计数挂在 wx 上与 playkit 那份共享)· 真机 1219 R4:和罗盘玩法卡共用开关,谁关都不掐另一个
function bearing(from, to) {
  const r = Math.PI / 180, y = Math.sin((to.lng - from.lng) * r) * Math.cos(to.lat * r);
  const x = Math.cos(from.lat * r) * Math.sin(to.lat * r) - Math.sin(from.lat * r) * Math.cos(to.lat * r) * Math.cos((to.lng - from.lng) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function meters(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(h));
}
/** 下一站在雷达上的位置:范围内 → null(地图自己画);范围外 → 边上指针的角度(相对屏幕上方)。 */
function rimPointer(player, target, heading) {
  if (!player || !target || !(player.lat && target.lat)) return null;
  if (meters(player, target) <= RIM_METERS) return null;
  return Math.round(((bearing(player, target) - (heading || 0)) % 360 + 360) % 360);
}
const far = (d) => { const p = d.fmPlayer, t = d.nextNode; return !!(d.dice && d.dice.on && p && t && p.lat && t.lat && meters(p, t) > FAR_METERS); };
/** 圆里要的两样:边上指针、是不是离得太远(太远时没有指针,也不画「我」;只管开了掷骰的,别的主题照旧) */
const rim = (d, heading) => { const navFar = far(d); return { navFar, navRim: navFar ? null : rimPointer(d.fmPlayer, d.nextNode, heading) }; };
const REL = { ally: '信任', neutral: '中立', guarded: '戒备' };
function hhmm(at) { const t = Number(at) > 0 ? chinaParts(Number(at)) : null; if (!t) return ''; const p = (n) => (n < 10 ? '0' : '') + n; return p(t.hours) + ':' + p(t.minutes); }  // L02-077
// 日志里的数值变化用主题自己的叫法(生命值 / 保温储备 …),不写死「HP」
function delta(l, bag) {
  const names = (bag && bag.names) || {}, out = [];
  if (Number(l.hpDelta)) out.push((names.hp || '生命') + ' ' + (l.hpDelta > 0 ? '+' : '') + l.hpDelta);
  if (Number(l.luckDelta)) out.push((names.luck || '运气') + ' ' + (l.luckDelta > 0 ? '+' : '') + l.luckDelta);
  return out.join(' · ');
}
/** 有没有带坐标的站：一个都没有就没有地图可画 */
const placed = (d) => (d.fmNodes || []).some((n) => n && n.lat && n.lng);
const ok = (res) => res && (res.code == 200 || res.code == '200') && res.data;
const nonEmpty = (cb) => !!cb && ['facts', 'relations', 'costs', 'log'].some((k) => Array.isArray(cb[k]) && cb[k].length);

const data = {
  navMap: false, navHeading: 0, navRim: null,
  hasCasebook: false,
  casebook: { show: false, loading: false, error: '', facts: [], relations: [], costs: [], log: [], found: 0, total: 0 },
  journeyRewards: { show: false, loading: false, error: '', rows: [] },
};

function methods(req) {
  // 写成 const 对象再返回:台账 / 处理器门禁(xcx-scan)只扫模块里 `const X = {` 的键
  const api = {
    _initTopbar() { /* 每局从罗盘开始(原型 core.js:123),不读上一局的选择 */ },
    _stopTopbar() { this._stopHeading(); },
    /** 罗盘点一下 → 地图;地图点一下 → 大地图。 */
    onNavTap() {
      if (!this.data.navMap) { this._setNav(true); if (!this.data.navMap) { if ((this.data.dice || {}).on) this.openStoryMap(); else this.openMapPopup(); } return; }   // 雷达开不出:出导航卡;掷骰的直接开大地图
      if ((this.data.dice || {}).on) { this.openStoryMap(); return; }   // 业主 1224:掷骰的小地图点开就是整条路线
      if (this.openMapPopup && (this.data.radarImg || !placed(this.data))) { this.openMapPopup(); return; }   // parity2:原型点雷达 → 导航弹层(mapPopup)
      this.openStoryMap();
    },
    foldNavMap() { this._setNav(false); },
    _setNav(on) {
      // proto-1208(lead r2:左上角出现一个大灰盘):有外观的主题,雷达只画原型那张烘好的平面图;图还没有就留在罗盘,不退到原生地图的灰底
      if (on && ((this.data.lookOn && !(this.data.dice || {}).on) || !placed(this.data)) && !(this._flyLayout && this._flyLayout.img)) on = false;
      if (PF.has('radar')) on = false;
      // AUDIT-SYSTEM(业主 12-09「照原型」):原型 core.js:123 每局 S.nav='compass' 重来,不记在本机
      this.setData(Object.assign({ navMap: on, navFar: false, navRim: null }, on ? rim(this.data, this.data.navHeading) : null));
      if (on) { this._startHeading(); if (this._flushTrail) this._flushTrail(true); } else this._stopHeading();   // r17-L21:雷达一露出就补发轨迹(读正文时不再定时发)
      if (this._radarPaint) this._radarPaint(true);
    },
    // 减少动态效果时地图保持北朝上,不跟朝向转
    _startHeading() {
      if (this._headingCb || this.data.reducedMotion || typeof wx.onCompassChange !== 'function' || PF.has('hud')) return;
      this._headingCb = (res) => {
        const dir = Math.round(res && res.direction || 0), now = Date.now();
        const delta = Math.abs(((dir - this.data.navHeading + 540) % 360) - 180);
        if (delta < HEADING_STEP || now - (this._headingAt || 0) < 200) return;
        this._headingAt = now;
        this.setData(Object.assign({ navHeading: dir }, rim(this.data, dir)));
      };
      wx.onCompassChange(this._headingCb);
      try { compassRef.start(wx); } catch (e) {}
    },
    _stopHeading() {
      if (!this._headingCb) return;
      try { wx.offCompassChange && wx.offCompassChange(this._headingCb); } catch (e) {}
      compassRef.stop(wx);
      this._headingCb = null;
    },
    _refreshNavRim() {
      if (this.data.navMap) this.setData(rim(this.data, this.data.navHeading));
    },

    _scope() { const scope = { topicId: this.data.topicId }; if (this.data.activityId) scope.activityId = this.data.activityId; return scope; }, // GET 里 undefined 会被序列化成字符串 'undefined',主题局整条 400
    /** 进页后静默问一次:主题有案件册内容才在顶栏放这颗。 */
    _probeCasebook(routeState) {
      if (!this.data.topicId || this.data.isPreview || this.data.isMock) return;
      // x-fix5 R3-7:还没有这一局(路线态没有 sessionId)时后端只会回 500「这一局还没开始」,
      // 每次进页都白打一发。局建起来(下一次读路线)再问;调用方没给路线态(旧入口)时保持原行为。
      if (routeState !== undefined && !(routeState && routeState.sessionId)) return;
      // L02-012
      const probeKey = String(this.data.topicId) + ':' + String((routeState && routeState.sessionId) || '');
      if (routeState && this._casebookProbed === probeKey) return;
      req('/api/play/journey/casebook', 'GET', this._scope(), undefined, true, this.data.activityId ? 1 : 0)
        .then((res) => { if (ok(res)) { this._casebookProbed = probeKey; this.setData({ hasCasebook: nonEmpty(res.data) }); } })
        .catch(() => {});
    },
    /* 掷骰局背包「线索」页后半：念头用手里的路线状态（只给读到过的，story/voice.js 筛），人物和代价问案件册；没读到就留着这一局上一份，从没读到就只有念头 */
    loadClueBook() {
      if (!this._bagRun || !this._bagRun.panel.book) return Promise.resolve(); // 分包没到时先用着的那一份不画这几样
      const route = this._routeState || {}, sid = String(route.sessionId || ''), seq = this._clueBookSeq = (this._clueBookSeq || 0) + 1;
      const put = (d) => {
        this._clueBook = { sid, d };
        if (this._bagRun) this.setData({ clueBook: this._bagRun.panel.book(this._bagRun.run, this._voiceRead ? this._voiceRead((this._routeState || {}).thoughts) : [], d) });
      };
      put(this._clueBook && this._clueBook.sid === sid ? this._clueBook.d : {});
      return req('/api/play/journey/casebook', 'GET', this._scope(), undefined, true).then((book) => {
        if (seq === this._clueBookSeq && !this._playDisposed && this._bagRun && ok(book) && String((this._routeState || {}).sessionId || '') === sid) put(book.data);
      }).catch(() => {});
    },
    openCasebook() {
      // L02-010
      if (this.data.casebook && this.data.casebook.show && this.data.casebook.loading) return;
      const seq = this._casebookSeq = (this._casebookSeq || 0) + 1;
      const stale = () => seq !== this._casebookSeq || this._playDisposed || !(this.data.casebook && this.data.casebook.show);
      this.setData({ 'casebook.show': true, 'casebook.loading': true, 'casebook.error': '' });
      req('/api/play/journey/casebook', 'GET', this._scope(), undefined, true).then((res) => {
        if (stale()) return;
        if (!ok(res)) { this.setData({ 'casebook.loading': false, 'casebook.error': (res && res.msg) || '案件册暂时没有读到' }); return; }
        const d = res.data;
        this.setData({ casebook: { show: true, loading: false, error: '',
          facts: d.facts || [], costs: d.costs || [],
          relations: (d.relations || []).map((r) => Object.assign({}, r, { stateLabel: REL[r.state] || '中立' })),
          log: (d.log || []).map((l, k) => Object.assign({}, l, { k, time: hhmm(l.at), delta: delta(l, this.data.themeBag) })),   // 真机 Q107c:k 作 wx:key
          found: Number(d.found) || 0, total: Number(d.total) || 0 } });
      }).catch(() => { if (!stale()) this.setData({ 'casebook.loading': false, 'casebook.error': '案件册暂时没有读到' }); });
    },
    closeCasebook() { this._casebookSeq = (this._casebookSeq || 0) + 1; this.setData({ 'casebook.show': false, 'casebook.loading': false }); },
    /** 各站的奖励。这里的「各站奖励」和掷骰护照都要读，只写这一处 */
    _journeyBag() { return req('/api/play/journey/backpack', 'GET', this._scope(), undefined, true); },
    openJourneyRewards() {
      if (this.data.journeyRewards && this.data.journeyRewards.show && this.data.journeyRewards.loading) return;
      const seq = this._rewardsSeq = (this._rewardsSeq || 0) + 1;
      const stale = () => seq !== this._rewardsSeq || this._playDisposed || !(this.data.journeyRewards && this.data.journeyRewards.show);
      this.setData({ sessionToolsOpen: false, 'journeyRewards.show': true, 'journeyRewards.loading': !this.data.isPreview, 'journeyRewards.error': '' });
      if (this.data.isPreview) return;   /* 预览没有局:各站奖励按站点列出(proto-sheets) */
      this._journeyBag().then((res) => {
        if (stale()) return;
        if (!ok(res)) { this.setData({ 'journeyRewards.loading': false, 'journeyRewards.error': (res && res.msg) || '奖励暂时没有读到' }); return; }
        const names = {};
        (this.data.nodes || []).forEach((n) => { names[String(n.nodeId)] = n.name; });
        const rows = (res.data.items || res.data.nodes || []).filter((it) => it.reward && it.status !== 'none').map((it) => ({
          nodeId: it.nodeId, name: names[String(it.nodeId)] || '', reward: it.reward,
          state: it.status === 'claimed' ? '已领' : (it.claimableAt ? '待领取' : '完成后可领'),
        }));
        this.setData({ journeyRewards: { show: true, loading: false, error: '', rows } });
      }).catch(() => { if (!stale()) this.setData({ 'journeyRewards.loading': false, 'journeyRewards.error': '奖励暂时没有读到' }); });
    },
    closeJourneyRewards() { this._rewardsSeq = (this._rewardsSeq || 0) + 1; this.setData({ 'journeyRewards.show': false, 'journeyRewards.loading': false }); },
  };
  return api;
}

module.exports = { data, methods, rimPointer, bearing, meters, NAV_KEY, RIM_METERS };
