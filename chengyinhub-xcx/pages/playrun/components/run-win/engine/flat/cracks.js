/* 幸运那一下地上裂开的金缝。平常亮的是面，这回亮的是缝：砖缝、纸的折痕、冰下的裂、尘连成的线。
   缝在哪照 ../shaders.js 的 vor 和砖缝算一次，存成一段段线；每帧只看光走到哪，分几笔描完。 */
'use strict';
const { H, N, reach } = require('./field.js');
const EDGE = 64, { hypot, floor, min, max } = Math;

/* 一格的边：从大方块开始，和周围每个点的中垂线切一刀 */
function polygon(i, j) {
  const at = (a, b) => [a + H(a, b), b + H(a + 17, b + 17)], [sx, sy] = at(i, j); let P = [[sx - 3, sy - 3], [sx + 3, sy - 3], [sx + 3, sy + 3], [sx - 3, sy + 3]];
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { if (!x && !y) continue; const [ox, oy] = at(i + x, j + y), nx = ox - sx, ny = oy - sy, c = (nx * (ox + sx) + ny * (oy + sy)) / 2, Q = [], f = p => p[0] * nx + p[1] * ny - c;
    P.forEach((p, m) => { const q = P[(m + 1) % P.length], a = f(p), b = f(q); if (a <= 0) Q.push(p); if (a < 0 !== b < 0) { const t = a / (a - b); Q.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); P = Q; }
  return P;
}
/* → {lines: [x1, z1, x2, z2, 离你那颗多远, 晚多久亮], cells: [[点…], 随机数, 远近]} */
function cracks(k, A, org, view) {
  const lines = [], cells = [], cz = -(view.dz || 0), cx = view.dx || 0, wide = D => view.W / 2 * D / view.f + 5, see = (x, z) => { const D = cz - z; return D > 4 && D < 84 && Math.abs(x - cx) < wide(D); }, seen = new Set();
  const add = (x1, z1, x2, z2, h) => { if (!see(x1, z1) && !see(x2, z2)) return; const d = hypot((x1 + x2) / 2 - A[0], (z1 + z2) / 2 - A[2]); if (d < EDGE) lines.push([x1, z1, x2, z2, d, h]); };
  if (k === 3) { for (let r = floor((cz - 84 + org[1]) / 3); r <= (cz - 4 + org[1]) / 3; r++) { const odd = r - 2 * floor(r / 2), z = r * 3 - org[1], w = wide(cz - z); for (let c = floor((cx - w + org[0]) / 4.5); c <= (cx + w + org[0]) / 4.5 + 1; c++) { const x = (c - odd * .5) * 4.5 - org[0], h = H(c, r); add(x, z, x + 4.5, z, h); add(x, z, x, z + 3, h); if (h > .66) cells.push([[[x, z], [x + 4.5, z], [x + 4.5, z + 3], [x, z + 3]], h, hypot(x + 2.2 - A[0], z + 1.5 - A[2])]); } } return { lines, cells }; }
  const s = k === 1 ? 7.5 : k === 2 ? 5.6 : 5.2, wob = p => { const x = p[0] * s, y = p[1] * s; let a = x, b = y; if (k === 2) for (let t = 0; t < 4; t++) { const u = a, v = b; a = x - N(u * .55, v * .55) * 2.4; b = y - N(u * .55 + 9, v * .55 + 9) * 2.4; } return [a, b]; }, w0 = wide(84);
  for (let j = floor((cz - 84 + org[1]) / s) - 1; j <= (cz + org[1]) / s + 1; j++) for (let i = floor((cx - w0 + org[0]) / s) - 1; i <= (cx + w0 + org[0]) / s + 1; i++) {
    const mz = (j + .5) * s - org[1]; if (Math.abs((i + .5) * s - org[0] - cx) > wide(max(6, cz - mz)) + s * 1.5) continue; const P = polygon(i, j), h = H(i + 5, j + 5), W = [];
    P.forEach((p, m) => { const q = P[(m + 1) % P.length], cut = k === 2 ? 4 : 1; for (let t = 0; t < cut; t++) { const a = wob([p[0] + (q[0] - p[0]) * t / cut, p[1] + (q[1] - p[1]) * t / cut]), b = wob([p[0] + (q[0] - p[0]) * (t + 1) / cut, p[1] + (q[1] - p[1]) * (t + 1) / cut]), id = [(a[0] + b[0]).toFixed(1), (a[1] + b[1]).toFixed(1)].join(); W.push([a[0] - org[0], a[1] - org[1]]); if (seen.has(id)) continue; seen.add(id); add(a[0] - org[0], a[1] - org[1], b[0] - org[0], b[1] - org[1], h); } });
    if (h > .66 && W.some(p => see(p[0], p[1]))) cells.push([W, h, hypot((i + .5) * s - org[0] - A[0], (j + .5) * s - org[1] - A[2])]);
  }
  return { lines, cells };
}
const G = 'rgb(255,163,31)', M = 'rgb(255,189,82)', W = 'rgb(255,226,151)'; /* ds-ok 金缝的颜色，照 shaders.js */
/* pen 记着画了几笔 */
function drawCracks(g, C, k, view, u, pen) {
  const cz = -(view.dz || 0), cx = view.dx || 0, X = (x, z) => view.W / 2 + (x - cx) * view.f / max(3, cz - z), Y = z => view.hz + 9.6 * view.f / max(3, cz - z), sets = [[], [], []], head = [];
  C.lines.forEach(l => { const r = u.aR - l[4] - l[5] * 7; if (r < .8) return; sets[l[4] < 15 ? 0 : l[4] < 32 ? 1 : 2].push(l); if (l[4] < 36 && (Math.abs(r - 1.6) < 3.2 || Math.abs(u.aP - l[4] - l[5] * 4) < 3)) head.push(l); });
  const path = L => { g.beginPath(); L.forEach(l => { g.moveTo(X(l[0], l[1]), Y(l[1])); g.lineTo(X(l[2], l[3]), Y(l[3])); }); }, stroke = (w, c, a) => { g.lineWidth = w; g.strokeStyle = c; g.globalAlpha = min(1, a); g.stroke(); pen.n++; };
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; const thin = k === 0 ? .8 : 1.35, soft = k === 1 ? .7 : k === 2 ? .8 : k === 0 ? .6 : 1;
  if (u.full) [[0, 99], [1, 9]].forEach(([wave, w]) => { const L = C.cells.filter(c => u.aR - c[2] - c[1] * 7 > 4 && (!wave || Math.abs(u.aP - c[2] - c[1] * 4) < w)); if (!L.length) return; g.beginPath(); L.forEach(([P]) => { P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0], p[1]), Y(p[1]))); g.closePath(); }); g.fillStyle = G; g.globalAlpha = min(1, u.au * (wave ? .26 : .15)); g.fill(); pen.n++; });
  sets.forEach((L, i) => { if (!L.length) return; const a = u.au * [.92, .66, .38][i]; path(L); stroke(13, G, a * .11 * soft); stroke(5, G, a * .24 * soft); stroke(thin * [1.5, 1.15, .9][i], M, a); });
  if (head.length) { path(head); stroke(9, W, u.au * .3 * soft); stroke(2.4, W, u.au * .95); }
  /* 尘：连线的地方各有一颗亮的 */
  if (k === 0) { g.beginPath(); sets.forEach((L, i) => L.forEach(l => { const s = [2.6, 1.8, 1.2][i]; g.rect(X(l[0], l[1]) - s, Y(l[1]) - s * .7, s * 2, s * 1.4); })); g.fillStyle = W; g.globalAlpha = min(1, u.au * .8); g.fill(); pen.n++; }
  g.restore();
}
/* 纸本的光是一层层纸铺开的，边是硬的：光图太糊，边上补一道影子 */
function drawPaper(g, A, view, u, pen) {
  const cz = -(view.dz || 0), cx = view.dx || 0; g.beginPath(); for (let f = 0; f < 3; f++) { const n = 9 + f * 2, r = u.R * (1 - .21 * f) / 1.04 / Math.cos(Math.PI / n); let on = false; for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI - f * 1.7 - .4, x = A[0] + Math.cos(a) * r, z = A[2] + Math.sin(a) * r, D = cz - z; if (D < 5) { on = false; continue; } g[on ? 'lineTo' : 'moveTo'](view.W / 2 + (x - cx) * view.f / D, view.hz + 9.6 * view.f / D); on = true; } }
  g.lineJoin = 'round'; g.strokeStyle = 'rgb(0,0,0)'; g.lineWidth = 2; g.globalAlpha = min(1, .3 * u.lit); g.stroke(); pen.n++; /* ds-ok 纸边的影子 */
}
/* 城市的石板：光铺到哪，砖缝就黑到哪。光图画不出这么细的线，用同一份砖缝描 */
function drawJoints(g, C, view, u, pen) {
  const cz = -(view.dz || 0), cx = view.dx || 0, X = (x, z) => view.W / 2 + (x - cx) * view.f / max(3, cz - z), Y = z => view.hz + 9.6 * view.f / max(3, cz - z);
  g.save(); g.strokeStyle = 'rgb(0,0,0)'; g.lineCap = 'butt'; /* ds-ok 砖缝 */
  [[0, 17, 5.5, .62], [17, 27, 3, .55], [27, 46, 1.6, .42]].forEach(([a, b, w, al]) => { g.beginPath(); let n = 0; C.lines.forEach(l => { const D = cz - (l[1] + l[3]) / 2; if (D < a || D >= b || u.t - reach(l[4]) < .12) return; n++; g.moveTo(X(l[0], l[1]), Y(l[1])); g.lineTo(X(l[2], l[3]), Y(l[3])); }); if (!n) return; g.lineWidth = w; g.globalAlpha = min(1, al * u.lit); g.stroke(); pen.n++; });
  /* 还没放开：只有你那颗脚下亮着的那一小块看得见砖缝 */
  if (u.lit < .02 && u.ka > .05) { g.beginPath(); C.lines.forEach(l => { if (l[4] < 9) { g.moveTo(X(l[0], l[1]), Y(l[1])); g.lineTo(X(l[2], l[3]), Y(l[3])); } }); g.lineWidth = 4; g.globalAlpha = min(1, u.ka * .5); g.stroke(); pen.n++; }
  g.restore();
}
module.exports = { drawJoints, drawPaper, cracks, drawCracks };
