// 星尘那本第二个跨页：站点、线索、道具做成一块块拉丝银板钉在星盘上，掷出的点数用银墨直接印在纸上。
// 上页每站一块，排齐；下页一条字板、几颗骰子，底下是道具。没有的不出现，剩下的自己占满。
// 从网页 book-stardust.js 的 bag、etch、slab、hexa，peel.js 的 tumble，badge.js 的 cast、lines 搬来。只有画布和数，不碰显卡
const { HEX, RAD, SANS, fat, clamp, smooth, random } = require('./kit.js');
const { plate, pin, hexagon, round, brushed, bevel, canvas, ramp } = require('./stardust-paint.js');
const TONE = require('../../skins/passport-stardust.js');

const FROM = 640, TILL = 2080;     // 各样东西先后从 640 排到 2080，挪到 times.js 的哪一刻由外面定
const BIG = 900;                   // 单独画大的一张，宽多少像素
const ROLL = 9;                    // 骰子滚几格停住

/* ---------- 二十面体滚一下 ---------- */
const PHI = (1 + Math.sqrt(5)) / 2, UNIT = Math.hypot(1, PHI);
const VX = [[0, 1, PHI], [0, 1, -PHI], [0, -1, PHI], [0, -1, -PHI], [1, PHI, 0], [1, -PHI, 0], [-1, PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, 1], [-PHI, 0, -1]].map((v) => v.map((q) => q / UNIT));
const FC = (() => { const o = [], E = 2 / UNIT + 1e-6, d = (a, b) => Math.hypot(...VX[a].map((v, i) => v - VX[b][i])) < E; for (let i = 0; i < 12; i += 1) for (let j = i + 1; j < 12; j += 1) for (let k = j + 1; k < 12; k += 1) if (d(i, j) && d(j, k) && d(i, k)) o.push([i, j, k]); return o; })();
const unit = (a) => { const l = Math.hypot(...a); return a.map((q) => q / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// 真的二十面体转过去，朝着人的那一面写着数。u 从 0 滚到 1，v 是掷出的那一面
function tumble(x, z, u, v, seed, font) {
  const f0 = FC[0], m = [0, 1, 2].map((i) => (VX[f0[0]][i] + VX[f0[1]][i] + VX[f0[2]][i]) / 3), n = unit(m), up = unit(VX[f0[0]].map((q, i) => q - m[i])), rt = cross(up, n);
  const w = (1 - u) * (1 - u), C = Math.cos(w * 5.2), S = Math.sin(w * 5.2), c = Math.cos(w * 2.1), s = Math.sin(w * 2.1);
  const P = VX.map((q) => { let X = dot(q, rt), Y = dot(q, up), Z = dot(q, n); [Y, Z] = [Y * C - Z * S, Y * S + Z * C]; [X, Y] = [X * c - Y * s, X * s + Y * c]; return [X * z, -Y * z, Z]; });
  const seen = FC.map((f, i) => ({ f, i, z: (P[f[0]][2] + P[f[1]][2] + P[f[2]][2]) / 3 })).filter((q) => q.z > .28).sort((a, b) => b.z - a.z);
  x.beginPath(); seen.forEach((q) => { q.f.forEach((i, j) => x[j ? 'lineTo' : 'moveTo'](P[i][0], P[i][1])); x.closePath(); }); x.stroke();
  const t = seen[0]; if (!t) return;
  const p = [0, 1].map((i) => (P[t.f[0]][i] + P[t.f[1]][i] + P[t.f[2]][i]) / 3), k = clamp(t.z * 1.25);
  x.save(); x.translate(p[0], p[1]); x.scale(k, k); x.font = font; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(String(t.i ? 1 + (t.i * 7 + seed) % 20 : v), 0, z * .27); x.restore();
}
// 银墨印的六角，中间是掷出的那一面。u 不给就是停稳的样子
function hexa(make, g, D, v, u, seed) {
  const [c, x] = canvas(make, g, g, D), z = g * .46, font = `900 ${z * .62}px ${fat}`, T3 = [[0, -.62], [.54, .31], [-.54, .31]].map((p) => [p[0] * z * 1.12, p[1] * z * 1.12]);
  x.translate(g / 2, g / 2); x.strokeStyle = x.fillStyle = TONE.die; x.lineJoin = 'round'; x.lineWidth = Math.max(1, g * .028);
  if (u != null && u < 1) { tumble(x, z * 1.02, u, v, seed, font); return c; }
  x.beginPath(); hexagon(x, z); x.stroke(); x.globalAlpha = .55; x.lineWidth = Math.max(.7, g * .015); x.beginPath();
  T3.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath();
  T3.forEach((p, i) => { for (const j of [i * 2 + 5, i * 2, i * 2 + 1]) { x.moveTo(p[0], p[1]); x.lineTo(HEX[j % 6][0] * z, HEX[j % 6][1] * z); } });
  x.stroke(); x.globalAlpha = 1; x.font = font; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(String(v), 0, z * .27); return c;
}

/* ---------- 线索、道具 ---------- */
// 断行：每行差不多长，先在标点后断，不留一两个字单独一行
function lines(t, m) {
  const a = [...String(t).trim()], out = []; let n = Math.max(1, Math.ceil(a.length / m)), i = 0;
  while (n > 1 && a.length - i > 0) {
    const w = (a.length - i) / n; let b = Math.round(w), best = 99;
    for (let j = Math.max(3, Math.ceil(w - 4)); j <= Math.min(m, Math.ceil(w + 4)); j += 1) {
      const left = a.length - i - j;
      if ((left < 3 && left > 0) || /[，。、！？…；：」）》]/.test(a[i + j] || '') || Math.ceil(left / m) > n - 1) continue;
      const s = Math.abs(j - w) - (/[，。！？；…]/.test(a[i + j - 1]) ? 4 : /[、：」]/.test(a[i + j - 1]) ? 2 : 0); if (s < best) { best = s; b = j; }
    }
    out.push(a.slice(i, i + b).join('')); i += b; n -= 1;
  }
  if (i < a.length) out.push(a.slice(i).join('')); return out;
}
// 一句线索排成几行、多大的字。a 板宽，room 两头钉子占多少，W 页宽
function setClue(t, a, room, W) {
  const av = a - room, Q = [...t], half = Q.length / 2;
  const cut = Q.reduce((b, ch, i) => (/[，。；！？、]/.test(ch) && i < Q.length - 1 && Math.abs(i + 1 - half) < Math.abs(b - half) ? i + 1 : b), 99);
  const two = cut < 99 ? [Q.slice(0, cut).join(''), Q.slice(cut).join('')] : [t], f0 = av / (Math.max(...two.map((s) => [...s].length)) - .4);
  if (f0 > W * .030) return { L: two, f: Math.min(W * .040, f0) };
  return { L: lines(t, Math.floor(av / (W * .034))).slice(0, 3), f: W * .034 };
}
// 一条刻字的银板
function slab(make, a, b, D, seed, { L, f }) {
  const [c, x] = canvas(make, a, b, D), lh = Math.min(f * 1.45, (b - 8) / L.length);
  round(x, 0, 0, a, b, 3); x.clip(); brushed(x, a, b, TONE.slab, .5, .18, .09, random(seed)); bevel(x, a, b, 3, .9);
  x.font = `600 ${f}px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  L.forEach((t, i) => { const y = b / 2 + (i - (L.length - 1) / 2) * lh; x.fillStyle = TONE.white(.8); x.fillText(t, a / 2, y + .7); x.fillStyle = TONE.text; x.fillText(t, a / 2, y); });
  return c;
}
// 道具：蚀在深色板上的银线。a、b 是像素；src 亮的地方就是银
function etch(make, src, a, b) {
  const [A, B] = [Math.round(a), Math.round(b)], c = make(A, B), x = c.getContext('2d'), n = Math.min(A, src.width), m = make(n, n), y = m.getContext('2d');
  x.fillStyle = ramp(x.createRadialGradient(A * .4, B * .35, 0, A / 2, B / 2, A * .8), TONE.etch); x.fillRect(0, 0, A, B); y.drawImage(src, 0, 0, n, n);
  const M = y.getImageData(0, 0, n, n), d = M.data;
  for (let j = 0, q = 0; j < n; j += 1) for (let i = 0; i < n; i += 1, q += 4) {
    const e = Math.hypot((i / n - .5) / .36, (j / n - .5) / .42), l = (d[q] * .5 + d[q + 1] * .5) / 255, v = smooth(.22, .58, l) * smooth(.955, .90, e) * d[q + 3] / 255, u = clamp((l - .30) / .60) ** 2.1;
    TONE.etched.forEach(([lo, up], o) => { d[q + o] = lo + up * u; }); d[q + 3] = v * 255;
  }
  y.putImageData(M, 0, 0); const z = Math.min(A, B) * 1.22; x.imageSmoothingQuality = 'high'; x.drawImage(m, (A - z) / 2, (B - z) / 2 + B * .02, z, z); m.width = m.height = 1; return c;
}
// 影子烘进画布：离纸 z 像素，左上那盏灯
function cast(make, c, D, z) {
  const k = z / .636, dx = .46 * k, dy = .62 * k, b = 1.5 + z * .85, m = Math.ceil((Math.max(dx, dy) + b * 2.4) * D), o = make(c.width + 2 * m, c.height + 2 * m), x = o.getContext('2d');
  x.shadowColor = TONE.lift(.52 / (1 + z / 46)); x.shadowBlur = b * 1.6 * D; x.shadowOffsetX = dx * D; x.shadowOffsetY = dy * D; x.drawImage(c, m, m); c.width = c.height = 1; return { c: o, pad: m / D };
}

/* ---------- 摆 ---------- */
// 上页：n 块，挑排几列最大
function grid(n, w, h, G, W) {
  let best = null;
  for (let c = 1; c <= n; c += 1) { const q = Math.ceil(n / c), a = Math.min((w - G * (c - 1)) / c, (h - G * (q - 1)) / q / 1.14, W * .3); if (!best || a > best.a + .5) best = { a, c, q }; }
  return best;
}
// 数着数着的那一行字：没轮到的时候是空的，由外面写原来的标题
const title = (beats, till) => (t) => { if (t >= till + 160) return ''; let s = ''; for (const [a, m, d, say] of beats) if (t >= a) s = say(Math.min(m, 1 + Math.floor((t - a) / d))); return s; };
/* 每样东西 {id, name, up, w, h, x, y 左上角, rot 度, at 什么时候落, paint(D) 给画布, pins, with 跟着谁走}
   stops: [{name, image}]，clues: [字]，items: [{name, image}]，image 是读好的图 */
function layout({ trip, stops, clues = [], items = [] }, { W, H }, seed) {
  const P = W * .05, w = W - P * 2, h = H - P * 2, G = W * .034, r = random(seed + 41), z = W * .036, tilt = (k) => (r() - .5) * 2 * k, list = [], beats = [];
  const put = (id, name, up, a, b, x, y, rot, at, paint, pins, more) => list.push({ id, name, up, w: a, h: b, x, y, rot, at, paint, pins, z, ...more });
  const beat = (at, n, d, say) => beats.push([at, n, d, say]);
  const has = stops.filter((s) => s.image), n = has.length, walked = trip.done || n;
  if (walked) beat(FROM, walked, Math.min(90, 560 / walked), (i) => `走过 ${i} 站${trip.km ? `\u2002${(trip.km * i / walked).toFixed(1)} 公里` : ''}`);
  if (n) {
    const { a, c, q } = grid(n, w, h, G, W), b = a * 1.14, dt = Math.min(90, 560 / n), gx = c > 1 ? Math.min((w - a * c) / (c - 1), a * .5) : 0, x0 = (W - a * c - gx * (c - 1)) / 2, y0 = (H - b * q - G * (q - 1)) / 2;
    has.forEach((s, i) => { const l = Math.floor(i / c), m = l === q - 1 ? n - c * l : c, off = (c - m) * (a + gx) / 2; put(`stop-${i}`, s.name || trip.route, true, a, b, x0 + off + i % c * (a + gx), y0 + l * (b + G), tilt(1.6), FROM + i * dt, (make, D) => plate(make, s.image, a, b, W, D, seed + i), [[0, -b / 2 + z * .42]]); });
  }
  const clue = clues[clues.length - 1], { dice } = trip, its = items.filter((e) => e.image).slice(0, 4), top = clue || dice.length, th = top ? h * (its.length ? .345 : .7) : 0;
  const rows = (clue ? 1 : 0) + (dice.length ? 1 : 0) + (its.length ? 1 : 0); let at = FROM + 640; const step = (TILL - 240 - at) / (rows || 1);
  if (clue) {
    const a = dice.length ? w * .60 : w, set = setClue(clue, a, z * 3.7, W); beat(at, clues.length, 60, (i) => `${i} 条线索`);
    put('clue', clue, false, a, th, P, P, -.7, at, (make, D) => slab(make, a, th, D, seed + 9, set), [[-a / 2 + z * .95, 0], [a / 2 - z * .95, 0]]); at += step;
  }
  if (dice.length) {
    const a = clue ? w * .355 : w, x0 = clue ? P + w * .645 : P, g = Math.min(th, a / dice.length); beat(at, dice.length, 80, (i) => `${i} 颗骰子`);
    dice.forEach((d, i) => put(`die-${i}`, `掷出 ${d.n}`, false, g, g, x0 + a * (i + .5) / dice.length - g / 2, P + (th - g) / 2 + (clue ? (i % 2 ? 1 : -1) * th * .13 : 0), tilt(7), at + i * 80, (make, D) => hexa(make, g, D, d.n), null, { roll: (make, D) => Array.from({ length: ROLL }, (_, j) => hexa(make, g, D, d.n, j / (ROLL - 1), seed + i)) })); at += step;
  }
  if (its.length) {
    const b = h - (top ? th + G : 0), m = its.length, a = Math.min((w - G * (m - 1)) / m, b), gx = m > 1 ? Math.min((w - a * m) / (m - 1), a * .4) : 0, x0 = (W - a * m - gx * (m - 1)) / 2; beat(at, m, 80, (i) => `${i} 件道具`);
    its.forEach((e, i) => put(`item-${i}`, e.name || '道具', false, a, b, x0 + i * (a + gx), H - P - b, tilt(1.8), at + i * 80, (make, D) => { const src = etch(make, e.image, a * D, b * D), c = plate(make, src, a, b, W, D, seed + 20 + i); src.width = src.height = 1; return c; }, [[0, -b / 2 + z * .42]]));
  }
  return { list, title: title(beats, TILL) };
}
// 画出来：每样给 {c 画布, pad 影子往外让多少, x, y 正中, r 弧度}，钉子单算一样，跟着自己那块板
function fill(list, make, D, rest) {
  const z = list.length && list[0].z; let tack = null;
  return list.reduce(async (all, q) => {
    const out = await all, t = q.rot * RAD, X = q.x + q.w / 2, Y = q.y + q.h / 2, raw = q.paint(make, D), { c, pad } = q.pins ? cast(make, raw, D, 3) : { c: raw, pad: 0 };
    const base = { of: q.id, up: q.up, at: q.at };
    out.push({ ...base, c, w: q.w + pad * 2, h: q.h + pad * 2, x: X, y: Y, r: t, roll: q.roll && q.roll(make, D) });
    (q.pins || []).forEach(([u, d]) => { tack = tack || pin(make, z, D); out.push({ ...base, c: tack, w: z * 2.2, h: z * 2.2, x: X + u * Math.cos(t) - d * Math.sin(t), y: Y + u * Math.sin(t) + d * Math.cos(t), r: 0, at: q.at + 170 }); });
    await rest(); return out;
  }, Promise.resolve([]));
}
const large = (q, make) => { const D = Math.min(BIG / q.w, BIG * 1.3 / q.h); return { canvas: q.paint(make, D), w: q.w, h: q.h }; };

module.exports = { layout, fill, large, hexa, cast, lines, title, setClue, FROM, TILL };
