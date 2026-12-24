// 星尘那本前面的每一面：一站一颗星。图不是贴上去的，是一圈圈绕着星心的银线刻进纸里，边上是带刻度的星弧。
// 也画「走过的那条线」。只存三块版（红 = 银墨，绿 = 烫银，蓝 = 云母），颜色在 stardust-fs.js 里按灯算。只有画布，不碰显卡、不碰 wx
const { SANS, RAD, HEX, fat, paw, clamp, random } = require('./kit.js');
const { sphere, star, hair, round } = require('./stardust-paint.js');
const { lines } = require('./stardust-bag.js');
const TONE = require('./skins/passport-stardust.js');

const TAU = Math.PI * 2, { silver: R_, foil: G_, mica: B_ } = TONE;
const LEAST = .0235;                 // 这本书最小的字：页宽的倍数
const free = (c) => { c.width = 1; c.height = 1; };

/* ---------- 刻图 ---------- */
// 这张图最暗和最亮在哪：灰蒙蒙的照片也刻得开
function levels(make, im, sx, sy, sw, sh) {
  const c = make(48, 48), x = c.getContext('2d'), n = new Uint16Array(256); x.drawImage(im, sx, sy, sw, sh, 0, 0, 48, 48);
  const d = x.getImageData(0, 0, 48, 48).data; let k = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; n[Math.round((d[i] * .30 + d[i + 1] * .56 + d[i + 2] * .14) * a)] += 1; k += 1; }
  free(c); const at = (u) => { let s = 0, i = 0; while (i < 255 && (s += n[i]) < k * u) i += 1; return i / 255; }, lo = at(.02), hi = at(.98), mid = at(.5);
  const m = clamp((mid - lo) / Math.max(.12, hi - lo), .08, .92); return { lo, k: 1 / Math.max(.12, hi - lo), g: clamp(Math.log(.44) / Math.log(m), .55, 1.7) };
}
// 图刻进 path 围住的那一块。box 图铺满的框，o 星心：刻线一圈圈绕着它走；粗的地方亮，细的地方暗。一条一条算，每条让一帧
async function engrave(x, im, path, [bx, by, bw, bh], o, { k, make, rest }) {
  const a = Math.round(bw * k), b = Math.round(bh * k), c = make(a, b), q = c.getContext('2d'), z = Math.max(bw / im.width, bh / im.height), sw = bw / z, sh = bh / z, sx = (im.width - sw) / 2, sy = (im.height - sh) * .42;
  try {
    const { lo, k: gain, g } = levels(make, im, sx, sy, sw, sh); await rest(); const tone = Float32Array.from({ length: 256 }, (_, i) => clamp((i / 255 - lo) * gain) ** g), pitch = 1.75 * k, [ox, oy] = [(o[0] - bx) * k, (o[1] - by) * k];
    q.imageSmoothingQuality = 'high'; q.drawImage(im, sx, sy, sw, sh, 0, 0, a, b); await rest();
    const step = Math.max(40, Math.ceil(9e4 / a));
    for (let y0 = 0; y0 < b; y0 += step) {
      const M = q.getImageData(0, y0, a, Math.min(step, b - y0)), d = M.data;
      for (let j = 0, i = 0; j < M.height; j += 1) for (let u = 0; u < a; u += 1, i += 4) {
        const l = tone[(d[i] * 77 + d[i + 1] * 143 + d[i + 2] * 36) * d[i + 3] / 65280 | 0], X = u - ox, Y = j + y0 - oy, f = Math.sqrt(X * X + Y * Y) / pitch, p = Math.abs(f - Math.floor(f) - .5) * 2;
        const cut = clamp((l * 1.12 - p) * 2.2 + .5), v = l * (.50 + .50 * cut);
        d[i] = 238 * v; d[i + 1] = l > .8 ? 150 * (l - .8) * 5 * cut : 0; d[i + 2] = 58 * (1 - v) * Math.sqrt(l); d[i + 3] = 255;
      }
      q.putImageData(M, 0, y0); await rest();
    }
    x.save(); x.beginPath(); path(); x.clip(); x.globalCompositeOperation = 'source-over'; x.drawImage(c, bx, by, bw, bh); x.restore();
  } finally { free(c); }
}
// 一张图都没有：同一块地方刻一个天体和一片星。第几站定是哪一种、正中写几，站名定朝哪边、星怎么连，翻过去不会像同一页
const pattern = (s, nth) => [...String(s || '')].reduce((h, c) => (Math.imul(h, 33) + c.charCodeAt(0)) | 0, nth * 7919 + 5) >>> 0;
const BODY = [
  // 浑天仪
  (x, X, Y, R, D, r) => { x.save(); x.translate(X, Y); x.rotate(r() * Math.PI); sphere(x, 0, 0, R, D, R_, .8); x.restore(); },
  // 有环的星：横纹疏密不匀，环从背后绕到前面
  (x, X, Y, R, D, r) => {
    const q = R * .62, t = -.52 + r() * .34, e = .26 + r() * .12; x.save(); x.translate(X, Y); x.rotate(t);
    const ring = (a0, a1, o) => { for (let i = 0; i < 9; i += 1) { if (i === 5) continue; x.strokeStyle = R_(o * (i % 3 ? .55 : .95)); x.lineWidth = hair(D, i % 3 ? .45 : .8); x.beginPath(); x.ellipse(0, 0, q * (1.28 + i * .062), q * (1.28 + i * .062) * e, 0, a0, a1); x.stroke(); } };
    ring(Math.PI, TAU, .7); x.save(); x.beginPath(); x.arc(0, 0, q, 0, TAU); x.clip(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.fillRect(-q, -q, q * 2, q * 2); x.globalCompositeOperation = 'lighter';
    for (let y = -q, i = 0; y < q; y += 1.7, i += 1) { const w = .30 + .62 * Math.abs(Math.sin(i * .37 + r() * .5)); x.strokeStyle = R_(w); x.lineWidth = .35 + w * .75; x.beginPath(); x.moveTo(-q, y); x.quadraticCurveTo(0, y + q * e * .62, q, y); x.stroke(); }
    x.restore(); x.strokeStyle = R_(.95); x.lineWidth = hair(D, .8); x.beginPath(); x.arc(0, 0, q, 0, TAU); x.stroke();
    x.save(); x.beginPath(); x.rect(-R * 2, 0, R * 4, R * 2); x.clip(); x.globalCompositeOperation = 'source-over'; x.strokeStyle = TONE.none; x.lineWidth = q * .56 * .52; x.beginPath(); x.ellipse(0, 0, q * 1.52, q * 1.52 * e, 0, 0, Math.PI); x.stroke(); x.restore(); ring(0, Math.PI, 1); x.restore();
  },
  // 弦月：一圈圈刻线只刻在受光的那边，几个坑
  (x, X, Y, R, D, r) => {
    const q = R * .9, t = -.7 + r() * 1.1, k = .30 + r() * .3; x.save(); x.translate(X, Y); x.rotate(t); x.strokeStyle = R_(.4); x.lineWidth = hair(D, .45); x.beginPath(); x.arc(0, 0, q, 0, TAU); x.stroke();
    for (let i = 0; i < 40; i += 1) { const u = i / 39, w = (1 - u) ** .8; x.strokeStyle = R_(.25 + .7 * w); x.lineWidth = .3 + w * .8; x.beginPath(); x.ellipse(0, 0, Math.max(.5, q * (1 - u * k * 2)), q, 0, -Math.PI / 2, Math.PI / 2); x.stroke(); }
    for (let i = 0; i < 6; i += 1) { const a = (r() - .5) * 1.9, b = q * (.62 + r() * .22), z = q * (.04 + r() * .07), cx = Math.cos(a) * b, cy = Math.sin(a) * b; x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.beginPath(); x.arc(cx, cy, z, 0, TAU); x.fill(); x.restore(); x.strokeStyle = R_(.9); x.lineWidth = hair(D, .5); for (const v of [1, .68, .36]) { x.beginPath(); x.arc(cx, cy, z * v, 0, TAU); x.stroke(); } }
    x.restore();
  },
  // 星盘：同封面那张星图
  (x, X, Y, R, D, r) => {
    const t = r() * TAU; x.strokeStyle = R_(.9); x.lineWidth = hair(D, .7); for (const q of [1, .955]) { x.beginPath(); x.arc(X, Y, R * q, 0, TAU); x.stroke(); }
    x.lineWidth = hair(D, .45); x.beginPath(); for (let i = 0; i < 180; i += 1) { const a = i / 180 * TAU, q = i % 15 ? .925 : .88; x.moveTo(X + Math.cos(a) * R * .955, Y + Math.sin(a) * R * .955); x.lineTo(X + Math.cos(a) * R * q, Y + Math.sin(a) * R * q); } x.stroke();
    x.strokeStyle = R_(.5); x.beginPath(); for (const q of [.28, .5, .72]) { x.moveTo(X + R * q, Y); x.arc(X, Y, R * q, 0, TAU); } for (let i = 0; i < 12; i += 1) { const a = t + i / 12 * TAU; x.moveTo(X + Math.cos(a) * R * .28, Y + Math.sin(a) * R * .28); x.lineTo(X + Math.cos(a) * R * .88, Y + Math.sin(a) * R * .88); } x.stroke();
    x.strokeStyle = R_(.85); x.lineWidth = hair(D, .6); x.beginPath(); x.ellipse(X + Math.cos(t) * R * .16, Y + Math.sin(t) * R * .16, R * .7, R * .62, t, 0, TAU); x.stroke();
  },
];
function sky(x, path, [bx, by, bw, bh], [X, Y], D, seed, nth = 0) {
  const r = random(seed + 17), R = Math.min(bw, bh) * .40, kind = nth % BODY.length;
  x.save(); x.beginPath(); path(); x.clip(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.fillRect(bx, by, bw, bh); x.globalCompositeOperation = 'lighter';
  x.fillStyle = B_(.16); x.fillRect(bx, by, bw, bh); x.strokeStyle = R_(.24); x.lineWidth = hair(D, .35); x.beginPath(); for (let i = 1; i < 26; i += 1) { const q = R * (1.12 + i * .13); x.moveTo(X + q, Y); x.arc(X, Y, q, 0, TAU); } x.stroke();
  BODY[kind](x, X, Y, R, D, r);
  // 星座：星盘和浑天仪上连在里头，另外两种散在外头
  const far = kind === 1 || kind === 2, n = 6 + Math.floor(r() * 3), a0 = r() * TAU, S = Array.from({ length: n }, (_, i) => { const a = a0 + (i / n + (r() - .5) * .09) * TAU * (far ? .42 : .8), q = R * (far ? 1.12 + r() * .3 : .52 + r() * .40); return [X + Math.cos(a) * q, Y + Math.sin(a) * q]; });
  const dot = R * (kind === 1 ? .34 : .40); x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.beginPath(); x.arc(X, Y, dot, 0, TAU); x.fill(); x.restore(); x.strokeStyle = R_(.8); x.lineWidth = hair(D, .6); x.beginPath(); x.arc(X, Y, dot, 0, TAU); x.stroke();
  write(x, { L: [String(nth + 1)], f: dot * (nth > 8 ? 1.05 : 1.3) }, X, Y - dot * (nth > 8 ? 1.05 : 1.3) * .54, 'center');
  x.strokeStyle = G_(); x.lineWidth = hair(D, 1.3); x.beginPath(); S.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.stroke();
  x.fillStyle = G_(); S.forEach((p, i) => star(x, p[0], p[1], i === 1 ? 2.4 : 1.7, i === 1 ? 10 : 6)); x.fillStyle = R_(.8);
  for (let i = 0; i < 46; i += 1) { x.beginPath(); x.arc(bx + r() * bw, by + r() * bh, .3 + r() ** 5 * .9, 0, TAU); x.fill(); } x.restore();
}
const picture = (x, im, path, box, o, a) => (im && im.width ? engrave(x, im, path, box, o, a) : sky(x, path, box, a.home || o, a.D, a.seed, a.nth));

// 星弧：图的边。两道细线，外面一圈刻度，走到 mark 那里亮着一颗星
function limb(x, [cx, cy], R, a0, a1, D, mark) {
  x.lineCap = 'butt'; x.strokeStyle = R_(.95); x.lineWidth = hair(D, .8); x.beginPath(); x.arc(cx, cy, R, a0, a1); x.stroke();
  x.strokeStyle = R_(.55); x.lineWidth = hair(D, .4); x.beginPath(); x.arc(cx, cy, R + 2.4, a0, a1); x.stroke(); x.beginPath(); const s = Math.max(1, Math.round(2.1 / R / RAD * 4) / 4) * RAD;
  for (let i = Math.ceil(a0 / s); i * s <= a1; i += 1) { const a = i * s, q = R + (i % 10 ? i % 5 ? 4.6 : 6 : 8.4); x.moveTo(cx + Math.cos(a) * (R + 2.4), cy + Math.sin(a) * (R + 2.4)); x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.stroke();
  if (mark != null) { x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.beginPath(); x.arc(cx + Math.cos(mark) * R, cy + Math.sin(mark) * R, 3.4, 0, TAU); x.fill(); x.restore(); x.fillStyle = G_(); star(x, cx + Math.cos(mark) * R, cy + Math.sin(mark) * R, 1.5, 7); }
}

/* ---------- 字和章 ---------- */
// 站名：能一行就一行，放不下断成两三行，字只在 lo 到 hi 之间。回 {L 行, f 字号}
function fitName(x, s, w, hi, lo, most) {
  const wide = (t) => { x.font = `900 100px ${fat}`; return x.measureText(t).width / 100; }; let best = null;
  for (let n = 1; n <= most; n += 1) { const L = n === 1 ? [s] : lines(s, Math.ceil([...s].length / n)), f = Math.min(hi, w / Math.max(...L.map(wide))); if (!best || f > best.f * 1.16) best = { L, f }; }
  return best.f < lo ? { ...best, f: Math.max(best.f, lo * .8) } : best;
}
// 从 y 往下写，回写到哪了。al：left 或 center
function write(x, { L, f }, X, y, al) {
  x.textAlign = al; x.textBaseline = 'middle'; x.font = `900 ${f}px ${fat}`; L.forEach((t, i) => { for (const o of [1, .8]) { x.fillStyle = TONE.bright(o); x.fillText(t, X, y + f * (.58 + i * 1.2)); } }); return y + f * (1.2 * L.length - .04);
}
const small = (x, t, X, y, f, al, o = .95) => { x.font = `600 ${f}px ${SANS}`; x.textAlign = al; x.textBaseline = 'middle'; for (const q of [o, o * .6]) { x.fillStyle = R_(q); x.fillText(t, X, y); } };
// 章的四种外形，轮着来：路径画到 q 那么大，bar 正中那条的半宽半高，y 上下两行离正中多远，w 那两行最宽，foot 爪印在哪
const FORM = [
  { path: (x, q) => { x.moveTo(q, 0); x.arc(0, 0, q, 0, TAU); }, bar: [.785, .188], y: .375, w: 1.26, foot: .62 },
  { path: (x, q) => { x.moveTo(q * 1.03, 0); x.ellipse(0, 0, q * 1.03, q * 1.03 - .25, 0, 0, TAU); }, bar: [.80, .175], y: .335, w: 1.24 },
  { path: (x, q) => round(x, -q * .86, -q * .86, q * 1.72, q * 1.72, .17), bar: [.66, .188], y: .385, w: 1.26, foot: .63 },
  { path: (x, q) => { HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] * q * 1.04, p[1] * q * 1.04)); x.closePath(); }, bar: [.72, .185], y: .365, w: 1.22, foot: .64 },
];
// 那一站的章，跟终点那枚是一家的银墨，隔两站换一次淡金（红版绿版都满就是金，stardust-fs.js 里认）。站名就在旁边写着大字，章里那一行是几点到的，没有时刻就空着。
// 字小过 LEAST 的那一行不写。name：章单独盖着、旁边没有字，站名压在正中那条里
async function mark(x, s, X, Y, d, W, o) {
  const { seed, date, route, k, make, rest, name, nth = 0, note } = o; if (note) note({ kind: 'seal', x: X - d * .56, y: Y - d * .56, w: d * 1.12, h: d * 1.12, paint: (y, q) => mark(y, s, X, Y, d, W, { ...o, ...q, note: null }) });
  const R = d * .48, r = random(seed + 5), n = Math.round(d * k), c = make(n, n), q = c.getContext('2d'), F = FORM[nth % 4], big = (t) => `900 ${t}px ${fat}`, thin = (t) => `600 ${t}px ${SANS}`, p = String(date || '').split('.'), gilt = nth % 3 === 1;
  const row = (t, y, f, max, font) => { q.font = font(100); const u = Math.min(f, max / (q.measureText(t).width / 100)); if (!t || u * R < W * LEAST * .98) return false; q.save(); q.scale(.01, .01); q.font = font(u * 100); q.fillText(t, 0, y * 100); q.restore(); return true; };
  try {
    q.translate(n / 2, n / 2); q.rotate((r() - .5) * (name ? .56 : .34)); q.scale(R * k, R * k); q.fillStyle = q.strokeStyle = gilt ? R_() : TONE.visa; q.textAlign = 'center'; q.textBaseline = 'middle';
    for (const [a, w] of [[.965, .052], [.87, .018]]) { q.lineWidth = w; q.beginPath(); F.path(q, a); q.stroke(); }
    const [bw, bh] = F.bar; round(q, -bw, -bh, bw * 2, bh * 2, .046); q.fill(); q.globalCompositeOperation = 'destination-out';
    if (!name || !row(s.name, .012, .29, bw * 1.88, big)) row(p.length > 2 ? `${+p[1]}月${+p[2]}日` : date, .012, .31, bw * 1.8, big);
    q.globalCompositeOperation = 'source-over'; row(s.time, -F.y, .23, F.w, big); row(route, F.y, .19, F.w, thin); if (F.foot) paw(q, 0, F.foot, .055); await rest();
    // 没压实的地方：靠一边成片的小白点，别处零星几个；中间那几行字上只留很小的
    q.globalCompositeOperation = 'destination-out'; const a0 = r() * TAU; q.beginPath();
    for (let i = 0; i < 420; i += 1) { const near = i % 4 > 0, a = near ? a0 + (r() + r() - 1) * .9 : r() * TAU, u = near ? .80 + r() * .26 : Math.sqrt(r()), z = .003 + r() ** 5 * (near ? .020 : .010), ax = Math.cos(a) * u, ay = Math.sin(a) * u; q.moveTo(ax + z, ay); q.arc(ax, ay, z, 0, TAU); } q.fill(); await rest();
    x.save(); x.globalAlpha = gilt ? 1 : .94; x.drawImage(c, X - d / 2, Y - d / 2, d, d); x.restore();
    if (gilt) { q.globalCompositeOperation = 'source-in'; q.fillStyle = G_(); q.fillRect(-2, -2, 4, 4); x.drawImage(c, X - d / 2, Y - d / 2, d, d); }
  } finally { free(c); } await rest();
}
// 这一路的章各盖在哪、多大：几行错开着排，挑最大的。方的那种斜过来最占地方，按它留；两枚之间至少空 GAP 个点。只有数
const GAP = 4, HALF = .545, MOST = 12; // HALF：一枚章斜着最远伸到多宽的几成
function marksAt(n, W, H) {
  let best = null;
  for (let rows = 1; rows <= Math.min(4, n); rows += 1) {
    const from = Array.from({ length: rows + 1 }, (_, i) => Math.round(i * n / rows)), cols = Math.max(...from.slice(1).map((v, i) => v - from[i])), even = rows > 1 && n % rows === 0 ? .5 : 0;
    for (let d = Math.min(H * .86, W * .5); d > W * .06 && (!best || d > best.d); d *= .985) {
      const m = d * HALF + 1, gx = Math.min(d * 1.5, (W - 2 * m) / Math.max(1, cols - 1 + even)), gy = rows > 1 ? (H - 2 * m) / (rows - 1) : 0; if (gy < 0 || gx < 0) continue;
      const at = Array.from({ length: n }, (_, i) => { const q = from.findIndex((v, k) => i < from[k + 1]), c = from[q + 1] - from[q]; return [W / 2 + (i - from[q] - (c - 1) / 2 + (even ? (q % 2 ? .25 : -.25) : 0)) * gx, rows > 1 ? m + q * gy : H / 2 + (n > 1 ? (i % 2 ? .5 : -.5) * (H - 2 * m) : 0)]; });
      if (at.every((a, i) => at.slice(i + 1).every((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) >= 2 * HALF * d + GAP))) { best = { d, at }; break; }
    }
  }
  return best;
}
// 这一路的章，缩小了错开着盖满一面
async function paintMarks(x, { W, H }, stops, o) {
  const all = stops.length > MOST ? Array.from({ length: MOST }, (_, i) => stops[Math.round(i * (stops.length - 1) / (MOST - 1))]) : stops, { d, at } = marksAt(all.length, W, H);
  for (let i = 0; i < all.length; i += 1) await mark(x, all[i], ...at[i], d, W, { ...o, seed: (o.seed || 7) + i * 29, nth: i, name: true });
}

/* ---------- 一面 ---------- */
/* x 已经摆好：左上角是 0，一个单位是一个页面像素，底下的轨道已经印着。面 = {stops, wide}；up 这一面在上页还是下页；k 密几倍、D 屏幕倍数 */
async function paintStop(x, { W, H }, face, o) {
  const { up = true, seed = 7, D = 2 } = o, S = face.stops.filter(Boolean); if (!S.length) return;
  const at = (i) => { const nth = (o.nth || 0) + i; return { ...o, D, nth, seed: (pattern(S[i].name, nth) ^ seed) >>> 0 }; };
  if (face.wide) { await (up ? whole(x, W, H, S[0], at(0)) : words(x, W, H, S[0], at(0))); return; }
  if (S.length === 1) { await single(x, W, H, S[0], !up, at(0)); return; }
  await corner(x, W, H, S[0], false, at(0)); await corner(x, W, H, S[1], true, at(1));
}
// 一面一站：图占大半边，边是一段很大的弧；另一边是站名和章。flip 左右换过来
async function single(x, W, H, s, flip, o) {
  const m = (v) => (flip ? W - v : v), R = W * .92, c = [m(-W * .355), H * .5], bw = W * .57, path = () => x.arc(c[0], c[1], R, 0, TAU);
  const e = Math.asin(H * .5 / R) + .02, dir = flip ? Math.PI : 0, box = [flip ? W - bw : 0, 0, bw, H];
  await picture(x, s.image, path, box, c, { ...o, home: [m(W * .27), H * .5] }); limb(x, c, R, dir - e, dir + e, o.D, dir + (flip ? 1 : -1) * e * .62);
  const X = m(W * .785), w = W * .335, d = W * .335, n = fitName(x, s.name || '', w, W * .066, W * .044, 2), nh = n.f * 1.2 * n.L.length, gap = (H - nh - d) / 3;
  write(x, n, X, gap * 1.1, 'center');
  await mark(x, s, X, H - gap * .85 - d / 2, d, W, o);
}
// 一面两站：各占一个对角，一颗从左上角露出来，一颗从右下角
async function corner(x, W, H, s, flip, o) {
  const m = (v) => (flip ? W - v : v), v = (y) => (flip ? H - y : y), R = W * .435, c = [m(W * .055), v(-W * .13)], bw = W * .485, bh = W * .318;
  await picture(x, s.image, () => x.arc(c[0], c[1], R, 0, TAU), [flip ? W - bw : 0, flip ? H - bh : 0, bw, bh], c, { ...o, home: [m(W * .20), v(W * .125)] });
  const a0 = Math.asin(W * .13 / R) - .02, t = flip ? Math.PI : 0, z = Math.acos(-W * .055 / R) + .02; limb(x, c, R, t + a0, t + z, o.D, t + a0 + (z - a0) * .56);
  // 字和章在图的旁边：第一站图在左、字在右，第二站倒过来。章靠外边
  const d = W * .265, sx = m(W * .838), sy = v(W * .022 + d / 2), tx = W * (flip ? .318 : .508), w = W * .178, n = fitName(x, s.name || '', w, W * .054, W * .038, 3);
  write(x, n, tx, sy - n.f * .6 * n.L.length, 'left');
  await mark(x, s, sx, sy, d, W, o);
}
// 第一站占一整跨页的上面：图铺满，里头压一道银框和刻度
async function whole(x, W, H, s, o) {
  const c = [W * .5, H + W * .55], b = W * .028, all = () => x.rect(0, 0, W, H);
  await picture(x, s.image, all, [0, 0, W, H], c, { ...o, home: [W * .5, H * .5] });
  x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.beginPath(); x.rect(0, 0, W, b); x.rect(0, H - b, W, b); x.rect(0, b, b, H - b * 2); x.rect(W - b, b, b, H - b * 2); x.fill(); x.restore();
  x.strokeStyle = R_(.9); x.lineWidth = hair(o.D, .7); x.strokeRect(b, b, W - b * 2, H - b * 2); x.strokeStyle = R_(.5); x.lineWidth = hair(o.D, .4); x.beginPath(); const n = 90, g = (W - b * 2) / n;
  for (let i = 0; i <= n; i += 1) { const l = i % 10 ? i % 5 ? 2.2 : 3.4 : 5.4; x.moveTo(b + i * g, b - 1.6); x.lineTo(b + i * g, b - 1.6 - l); x.moveTo(b + i * g, H - b + 1.6); x.lineTo(b + i * g, H - b + 1.6 + l); } x.stroke();
}
// 第一站占一整跨页的下面：大字、一枚大章，站名底下升起一道星球的边
async function words(x, W, H, s, o) {
  const d = W * .43, X = W * .055, R = W * .52, n = fitName(x, s.name || '', W * .44, W * .088, W * .05, 2), y0 = H * .38 - n.f * .6 * n.L.length;
  x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); limb(x, [W * .20, H * .74 + R], R, -Math.PI * .92, -Math.PI * .08, o.D, -Math.PI * .5 + .34); sphere(x, W * .20, H * .74 + R, R * .985, o.D, R_, .42); x.restore();
  write(x, n, X, y0, 'left');
  x.save(); x.globalCompositeOperation = 'source-over'; x.globalAlpha = .8; x.fillStyle = TONE.none; x.beginPath(); x.arc(W * .755, H * .5, d * .47, 0, TAU); x.fill(); x.restore(); await mark(x, s, W * .755, H * .5, d, W, o);
}

/* ---------- 走过的那条线 ---------- */
// 站连成一条星线，从左上起，来回折着走，线头落在最后一站那颗星上。框 {x, y, w, h}；不按真方位
async function paintLine(x, { x: bx, y: by, w, h }, line, o) {
  const { seed = 7, W = w, D = 2 } = o, names = line.names.filter(Boolean), last = names[names.length - 1] || '', way = names.slice(0, -1), n = way.length, r = random(seed + 23);
  const wide = n ? w * .36 : w * .5, R = Math.min(wide * .5, h * .5 - W * .062), n2 = fitName(x, last, wide * 1.02, W * .05, W * .03, 2), nh = n2.f * 1.2 * n2.L.length, Rr = Math.min(R, (h - nh - W * .05) / 2), c = [n ? bx + w - wide / 2 : bx + w / 2, by + W * .02 + Rr];
  if (n) {
    // 行数是单的：头一行、最后一行都往右走，从左上起，正好走到最后一站
    const rows = n < 3 ? n : n < 10 ? 3 : 5, every = Math.ceil(n / (3 * rows)), N = Math.ceil(n / every), from = Array.from({ length: rows + 1 }, (_, i) => Math.round(i * N / rows)), cols = Math.max(...from.slice(1).map((v, i) => v - from[i])), area = w - wide - W * .05, cw = area / cols, rh = h / rows, P = [];
    way.forEach((name, i) => {
      const u = i / every, q = from.findIndex((v, k) => u < from[k + 1]), m = from[q + 1] - from[q], j = u - from[q], t = (j + .5) / m * cols, zig = cols === 1 ? (q % 2 ? .16 : -.16) : 0;
      P.push({ name: i % every ? '' : name, p: [bx + ((rows > 2 && q % 2 ? cols - t : t) + zig) * cw + (r() - .5) * cw * .1, by + (q + (rows > 3 ? .26 : .34)) * rh + (r() - .5) * rh * .14] });
    });
    // 字在星的下面；线走到字那里断开，不压字
    const T = P.filter((q) => q.name).map((q) => { const t = fitName(x, q.name, cw * .94, rows > 3 ? W * .027 : W * .031, W * LEAST, 2); x.font = `900 ${t.f}px ${fat}`; const b = Math.max(...t.L.map((v) => x.measureText(v).width)), y = q.p[1] + W * .018; return { t, X: q.p[0], y, box: [q.p[0] - b / 2 - 2, y - 1, b + 4, t.f * 1.2 * t.L.length + 2] }; });
    const all = [...P.map((q) => q.p), c]; x.save(); x.beginPath(); x.rect(bx - W, by - W, W * 3, W * 3); T.forEach(({ box: [a, b, e, d] }) => { x.moveTo(a, b); x.lineTo(a, b + d); x.lineTo(a + e, b + d); x.lineTo(a + e, b); x.closePath(); }); x.clip(); x.lineCap = x.lineJoin = 'round';
    for (const [lw, col] of [[.9, G_(.9)], [2.6, B_(.35)]]) { x.strokeStyle = col; x.lineWidth = hair(D, lw); x.beginPath(); all.forEach((p, i) => { if (!i) return; const a = all[i - 1], l = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, g = 5 / l, e = (i === all.length - 1 ? Rr + 9 : 5) / l; if (g + e >= 1) return; x.moveTo(a[0] + (p[0] - a[0]) * g, a[1] + (p[1] - a[1]) * g); x.lineTo(p[0] - (p[0] - a[0]) * e, p[1] - (p[1] - a[1]) * e); }); x.stroke(); }
    x.restore(); x.fillStyle = G_(); P.forEach((q, i) => star(x, q.p[0], q.p[1], i ? 1.3 : 1.9, i ? 4.4 : 7)); await rest_(o); T.forEach((q) => write(x, q.t, q.X, q.y, 'center'));
  }
  const path = () => x.arc(c[0], c[1], Rr, 0, TAU); await picture(x, line.image, path, [c[0] - Rr, c[1] - Rr, Rr * 2, Rr * 2], c, { ...o, D, home: c, nth: n }); limb(x, c, Rr, 0, TAU, D, n ? Math.PI : -Math.PI / 2);
  write(x, n2, c[0], c[1] + Rr + W * .032, 'center');
}
const rest_ = (o) => (o.rest ? o.rest() : null);

module.exports = { paintStop, paintLine, paintMarks, marksAt, fitName, write, small, LEAST };
