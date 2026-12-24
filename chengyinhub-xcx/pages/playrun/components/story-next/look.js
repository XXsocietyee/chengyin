// 四套材料：轮廓、盘面、针、卡面。照网页 proto/run/src/next.js、next.css 逐项搬；街道格子按总负责的意思去掉了，只留材料底。
// 卡面用离屏画布画一次成图，走动的时候只挪图，不重画。
const { row } = require('../../skins/row.js');
const D0 = 46, M = 12;   // 罗盘直径；图四边多留的一圈（撕边、灯管的光在这里）
const RAD = { stardust: 26, survival: 9, cyber: 14, paper: 3 };
/* 玩法卡那一套颜色 [底, 字, 按钮, 按钮字]，同 pages/play/flow.wxss 的 --gk-card / ink / hi / on */
const GK = {
  paper: { default: ['#EFE6CF', '#2B241C', '#A3301F', '#FFF8EC'], red: ['#F6F0E2', '#2A2420', '#B02C24', '#FFF8EC'], yellow: ['#EAD8B2', '#2E2416', '#8A2B1C', '#FFF8EC'], blue: ['#BC9A70', '#2A1E12', '#8E2A1E', '#FFF8EC'], white: ['#F8F5EE', '#1F1C18', '#B0302A', '#FFF8EC'] },
  cyber: { default: ['#0D1C36', '#ECEBE4', '#F3E600', '#0B0B0F'], red: ['#1B274C', '#FFF1EC', '#FF9E7A', '#0B0B0F'], yellow: ['#1B2137', '#FFEBDD', '#FFB347', '#0B0B0F'], blue: ['#152641', '#EEF2F6', '#9FD0FF', '#0B0B0F'], white: ['#142644', '#FFFFFF', '#FF3B4E', '#0B0B0F'] },
};
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const fade = (c, a) => `rgba(${hex(c).join(',')},${a})`;
const mixed = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(v * t + q[i] * (1 - t))).join(',')})`; };

function tint(look, pal) {
  const c = row(look, pal), g = GK[look] && (GK[look][pal] || GK[look].default);
  if (g) return { card: g[0], nk: g[1], nh: g[2], no: g[3], ink: c.ink, bg: c.bg, acc2: c.acc2 };
  if (look === 'survival') return { card: '#363b3c', nk: '#eceeed', nh: '#ff8a3d', no: '#150c04', ink: c.ink, bg: c.bg, acc2: c.acc2 };
  return { card: c.card, nk: c.ink, nh: c.ink, no: c.bg, ink: c.ink, bg: c.bg, acc2: c.acc2 };
}
const vars = (t) => `--nk:${t.nk};--nh:${t.nh};--no:${t.no};--me:${fade(t.nk, 0.12)};--lab:${t.ink};--labg:${t.bg};--nc-card:${t.card}`;

/* ---------- 轮廓：圆的罗盘和方的卡是同一条线，k 从 0 到 1 ---------- */
const lerp = (a, b, k) => a + (b - a) * k;
const NOI = Array.from({ length: 512 }, (_, i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); });
const noi = (x) => { const i = Math.floor(x), t = x - i, a = NOI[i & 511], b = NOI[(i + 1) & 511]; return a + (b - a) * t * t * (3 - 2 * t); };
function round(p, w, h, r, cut) {
  const q = r * (1 - 0.5523 * (1 - cut) - cut / 3), c = r - q, a = r - c, e = cut * c;
  p.moveTo(r, 0); p.lineTo(w - r, 0); p.bezierCurveTo(w - a, e, w - e, a, w, r); p.lineTo(w, h - r); p.bezierCurveTo(w - e, h - a, w - a, h - e, w - r, h);
  p.lineTo(r, h); p.bezierCurveTo(a, h - e, e, h - a, 0, h - r); p.lineTo(0, r); p.bezierCurveTo(e, a, a, e, r, 0); p.closePath();
}
/* 旧地图的撕边：上边和左边裁得齐，右边和下边是撕开的，右下角少一块 */
function torn(p, w, h, r, k) {
  let on = false; const n = (s, a) => ((noi(s * 0.17 + a) - 0.5) * 5 + (noi(s * 0.61 + a * 3) - 0.5) * 2.6) * k, bite = 15 * k;
  const add = (x, y) => { if (on) p.lineTo(x, y); else p.moveTo(x, y); on = true; };
  const arc = (cx, cy, a0) => { for (let j = 0; j <= 5; j += 1) { const a = a0 + j / 5 * Math.PI / 2; add(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } };
  arc(r, r, Math.PI); for (let x = r + 7; x < w - r; x += 7) add(x, n(x, 9) * 0.22 + 0.6 * k);
  arc(w - r, r, -Math.PI / 2); for (let y = r + 4; y < h - r - bite; y += 4) add(w - 1.8 * k + n(y, 31) * 0.8, y);
  if (k > 0.02) { add(w - 2 * k - bite * 0.3, h - r - bite * 0.75); add(w - bite * 0.75, h - bite * 0.62 - r * 0.6); add(w - r - bite * 1.25, h - bite * 0.2); } else arc(w - r, h - r, 0);
  for (let x = w - r - bite * 1.5; x > r; x -= 4) add(x, h - 2 * k + n(x, 57) * 0.9);
  arc(r, h - r, Math.PI / 2); p.closePath();
}
function outline(g, look, w, h, k) {
  const r = Math.min(lerp(D0 / 2, RAD[look], k), w / 2, h / 2); g.beginPath();
  if (look === 'paper') torn(g, w, h, r, k); else round(g, w, h, r, look === 'cyber' ? k : 0);
}

/* ---------- 纸上的纤维：网页那张 feTurbulence（.045 .6，三层，种子 4），按 SVG 规范的算法算出来 ---------- */
let fibre = null;
function grain(W, H, k) {
  let s = 4; const next = () => { s = 16807 * (s % 127773) - 2836 * Math.floor(s / 127773); if (s <= 0) s += 2147483647; return s; }, N = 256, L = [], G = [];
  for (let c = 0; c < 4; c += 1) for (let i = 0; i < N; i += 1) { const x = (next() % 512 - 256) / 256, y = (next() % 512 - 256) / 256, m = Math.hypot(x, y) || 1; if (!c) { L[i] = i; G[i] = [x / m, y / m]; } }
  for (let i = N - 1; i > 0; i -= 1) { const j = next() % N, t = L[i]; L[i] = L[j]; L[j] = t; }
  for (let i = 0; i < N + 2; i += 1) { L[N + i] = L[i]; G[N + i] = G[i]; }
  const at = (x, y) => {
    const X = x + 4096, Y = y + 4096, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, a = x0 & 255, b = y0 & 255, i = L[a], j = L[a + 1];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), d = (q, u, v) => G[q][0] * u + G[q][1] * v;
    return lerp(lerp(d(L[i + b], fx, fy), d(L[j + b], fx - 1, fy), sx), lerp(d(L[i + b + 1], fx, fy - 1), d(L[j + b + 1], fx - 1, fy - 1), sx), sy);
  };
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const u = x / k * 0.045, v = y / k * 0.6; out[y * W + x] = Math.max(0, 0.5 * ((at(u, v) + at(u * 2, v * 2) / 2 + at(u * 4, v * 4) / 4 + 1) / 2) - 0.13); }
  return out;
}
function fibres(make) {
  if (fibre) return fibre;
  const W = 360, H = 240, cv = make(W, H), g = cv.getContext('2d'), im = g.createImageData(W, H), a = grain(W, H, 2);
  for (let i = 0; i < a.length; i += 1) { im.data[i * 4] = 162; im.data[i * 4 + 1] = 129; im.data[i * 4 + 2] = 75; im.data[i * 4 + 3] = Math.round(a[i] * 255); }   // .36 .22 .07 是线性光，换成屏上的颜色
  g.putImageData(im, 0, 0); return (fibre = cv);
}

/* ---------- 卡面 ---------- */
/* CSS 的 radial-gradient(rx ry at cx cy, …) */
function blob(g, w, h, cx, cy, rx, ry, stops) {
  g.save(); g.translate(cx, cy); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); stops.forEach((s) => q.addColorStop(s[0], s[1])); g.fillStyle = q;
  g.fillRect(-cx / rx, -cy / ry, w / rx, h / ry); g.restore();
}
/* linear-gradient(角度, …)：长度照 CSS 算 */
function slope(g, w, h, deg, stops) {
  const a = deg * Math.PI / 180, x = Math.sin(a), y = -Math.cos(a), n = (Math.abs(w * x) + Math.abs(h * y)) / 2, q = g.createLinearGradient(w / 2 - x * n, h / 2 - y * n, w / 2 + x * n, h / 2 + y * n);
  stops.forEach((s) => q.addColorStop(s[0], s[1])); g.fillStyle = q; g.fillRect(0, 0, w, h);
}
const dot = (g, x, y, r, c) => { const [R, G, B] = [255, 255, 255]; blob(g, x + r, y + r, x, y, r, r, [[0, `rgba(${R},${G},${B},${c})`], [1, `rgba(${R},${G},${B},0)`]]); };
/* 斜着重复的细条 */
function stripes(g, w, h, deg, step, list) {
  const a = deg * Math.PI / 180, x = Math.sin(a), y = -Math.cos(a), n = (Math.abs(w * x) + Math.abs(h * y)) / 2, L = w + h;
  g.save(); g.translate(w / 2 - x * n, h / 2 - y * n); g.rotate(Math.atan2(y, x)); for (let i = 0; i < 2 * n; i += step) list.forEach((s) => { g.fillStyle = s[2]; g.fillRect(i + s[0], -L, s[1] - s[0], 2 * L); }); g.restore();
}
const SKIN = {
  stardust(g, w, h) {
    slope(g, w, h, 170, [[0, 'rgba(214,228,255,.16)'], [1, 'rgba(190,208,240,.09)']]);
    blob(g, w, h, 0.08 * w, -0.3 * h, 1.2 * w, 1.5 * h, [[0, 'rgba(226,238,255,.36)'], [0.46, 'rgba(200,220,255,.1)'], [0.7, 'rgba(200,220,255,0)']]);
    [[31, 24, 1, 1], [46, 78, 1.2, 0.9], [58, 16, 1, 0.8], [69, 84, 1, 1], [93, 13, 1.4, 1], [24, 88, 1, 1]].forEach((s) => dot(g, s[0] / 100 * w, s[1] / 100 * h, s[2], s[3]));
  },
  paper(g, w, h, t, make) {
    g.fillStyle = t.card; g.fillRect(0, 0, w, h);
    const f = fibres(make); for (let y = 0; y < h; y += 120) for (let x = 0; x < w; x += 180) g.drawImage(f, x, y, 180, 120);
    const b = (a) => `rgba(120,72,20,${a})`; blob(g, w, h, 0.78 * w, 0.2 * h, 18, 14, [[0, b(0.14)], [1, b(0)]]); blob(g, w, h, 0, 0, 0.4 * w, 0.8 * h, [[0, b(0.24)], [0.72, b(0)]]);
    slope(g, w, h, 90, [[0.496, 'rgba(70,44,14,0)'], [0.5, 'rgba(70,44,14,.2)'], [0.504, 'rgba(255,250,235,.3)'], [0.52, 'rgba(255,250,235,0)']]);
  },
  survival(g, w, h, t, make) {
    slope(g, w, h, 172, [[0, '#565c5c'], [0.38, '#363b3c'], [0.62, '#2a2e30'], [1, '#3c4142']]);
    stripes(g, w, h, 91, 7, [[0, 1, 'rgba(255,255,255,.035)'], [3, 4, 'rgba(0,0,0,.05)']]);
    [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]].forEach(([x, y]) => blob(g, w, h, x, y, 3.4, 3.4, [[0, '#8d9391'], [0.382, '#8d9391'], [0.53, '#1c1f20'], [0.882, '#1c1f20'], [1, 'rgba(28,31,32,0)']]));
  },
  cyber(g, w, h, t) {
    g.fillStyle = fade(t.card, 0.94); g.fillRect(0, 0, w, h);
    blob(g, w, h, w, h, 0.5 * w, 1.2 * h, [[0, fade(t.nh, 0.14)], [0.7, fade(t.nh, 0)]]); blob(g, w, h, 0, 0.5 * h, 0.7 * w, 1.2 * h, [[0, fade(t.acc2, 0.26)], [0.7, fade(t.acc2, 0)]]);
    stripes(g, w, h, 103, 41, [[17, 18, 'rgba(160,220,255,.09)']]);
  },
};
const RIM = {
  stardust(g, w, h) { const q = g.createLinearGradient(0, 0, w, h); [[0, 0.75], [0.45, 0.16], [1, 0.42]].forEach((s) => q.addColorStop(s[0], `rgba(255,255,255,${s[1]})`)); g.strokeStyle = q; g.lineWidth = 1.2; g.stroke(); },
  paper(g, w, h, t) { g.strokeStyle = mixed(t.card, '#fffaf0', 0.55); g.lineWidth = 1.8; g.stroke(); g.strokeStyle = 'rgba(80,50,16,.22)'; g.lineWidth = 0.5; g.stroke(); },
  survival(g) { g.strokeStyle = 'rgba(230,236,234,.42)'; g.lineWidth = 1.2; g.stroke(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.6; g.stroke(); },
  cyber(g, w, h, t) { g.save(); g.shadowColor = fade(t.acc2, 0.9); g.shadowBlur = 10; g.strokeStyle = t.acc2; g.lineWidth = 1.4; g.stroke(); g.stroke(); g.restore(); },
};
/** 描边一张：k 是 0（圆角 23，缩到罗盘那么大正好是个圆）或 1（卡）。body：连料子一起，撕过的纸要这样边才对得上 */
function edge(cv, look, t, w, h, k, body, make) {
  const g = cv.getContext('2d'); g.scale(2, 2); g.translate(M, M);
  if (body) { g.save(); outline(g, look, w, h, k); g.clip(); SKIN[look](g, w, h, t, make); g.restore(); }
  outline(g, look, w, h, k); RIM[look](g, w, h, t);
}
/** 料子一整张，不切：框长到哪露到哪。切角的先按卡的样子裁好 */
function sheet(cv, look, t, w, h, make) { const g = cv.getContext('2d'); g.scale(2, 2); if (look === 'cyber') { outline(g, look, w, h, 1); g.clip(); } SKIN[look](g, w, h, t, make); }
function stain(cv, look, t, w, h) { const g = cv.getContext('2d'); g.scale(2, 2); outline(g, look, w, h, 1); g.clip(); blob(g, w, h, w, h, 0.6 * w, 0.9 * h, [[0, 'rgba(120,72,20,.34)'], [0.7, 'rgba(120,72,20,0)']]); }
const kept = new Map();
/** 图存成临时文件，只把路径交给页面：整张图塞进 setData 太重。画不出来是空的 */
function save(cv) {
  return new Promise((ok) => {
    const done = (p) => { cv.width = cv.height = 0; ok(p); };
    wx.canvasToTempFilePath({ canvas: cv, fileType: 'png', success: (r) => done(r.tempFilePath), fail: () => done('') });
  });
}
/** 一张卡要的几张图 → Promise<{ skin 料子, disc 圆的边, card 卡的边, corner 右下角的旧渍（只有纸本） }>。没画好、画不出来的时候组件自己有一块素底 */
function art(look, pal, w, h) {
  const key = [look, pal, w, h].join(); if (kept.has(key)) return kept.get(key);
  const make = (a, b) => wx.createOffscreenCanvas({ type: '2d', width: a, height: b }), t = tint(look, pal), paper = look === 'paper';
  const one = (m, f) => { const cv = make((w + 2 * m) * 2, (h + 2 * m) * 2); f(cv); return save(cv); };
  const r = new Promise((ok) => ok(Promise.all([one(0, (c) => sheet(c, look, t, w, h, make)), one(M, (c) => edge(c, look, t, w, h, 0, false, make)), one(M, (c) => edge(c, look, t, w, h, 1, paper, make)), paper ? one(0, (c) => stain(c, look, t, w, h)) : '']))).then(([skin, disc, card, corner]) => (skin && disc && card ? { skin, disc, card, corner } : {}), () => ({}));
  if (kept.size > 3) kept.delete(kept.keys().next().value);
  kept.set(key, r); return r;
}

/* ---------- 盘面和针：60 的盘子 ---------- */
const f1 = (v) => v.toFixed(1);
const tick = (n, a, b, skip) => Array.from({ length: n }, (_, i) => { if (skip && i % skip === 0) return ''; const q = i / n * 6.2832, s = Math.sin(q), c = -Math.cos(q); return `M${f1(30 + s * a)} ${f1(30 + c * a)}L${f1(30 + s * b)} ${f1(30 + c * b)}`; }).join('');
const uri = (body) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240' viewBox='0 0 60 60' fill='none'>${body}</svg>`);
const line = (c, w, o, d) => `<path d='${d}' stroke='${c}' stroke-width='${w}' stroke-opacity='${o}'/>`, ring = (c, w, o, r, f) => `<circle cx='30' cy='30' r='${r}' stroke='${c}' stroke-width='${w}' stroke-opacity='${o}' fill='${f || 'none'}'/>`, fill = (c, o, d) => `<path d='${d}' fill='${c}' fill-opacity='${o}'/>`;
/* 光晕：同一笔垫几层宽的、淡的（手机上没有 drop-shadow） */
const glow = (c, d, o) => [7, 4.5, 2.5].map((w) => `<path d='${d}' stroke='${c}' stroke-width='${w}' stroke-opacity='${o}' stroke-linejoin='round'/>`).join('');
const PIN = { stardust: ['M30 9.5 33.4 30H26.6Z', 'M30 47 26.6 30H33.4Z'], paper: ['M30 8.5C31.2 17 33 24 34 30H26C27 24 28.8 17 30 8.5Z', 'M30 49C28.9 42 27 36 26 30H34C33 36 31.1 42 30 49Z'], survival: ['M30 10 35 25 34 32H26L25 25Z', 'M27.2 32H32.8L32 46H28Z'], cyber: ['M30 9 36 27 30 23.5 24 27Z', 'M30 33V46'] };
const ARC = 'M30 5A25 25 0 0 1 53.5 21.5M55 30A25 25 0 0 1 38.5 53.5M30 55A25 25 0 0 1 6.5 38.5M5 30A25 25 0 0 1 21.5 6.5';
function dial(look, pal) {
  const t = tint(look, pal), n = t.nk, c = t.acc2, [p, q] = PIN[look];
  if (look === 'stardust') return { face: uri(ring(n, 1, 0.34, 24.5) + line(n, 1, 0.4, tick(48, 22, 23.4, 4)) + line(n, 1, 0.8, tick(12, 20.6, 23.6)) + fill(n, 1, 'M30 2.6 32.6 7.4H27.4Z')), pin: uri(glow('#d6e6ff', p, 0.14) + fill(n, 1, p) + fill(n, 0.32, q)), hub: uri(`<circle cx='30' cy='30' r='1.8' fill='${n}'/>`) };
  if (look === 'paper') return { face: uri(ring(n, 1.5, 1, 25) + ring(n, 0.6, 1, 22.6) + `<path d='M30 9 32.8 27.2 45 15 32.8 27.2 51 30 32.8 32.8 45 45 32.8 32.8 30 51 27.2 32.8 15 45 27.2 32.8 9 30 27.2 27.2 15 15 27.2 27.2Z' fill='${n}' fill-opacity='.084' stroke='${n}' stroke-width='.6' stroke-opacity='.7'/>` + line(n, 1, 1, tick(32, 22.8, 24.8)) + fill(n, 1, 'M30 1.8 33 7.6 30 6.2 27 7.6Z')), pin: uri(fill(t.nh, 1, p) + fill(n, 1, q)), hub: uri(ring(n, 1.2, 1, 2.2, t.card)) };
  if (look === 'survival') return { face: uri(ring('#8d9391', 2.5, 1, 25.5, '#1d2122') + ring('#000000', 1, 0.5, 22) + line(n, 1, 0.5, tick(36, 19, 21.6, 9)) + line(n, 2, 1, tick(4, 16.4, 21.6)) + fill(t.nh, 1, 'M27.4 1.6H32.6V7H27.4Z')), pin: uri(fill(t.nh, 1, p) + fill('#aab0ae', 1, q)), hub: uri(ring('#1d2122', 1, 1, 4.6, '#c9cecc') + line('#4a5050', 1.3, 1, 'M27.4 28.2 32.6 31.8')) };
  return { face: uri(glow(c, ARC, 0.1) + line(c, 1.6, 1, ARC) + line(c, 1, 1, tick(24, 19, 21, 6)) + line(c, 1, 1, tick(4, 16, 21)) + fill(c, 1, 'M30 1.5 33 6.5H27Z')), pin: uri(glow(t.nh, p, 0.14) + fill(t.nh, 1, p) + line(t.nh, 1.5, 0.6, q)), hub: uri(`<circle cx='30' cy='30' r='2.4' fill='${t.nh}'/>`) };
}

/** 屏宽 → 卡多大、盘多大。two 是没给定位那张，两行 */
function size(W, two) { const small = W < 360; return { w: W - 32, h: two ? (small ? 116 : 108) : small ? 84 : 88, ds: small ? 52 : 60, pad: small ? 10 : 13, small }; }

module.exports = { D0, M, RAD, tint, vars, art, dial, size };
