// 导航弹层(原型 web/src/world/core.js mapPopup,parity2 2026-12-07):点左上雷达打开。
//   导航 · 第 N 站 / 转向箭头 + 「x 米后左转 · 进入 某路」/ 平面路线图(点一下在「跟随」与「全段」间切换)/ 剩余米数 + 约几分钟 /
//   「导航去这里」(wx.openLocation,节点坐标已是 GCJ-02)+「好的」。底图 = 开场飞越同一张烘图(playkit/utils/flat-map.js 画成图片)。
// perf 第三轮:整个弹层搬进 playkit 分包(页面 componentPlaceholder 占位);route-fly.js 在 pages/play,由页面 _flyRF() 递来
const flatMapOf = require('../../utils/flat-map.js');
const NAV = require('../../utils/nav-live.js');   // 跟着人走 / 没有路线图时画站点和直线
let FMc = null;
function ownerOf(comp) { try { return comp.selectOwnerComponent ? comp.selectOwnerComponent() : null; } catch (e) { return null; } }
/** 跟着人走、站点和直线、真拐角、街名:只给开了掷骰的主题。别的主题这张卡和原来一样 */
const isLive = (o) => !!(o && o.data && o.data.dice && o.data.dice.on);
function flatMap(comp) {
  if (FMc) return Promise.resolve(FMc);
  const owner = ownerOf(comp);
  const RF = owner && typeof owner._flyRF === 'function' ? owner._flyRF() : null;
  return RF ? Promise.resolve(FMc = flatMapOf(RF)) : Promise.reject(new Error('no route-fly'));
}
const { haptic } = require('../../../../utils/motion.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { motionScale } = require('../../../../utils/motion-scale.js');
const { pressOriginBehavior } = require('../../../../components/proto-pop/origin.js');
const { lookKind, rough } = require('../../../../components/proto-pop/deckle.js');

const OUT_MS = 380;   /* 原型 sheet.close:.out 后 380ms 移除 */

const STEP_MS = 300;   /* 原型 tick:数字 0.3 秒换一次 */
const MW = 342; const MH = 440;
/** 图上屏幕点 → 百分比(图片按卡宽缩放,342×440 只是画布尺寸) */
const pct = (p) => (p ? { x: +(p.x / MW * 100).toFixed(2), y: +(p.y / MH * 100).toFixed(2) } : null);
/** 底图向页面 _flatImage 要(只解一份、离页释放;code-perf P0-4c) */
function loadImg(comp, src, cb) {
  if (!src) { cb(null); return; }
  const owner = ownerOf(comp);
  if (owner && typeof owner._flatImage === 'function') owner._flatImage(cb); else cb(null);
}
Component({
  behaviors: [reducedMotionBehavior, pressOriginBehavior],
  properties: {
    info: { type: Object, value: null },   // { layout, imgSrc, kind, si, p, stop:{ num, name, m, min, lat, lng, address, gcj } }
    look: { type: String, value: '' },     // 页面 lookClass:卡面是中性的,卡里的按钮 / 关闭钮按本外观(原型 popskin 也作用在 neutral 卡的按钮上)
  },
  data: { on: false, out: false, follow: true, map: '', pulse: null, turn: '', sub: '', left: '', eta: '', arr: 's', title: '', kind: 'base', light: false, rough: [], ms: 1, live: false, idleRest: false },
  observers: {
    info(v) {
      if (!v || (!v.layout && !v.plain)) return;
      if (v.plain) this._plain(v);   // 没有路线:先写站名和拿得到的距离;开了掷骰的,图由站点坐标画
      if (!v.plain || isLive(ownerOf(this))) try { this._paint(); } catch (e) { this._err = String(e && e.message || e); }
      if (this.data.on || this._closing) return;
      if (this._arm) clearTimeout(this._arm);
      this._arm = setTimeout(() => { this._arm = null; if (!this._closing) this.setData({ on: true }); }, 30);
    },
    'look, info': function (look, info) {
      const kind = lookKind(look);
      const light = !!info && info.kind === 'light';   /* 原型 S.mapKind === 'light' ⇒ .sh.neutral.light */
      if (kind === this.data.kind && light === this.data.light) return;
      const seed = this._seed || (this._seed = 1 + Math.floor(Math.random() * 1e9));
      this.setData({ kind, light, rough: kind === 'paper' ? [rough(seed + 1), rough(seed + 2)] : [] });
    },
  },
  lifetimes: {
    attached() {
      const m = motionScale(); if (m !== 1) this.setData({ ms: m });
      const o = this._owner = ownerOf(this); const live = isLive(o); if (live) this.setData({ live });
      if (live) o._navMove = this._hook = () => this._move();   // 页面每次拿到定位叫一声(flow-walk.js _onFlowLocation)
      this.onIdleWake();
    },
    detached() { clearTimeout(this._idleT); this._idleT = null; this._quiet(); if (this._arm) clearTimeout(this._arm); if (this._leave) clearTimeout(this._leave); this._arm = this._leave = null; },
  },
  pageLifetimes: {
    hide() { clearTimeout(this._idleT); this._idleT = null; if (!this.data.idleRest) this.setData({ idleRest: true }); },
    show() { this.onIdleWake(); },
  },
  methods: {
    onIdleWake() {
      clearTimeout(this._idleT);
      if (this.data.idleRest) this.setData({ idleRest: false });
      this._idleT = setTimeout(() => { this._idleT = null; if (!this.data.idleRest) this.setData({ idleRest: true }); }, 12000);
    },
    _plain(v) {
      const st = v.stop || {}; const m = Number(st.m) || 0;
      this.setData({
        map: '', title: '导航 · 第 ' + (st.num || v.si + 1) + ' 站', arr: m > 0 ? 'end' : 's',
        turn: m > 0 ? m + ' 米后到达' : '前往下一站', sub: st.name || '',
        left: m > 0 ? m + ' 米' : '', eta: (m > 0 ? '约 ' + Math.max(1, st.min || 1) + ' 分钟 · ' : '') + (st.name || ''),
      });
    },
    /** 人动了:最快 0.3 秒更新一次,赶得太密的并成最后一次 */
    _move() {
      if (this._closing || this._tick) return;
      this._tick = setTimeout(() => { this._tick = null; this._step(); }, Math.max(0, STEP_MS - (Date.now() - (this._at || 0))));
    },
    _step() {
      const o = this._owner; const v = this.data.info; if (!o || !v || this._closing) return;
      const i = o.data.nextNode && typeof o._flatNext === 'function' ? o._flatNext() : -1;
      if (i >= 0 && i + 1 !== (v.stop || {}).num && NAV.coord((o.data.nodes || [])[i])) { o.openMapPopup(); return; }   // 开着的时候这一站做完了:换成下一站
      this._paint();
    },
    /** 关掉就不再更新,不留定时器 */
    _quiet() {
      if (this._tick) clearTimeout(this._tick); this._tick = null; this._closing = true;
      if (this._owner && this._owner._navMove === this._hook) this._owner._navMove = null;
    },
    _paint() { this._at = Date.now(); flatMap(this).then((FM) => { this._FM = FM; const o = ownerOf(this); this._now = isLive(o) && typeof o._flyRF === 'function' ? NAV.now(o._flyRF(), FM, this.data.info, o) : null; loadImg(this, this.data.info.imgSrc, (img) => { if (this._closing) return; try { this._draw(img); } catch (e) { this._err = String(e && e.message || e); } }); }, (e) => { this._err = String(e && e.message || e); }); },
    _draw(img) {
      const v = this._now ? Object.assign({}, this.data.info, this._now) : this.data.info; const L = v.layout; const st = v.stop || {}; const FM = this._FM;
      if (!L) return;   // 下一站没有坐标:没有图可画
      const r = v.line ? NAV.view(FM, v, this.data.follow, MW, MH, String(st.name || '').slice(0, 12)) : FM.popupView(L, v.si, v.p, this.data.follow, MW, MH, String(st.name || '').slice(0, 12));
      const g = r.g; const k = Math.max(0, Math.min(1, v.p || 0)); const m = v.line ? v.m : Math.max(0, Math.round((st.m || 0) * (1 - k)));
      if (!v.fix) r.o.player = null;
      const at = r.o.player; const sig = [v.si, st.num, v.fix, m, at ? Math.round(at.x) + ',' + Math.round(at.y) : '', this.data.follow, !!img, !!v.line].join();
      if (this.data.live && sig === this._sig && this.data.map) return; this._sig = sig;   // 画出来还是同一张就不重画
      const url = FM.render(MW, MH, 2, (ctx) => FM.draw(ctx, MW, MH, L, img, v.kind, r.view, r.o));
      // KNOWN 9:没有定位不写米数
      if (!v.fix || m <= 0) {
        this.setData({
          map: url, pulse: pct(FM.pinScreen(L, MW, MH, r.view, v.si + 1)), title: '导航 · 第 ' + (st.num || v.si + 1) + ' 站',
          arr: 's', turn: '前往下一站', sub: st.name || '', left: '',
          eta: (st.m > 0 && !v.line ? '约 ' + Math.max(1, st.min || 1) + ' 分钟 · ' : '') + (st.name || ''),
        });
        return;
      }
      if (v.line) {   // 直线距离,没有路线就不写转向
        this.setData({ map: url, pulse: pct(FM.pinScreen(L, MW, MH, r.view, v.si + 1)), title: '导航 · 第 ' + st.num + ' 站', arr: 'end', turn: m + ' 米后到达', sub: st.name || '', left: m + ' 米', eta: '约 ' + v.min + ' 分钟 · ' + (st.name || '') });
        return;
      }
      const bend = !this.data.live || g.turn === '到达' ? null : NAV.corner(ownerOf(this)._flyRF(), L, g); const road = bend == null ? '' : NAV.street(L, bend); const toTurn = bend == null ? g.toTurn : bend - g.d;
      this.setData({
        map: url, pulse: pct(FM.pinScreen(L, MW, MH, r.view, v.si + 1)), title: '导航 · 第 ' + (st.num || v.si + 1) + ' 站',
        arr: g.turn === '左转' ? 'l' : g.turn === '右转' ? 'r' : g.turn === '到达' ? 'end' : 's',
        turn: g.turn === '到达' ? m + ' 米后到达' : Math.round(toTurn * (st.m || 0) / Math.max(1, g.b - g.a)) + ' 米后' + g.turn,
        sub: g.turn === '到达' ? (st.name || '') : !this.data.live ? '前往 ' + (st.name || '') : road ? '进入 ' + road : '',   // 拿不到街名就不出这一行
        left: m + ' 米', eta: '约 ' + Math.max(1, Math.ceil((st.min || 1) * (1 - k))) + ' 分钟 · ' + (st.name || ''),
      });
    },
    onToggle() { this.setData({ follow: !this.data.follow }, () => this._paint()); },
    onNavigate() {
      const st = (this.data.info || {}).stop || {};
      const lng = Number(st.lng); const lat = Number(st.lat);   // 节点坐标本来就是 GCJ-02(调用方都给 gcj:true)
      if (!isFinite(lat) || !isFinite(lng) || !lat) return;
      haptic({ type: 'light', reducedMotion: this.data.reducedMotion });   // 原型 core.js:244 vibrate(10)
      wx.openLocation({ latitude: lat, longitude: lng, name: st.name || '', address: st.address || '', scale: 17, fail: () => {} });
    },
    onFull() { this._full = 1; this.onClose(); },
    onClose() {
      if (this._closing) return; this._quiet();
      this.setData({ out: true });   /* proto-sheet 收回按下的雷达(没有起点时落到屏外) */
      this._leave = setTimeout(() => { this._leave = null; this.triggerEvent(this._full ? 'full' : 'close'); }, this.data.reducedMotion ? 0 : OUT_MS * this.data.ms);
    },
  },
});
