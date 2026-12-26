/* 数字变成距离图：里面是正的，外面是负的。放大不糊，还能算刻痕、透光、两个数之间怎么变。照搬原型 die.js 76～83 行。
   二十个数不一次画完：每帧画几个，不卡。 */
const {clamp, NUMF, dot} = require('./geom');
const {fill, width} = require('./digits');
const now = () => Date.now();   // 只用来量「这一帧算了多久」，动画不看它
const CELL = [128, 160], UNIT = 200, SPR = 32, LIFT = -.062, FS = [116, 122, 146, 116];
const FAT = 3;   // 纸本的字往外描 3 点：原型是 6 点宽的描边，一半在字外面。逐点比过，和浏览器画出来的一样
const FONT = [f => `700 ${f}px ui-rounded,"SF Pro Rounded",-apple-system,"PingFang SC",sans-serif`, null, f => `800 ${f}px "DIN Condensed","Arial Narrow",-apple-system,"PingFang SC",sans-serif`, f => `400 ${f}px ui-rounded,"SF Pro Rounded","PingFang SC",sans-serif`];
/* 一维距离变换（Felzenszwalb），横一遍竖一遍 */
function edt(g, w, h) {
  const n = Math.max(w, h), f = new Float64Array(n), v = new Int16Array(n), z = new Float64Array(n + 1);
  const run = (o, st, m) => {
    let eq = 1; for (let i = 0; i < m; i++) if ((f[i] = g[o + i * st]) !== f[0]) eq = 0;
    if (eq) return;   // 一整条一样的数，变换完还是它
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
    k = 0;
    for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[o + q * st] = f[r] + (q - r) * (q - r); }
  };
  for (let x = 0; x < w; x++) run(x, w, h);
  for (let y = 0; y < h; y++) run(y * w, 1, w);
}
function draw(S, t, k) {
  const [w, h] = CELL, out = new Uint8Array(w * h), f = FS[k], by = h / 2 - LIFT * UNIT + f * .36; let A = k === 1 ? null : pen(S, t, k, f, by);
  if (!A) { A = fill(t, w, h, {size: f, sx: Math.min(1, (t.length > 2 ? 108 : 104) / (width(t) * f)), by, fat: k === 1 ? FAT : 3}); if (t === '6' || t === '9') bar(A, w, by, 8); }
  const I = new Float64Array(w * h), O = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) { const v = A[i]; O[i] = v >= 1 ? 0 : v <= 0 ? 1e20 : Math.pow(Math.max(0, .5 - v), 2); I[i] = v <= 0 ? 0 : v >= 1 ? 1e20 : Math.pow(Math.max(0, v - .5), 2); }
  edt(O, w, h); edt(I, w, h);
  for (let i = 0; i < w * h; i++) out[i] = clamp(Math.round(127.5 + (Math.sqrt(I[i]) - Math.sqrt(O[i])) / SPR * 127.5), 0, 255);
  return out;
}
/* 6 和 9 脚下那一横 */
const bar = (A, w, by, n) => { for (let y = Math.round(by + 9); y < by + 9 + n; y++) A.fill(1, y * w + w / 2 - 17, y * w + w / 2 + 17); };
/* 用系统字画：iPhone 上是圆体，和原型一样。没有笔、或者画出来是空的，回 null */
function pen(S, t, k, f, by) {
  const [w, h] = CELL, c = S.pen; if (!c) return null;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.fillStyle = c.strokeStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; /* ds-ok 画的是蒙版，不是颜色 */
  c.font = FONT[k](f);
  const sx = Math.min(1, (t.length > 2 ? 108 : 104) / c.measureText(t).width);
  c.save(); c.translate(w / 2, by); c.scale(sx, 1); c.fillText(t, 0, 0);
  if (k === 3) { c.lineWidth = 3; c.lineJoin = 'round'; c.strokeText(t, 0, 0); }
  c.restore();
  if (t === '6' || t === '9') c.fillRect(w / 2 - 17, by + 9, 34, k === 3 ? 6 : 8);
  const a = c.getImageData(0, 0, w, h).data, A = new Float32Array(w * h); let any = 0; for (let i = 0; i < w * h; i++) any = Math.max(any, A[i] = a[i * 4 + 3] / 255);
  return any > .5 ? A : null;
}
/* 画好的留着，整个小程序共用：票夹烤骰子、故事页的进场、掷骰那一屏要的是同一批字，慢手机上算一遍要一秒多。只留一种外观的（二十几个，半兆），换了就清 */
const kept = new Map(); let of = '';
const once = (S, t, k) => { const now = k + (S.pen ? 'p' : 'f'); if (now !== of) { kept.clear(); of = now; } if (!kept.has(t)) { if (kept.size > 40) kept.clear(); kept.set(t, draw(S, t, k)); } return kept.get(t); };
const glyph = (S, t, k) => S.share('g' + k + '|' + t, () => once(S, t, k));
const single = (S, t, k) => S.texture({w: CELL[0], h: CELL[1], gray: true, data: glyph(S, t, k)});
/* 二十个数的一整张。front：先画正对着人的那几个 */
function atlas(S, k, front) {
  return S.share('atlas' + k, () => {
    const [w, h] = CELL, tex = S.texture({w: w * 5, h: h * 4, gray: true}), todo = NUMF.filter(Boolean).slice().sort((a, b) => dot(b.n, NUMF[front].n) - dot(a.n, NUMF[front].n)).map(f => f.num);
    const A = {tex, get left() { return todo.length; }, work(ms) { const t0 = now(); while (S.gl && todo.length) { const n = todo.shift(); tex.sub((n - 1) % 5 * w, Math.floor((n - 1) / 5) * h, w, h, glyph(S, String(n), k)); if (now() - t0 > ms) break; } }};
    A.work(S.reduced ? 1e9 : 10);
    return A;
  });
}
const forget = () => { kept.clear(); of = ''; };
module.exports = {atlas, single, now, LIFT, forget};
