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
  if (typeof getApp === 'function') getApp()?.globalData?._firstClock?.mark(m ? 'mapReply' : 'mapMiss');
  if (!m || !Array.isArray(m.path) || m.path.length < 2) return null;
  const path = m.path.map((p) => ({ x: p[0], y: p[1] }));
  const cum = withCum(path);
  const stopPts = (m.stops || []).map((s) => ({ x: s[0], y: s[1], k: clamp(s[2] | 0, 0, path.length - 1) }));
  return { W: m.W, H: m.H, path, cum, stopPts, total: cum[cum.length - 1], km: m.km, x0: m.x0, y0: m.y0, z: m.z || Z, pr: m.pr || 0, iw: m.iw || 0, ih: m.ih || 0, img: m.img || null, bounds: m.bounds || null, video: m.video || null, film: m.film || null, steps: m.steps, baked: true };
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

/** ③ 站点没有经纬度(或者只有一站):照先后排成一条弯路。不是真地图:没有公里数、没有街名、没有经纬度原点。n 站,前面加一个起点 */
function layoutFromOrder(n) {
  const k = Math.max(1, n | 0); const row = 230; const side = 210; const rim = 820;   // rim:四边多铺一圈,镜头拉到全景也不露边
  const raw = Array.from({ length: k + 1 }, (_, i) => ({ x: rim + side + (i ? side * Math.sin(i * 1.9) : -40), y: rim + (k - i) * row }));
  const path = smoothPath(roundCorners(raw, 90)); const cum = withCum(path);
  let from = 0;
  const stopPts = raw.map((q, j) => { let bi = from; let bd = 1e18; for (let i = from; i < path.length; i++) { const d = (path[i].x - q.x) * (path[i].x - q.x) + (path[i].y - q.y) * (path[i].y - q.y); if (d < bd) { bd = d; bi = i; } } if (!j) bi = 0; if (j === k) bi = path.length - 1; from = Math.min(path.length - 1, bi + 1); return { x: path[bi].x, y: path[bi].y, k: bi }; });
  return { W: rim * 2 + side * 2, H: rim * 2 + k * row, path, cum, stopPts, total: cum[cum.length - 1], km: 0, x0: null, y0: null, z: Z, img: null, baked: false, drawn: true };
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
module.exports = { layoutPx, layoutFromManifest, layoutFromCoords, layoutFromOrder, routePos, routeDist, stopIndexFor, heading, mercPx };
