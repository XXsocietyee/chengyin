/* 开场路线飞越(原型 web/src/world/vmap.js vmOpening + map3d.js Map3D,parity2 2026-12-07)。
 * 纯函数:路线布局(z17 Web-Mercator 像素)、沿线取点、相机时间线。组件 components/route-fly 只负责把 frameAt(t) 画出来。
 * 布局两种来源(任何主题都走同一套,含玩家上传):
 *   ① 烘好的底图清单(OSS maps/<topicId>.json:原型自己的深 / 浅矢量地图按路线烘成图 + 路线 path + 站点 stops);
 *   ② 没有清单 → 用站点经纬度现算(原型 vmCustomLayout:z17 像素、圆角 + Chaikin 平滑),没有底图只有底色。 */
'use strict';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const io3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const sm = (x) => x * x * (3 - 2 * x);
const Z = 17;
/** 镜头朝向夹在 ±90°,烘图街名不倒立(P1-7) */
const upright = (r) => clamp(Math.abs(r) <= Math.PI ? r : Math.atan2(Math.sin(r), Math.cos(r)), -Math.PI / 2, Math.PI / 2);   // 已在 ±π 内就不绕 atan2(sin,cos):那一圈在不同 Node / 基础库的 libm 上会差 1ulp(CI Node 22:0.3 → 0.29999999999999993)
/** GCJ 经纬度 → 布局像素;烘图清单(WGS-84)先减掉 L.dll(play-fly 按 playkit/utils/fly-geo.js 算好,P0-2) */
function layoutPx(L, lng, lat) {
  const d = L.dll || [0, 0]; const q = mercPx(L.z || Z, lng - d[0], lat - d[1]);
  return { x: q.x - L.x0, y: q.y - L.y0 };
}

function mercPx(z, lng, lat) {
  const n = 256 * Math.pow(2, z); const s = Math.sin(lat * Math.PI / 180);
  return { x: (lng + 180) / 360 * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
}
function roundCorners(pts, R) {
  if (pts.length < 3) return pts; const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1]; const b = pts[i]; const c = pts[i + 1];
    const d1 = Math.hypot(b.x - a.x, b.y - a.y); const d2 = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(R, d1 * 0.45, d2 * 0.45); if (r < 2) { out.push(b); continue; }
    const p1 = { x: b.x + (a.x - b.x) / d1 * r, y: b.y + (a.y - b.y) / d1 * r }; const p2 = { x: b.x + (c.x - b.x) / d2 * r, y: b.y + (c.y - b.y) / d2 * r };
    for (let k = 0; k <= 6; k++) { const t = k / 6; const u = 1 - t; out.push({ x: u * u * p1.x + 2 * u * t * b.x + t * t * p2.x, y: u * u * p1.y + 2 * u * t * b.y + t * t * p2.y }); }
  }
  out.push(pts[pts.length - 1]); return out;
}
function smoothPath(pts) {
  let p = pts;
  for (let it = 0; it < 2; it++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) { const a = p[i]; const b = p[i + 1]; q.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 }); }
    q.push(p[p.length - 1]); p = q;
  }
  return p;
}
function withCum(path) { const cum = [0]; for (let k = 1; k < path.length; k++) cum.push(cum[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y)); return cum; }

/** ① 烘图清单 → 布局 */
function layoutFromManifest(m) {
  if (!m || !Array.isArray(m.path) || m.path.length < 2) return null;
  const path = m.path.map((p) => ({ x: p[0], y: p[1] }));
  const cum = withCum(path);
  const stopPts = (m.stops || []).map((s) => ({ x: s[0], y: s[1], k: clamp(s[2] | 0, 0, path.length - 1) }));
  return { W: m.W, H: m.H, path, cum, stopPts, total: cum[cum.length - 1], km: m.km, x0: m.x0, y0: m.y0, z: m.z || Z, pr: m.pr || 0, iw: m.iw || 0, ih: m.ih || 0, img: m.img || null, bounds: m.bounds || null, video: m.video || null, baked: true };
}
/** ② 站点经纬度([[lng, lat]...],起点 + 各站)→ 布局(原型 vmCustomLayout);stops 默认每个点一站 */
function layoutFromCoords(coords) {
  const pts = (coords || []).filter((c) => c && isFinite(c[0]) && isFinite(c[1]));
  if (pts.length < 2) return null;
  const P0 = pts.map(([lng, lat]) => mercPx(Z, lng, lat));
  const xs = P0.map((p) => p.x); const ys = P0.map((p) => p.y);
  const x0 = Math.min(...xs) - 520; const y0 = Math.min(...ys) - 520;
  const raw = P0.map((p) => ({ x: p.x - x0, y: p.y - y0 }));
  const path = smoothPath(roundCorners(raw, 34)); const cum = withCum(path);
  const near = (x, y) => { let bi = 0; let bd = 1e18; path.forEach((p, i) => { const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const stopPts = raw.map((q) => { const i = near(q.x, q.y); return { x: path[i].x, y: path[i].y, k: i }; });
  for (let k = 1; k < stopPts.length; k++) if (stopPts[k].k <= stopPts[k - 1].k) { stopPts[k].k = Math.min(path.length - 1, stopPts[k - 1].k + 1); Object.assign(stopPts[k], path[stopPts[k].k]); }
  const mpp = 156543.03 * Math.cos(pts[0][1] * Math.PI / 180) / Math.pow(2, Z);
  return { W: Math.max(...xs) - x0 + 520, H: Math.max(...ys) - y0 + 520, path, cum, stopPts, total: cum[cum.length - 1], km: +(cum[cum.length - 1] * mpp / 1000).toFixed(2), x0, y0, z: Z, img: null, baked: false };
}

function routeDist(L, k) { return L.cum[L.stopPts[clamp(k, 0, L.stopPts.length - 1)].k]; }
/** 经纬度落到 stopPts 的最近一站(烘图清单与现算布局都带 x0/y0)。对不上返回 -1。 */
function stopIndexFor(L, lng, lat) {
  if (!L || !L.stopPts || L.stopPts.length < 1 || L.x0 == null || L.y0 == null) return -1;
  const x = Number(lng); const y = Number(lat);
  if (!isFinite(x) || !isFinite(y)) return -1;
  const q = layoutPx(L, x, y); const px = q.x; const py = q.y;
  let bi = 0; let bd = Infinity;
  for (let i = 0; i < L.stopPts.length; i++) {
    const p = L.stopPts[i]; const d = (p.x - px) * (p.x - px) + (p.y - py) * (p.y - py);
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}
function routePos(L, dist) {
  const c = L.cum; let lo = 1; let hi = c.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (c[mid] < dist) lo = mid + 1; else hi = mid; }
  const i = Math.max(1, lo); const a = L.path[i - 1]; const b = L.path[i];
  const t = clamp((dist - c[i - 1]) / Math.max(1, c[i] - c[i - 1]), 0, 1);
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), ang: Math.atan2(b.y - a.y, b.x - a.x) };
}
function heading(L, d) {
  const a = routePos(L, clamp(d, 0, L.total)); const b = routePos(L, clamp(d + 70, 0, L.total));
  if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return a.ang; return Math.atan2(b.y - a.y, b.x - a.x);
}
/** 原型 m3Overview(L, 390, 844 × .74):整条线 + 320 留白放满屏,中心下移 30 屏素 */
function overview(L, W, H) {
  const xs = L.path.map((p) => p.x); const ys = L.path.map((p) => p.y);
  const bw = Math.max(...xs) - Math.min(...xs) + 320; const bh = Math.max(...ys) - Math.min(...ys) + 320;
  const s = Math.min(W / bw, H / bh);
  return { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 + 30 / s, s, rot: 0, tilt: 0 };
}

/** z25 旧物罢工:横向的短路线按宽度贴合后,烘好的底图比屏幕矮,终帧上下露黑。终帧至少铺满整屏(同 flat-map clampView),中心夹在图内 */
function coverView(L, W, H, v) {
  if (!(L.W > 0 && L.H > 0)) return v;
  const s = Math.max(v.s, W / L.W, H / L.H); const hw = W / 2 / s; const hh = H / 2 / s;
  return Object.assign({}, v, { s, x: clamp(v.x, hw, L.W - hw), y: clamp(v.y, hh, L.H - hh) });
}

/** 画线用的段:每段 ≥ 6 屏素,带累计距离(灯亮到哪由 CSS 按 --d 自己裁) */
/** i→k 之间的点都离弦 ≤ tol 且一路向前(不回头) */
function straight(p, i, k, tol) {
  const a = p[i]; const dx = p[k].x - a.x; const dy = p[k].y - a.y; const l = Math.hypot(dx, dy); let last = 0;
  for (let m = i + 1; m < k && l; m++) { const u = p[m].x - a.x; const v = p[m].y - a.y; const t = (u * dx + v * dy) / l; if (Math.abs(u * dy - v * dx) / l > tol || t < last || t > l) return false; last = t; }
  return l > 0;
}
function segments(L, minLen, tol) {
  const out = []; const p = L.path; let i = 0; minLen = minLen || 6;
  while (i < p.length - 1) {
    let j = i + 1; while (j < p.length - 1 && L.cum[j] - L.cum[i] < minLen) j++;
    while (tol && j < p.length - 1 && straight(p, i, j + 1, tol)) j++;   // perf 第五轮:直路上的短段并成一段(节点少一半以上)
    const a = p[i]; const b = p[j]; const len = L.cum[j] - L.cum[i];
    out.push({ x: +a.x.toFixed(1), y: +a.y.toFixed(1), len: +len.toFixed(1), ang: +(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI).toFixed(2), c: +L.cum[i].toFixed(1) });
    i = j;
  }
  return out;
}

/* ---------- 时间线(原型 vmOpening,单位 ms;t = 0 是飞越屏出现) ---------- */
const T_WAIT = 250;           // 地图就绪后 sleep(250) 黑幕开始退
const T_LOAD = 167;           // 原型地图就绪用时(虚拟时钟拟合:骑行 t0 ≈ 417ms);对照截图按这个,真机按图片实际 load
const BLACK_MS = 1200;        // .op2__black transition 1.2s cubic-bezier(.4,0,.2,1)
const STEP = 1000 / 60;

/** 三次贝塞尔缓动(CSS cubic-bezier) */
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1; const bx = 3 * (x2 - x1) - cx; const ax = 1 - cx - bx;
  const cy = 3 * y1; const by = 3 * (y2 - y1) - cy; const ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t; const Y = (t) => ((ay * t + by) * t + cy) * t; const dX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => { if (x <= 0) return 0; if (x >= 1) return 1; let t = x; for (let i = 0; i < 8; i++) { const e = X(t) - x; const d = dX(t); if (Math.abs(e) < 1e-5 || !d) break; t -= e / d; } return Y(clamp(t, 0, 1)); };
}
const EASE_BLACK = bezier(0.4, 0, 0.2, 1);
const EASE_CLOUD = bezier(0.4, 0, 0.3, 1);          // 原型 @keyframes m3cloud 的 cubic-bezier(.4,0,.3,1),3.2s
const CLOUD_MS = 3200;
const EASE_STD = bezier(0.25, 0.1, 0.25, 1);          // CSS ease(.m3__haze 1.2s、.m3lv opacity .3s)
const EASE_LV = bezier(0.2, 0.9, 0.3, 1);             // .m3lv transform .4s
const EASE_POP = bezier(0.2, 0.9, 0.25, 1);           // .op2__pop transform .9s
const POP = bezier(0.3, 1.7, 0.45, 1);                // m3pop .6s
const LVB = bezier(0.3, 1.6, 0.4, 1);                 // lvBump .45s
const EASE_OUT = bezier(0, 0, 0.58, 1);               // CSS ease-out(passRing .3s)
const EASE_IO = bezier(0.42, 0, 0.58, 1);             // CSS ease-in-out(终点旗 m3wave 1s alternate)

/** 一次时间线:camera / 亮到哪 / 关卡数 / 各层透明度 —— 全是 t 的函数(镜头转向按 60fps 积分,积分结果缓存) */
function timeline(L, opt) {
  opt = opt || {}; const W = opt.W || 390; const H = opt.H || 844;
  const T_BLACK = (opt.load == null ? T_LOAD : opt.load) + T_WAIT;
  const ov = coverView(L, W, H, overview(L, W, H * 0.74)); const total = L.total;
  const pins = Math.max(0, L.stopPts.length - 2);
  const pinD = []; for (let k = 1; k <= pins; k++) pinD.push(routeDist(L, k));
  const SP = 2400; const R0 = SP * 0.55; const RIDE = clamp(total / 420 * 1000, 3200, 6000); const ACC = 900; const DEC = 700;
  const T = R0 + RIDE; const turns = -Math.PI * 1.1;
  const vmax = total / (RIDE - (ACC + DEC) / 2);
  const dist = (u) => {
    if (u <= 0) return 0; if (u < ACC) return vmax * u * u / (2 * ACC);
    const a = vmax * ACC / 2; if (u < RIDE - DEC) return a + vmax * (u - ACC);
    const w = Math.min(DEC, u - (RIDE - DEC)); return Math.min(total, a + vmax * (RIDE - DEC - ACC) + vmax * (w - w * w / (2 * DEC)));
  };
  const f = { x: ov.x, y: ov.y, s: ov.s * 1.02, rot: 0, tilt: 0 };
  const rideStart = T_BLACK;                 // 原型骑行循环的 t0 = 黑幕开始退的那一刻
  const rideEnd = rideStart + T;
  const TWEEN = 1200; const tweenEnd = rideEnd + TWEEN;
  const SWEEP = 1250; const cardAt = tweenEnd + 800 + 30;
  // 积分:骑行段每 1/60 s 一帧(与原型 rAF 同步长),缓存相机
  const cache = []; let endCam = null;
  (function integrate() {
    let rot = f.rot; let s = f.s; let last = 0;
    for (let u = 0; u <= T + STEP; u += STEP) {
      const uu = Math.min(u, T); const dt = Math.min(0.05, (u - last) / 1000); last = u;
      const k = clamp(uu / SP, 0, 1); const e = smoother(k); const d = dist(uu - R0); const p = routePos(L, d);
      const ang = turns * (1 - e); const rr = (1 - e) * 110 / Math.max(0.3, s);
      const x = lerp(f.x, p.x, e) + Math.cos(ang) * rr; const y = lerp(f.y, p.y, e) + Math.sin(ang) * rr;
      s = Math.exp(lerp(Math.log(f.s), Math.log(1.25), e)); const tilt = 56 * sm(clamp((k - 0.08) / 0.92, 0, 1));
      const want = upright(-Math.PI / 2 - heading(L, d)); const dr = want - rot; rot += dr * (1 - Math.exp(-dt * (k < 1 ? 2.2 : 3)));
      cache.push({ x, y, s, tilt, rot: rot + ang * 0.3 * (1 - e), d, me: p });
      if (uu >= T) break;
    }
    endCam = cache[cache.length - 1];
  })();
  const camAt = (u) => { const i = clamp(Math.floor(u / STEP), 0, cache.length - 1); const j = Math.min(cache.length - 1, i + 1); const a = cache[i]; const b = cache[j]; const w = clamp(u / STEP - i, 0, 1);
    return { x: lerp(a.x, b.x, w), y: lerp(a.y, b.y, w), s: lerp(a.s, b.s, w), tilt: lerp(a.tilt, b.tilt, w), rot: lerp(a.rot, b.rot, w), d: lerp(a.d, b.d, w), me: { x: lerp(a.me.x, b.me.x, w), y: lerp(a.me.y, b.me.y, w) } }; };

  function frameAt(t) {
    const st = { t, pins, total };
    const black = t < T_BLACK ? 1 : 1 - EASE_BLACK(clamp((t - T_BLACK) / BLACK_MS, 0, 1));
    st.black = +black.toFixed(3);
    // 三团云:黑幕开始退的那一帧从 scale(1) opacity 0.9 放到 scale(2.6) opacity 0,3.2s。不新增关键帧,由组件每帧写样式。
    if (t < T_BLACK) st.cloud = { o: 0, s: 1 };
    else {
      const e = EASE_CLOUD(clamp((t - T_BLACK) / CLOUD_MS, 0, 1));
      st.cloud = { o: +(0.9 * (1 - e)).toFixed(3), s: +(1 + 1.6 * e).toFixed(4) };
    }
    let cam; let d; let me;
    if (t < rideStart) { cam = Object.assign({}, f); d = 0; me = L.stopPts[0]; }
    else if (t < rideEnd) { const c = camAt(t - rideStart); cam = c; d = c.d; me = c.me; }
    else {
      const SN = L.stopPts[L.stopPts.length - 1]; d = total; me = SN;
      const k = clamp((t - rideEnd) / TWEEN, 0, 1); const e = io3(k); const from = endCam;
      let dr = 0 - from.rot; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      cam = { x: lerp(from.x, ov.x, e), y: lerp(from.y, ov.y, e), s: lerp(from.s, ov.s, e), tilt: lerp(from.tilt, 0, e), rot: lerp(from.rot, from.rot + dr, e) };
    }
    st.cam = cam; st.d = d; st.me = { x: me.x, y: me.y };
    // 关卡:经过即亮,数字跳一下,300ms 的「经过」光圈
    let lit = 0; const passAt = [];
    for (let i = 0; i < pins; i++) {
      let when = null;
      if (t >= rideStart) {
        // 经过时刻:二分骑行缓存里 d 跨过站距的那一帧
        let lo = 0; let hi = cache.length - 1;
        if (cache[hi].d >= pinD[i]) { while (lo < hi) { const m = (lo + hi) >> 1; if (cache[m].d >= pinD[i]) hi = m; else lo = m + 1; } when = rideStart + lo * STEP; }
        else when = rideEnd;
      }
      passAt.push(when);
      if (when != null && t >= when) lit++;
    }
    st.lit = lit;
    st.pin = passAt.map((w, i) => {
      const on = w != null && t >= w; const pass = on && t - w < 300;
      let sc = 1; if (on && t - w < 600) sc = popScale((t - w) / 600);
      if (t >= tweenEnd) { const w2 = tweenEnd + i * 70; if (t < w2) sc = 0.4; else if (t - w2 < 600) sc = popScale((t - w2) / 600); }
      // 经过光圈(原型 .m3pass .m3pin::after passRing .3s ease-out:inset -6px、2px 环,scale .6→2.4、opacity 1→0)
      const rk = pass ? EASE_OUT((t - w) / 300) : 1;
      return { on, pass, sc: +sc.toFixed(3), rs: +(0.6 + 1.8 * rk).toFixed(3), ro: pass ? +(1 - rk).toFixed(3) : 0 };
    });
    // 读数「n / 7 关」:黑幕退时出现,到终点 900ms 后收起
    const lvOnAt = T_BLACK; const lvOffAt = rideEnd + 900;
    if (t < lvOnAt) st.lv = { o: 0, y: -10 };
    else if (t < lvOffAt) { const k = clamp((t - lvOnAt) / 300, 0, 1); const k2 = clamp((t - lvOnAt) / 400, 0, 1); st.lv = { o: EASE_STD(k), y: -10 * (1 - EASE_LV(k2)) }; }
    else { const k = clamp((t - lvOffAt) / 300, 0, 1); const k2 = clamp((t - lvOffAt) / 400, 0, 1); st.lv = { o: 1 - EASE_STD(k), y: -10 * EASE_LV(k2) }; }
    st.lvN = t >= rideEnd ? pins : lit;
    const lastBump = passAt.filter((w) => w != null && t >= w).pop();
    st.lvBump = lastBump != null && t - lastBump < 450 ? bumpScale((t - lastBump) / 450) : 1;
    // 地平线雾:m3-low 期间 1,前后 1.2s ease
    const hz = t < T_BLACK ? 0 : t < rideEnd ? EASE_STD(clamp((t - T_BLACK) / 1200, 0, 1)) : 1 - EASE_STD(clamp((t - rideEnd) / 1200, 0, 1));
    st.haze = +hz.toFixed(3);
    st.flag = t >= rideEnd;
    st.base = t >= rideEnd;          // 底线(虚点)飞的时候不画,到终点后才出来(.m3--draw)
    // 走完一遍的白光(m3-done 后 1.25s)
    const sk = t >= tweenEnd ? clamp((t - tweenEnd) / SWEEP, 0, 1) : -1;
    st.sweep = sk < 0 || sk >= 1 ? null : { k: lerp(-0.02, 1.08, io3(sk)) * total, band: 0.07 * total };
    // 路线卡
    st.card = t < cardAt ? null : cardFrame(t - cardAt);
    st.done = t >= cardAt + 900;
    return st;
  }
  // 白光扫过时,光头走到距离 q 的时刻(组件按段排过渡延时用)
  const sweepAt = (q) => { let lo = 0; let hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (lerp(-0.02, 1.08, io3(m)) * total < q) lo = m; else hi = m; } return tweenEnd + hi * SWEEP; };
  return { frameAt, ov, T_END: cardAt + 900, cardAt, rideEnd, tweenEnd, T_BLACK, f, band: 0.07 * total, sweepAt, timeAtD: (q) => cacheTime(cache, rideStart, q) };
}
/** 走到距离 q 的时刻;走不到 null */
function cacheTime(cache, t0, q) {
  if (!cache.length || cache[cache.length - 1].d < q) return null;
  let lo = 0; let hi = cache.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cache[m].d >= q) hi = m; else lo = m + 1; }
  return t0 + lo * STEP;
}
/** 路线卡入场(原型 .op2__popw.on .op2__pop:opacity .7s、transform .9s cubic-bezier(.2,.9,.25,1)、blur 8→0;遮罩 .28 ease .8s),dt = 卡出现后多少 ms。
 *  开场时间线和开场视频(播完定格后卡浮上)共用这一条。 */
function cardFrame(dt) {
  const ck = clamp(dt / 900, 0, 1); const ok = clamp(dt / 700, 0, 1);
  return { o: +ok.toFixed(3), y: +(30 * (1 - EASE_POP(ck))).toFixed(2), sc: +(0.96 + 0.04 * EASE_POP(ck)).toFixed(4), blur: +(8 * (1 - ok)).toFixed(2), scrim: +(0.28 * EASE_STD(clamp(dt / 800, 0, 1))).toFixed(3) };
}
function popScale(k) { // .4 → 1.2(60%)→ 1,曲线 cubic-bezier(.3,1.7,.45,1) 逐段
  if (k <= 0) return 0.4; if (k >= 1) return 1;
  return k < 0.6 ? lerp(0.4, 1.2, POP(k / 0.6)) : lerp(1.2, 1, POP((k - 0.6) / 0.4));
}
/** 原型 .m3lv.bump b:lvBump .45s cubic-bezier(.3,1.6,.4,1),scale 1.5 → 1(一下顶到 1.5,带回弹落回) */
function bumpScale(k) { return k >= 1 ? 1 : 1.5 - 0.5 * LVB(Math.max(0, k)); }

const EASE_ETA = bezier(0.2, 0.9, 0.3, 1);            // 原型 .m3eta transform .5s cubic-bezier(.2,.9,.3,1)
const EASE_CARD = bezier(0.2, 0.95, 0.25, 1.04);      // 原型 v4.css .rcard 1.1s
const HAZE_MS = 3600; const HAZE_HOLD = HAZE_MS * 0.7;   // 原型 m3haze 3.6s,0–70% 不动

/**
 * 第二章起的章间骑行(原型 vmap.js vmLeg):镜头从当前站贴着路开到下一站(低、55°、朝行进方向),
 * 米数和分钟按走过的比例倒数,到站后推进到下一站,路线卡从底下升起。
 * opt = { W, H, a, b, meters, minutes, reduced }
 * a/b 是 stopPts 下标。reduced 直接落在这一段的俯视终点,卡已在位(原型 RM.matches)。
 */
function legTimeline(L, opt) {
  opt = opt || {};
  const n = L.stopPts.length;
  const a = clamp(opt.a | 0, 0, n - 1);
  const b = clamp(opt.b == null ? Math.min(n - 1, a + 1) : opt.b | 0, 0, n - 1);
  const d0 = routeDist(L, a);
  const d1 = routeDist(L, b);
  const span = Math.max(1, d1 - d0);
  const A = L.stopPts[a];
  const Bpt = L.stopPts[b];
  const pad = 300;
  const vw = 390;
  const vh = 470;
  const bw = Math.abs(A.x - Bpt.x) + pad;
  const bh = Math.abs(A.y - Bpt.y) + pad;
  const lvs = Math.min(1.6, vw / bw, vh / bh);
  const pins = Math.max(0, n - 2);
  const meters = Math.max(0, Math.round(Number(opt.meters) || 0));
  const minutes = Math.max(1, Math.round(Number(opt.minutes) || 1));
  const pinOf = () => {
    const out = [];
    for (let i = 0; i < pins; i++) {
      const k = i + 1;
      out.push({ on: k <= a, pass: false, sc: 1, rs: 0.6, ro: 0, next: k === b });
    }
    return out;
  };
  const settled = () => {
    const end = { x: (A.x + Bpt.x) / 2, y: (A.y + Bpt.y) / 2 + 70 / lvs, s: lvs, rot: 0, tilt: 0 };
    return {
      t: 0, leg: true, cam: end, d: d1, me: { x: Bpt.x, y: Bpt.y }, pin: pinOf(),
      lvN: 0, lv: { o: 0, y: -10 }, lvBump: 1, black: 0, haze: 0, flag: b === n - 1,
      cloud: { o: 0, s: 1 }, sweep: null, card: null, legCard: { y: 0, on: true },
      eta: { o: 0, y: -14, m: 0, min: 1, k: 1 }, done: true,
    };
  };
  if (opt.reduced) return { frameAt: settled, T_END: 0, rideEnd: 0, cardAt: 0, a, b, timeAtD: () => 0 };

  const WAIT = 350;
  const RIDE = clamp((d1 - d0) / 260 * 1000, 1600, 3200);
  const TWEEN = 1100;
  const CARD = 1100;
  const rideStart = WAIT;
  const rideEnd = WAIT + RIDE;
  const tweenEnd = rideEnd + TWEEN;
  const T_END = tweenEnd + CARD;
  const startRot = upright(-Math.PI / 2 - heading(L, d0));
  const start = { x: A.x, y: A.y, s: 1.3, tilt: 55, rot: startRot };
  const dest = { x: Bpt.x, y: Bpt.y + 40 / 1.7, s: 1.7, tilt: 46 };
  const cache = [];
  let rot = startRot;
  let last = 0;
  for (let u = 0; u <= RIDE + STEP; u += STEP) {
    const uu = Math.min(u, RIDE);
    const dt = Math.min(0.05, (u - last) / 1000);
    last = u;
    const e = io3(clamp(uu / Math.max(1, RIDE), 0, 1));
    const d = lerp(d0, d1, e);
    const p = routePos(L, d);
    const want = upright(-Math.PI / 2 - heading(L, d));
    const dr = want - rot;
    rot += dr * (1 - Math.exp(-dt * 3.2));
    cache.push({ x: p.x, y: p.y, rot, d, me: p });
    if (uu >= RIDE) break;
  }
  const endCam = cache[cache.length - 1];
  const camAt = (u) => {
    const i = clamp(Math.floor(u / STEP), 0, cache.length - 1);
    const j = Math.min(cache.length - 1, i + 1);
    const w = clamp(u / STEP - i, 0, 1);
    const p = cache[i];
    const q = cache[j];
    return {
      x: lerp(p.x, q.x, w), y: lerp(p.y, q.y, w), s: 1.3, tilt: 55, rot: lerp(p.rot, q.rot, w),
      d: lerp(p.d, q.d, w), me: { x: lerp(p.me.x, q.me.x, w), y: lerp(p.me.y, q.me.y, w) },
    };
  };

  function frameAt(t) {
    let cam; let d; let me;
    if (t < rideStart) { cam = start; d = d0; me = routePos(L, d0); }
    else if (t < rideEnd) { const c = camAt(t - rideStart); cam = c; d = c.d; me = c.me; }
    else {
      const k = clamp((t - rideEnd) / TWEEN, 0, 1); const e = io3(k);
      cam = {
        x: lerp(endCam.x, dest.x, e), y: lerp(endCam.y, dest.y, e),
        s: lerp(1.3, dest.s, e), tilt: lerp(55, dest.tilt, e), rot: endCam.rot,
      };
      d = d1; me = Bpt;
    }
    const prog = clamp((d - d0) / span, 0, 1);
    let etaO = 0; let etaY = -14;
    if (t >= rideStart && t < tweenEnd) {
      etaO = EASE_STD(clamp((t - rideStart) / 300, 0, 1));
      etaY = -14 * (1 - EASE_ETA(clamp((t - rideStart) / 500, 0, 1)));
    } else if (t >= tweenEnd) {
      etaO = 1 - EASE_STD(clamp((t - tweenEnd) / 300, 0, 1));
      etaY = -14 * EASE_ETA(clamp((t - tweenEnd) / 500, 0, 1));
    }
    const ck = t < tweenEnd ? 0 : clamp((t - tweenEnd) / CARD, 0, 1);
    const ce = EASE_CARD(ck);
    // 地平线雾:章间建屏就是 .m3--leg,雾 = 1;原型 .m3--leg .m3__haze{animation:m3haze 3.6s both}(0–70% 为 1,
    // 70%→100% ease 到 0),所以 2.52s 起雾散开、3.6s 散尽(实测四外观一致)。按时间线写,不新增关键帧。
    const hz = 1 - EASE_STD(clamp((t - HAZE_HOLD) / (HAZE_MS - HAZE_HOLD), 0, 1));
    return {
      t, leg: true, cam, d, me: { x: me.x, y: me.y }, pin: pinOf(),
      lvN: 0, lv: { o: 0, y: -10 }, lvBump: 1, black: 0, haze: +hz.toFixed(3), flag: b === n - 1,
      cloud: { o: 0, s: 1 }, sweep: null, card: null,
      legCard: { y: +((1 - ce) * 135).toFixed(2), on: ck > 0 },
      eta: {
        o: +etaO.toFixed(3), y: +etaY.toFixed(2),
        m: Math.round(meters * (1 - prog)), min: Math.max(1, Math.round(minutes * (1 - prog))), k: +prog.toFixed(3),
      },
      done: t >= T_END,
    };
  }
  return { frameAt, T_END, rideEnd, cardAt: tweenEnd, a, b, timeAtD: (q) => (q <= d0 ? 0 : cacheTime(cache, rideStart, q)) };
}

/** 终点旗布(原型 .m3__mk--flag.on .m3flag__cloth:m3wave 1s ease-in-out infinite alternate,skewY -5°→4°、scaleX .96→1)。
 *  ms = 旗子亮起后过了多久;只摆旗布,旗杆不动。 */
function flagWave(ms) {
  const ph = ((ms % 2000) + 2000) % 2000 / 1000; const e = EASE_IO(ph < 1 ? ph : 2 - ph);
  return { sk: +(-5 + 9 * e).toFixed(2), sx: +(0.96 + 0.04 * e).toFixed(3) };
}

/** 相机 → CSS(原型 Map3D.apply:相机点在屏 50% / 60%) */
function camCss(c) {
  return 'transform:rotateX(' + c.tilt.toFixed(2) + 'deg) rotate(' + c.rot.toFixed(4) + 'rad) scale(' + c.s.toFixed(4) + ') translate(' + (-c.x).toFixed(1) + 'px,' + (-c.y).toFixed(1) + 'px)';
}

/** 相机 → matrix3d 的 16 个数(列主序;= camCss 的 rotateX · rotate · scale · translate),给 this.animate 用 */
function camMatrix(c) {
  const t = c.tilt * Math.PI / 180; const ct = Math.cos(t); const st = Math.sin(t);
  const cr = Math.cos(c.rot) * c.s; const sr = Math.sin(c.rot) * c.s;
  const tx = -c.x; const ty = -c.y;
  // 行:x' = cr·X − sr·Y;y' = ct·(sr·X + cr·Y);z' = st·(sr·X + cr·Y)(X = x + tx, Y = y + ty)
  const r0 = [cr, -sr, 0, cr * tx - sr * ty]; const r1 = [ct * sr, ct * cr, -st, ct * (sr * tx + cr * ty)]; const r2 = [st * sr, st * cr, ct, st * (sr * tx + cr * ty)];
  return [r0[0], r1[0], r2[0], 0, r0[1], r1[1], r2[1], 0, r0[2], r1[2], r2[2], 0, r0[3], r1[3], r2[3], 1].map((v) => +v.toFixed(6));
}

/** 平面上一点 → 屏幕(与 camCss 同一相机:透视 1.5×屏高、消失点 = 跟随点 50% / top)。原型 vmap.js 的站钉 / 起点 / 终点 / 我
 *  是 MapLibre Marker:屏幕上的 DOM,按投影点定位、远近同大、不会被地面挡。到了视点背后返回 null。 */
function project(c, q, W, H, top) {
  const D = 1.5 * H; const x = (q.x - c.x) * c.s; const y = (q.y - c.y) * c.s;
  const cr = Math.cos(c.rot); const sr = Math.sin(c.rot); const t = c.tilt * Math.PI / 180;
  const yr = x * sr + y * cr; const z = yr * Math.sin(t);
  if (D - z < 1) return null;
  const k = D / (D - z);
  return { x: W / 2 + (x * cr - y * sr) * k, y: top * H + yr * Math.cos(t) * k };
}

module.exports = { camMatrix, layoutPx, upright, project, flagWave, bumpScale, cardFrame, T_LOAD, layoutFromManifest, layoutFromCoords, routePos, routeDist, stopIndexFor, heading, overview, segments, timeline, legTimeline, camCss, mercPx, io3, bezier };
