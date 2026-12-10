// 圣诞寻树城市路线图(原型 web/src/world/xmasgame.js xmMap,parity2 2026-12-07):放进 cloud/xfer-xmas 留的 xm-mapslot。
//   底图 = 原型自己的深蓝矢量地图按「全城」与「每条路线」两种镜头烘成图(OSS xfer-20261208/xmas/map/xmas-<city>-<all|rN>.jpg,
//   清单 xmas-<city>.json 记每个镜头的 center / zoom / 尺寸;2026 年的 7 城 13 路线由 scripts/xmas/bake-xmas-maps.js 从原型烘出);树(3D 圣诞树标记 + 名字 / ✓ / 序号)、路线(各自颜色 + 光)、
//   起点字母都按 Web Mercator 从同一个镜头投到屏上。选路线 = 换到那条路线的镜头(图交叉淡入,标记 transform 过渡)。
//   不能拖(原型 interactive:false);点树 / 起点 / 路线由父页处理(事件 tree / start / route)。
//   树左右摆(原型 xmkSway ±3°,各树周期不同):定时改图片的 rotate,不加关键帧。减少动态效果停在正立。
const { attach } = require('../../../utils/i18n.js');
const I18N_NS = require('../../i18n/journey.js');
const OSS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261208/xmas/map/';
const TREE3D = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-map/tree3d.png';   // 原型 XM_TREE3D(已在 OSS)
/** 原型 xmMap zScale:树跟着地图缩放长大 / 缩小,--mz = clamp(.55, 2.2, 2^((zoom − 13.2) × .55)) */
function treeScale(zoom) { return +Math.max(0.55, Math.min(2.2, Math.pow(2, ((Number(zoom) || 13.2) - 13.2) * 0.55))).toFixed(3); }
const XROUTE_COL = ['#7CC8FF', '#FF8FB1', '#B9A2FF', '#7FE3C4', '#FFB27A', '#E6E9F2']; /* ds-ok 原型 XROUTE_COL */
/** 原型 .xmk:nth-child 的周期(3n → 4.4s / -1.2s,3n+1 → 3.1s / -2s,其余 3.6s)。角度 = -3°·cos,和 xmkSway 的 0%/-3°、50%/+3° 一致。 */
function swayOf(i, t) {
  const mod = i % 3;
  const period = mod === 2 ? 4400 : mod === 0 ? 3100 : 3600;
  const delay = mod === 2 ? 1200 : mod === 0 ? 2000 : 0;
  const phase = ((t + delay) % period) / period;
  return 'rotate(' + (-Math.cos(phase * Math.PI * 2) * 3).toFixed(1) + 'deg)';
}

function mercX(lng) { return (lng + 180) / 360; }
function mercY(lat) { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); }
/** 镜头(MapLibre center / zoom,512 瓦片)→ 屏上像素 */
function project(v, lng, lat) {
  const ws = 512 * Math.pow(2, v.zoom); const b = (v.bearing || 0) * Math.PI / 180;
  const dx = (mercX(lng) - mercX(v.center[0])) * ws; const dy = (mercY(lat) - mercY(v.center[1])) * ws;
  // MapLibre 有 padding 时 center 落在去掉 padding 后的中点
  const pd = v.padding || {}; const cx = (pd.left || 0) + (v.W - (pd.left || 0) - (pd.right || 0)) / 2; const cy = (pd.top || 0) + (v.H - (pd.top || 0) - (pd.bottom || 0)) / 2;
  return { x: cx + dx * Math.cos(-b) - dy * Math.sin(-b), y: cy + dx * Math.sin(-b) + dy * Math.cos(-b) };
}

Component({
  properties: {
    city: { type: String, value: '' },        // sh / hk / …
    base: { type: String, value: '' },        // 图与清单的目录(默认 OSS;开发者工具里给本地)
    trees: { type: Array, value: [] },        // [{ id, name, lng, lat(WGS-84,与烘图同坐标), got, paid, shop }]
    routes: { type: Array, value: [] },       // [{ line: [[lng, lat]...], start: { lng, lat }, stops: [treeId] }]
    sel: { type: Number, value: -1 },
  },
  data: { treeSrc: '', imgA: '', imgB: '', showB: false, marks: [], starts: [], segs: [], sway: [], reduced: false, mz: 1 },
  lifetimes: {
    attached() {
      this._i18nOff = attach(this, I18N_NS);
      let reduced = false;
      try { reduced = !!require('../../../utils/motion-preference.js').readReducedMotion(); } catch (e) { reduced = false; }
      this._reduced = reduced;
      if (reduced) this.setData({ reduced: true });
      else this._swayStart();
    },
    detached() { if (this._i18nOff) this._i18nOff(); this._dead = true; clearTimeout(this._swayT); },
    ready() { this._measure(); },
  },
  observers: {
    'city, base': function () { this._load(); },
    'trees, routes, sel': function () { if (this._meta) this._layout(); },
  },
  methods: {
    _measure() {
      wx.createSelectorQuery().in(this).select('.xm').boundingClientRect((rect) => {
        if (!rect || !rect.width || !rect.height) return;
        const prev = this._box;
        this._box = { w: rect.width, h: rect.height };
        if (this._meta && (!prev || prev.w !== rect.width || prev.h !== rect.height)) this._layout();
      }).exec();
    },
    _load() {
      const city = this.data.city; if (!city) return;
      const base = this.data.base || OSS;
      const bad = () => { this.triggerEvent('fail'); };
      wx.request({ url: base + 'xmas-' + city + '.json', dataType: 'json', success: (res) => {
        if (!res || res.statusCode !== 200 || !res.data || !res.data.all) { bad(); return; }
        this._meta = res.data; this._base = base; this.setData({ treeSrc: this.data.base ? base + 'tree3d.png' : TREE3D }); this._layout();
      }, fail: bad });
    },
    _layout() {
      const sel = this.data.sel; const key = sel >= 0 && this._meta['r' + sel] ? 'r' + sel : 'all'; const v = this._meta[key];
      const sx = this._box && v.W ? this._box.w / v.W : 1;
      const sy = this._box && v.H ? this._box.h / v.H : 1;
      const px = (n) => +(n * sx).toFixed(1);
      const py = (n) => +(n * sy).toFixed(1);
      const src = this._base + 'xmas-' + this.data.city + '-' + key + '.jpg';
      // 两层图交替:新镜头的图淡入,旧的留在下面(原型 map.easeTo 的 1.4s 镜头过渡)
      let imgA = this.data.imgA; let imgB = this.data.imgB; let showB = this.data.showB;
      if (!imgA) { imgA = src; showB = false; } else if ((showB ? imgB : imgA) !== src) { if (showB) { imgA = src; showB = false; } else { imgB = src; showB = true; } }
      const trees = this.data.trees || [];
      // 数据两种形状都收:原型 {name, stops:[treeId]} / 小程序 data/xmas-tree-hunt.js {n, stops:[树序号], line}
      const routes = (this.data.routes || []).map((r) => ({ line: r.line || [], start: r.start || (r.line && r.line[0] ? { lng: r.line[0][0], lat: r.line[0][1] } : { lng: 0, lat: 0 }),
        stops: (r.stops || []).map((x) => (typeof x === 'number' ? (trees[x] || {}).id : x)) }));
      const route = sel >= 0 ? routes[sel] : null;
      const marks = trees.map((t) => {
        const p = project(v, t.lng, t.lat); const n = route ? route.stops.indexOf(t.id) : -1;
        // 原型 .xmk.got span::after:点亮过的树,名字后面带一个 ✓
        return { id: t.id, name: String(t.name || t.n || '').split(' · ')[0].slice(0, 10) + (t.got ? ' ✓' : ''), x: px(p.x), y: py(p.y), got: !!t.got, paid: !!t.paid, shop: !!t.shop,
          dim: !!route && n < 0, n: n >= 0 ? n + 1 : 0 };
      });
      const starts = routes.map((r, i) => { const p = project(v, r.start.lng, r.start.lat); return { i, k: String.fromCharCode(65 + i), x: px(p.x), y: py(p.y), c: XROUTE_COL[i % XROUTE_COL.length], on: i === sel }; });
      const segs = [];
      routes.forEach((r, i) => {
        const pts = (r.line || []).map((q) => project(v, q[0], q[1]));
        for (let k = 1; k < pts.length; k++) {
          const a = pts[k - 1]; const b = pts[k];
          const dx = (b.x - a.x) * sx; const dy = (b.y - a.y) * sy; const len = Math.hypot(dx, dy); if (len < 0.5) continue;
          segs.push({ key: i + '-' + k, i: i, letter: String.fromCharCode(65 + i), x: px(a.x), y: py(a.y), len: +len.toFixed(1), ang: +(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(2), c: XROUTE_COL[i % XROUTE_COL.length], off: sel >= 0 && sel !== i });
        }
      });
      this.setData({ imgA, imgB, showB, marks, starts, segs, mz: treeScale(v.zoom) });
    },
    /** 每棵树按自己的周期左右摆。只改图片的 rotate,位置的 translate 留在外层。 */
    _swayStart() {
      const t0 = Date.now();
      const tick = () => {
        if (this._dead || this._reduced) return;
        const n = (this.data.marks || []).length;
        if (n) {
          const t = Date.now() - t0;
          const sway = [];
          for (let i = 0; i < n; i++) sway.push(swayOf(i, t));
          this.setData({ sway: sway });
        }
        this._swayT = setTimeout(tick, 80);
      };
      this._swayT = setTimeout(tick, 80);
    },
    onTree(e) { this.triggerEvent('tree', { id: e.currentTarget.dataset.id }); },
    onStart(e) { this.triggerEvent('route', { index: Number(e.currentTarget.dataset.i) }); },
    onSeg(e) { this.triggerEvent('route', { index: Number(e.currentTarget.dataset.i) }); },
  },
});
