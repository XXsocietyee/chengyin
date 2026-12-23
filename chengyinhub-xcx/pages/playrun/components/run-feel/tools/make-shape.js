/* 提前算好心、星、闪电的点，写进 engine/shape-data.js。
   原型运行时用 SVG 的 getPointAtLength、isPointInPath 取点，小程序没有，所以在这里算。
   用法：node tools/make-shape.js */
const fs = require('fs'), path = require('path');
const SRC = {
  hp: { mid: 13.4, d: 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z' },
  luck: { mid: 11.6, d: 'M12 3l2.4 5.6 6.1.6-4.6 4 1.4 6-5.3-3.2L6.7 19.2l1.4-6-4.6-4 6.1-.6z' },
  sta: { mid: 12, d: 'M13.5 2.5 5 13.5h5.5L9.5 21.5 19 10h-6z' }
};
const LINE = 120, FILL = 240, ARGS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, a: 7, z: 0 };

function arc(x1, y1, r, big, sweep, x2, y2) {   // 只有正圆弧、不转角，够用
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, q = dx * dx + dy * dy; r = Math.max(r, Math.sqrt(q));
  const k = (big === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (r * r - q) / q));
  const cx = k * dy + (x1 + x2) / 2, cy = -k * dx + (y1 + y2) / 2, a0 = Math.atan2(y1 - cy, x1 - cx); let d = Math.atan2(y2 - cy, x2 - cx) - a0;
  if (sweep && d < 0) d += Math.PI * 2; if (!sweep && d > 0) d -= Math.PI * 2;
  const n = Math.ceil(Math.abs(d) / (Math.PI / 2)), out = [], s = d / n, t = 4 / 3 * Math.tan(s / 4);
  for (let i = 0; i < n; i++) { const a = a0 + s * i, b = a + s, p = [Math.cos(a), Math.sin(a)], w = [Math.cos(b), Math.sin(b)]; out.push([cx + r * (p[0] - t * p[1]), cy + r * (p[1] + t * p[0]), cx + r * (w[0] + t * w[1]), cy + r * (w[1] - t * w[0]), cx + r * w[0], cy + r * w[1]]); }
  return out;
}
/* 路径 → 一段段：[x, y] 是直线，六个数是三次曲线；第一段是起点 */
function segments(d) {
  const tok = d.match(/[a-z]|-?(?:\d+\.\d+|\.\d+|\d+)/gi), out = []; let i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0;
  while (i < tok.length) {
    if (/[a-z]/i.test(tok[i])) c = tok[i++];
    const l = c.toLowerCase(), rel = c === l, a = tok.slice(i, i += ARGS[l]).map(Number), ox = rel ? x : 0, oy = rel ? y : 0; let ctl = null;
    if (l === 'z') { if (Math.hypot(x - sx, y - sy) > 1e-6) out.push([sx, sy]); x = sx; y = sy; }
    else if (l === 'm') { x = sx = ox + a[0]; y = sy = oy + a[1]; out.push([x, y]); c = rel ? 'l' : 'L'; }
    else if (l === 'l') { x = ox + a[0]; y = oy + a[1]; out.push([x, y]); }
    else if (l === 'h') { x = ox + a[0]; out.push([x, y]); }
    else if (l === 'v') { y = oy + a[0]; out.push([x, y]); }
    else if (l === 'a') { const e = [ox + a[5], oy + a[6]]; arc(x, y, a[0], a[3], a[4], e[0], e[1]).forEach(q => out.push(q)); x = e[0]; y = e[1]; }
    else { const p = a.map((v, j) => v + (j % 2 ? oy : ox)), q = l === 's' ? [px, py].concat(p) : p; if (l === 's' && !out._c) { q[0] = x; q[1] = y; } out.push(q); ctl = [2 * q[4] - q[2], 2 * q[5] - q[3]]; x = q[4]; y = q[5]; }
    out._c = !!ctl; px = ctl ? ctl[0] : x; py = ctl ? ctl[1] : y;
  }
  return out.slice();
}
function flat(S) {
  const P = [S[0]];
  S.slice(1).forEach(q => { const [x, y] = P[P.length - 1]; for (let i = 1; i <= 200; i++) { const t = i / 200, u = 1 - t; P.push(q.length === 2 ? [x + (q[0] - x) * t, y + (q[1] - y) * t] : [0, 1].map(j => u * u * u * [x, y][j] + 3 * u * u * t * q[j] + 3 * u * t * t * q[2 + j] + t * t * t * q[4 + j])); } });
  return P;
}
function even(P, n) {
  const L = [0]; for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  const out = []; let j = 1; for (let i = 0; i <= n; i++) { const s = L[L.length - 1] * i / n; while (j < P.length - 1 && L[j] < s) j++; const k = (s - L[j - 1]) / (L[j] - L[j - 1] || 1); out.push([0, 1].map(a => P[j - 1][a] + (P[j][a] - P[j - 1][a]) * k)); }
  return out;
}
const inside = (P, x, y) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) r = !r; return r; };
function build() {
  let s = 20261223; const rnd = () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((s ^ s >>> 13) >>> 0) / 4294967296; }, r2 = v => Math.round(v * 100) / 100, out = {};
  Object.keys(SRC).forEach(k => { const { d, mid } = SRC[k], S = segments(d), P = flat(S), fill = []; while (fill.length < FILL * 2) { const x = rnd() * 24, y = rnd() * 24; if (inside(P, x, y)) fill.push(r2(x - 12), r2(y - mid)); }
    out[k] = { d, cmd: S.map(q => q.map((v, i) => r2(v - (i % 2 ? mid : 12)))), line: [].concat(...even(P, LINE).map(q => [r2(q[0] - 12), r2(q[1] - mid)])), fill }; });
  return '/* 由 tools/make-shape.js 算出，不要手改。坐标以图形中心为原点；line、fill 是 x、y 交替 */\nmodule.exports = ' + JSON.stringify(out) + ';\n';
}
if (require.main === module) fs.writeFileSync(path.join(__dirname, '../engine/shape-data.js'), build());
module.exports = { build, SRC };
