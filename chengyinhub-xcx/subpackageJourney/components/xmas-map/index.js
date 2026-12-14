// 圣诞寻树城市路线图(原型 web/src/world/xmasgame.js xmMap,parity2 2026-12-07):放进 cloud/xfer-xmas 留的 xm-mapslot。
//   底图 = 原型自己的深蓝矢量地图按「全城」与「每条路线」两种镜头烘成图(OSS xfer-20261208/xmas/map/xmas-<city>-<all|rN>.jpg,
//   清单 xmas-<city>.json 记每个镜头的 center / zoom / 尺寸;2026 年的 7 城 13 路线由 scripts/xmas/bake-xmas-maps.js 从原型烘出);树(3D 圣诞树标记 + 名字 / ✓ / 序号)、路线(各自颜色 + 光)、
//   起点字母都按 Web Mercator 从同一个镜头投到屏上。选路线 = 换到那条路线的镜头(图交叉淡入,标记 transform 过渡)。
//   2026-12-14 业主「镜头生硬、路线太亮、一段一段的」:
//     · 镜头:两层「底图 + 路线」(cams a / b)。换镜头时旧层按 新镜头 / 旧镜头 的缩放平移推过去并淡出,新层从反向变换推回原位并淡入
//       (同一条 --cy-ease-standard 曲线;标记的 translate 与层的 translate+scale 都对时间线性插值,所以树和起点一路贴着地图走)。
//       新层的图加载完(或 500ms 兜底)才起步,首次进页底图淡入、路线按序号错开 120ms 依次浮现。
//     · 路线:每条一张 SVG(data URI)里一根连续 polyline,圆角接头 / 圆头,再没有逐段旋转方块的缝和叠头;
//       配色走父页 mapSlot 的低饱和 ROUTE_TONES,奶油外描边降到 45%,原型整圈光晕去掉,选中的那条只多一圈 16% 的同色柔光,其余变细压到 40%。
//     · 点线热区仍按段铺透明 44px 条(不画任何东西),只管命中。
//   不能拖(原型 interactive:false);点树 / 起点 / 路线由父页处理(事件 tree / start / route)。
//   树左右摆(原型 xmkSway ±3°,各树周期不同):定时改图片的 rotate,不加关键帧。减少动态效果停在正立。
const OSS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261213/xmas/map/';
const TREE3D = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-map/tree3d.png';   // 原型 XM_TREE3D(已在 OSS)
/** 原型 xmMap zScale:树跟着地图缩放长大 / 缩小,--mz = clamp(.55, 2.2, 2^((zoom − 13.2) × .55)) */
function treeScale(zoom) { return +Math.max(0.55, Math.min(2.2, Math.pow(2, ((Number(zoom) || 13.2) - 13.2) * 0.55))).toFixed(3); }
const XROUTE_COL = ['#8FB0D3', '#D598A3', '#ADA3D1', '#8DBFA9', '#D9BE8C', '#C5CAD6']; /* ds-ok 兜底:父页没给 colour 时用,与 xmas-picker ROUTE_TONES 同值 */
const CASE = '#F7F1E3'; /* ds-ok 原型路线奶油外描边(SVG 不读 CSS token) */
const CORE = '#0B1230'; /* ds-ok 原型路线深蓝芯 */
const CAM_MS = 1000;   // 换镜头时长,与 index.wxss .xm__cam.anim / .xmk / .xst 的 1s 一致
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** ASCII → base64(SVG 只有数字、颜色和英文属性;小程序没有 btoa) */
function b64(str) {
  let out = '';
  for (let i = 0; i < str.length; i += 3) {
    const a = str.charCodeAt(i); const b = str.charCodeAt(i + 1); const c = str.charCodeAt(i + 2);
    const n = (a << 16) | ((b || 0) << 8) | (c || 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (isNaN(b) ? '=' : B64[(n >> 6) & 63]) + (isNaN(c) ? '=' : B64[n & 63]);
  }
  return out;
}
/** 一条路线 = 一根连续折线:去掉重合点,圆角接头 + 圆头,三层描边(奶油边 / 深蓝芯 / 路线色)叠在同一张图里,
 *  选中的再在最底下垫一圈同色柔光;没选中的(别的路线被选中时)只留细芯和色线。 */
function routeSvg(pts, w, h, colour, state) {
  const q = [];
  pts.forEach((p) => { const l = q[q.length - 1]; if (!l || Math.hypot(p.x - l.x, p.y - l.y) >= 0.5) q.push(p); });
  if (q.length < 2) return '';
  const P = q.map((p) => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
  const line = (stroke, width, op) => "<polyline points='" + P + "' stroke='" + stroke + "' stroke-width='" + width + "'" + (op < 1 ? " stroke-opacity='" + op + "'" : '') + '/>';
  const body = state === 'off'
    ? line(CORE, 5, 0.7) + line(colour, 2.5, 1)
    : (state === 'hi' ? line(colour, 16, 0.16) + line(CASE, 10, 0.45) + line(CORE, 8, 1) + line(colour, 5, 1)
      : line(CASE, 9, 0.45) + line(CORE, 7, 1) + line(colour, 4.5, 1));
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' width='" + Math.round(w) + "' height='" + Math.round(h) + "' viewBox='0 0 " + Math.round(w) + ' ' + Math.round(h) +
    "'><g fill='none' stroke-linecap='round' stroke-linejoin='round'>" + body + '</g></svg>';
  return 'data:image/svg+xml;base64,' + b64(svg);
}
/** 镜头 → 它在屏上的仿射参数(每个轴:屏坐标 = o + 墨卡托 × k) */
function camAxis(v, sx, sy) {
  const ws = 512 * Math.pow(2, v.zoom); const pd = v.padding || {};
  const cx = (pd.left || 0) + (v.W - (pd.left || 0) - (pd.right || 0)) / 2; const cy = (pd.top || 0) + (v.H - (pd.top || 0) - (pd.bottom || 0)) / 2;
  return { kx: ws * sx, ky: ws * sy, ox: cx * sx - mercX(v.center[0]) * ws * sx, oy: cy * sy - mercY(v.center[1]) * ws * sy };
}
/** 把 from 镜头下画好的层,摆到 to 镜头里该在的位置(transform-origin 0 0) */
function camTf(from, to) {
  const kx = to.kx / from.kx; const ky = to.ky / from.ky;
  return 'translate(' + (to.ox - kx * from.ox).toFixed(1) + 'px, ' + (to.oy - ky * from.oy).toFixed(1) + 'px) scale(' + kx.toFixed(4) + ', ' + ky.toFixed(4) + ')';
}
const CAM0 = 'translate(0px, 0px) scale(1, 1)';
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
  data: {
    treeSrc: '', marks: [], starts: [], segs: [], sway: [], reduced: false, mz: 1,
    // 两层镜头:key = all / rN;on = 显示;anim = 这一拍带过渡;rv = 路线已浮现;intro = 首次进页按序号错开
    cams: [{ id: 'a', key: '', img: '', tf: CAM0, on: false, anim: false, rv: false, intro: false, routes: [] }, { id: 'b', key: '', img: '', tf: CAM0, on: false, anim: false, rv: false, intro: false, routes: [] }],
  },
  lifetimes: {
    attached() {
      let reduced = false;
      try { reduced = !!require('../../../utils/motion-preference.js').readReducedMotion(); } catch (e) { reduced = false; }
      this._reduced = reduced;
      if (reduced) this.setData({ reduced: true });
      else this._swayStart();
    },
    detached() { this._dead = true; clearTimeout(this._swayT); clearTimeout(this._camT); clearTimeout(this._introT); },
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
      const W = this._box ? this._box.w : v.W; const H = this._box ? this._box.h : v.H;
      const px = (n) => +(n * sx).toFixed(1);
      const py = (n) => +(n * sy).toFixed(1);
      const src = this._base + 'xmas-' + this.data.city + '-' + key + '.jpg';
      const trees = this.data.trees || [];
      // 数据两种形状都收:原型 {name, stops:[treeId]} / 小程序 data/xmas-tree-hunt.js {n, stops:[树序号], line}
      const routes = (this.data.routes || []).map((r, i) => ({ line: r.line || [], colour: r.colour || XROUTE_COL[i % XROUTE_COL.length], start: r.start || (r.line && r.line[0] ? { lng: r.line[0][0], lat: r.line[0][1] } : { lng: 0, lat: 0 }),
        stops: (r.stops || []).map((x) => (typeof x === 'number' ? (trees[x] || {}).id : x)) }));
      const route = sel >= 0 ? routes[sel] : null;
      const marks = trees.map((t) => {
        const p = project(v, t.lng, t.lat); const n = route ? route.stops.indexOf(t.id) : -1;
        // 原型 .xmk.got span::after:点亮过的树,名字后面带一个 ✓
        return { id: t.id, name: String(t.name || t.n || '').split(' · ')[0].slice(0, 10) + (t.got ? ' ✓' : ''), x: px(p.x), y: py(p.y), got: !!t.got, paid: !!t.paid, shop: !!t.shop,
          dim: !!route && n < 0, n: n >= 0 ? n + 1 : 0 };
      });
      const starts = routes.map((r, i) => { const p = project(v, r.start.lng, r.start.lat); return { i, k: String.fromCharCode(65 + i), x: px(p.x), y: py(p.y), c: r.colour, on: i === sel }; });
      // 每条路线一张连续折线图;点线热区按段铺透明条
      const segs = []; const lines = [];
      routes.forEach((r, i) => {
        const pts = (r.line || []).map((q) => { const p = project(v, q[0], q[1]); return { x: p.x * sx, y: p.y * sy }; });
        const state = sel < 0 ? 'on' : sel === i ? 'hi' : 'off';
        lines.push({ i: i, src: routeSvg(pts, W, H, r.colour, state), off: state === 'off' });
        for (let k = 1; k < pts.length; k++) {
          const a = pts[k - 1]; const b = pts[k];
          const dx = b.x - a.x; const dy = b.y - a.y; const len = Math.hypot(dx, dy); if (len < 0.5) continue;
          segs.push({ key: i + '-' + k, i: i, letter: String.fromCharCode(65 + i), x: +a.x.toFixed(1), y: +a.y.toFixed(1), len: +len.toFixed(1), ang: +(Math.atan2(dy, dx) * 180 / Math.PI).toFixed(2) });
        }
      });
      const view = { marks, starts, segs, mz: treeScale(v.zoom) };
      const cams = this.data.cams.map((c) => Object.assign({}, c));
      const front = cams.find((c) => c.on && c.key) || null;
      if (!front || front.key === key || this._reduced) {
        // 首次 / 同一镜头(路线数据或尺寸变了)/ 减少动态效果:原地换,不走镜头
        const f = front || cams[0];
        const now = !!(front || this._reduced);
        Object.assign(f, { key, img: src, tf: CAM0, on: now, anim: false, routes: lines, rv: now });
        cams.forEach((c) => { if (c !== f) Object.assign(c, { on: false, anim: false }); });
        this._pending = now ? null : { id: f.id, view };
        this._cam = { key, axis: camAxis(v, sx, sy) };
        if (now) this.setData({ cams, marks: view.marks, starts: view.starts, segs: view.segs, mz: view.mz });
        else this.setData({ cams });
        if (!now) this._camT = setTimeout(() => this._go(f.id), 500);   // 首次:底图加载完淡入(兜底 500ms)
        return;
      }
      // 换镜头:新层先停在反向变换、透明,图到了再一起推
      const back = cams.find((c) => c !== front);
      const from = this._cam.axis; const to = camAxis(v, sx, sy);
      const sameImg = back.img === src;
      Object.assign(back, { key, img: src, tf: camTf(to, from), on: false, anim: false, rv: true, intro: false, routes: lines });
      this._pending = { id: back.id, view, out: front.id, outTf: camTf(from, to) };
      this._cam = { key, axis: to };
      clearTimeout(this._camT);
      this.setData({ cams }, () => { this._camT = setTimeout(() => this._go(back.id), sameImg ? 16 : 500); });
    },
    /** 新层的底图到了(或兜底时间到):起步。首次 = 底图淡入、路线错开浮现;换镜头 = 新旧两层一起推。 */
    _go(id) {
      const p = this._pending;
      if (!p || p.id !== id || this._dead) return;
      this._pending = null; clearTimeout(this._camT);
      const cams = this.data.cams.map((c) => {
        if (c.id === id) return Object.assign({}, c, { tf: CAM0, on: true, anim: true, rv: true, intro: !p.out });
        if (c.id === p.out) return Object.assign({}, c, { tf: p.outTf, on: false, anim: true });
        return c;
      });
      this.setData({ cams, marks: p.view.marks, starts: p.view.starts, segs: p.view.segs, mz: p.view.mz });
      if (!p.out) {
        clearTimeout(this._introT);
        this._introT = setTimeout(() => { if (!this._dead) this.setData({ cams: this.data.cams.map((c) => Object.assign({}, c, { intro: false })) }); }, CAM_MS + 120 * (p.view.starts.length || 1));
      }
    },
    onCamLoad(e) { this._go(e.currentTarget.dataset.id); },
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
