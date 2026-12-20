// 导航弹层(原型 web/src/world/core.js mapPopup,parity2 2026-12-07):点左上雷达打开。
//   导航 · 第 N 站 / 转向箭头 + 「x 米后左转 · 进入 某路」/ 平面路线图(点一下在「跟随」与「全段」间切换)/ 剩余米数 + 约几分钟 /
//   「导航去这里」(wx.openLocation,节点坐标已是 GCJ-02)+「好的」。底图 = 开场飞越同一张烘图(playkit/utils/flat-map.js 画成图片)。
// perf 第三轮:整个弹层搬进 playkit 分包(页面 componentPlaceholder 占位);route-fly.js 在 pages/play,由页面 _flyRF() 递来
const flatMapOf = require('../../utils/flat-map.js');
let FMc = null;
function flatMap(comp) {
  if (FMc) return Promise.resolve(FMc);
  let owner = null;
  try { owner = comp.selectOwnerComponent ? comp.selectOwnerComponent() : null; } catch (e) { owner = null; }
  const RF = owner && typeof owner._flyRF === 'function' ? owner._flyRF() : null;
  return RF ? Promise.resolve(FMc = flatMapOf(RF)) : Promise.reject(new Error('no route-fly'));
}
const { haptic } = require('../../../../utils/motion.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { motionScale } = require('../../../../utils/motion-scale.js');
const { pressOriginBehavior } = require('../../../../components/proto-pop/origin.js');
const { lookKind, rough } = require('../../../../components/proto-pop/deckle.js');

const OUT_MS = 380;   /* 原型 sheet.close:.out 后 380ms 移除 */

const MW = 342; const MH = 440;
/** 图上屏幕点 → 百分比(图片按卡宽缩放,342×440 只是画布尺寸) */
const pct = (p) => (p ? { x: +(p.x / MW * 100).toFixed(2), y: +(p.y / MH * 100).toFixed(2) } : null);
/** 底图向页面 _flatImage 要(只解一份、离页释放;code-perf P0-4c) */
function loadImg(comp, src, cb) {
  if (!src) { cb(null); return; }
  let owner = null;
  try { owner = comp.selectOwnerComponent ? comp.selectOwnerComponent() : null; } catch (e) { owner = null; }
  if (owner && typeof owner._flatImage === 'function') owner._flatImage(cb); else cb(null);
}
Component({
  behaviors: [reducedMotionBehavior, pressOriginBehavior],
  properties: {
    info: { type: Object, value: null },   // { layout, imgSrc, kind, si, p, stop:{ num, name, m, min, lat, lng, address, gcj } }
    look: { type: String, value: '' },     // 页面 lookClass:卡面是中性的,卡里的按钮 / 关闭钮按本外观(原型 popskin 也作用在 neutral 卡的按钮上)
  },
  data: { on: false, out: false, follow: true, map: '', pulse: null, turn: '', sub: '', left: '', eta: '', arr: 's', title: '', kind: 'base', light: false, rough: [], ms: 1 },
  observers: {
    info(v) {
      if (!v || (!v.layout && !v.plain)) return;
      if (v.plain) this._plain(v);   // 没有平面图:只写站名和拿得到的距离,不画图
      else { try { this._paint(); } catch (e) { this._err = String(e && e.message || e); } }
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
    attached() { const m = motionScale(); if (m !== 1) this.setData({ ms: m }); },
    detached() { if (this._arm) clearTimeout(this._arm); if (this._leave) clearTimeout(this._leave); this._arm = this._leave = null; },
  },
  methods: {
    _plain(v) {
      const st = v.stop || {}; const m = Number(st.m) || 0;
      this.setData({
        map: '', title: '导航 · 第 ' + (st.num || v.si + 1) + ' 站', arr: m > 0 ? 'end' : 's',
        turn: m > 0 ? m + ' 米后到达' : '前往下一站', sub: st.name || '',
        left: m > 0 ? m + ' 米' : '', eta: (m > 0 ? '约 ' + Math.max(1, st.min || 1) + ' 分钟 · ' : '') + (st.name || ''),
      });
    },
    _paint() { flatMap(this).then((FM) => { this._FM = FM; loadImg(this, this.data.info.imgSrc, (img) => { try { this._draw(img); } catch (e) { this._err = String(e && e.message || e); } }); }, (e) => { this._err = String(e && e.message || e); }); },
    _draw(img) {
      const v = this.data.info; const L = v.layout; const st = v.stop || {}; const FM = this._FM;
      const r = FM.popupView(L, v.si, v.p, this.data.follow, MW, MH, String(st.name || '').slice(0, 12));
      const g = r.g; const k = Math.max(0, Math.min(1, v.p || 0)); const m = Math.max(0, Math.round((st.m || 0) * (1 - k)));
      if (!v.fix) r.o.player = null;
      const url = FM.render(MW, MH, 2, (ctx) => FM.draw(ctx, MW, MH, L, img, v.kind, r.view, r.o));
      // KNOWN 9:没有定位不写米数
      if (!v.fix || m <= 0) {
        this.setData({
          map: url, pulse: pct(FM.pinScreen(L, MW, MH, r.view, v.si + 1)), title: '导航 · 第 ' + (st.num || v.si + 1) + ' 站',
          arr: 's', turn: '前往下一站', sub: st.name || '', left: '',
          eta: (st.m > 0 ? '约 ' + Math.max(1, st.min || 1) + ' 分钟 · ' : '') + (st.name || ''),
        });
        return;
      }
      this.setData({
        map: url, pulse: pct(FM.pinScreen(L, MW, MH, r.view, v.si + 1)), title: '导航 · 第 ' + (st.num || v.si + 1) + ' 站',
        arr: g.turn === '左转' ? 'l' : g.turn === '右转' ? 'r' : g.turn === '到达' ? 'end' : 's',
        turn: g.turn === '到达' ? m + ' 米后到达' : Math.round(g.toTurn * (st.m || 0) / Math.max(1, g.b - g.a)) + ' 米后' + g.turn,
        sub: g.turn === '到达' ? (st.name || '') : '前往 ' + (st.name || ''),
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
      if (this._closing) return; this._closing = true;
      this.setData({ out: true });   /* proto-sheet 收回按下的雷达(没有起点时落到屏外) */
      this._leave = setTimeout(() => { this._leave = null; this.triggerEvent(this._full ? 'full' : 'close'); }, this.data.reducedMotion ? 0 : OUT_MS * this.data.ms);
    },
  },
});
