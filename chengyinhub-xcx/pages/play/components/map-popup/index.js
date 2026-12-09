// 导航弹层(原型 web/src/world/core.js mapPopup,parity2 2026-12-07):点左上雷达打开。
//   导航 · 第 N 站 / 转向箭头 + 「x 米后左转 · 进入 某路」/ 平面路线图(点一下在「跟随」与「全段」间切换)/ 剩余米数 + 约几分钟 /
//   「导航去这里」(wx.openLocation,WGS-84 → GCJ-02)+「好的」。底图 = 开场飞越同一张烘图(utils/flat-map.js 画成图片)。
const FM = require('../../utils/flat-map.js');
const { haptic } = require('../../../../utils/motion.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { motionScale } = require('../../../../utils/motion-scale.js');
const { pressOriginBehavior } = require('../../../../components/proto-pop/origin.js');
const { lookKind, rough } = require('../../../../components/proto-pop/deckle.js');

const OUT_MS = 380;   /* 原型 sheet.close:.out 后 380ms 移除 */

const MW = 342; const MH = 440;
const IMGS = {};
/** 底图要离屏画布自己 createImage 出来的对象(setData 传不了 Image) */
function loadImg(src, cb) {
  if (!src || !wx.createOffscreenCanvas) { cb(null); return; }
  const rec = IMGS[src];
  if (rec) { if (rec.ready) cb(rec.img); else rec.wait.push(cb); return; }
  try {
    const cv = wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 }); const img = cv.createImage();
    const r = IMGS[src] = { img, ready: false, wait: [cb], cv };
    img.onload = () => { r.ready = true; r.wait.forEach((f) => f(img)); r.wait = []; };
    img.onerror = () => { r.wait.forEach((f) => f(null)); r.wait = []; delete IMGS[src]; };
    img.src = src;
  } catch (e) { cb(null); }
}
/** 原型 wgsToGcj:OSM 坐标是 WGS-84,微信地图要 GCJ-02(港澳除外) */
function wgsToGcj(lng, lat) {
  const a = 6378245; const ee = 0.00669342162296594323; const PI = Math.PI;
  const tl = (x, y) => -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x)) + (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3 + (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3 + (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
  const tg = (x, y) => 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x)) + (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3 + (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3 + (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
  let dl = tl(lng - 105, lat - 35); let dg = tg(lng - 105, lat - 35); const rl = lat / 180 * PI; let m = Math.sin(rl); m = 1 - ee * m * m; const sm = Math.sqrt(m);
  dl = dl * 180 / ((a * (1 - ee)) / (m * sm) * PI); dg = dg * 180 / (a / sm * Math.cos(rl) * PI); return [lng + dg, lat + dl];
}

Component({
  behaviors: [reducedMotionBehavior, pressOriginBehavior],
  properties: {
    info: { type: Object, value: null },   // { layout, imgSrc, kind, si, p, stop:{ num, name, m, min, lat, lng, address, gcj } }
    look: { type: String, value: '' },     // 页面 lookClass:卡面是中性的,卡里的按钮 / 关闭钮按本外观(原型 popskin 也作用在 neutral 卡的按钮上)
  },
  data: { on: false, out: false, follow: true, map: '', turn: '', sub: '', left: '', eta: '', arr: 's', title: '', kind: 'base', light: false, rough: [], ms: 1 },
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
    _paint() { loadImg(this.data.info.imgSrc, (img) => { try { this._draw(img); } catch (e) { this._err = String(e && e.message || e); } }); },
    _draw(img) {
      const v = this.data.info; const L = v.layout; const st = v.stop || {};
      const r = FM.popupView(L, v.si, v.p, this.data.follow, MW, MH, String(st.name || '').slice(0, 12));
      const g = r.g; const k = Math.max(0, Math.min(1, v.p || 0)); const m = Math.max(0, Math.round((st.m || 0) * (1 - k)));
      const url = FM.render(MW, MH, 2, (ctx) => FM.draw(ctx, MW, MH, L, img, v.kind, r.view, r.o));
      this.setData({
        map: url, title: '导航 · 第 ' + (st.num || v.si + 1) + ' 站',
        arr: g.turn === '左转' ? 'l' : g.turn === '右转' ? 'r' : g.turn === '到达' ? 'end' : 's',
        turn: g.turn === '到达' ? m + ' 米后到达' : Math.round(g.toTurn * (st.m || 0) / Math.max(1, g.b - g.a)) + ' 米后' + g.turn,
        sub: g.turn === '到达' ? (st.name || '') : '前往 ' + (st.name || ''),
        left: m + ' 米', eta: '约 ' + Math.max(1, Math.ceil((st.min || 1) * (1 - k))) + ' 分钟 · ' + (st.name || ''),
      });
    },
    onToggle() { this.setData({ follow: !this.data.follow }, () => this._paint()); },
    onNavigate() {
      const st = (this.data.info || {}).stop || {};
      let lng = Number(st.lng); let lat = Number(st.lat);
      if (!isFinite(lat) || !isFinite(lng) || !lat) return;
      if (!st.gcj) { const q = wgsToGcj(lng, lat); lng = q[0]; lat = q[1]; }
      haptic({ type: 'light', reducedMotion: this.data.reducedMotion });   // 原型 core.js:244 vibrate(10)
      wx.openLocation({ latitude: lat, longitude: lng, name: st.name || '', address: st.address || '', scale: 17, fail: () => {} });
    },
    onClose() {
      if (this._closing) return; this._closing = true;
      this.setData({ out: true });   /* proto-sheet 收回按下的雷达(没有起点时落到屏外) */
      this._leave = setTimeout(() => { this._leave = null; this.triggerEvent('close'); }, this.data.reducedMotion ? 0 : OUT_MS * this.data.ms);
    },
  },
});
