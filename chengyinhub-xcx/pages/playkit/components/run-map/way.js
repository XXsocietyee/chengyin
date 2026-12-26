'use strict';
/* 路线：站点摆进图里、连成线、走到第几毫秒在哪。只有数，不画。
   摆站和连线照网页 map.js 的 place、arc；走法和时间照 rmap.js 的 path、wave */
const { clamp } = require('./land.js');
const mix = (a, b, u) => a + (b - a) * u, seg = (t, a, b, e) => { const u = clamp((t - a) / Math.max(1e-6, b - a), 0, 1); return e ? e(u) : u; };
const E = { out2: (u) => 1 - (1 - u) * (1 - u), io: (u) => (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2), spring: (u, z, w) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-z * u) * Math.cos(w * u)) };
const MS = 4000, LEAD = 620, UP = 980;   // 走完全程；先从最后一站升起来这么久才开走；升起来一共多久

/* 有坐标的站 → 米。中间缺坐标的站，匀在前后两站之间；两头缺的，顺着最近那一段再往外一点。一站都没有回 null */
const located = (s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && s.lat !== 0 && s.lng !== 0 && Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180;
function meters(stops) {
  const n = stops.length, has = stops.map(located), ok = has.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  if (!ok.length) return null;
  const o = stops[ok[0]], k = Math.cos(o.lat * Math.PI / 180), p = stops.map((s, i) => (has[i] ? [(s.lng - o.lng) * k * 111320, (o.lat - s.lat) * 110540] : null));
  if (ok.length === 1) return stops.map((_, i) => [(i - ok[0]) * 60, (i - ok[0]) * 90]);
  const step = (a, b) => [(p[b][0] - p[a][0]) / (b - a) * .6, (p[b][1] - p[a][1]) / (b - a) * .6], first = ok[0], last = ok[ok.length - 1], h = step(first, ok[1]), t = step(ok[ok.length - 2], last);
  for (let i = 0; i < n; i++) {
    if (p[i]) continue;
    if (i < first) p[i] = [p[first][0] - h[0] * (first - i), p[first][1] - h[1] * (first - i)];
    else if (i > last) p[i] = [p[last][0] + t[0] * (i - last), p[last][1] + t[1] * (i - last)];
    else { const a = ok.filter((q) => q < i).pop(), b = ok.find((q) => q > i), u = (i - a) / (b - a); p[i] = [mix(p[a][0], p[b][0], u), mix(p[a][1], p[b][1], u)]; }
  }
  return p;
}
/* 米 → 图（W×H）：不变形，居中；特别扁或特别长的最多拉 1.35 倍。挨得太近的推开 */
function place(s, W, H, B = { l: 58, r: W - 58, t: Math.max(140, H * .17), b: H - 92 }) {
  const xs = s.map((q) => q[0]), ys = s.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const kx = (B.r - B.l) / Math.max(1, x1 - x0), ky = (B.b - B.t) / Math.max(1, y1 - y0), k = Math.min(kx, ky), sx = Math.min(kx, k * 1.35), sy = Math.min(ky, k * 1.35), D = Math.min(66, 460 / s.length);
  const p = s.map((q) => ({ x: (B.l + B.r) / 2 + (q[0] - (x0 + x1) / 2) * sx, y: (B.t + B.b) / 2 + (q[1] - (y0 + y1) / 2) * sy }));
  for (let n = 0; n < 90; n++) for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { let dx = p[j].x - p[i].x, dy = p[j].y - p[i].y, d = Math.hypot(dx, dy); if (d >= D) continue; if (d < .01) { dx = Math.cos(i * 2.4); dy = Math.sin(i * 2.4); d = 1; } const m = (D - d) / 2 / d * .6; for (const [q, f] of [[p[i], -m], [p[j], m]]) { q.x = clamp(q.x + dx * f, B.l, B.r); q.y = clamp(q.y + dy * f, B.t, B.b); } }
  return p;
}
const lerp = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
/* 过每个站的弧线，不打结（向心 Catmull-Rom），每 2 像素一个点；at 是每个站的下标 */
function curve(s) {
  const P = (i) => s[i] || (i < 0 ? lerp(s[1], s[0], 2) : lerp(s[s.length - 2], s[s.length - 1], 2)), K = (p, q) => Math.max(1e-3, Math.sqrt(Math.hypot(q.x - p.x, q.y - p.y))), L = (p, q, u, v, t) => lerp(p, q, (t - u) / (v - u));
  const f = [{ x: s[0].x, y: s[0].y }], at = [0];
  for (let i = 0; i < s.length - 1; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), t1 = K(a, b), t2 = t1 + K(b, c), t3 = t2 + K(c, d); let last = b, acc = 0;
    for (let k = 1; k <= 160; k++) { const t = t1 + (t2 - t1) * k / 160, A2 = L(b, c, t1, t2, t), o = L(L(L(a, b, 0, t1, t), A2, 0, t2, t), L(A2, L(c, d, t2, t3, t), t1, t3, t), t1, t2, t); let l = Math.hypot(o.x - last.x, o.y - last.y); while (acc + l >= 2) { last = lerp(last, o, (2 - acc) / l); f.push(last); l = Math.hypot(o.x - last.x, o.y - last.y); acc = 0; } acc += l; last = o; }
    f.push({ x: c.x, y: c.y }); at.push(f.length - 1);
  }
  return { pts: f, at };
}
/* 没有真实底图时的一张图：和 rmap 的 meta 同一套数。平着从正上方看，没有楼挡 */
function flat(stops, sw, sh) {
  const m = meters(stops); if (!m) return null; if (m.length < 2) m.push([m[0][0] + 1, m[0][1] + 40]);
  const W = 390, H = Math.round(W * sh / sw), s = place(m, W, H), one = stops.length < 2, { pts, at } = curve(s), n = pts.length - 1;
  const far = pts.reduce((a, p, i) => (i ? a + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);
  return { W, H, pts, stops: s.map((q, i) => ({ ...q, at: at[i] })), route: pts.reduce((a, p) => a.concat(p.x / W, p.y / H), []), stopAt: one ? [0] : at.map((i) => i / n), len: far * 3.2, roads: [], water: [], fit: { h: 1, x: .5, y: .5 } };
}
/* 图上的位置、走到第几毫秒在哪 */
function path(m, n) {
  let p = []; for (let i = 0; i < m.route.length; i += 2) p.push([m.route[i], m.route[i + 1]]); const N = p.length, a = m.H / m.W;
  for (let k = 0; k < 3; k++) p = p.map((q, i) => (i && i < N - 1 ? [(p[i - 1][0] + q[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + q[1] * 2 + p[i + 1][1]) / 4] : q));   // 拐角收圆
  const at = (s) => { const f = clamp(s, 0, 1) * (N - 1), i = Math.min(N - 2, Math.floor(f)), v = f - i; return [mix(p[i][0], p[i + 1][0], v), mix(p[i][1], p[i + 1][1], v)]; };
  const stops = n === m.stopAt.length ? m.stopAt.slice() : Array.from({ length: n }, (_, i) => (n < 2 ? 0 : i / (n - 1)));
  /* 镜头跟的不是脚，是前后一大段的平均：拐弯时不甩 */
  const M = 121, soft = Array.from({ length: M }, (_, j) => { let x = 0, y = 0, w = 0; for (let k = -10; k <= 14; k++) { const q = at(j / (M - 1) + k * .012), g = Math.exp(-Math.pow((k - 2) / 7, 2)); x += q[0] * g; y += q[1] * g; w += g; } return [x / w, y / w]; }), eye = (s) => { const f = clamp(s, 0, 1) * (M - 1), i = Math.min(M - 2, Math.floor(f)), v = f - i; return [mix(soft[i][0], soft[i + 1][0], v), mix(soft[i][1], soft[i + 1][1], v)]; };
  /* 每段的时间：长的多给，但不按比例，短的也看得清；到站停一下 */
  const A = 420, B = MS - 960, w = stops.slice(1).map((s, i) => .35 + Math.sqrt(s - stops[i])), sum = w.reduce((x, y) => x + y, 0) || 1, dwell = Math.min(110, 700 / n), T0 = [A]; w.forEach((q) => T0.push(T0[T0.length - 1] + (B - A) * q / sum));
  const s = (t) => { if (t <= A) return stops[0] || 0; for (let i = 1; i < n; i++) if (t < T0[i]) return mix(stops[i - 1], stops[i], ((u) => u * u * (3 - 2 * u))(clamp((t - T0[i - 1] - dwell / 2) / (T0[i] - T0[i - 1] - dwell), 0, 1))); return stops[n - 1]; };
  let ul = 0; for (let i = 1; i < N; i++) ul += Math.hypot(p[i][0] - p[i - 1][0], (p[i][1] - p[i - 1][1]) * a);
  return { p, N, a, at, eye, stops, s, T0, A, B, m100: clamp(110 * ul / Math.max(1, m.len), .05, .2) };
}
/* 哪儿什么时候亮：离走过的路近的先亮，越远越晚；连成一片，不分段 */
function wave(P) { const w = 128, hh = Math.round(w * P.a), d = new Uint8Array(w * hh * 4), q = []; for (let i = 0; i < P.N; i += Math.max(3, Math.round(P.N / 150))) q.push([P.p[i][0], P.p[i][1] * P.a, i / (P.N - 1)]); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const u = (x + .5) / w, v = (y + .5) / w; let a = 9, b = 9; for (const [px, py, s] of q) { const e = Math.hypot(u - px, v - py), c = s + e * .9; if (c < a) a = c; if (e < b) b = e; } const o = (y * w + x) * 4; d[o] = Math.min(255, a * 102); d[o + 1] = Math.min(255, b * 255); d[o + 3] = 255; } return { w, h: hh, d }; }
module.exports = { MS, LEAD, UP, E, seg, mix, located, meters, place, curve, flat, path, wave };
