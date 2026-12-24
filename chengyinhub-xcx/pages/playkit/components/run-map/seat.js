'use strict';
/* 每一枚邮票摆哪：走着看和停下来看各挑一个位置（离站点多少像素）。不压宠物，不压别的站和别的邮票，不出屏幕；挑的时候把真的镜头走一遍。照网页 rmap.js 的 seats */
const { clamp } = require('./land.js');
const { MS, mix } = require('./way.js');
const RP = 255 / 340, RN = 67 / 340;   // 图、站名那一行，高是宽的几倍
const mk = (W, H, z0, sized) => { const petH = (z) => mix(82, 150, clamp((z - z0) / (2.25 - z0), 0, 1)), petX = (x, hh, z) => mix(x, clamp(x, hh * .46 + 4, W - hh * .46 - 4), clamp((2.1 - z) / .5, 0, 1)), tagA = (z) => clamp((z - 1.6) / .45, 0, 1);
  /* 一枚邮票（连站名）这一刻看得见多少 */
  const seen = (r, x, y, hp, top) => { const lap = Math.min(r[2] - x + hp * .34, x + hp * .34 - r[0], r[3] - y + hp * .82, y + 2 - r[1]); return clamp((Math.min(r[0], W - r[2], r[1] - 84 * top, H - r[3]) + 10) / 16, 0, 1) * clamp(1 - (lap - 1) / 12, 0, 1); };
  return { petH, petX, tagA, seen, BW: sized };
};
function seats(P, cam, W, H, n, K) {
  const { petH, tagA, seen, BW } = K, pos = (c, q) => [W / 2 + (q[0] - c.x) * W * c.z, c.py + (q[1] - c.y) * W * c.z * P.a], size = (z) => { const w = BW * mix(1, 2.15, clamp((z - .8) / 1.4, 0, 1)); return [w, w * RP, w * RN * (tagA(z) > 0 ? 1.1 : 0)]; }, hit = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), rect = (p, d, s) => [p[0] + d[0] - s[0] / 2, p[1] + d[1] - s[1] / 2, p[0] + d[0] + s[0] / 2, p[1] + d[1] + s[1] / 2 + s[2]], petR = (p, z) => { const q = petH(z), x = z < 1.6 ? clamp(p[0], q * .46 + 4, W - q * .46 - 4) : p[0]; return [x - q * .46, p[1] - q * .95, x + q * .46, p[1] + 18]; }, off = (r) => Math.max(0, 10 - r[0]) + Math.max(0, r[2] - W + 10) + Math.max(0, 96 - r[1]) + Math.max(0, r[3] - H + 34);
  const opts = (s, g) => { const L = [], v = s[1] / 2; for (const x of [-1, 1]) for (const r of [g, g + 16, g + 34]) for (const y of [-1.5, -1.05, -.6, -.1, .4, .9, 1.4]) L.push([x * (s[0] / 2 + r), y * s[1]]); for (const x of [-.7, -.35, 0, .35, .7]) for (const y of [30, 42]) L.push([x * s[0], v + y]); return L; }, st = P.stops.map((e) => P.at(e)), near = [], cm = cam(MS), se = size(cm.z);
  for (let i = 0; i < n; i++) { const S = size(2.25), T = []; for (let t = P.T0[i] - 60; t <= P.T0[i] + (i === n - 1 ? 60 : 420); t += 40) { const c = cam(t); T.push([pos(c, st[i]), pos(c, P.at(P.s(t))), st.map((q) => pos(c, q)), t < P.T0[i] + 200 ? 14 : 7]); } let b = null; for (let dx = -140; dx <= 140; dx += 10) for (let dy = -170; dy <= 150; dy += 10) { const d = [dx, dy]; let c = Math.hypot(dx, dy) * .035; for (const [p, pt, Q, wt] of T) { const r = rect(p, d, S); c += (1 - seen(r, pt[0], pt[1], petH(2.25), 1)) * wt; if (b && c > b[0]) break; Q.forEach((q, j) => { if (q[0] > r[0] - 14 && q[0] < r[2] + 14 && q[1] > r[1] - 12 && q[1] < r[3] + 12) c += 2.5; if (j < i) c += hit(r, rect(q, near[j], S)) * .003; }); } if (!b || c < b[0]) b = [c, d]; } near.push(b[1]); }
  const Q = st.map((q) => pos(cm, q)), rt = P.p.filter((_, i) => i % 2 === 0).map((q) => pos(cm, q)), pe = petR(Q[n - 1], cm.z), O = opts(se, 13), end = Q.map(() => O[0]), few = Math.min(1, 220 / rt.length);
  const cost = (i, d) => { const r = rect(Q[i], d, se), R = [r[0] - 4, r[1] - 4, r[2] + 4, r[3] + 4]; let c = Math.hypot(...d) * .06 + off(r) * 3 + hit(R, pe) * .2; for (const a of rt) if (a[0] > R[0] && a[0] < R[2] && a[1] > R[1] && a[1] < R[3]) c += .7 * few; Q.forEach((q, j) => { if (j === i) return; c += hit(R, rect(q, end[j], se)) * .08; if (q[0] > r[0] - 10 && q[0] < r[2] + 10 && q[1] > r[1] - 10 && q[1] < r[3] + 10) c += 9; }); return c; };
  for (let it = 0; it < 6; it++) for (let i = n - 1; i >= 0; i--) { let b = null; for (const d of O) { const c = cost(i, d); if (!b || c < b[0]) b = [c, d]; } end[i] = b[1]; }
  return end.map((d, i) => { const r = rect(Q[i], d, se), U = [r[0], r[2]].map((x) => (x - W / 2) / cm.z + cm.x * W), Y = [r[1], r[3]].map((y) => (y - cm.py) / cm.z + cm.y * W * P.a); return { near: near[i], end: d, box: r, r: [U[0], Y[0], U[1], Y[1]] }; });
}
module.exports = { mk, seats, RP, RN };
