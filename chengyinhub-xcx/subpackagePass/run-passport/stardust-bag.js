// 星尘那本第二个跨页：站点、线索、道具做成一块块拉丝银板钉在星盘上，掷出的点数用银墨直接印在纸上。
// 上页是背包里的东西：有图的蚀在深板上，没图的把名字刻成一枚银签；一件都没有就放各站的图。下页一条字板、几颗骰子，底下是结局那句话。没有的不出现，剩下的自己占满。
// 从网页 book-stardust.js 的 bag、etch、slab、hexa，peel.js 的 tumble，badge.js 的 cast、lines 搬来。只有画布和数，不碰显卡
const { HEX, RAD, SANS, fat, clamp, smooth, random } = require('./kit.js');
const { plate, pin, star, hexagon, round, brushed, bevel, canvas, ramp } = require('./stardust-paint.js');
const TONE = require('./skins/passport-stardust.js');

const FROM = 640, TILL = 2080;     // 各样东西先后从 640 排到 2080，挪到 times.js 的哪一刻由外面定
const BIG = 900;                   // 单独画大的一张，宽多少像素
const ROLL = 9;                    // 骰子滚几格停住

/* ---------- 二十面体滚一下 ---------- */
const PHI = (1 + Math.sqrt(5)) / 2, UNIT = Math.hypot(1, PHI);
const VX = [[0, 1, PHI], [0, 1, -PHI], [0, -1, PHI], [0, -1, -PHI], [1, PHI, 0], [1, -PHI, 0], [-1, PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, 1], [-PHI, 0, -1]].map((v) => v.map((q) => q / UNIT));
const FC = (() => { const o = [], E = 2 / UNIT + 1e-6, d = (a, b) => Math.hypot(...VX[a].map((v, i) => v - VX[b][i])) < E; for (let i = 0; i < 12; i += 1) for (let j = i + 1; j < 12; j += 1) for (let k = j + 1; k < 12; k += 1) if (d(i, j) && d(j, k) && d(i, k)) o.push([i, j, k]); return o; })();
const poly = (x, P) => { x.beginPath(); P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); };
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
const flat = (t) => String(t).replace(/\s*\n\s*/g, '').trim();
// 一句线索排成几行、多大的字。a 板宽，room 两头钉子占多少，W 页宽，b 板高。放不下就缩小，还放不下就截在一句话的末尾
function setClue(text, a, room, W, b = W * .16) {
  const av = a - room, t = flat(text), lo = W * .028, cuts = [...t].reduce((o, ch, i, Q) => (/[。！？…；]/.test(ch) && !/[。！？…」』”）]/.test(Q[i + 1] || '') ? [...o, i + 1] : o), []), ends = [...new Set([[...t].length, ...cuts.reverse()])];
  const set = (s) => { let best = null; for (let m = 1; m <= 9; m += 1) { const n = [...s].length, L = m === 1 ? [s] : lines(s, Math.ceil(n / m)), f = Math.min(W * .05, av / Math.max(...L.map((v) => [...v].length)), (b * .88) / L.length / 1.36); if (!best || f > best.f * 1.06) best = { L, f }; } return best; };
  for (const n of ends) { const q = set([...t].slice(0, n).join('')); if (q.f >= lo) return q; }
  const most = Math.floor(av / lo) * Math.floor(b * .88 / lo / 1.36), s = [...t].slice(0, most - 2).join('').replace(/[，、：\s]+$/, ''); return { ...set(`${s}…`) };
}
// 一条刻字的银板
function slab(make, a, b, D, seed, { L, f }) {
  const [c, x] = canvas(make, a, b, D), lh = Math.min(f * 1.45, (b - 8) / L.length);
  round(x, 0, 0, a, b, 3); x.clip(); brushed(x, a, b, TONE.slab, .5, .18, .09, random(seed)); bevel(x, a, b, 3, .9);
  x.font = `600 ${f}px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  L.forEach((t, i) => { const y = b / 2 + (i - (L.length - 1) / 2) * lh; x.fillStyle = TONE.white(.8); x.fillText(t, a / 2, y + .7); x.fillStyle = TONE.text; x.fillText(t, a / 2, y); });
  return c;
}
// 道具：蚀在深色板上的银。a、b 是像素。抠好的图按透明的边来，暗部留成深蓝，亮部是银；整张的照片只留中间一块，四边淡下去
function etch(make, src, a, b) {
  const [A, B] = [Math.round(a), Math.round(b)], c = make(A, B), x = c.getContext('2d'), n = Math.min(A, 1000), m = make(n, n), y = m.getContext('2d'), t = make(24, 24), p = t.getContext('2d'); p.drawImage(src, 0, 0, 24, 24); let solid = 0; const T = p.getImageData(0, 0, 24, 24).data; for (let i = 3; i < T.length; i += 4) solid += T[i] > 200; t.width = t.height = 1;
  const cut = solid < 518, k = Math[cut ? 'min' : 'max'](n / src.width, n / src.height), w = src.width * k, h = src.height * k;
  x.fillStyle = ramp(x.createRadialGradient(A * .4, B * .35, 0, A / 2, B / 2, A * .8), TONE.etch); x.fillRect(0, 0, A, B); y.imageSmoothingQuality = 'high'; y.drawImage(src, (n - w) / 2, (n - h) / 2, w, h);
  const M = y.getImageData(0, 0, n, n), d = M.data, N = new Uint32Array(256); let all = 0; const lum = (q) => d[q] * .3 + d[q + 1] * .56 + d[q + 2] * .14 | 0;
  for (let q = 0; q < d.length; q += 28) if (d[q + 3] > 200) { N[lum(q)] += 1; all += 1; }
  const at = (u) => { let s = 0, i = 0; while (i < 255 && (s += N[i]) < all * u) i += 1; return i; }, lo = at(.03), gain = 1 / Math.max(40, at(.97) - lo);
  for (let j = 0, q = 0; j < n; j += 1) for (let i = 0; i < n; i += 1, q += 4) {
    const u = clamp((lum(q) - lo) * gain), e = cut ? 1 : smooth(1, .86, Math.hypot((i / n - .5) / .5, (j / n - .5) / .5));
    TONE.etched.forEach(([l, up], o) => { d[q + o] = l * (.45 + .55 * u) + up * u * u; }); d[q + 3] *= e * (.35 + .65 * smooth(0, .4, u));
  }
  y.putImageData(M, 0, 0); const z = cut ? Math.min(A, B) * .82 : Math.max(A, B) * 1.04; x.imageSmoothingQuality = 'high'; x.drawImage(m, (A - z) / 2, (B - z) / 2 + B * .02, z, z); m.width = m.height = 1; return c;
}
// 没有图的东西：一枚挂签，剪了两个角、穿着孔，名字刻在上面。a × b 是签的大小
function tag(make, a, b, D, seed, name, W) {
  const [c, x] = canvas(make, a, b, D), e = a * .24, r = random(seed), Q = [...name], y0 = Math.max(b * .27, W * .047), room = b * .94 - y0, w = a * .82; let best = { f: 0 };
  for (let m = Q.length; m > 0; m -= 1) { const n = Math.ceil(Q.length / m); if (n > 1 && m > 1 && Q.length - (n - 1) * m === 1 && Q.length < 5) continue; const f = Math.min(w / m, room / n / 1.18, a * .27); if (f > best.f + .2) best = { f, m, n }; }
  poly(x, [[e, 0], [a - e, 0], [a, e], [a, b], [0, b], [0, e]]); x.save(); x.clip(); brushed(x, a, b, TONE.slab, .5, .18, .09, r); x.restore();
  x.strokeStyle = TONE.white(.9); x.lineWidth = .9; x.beginPath(); poly(x, [[e + .2, .5], [a - e - .2, .5], [a - .5, e + .2], [a - .5, b - .5], [.5, b - .5], [.5, e + .2]]); x.stroke();
  x.strokeStyle = TONE.frame(.42); x.lineWidth = .5; x.beginPath(); poly(x, [[e + 1.4, 3], [a - e - 1.4, 3], [a - 3, e + 1.4], [a - 3, b - 3], [3, b - 3], [3, e + 1.4]]); x.stroke();
  if (!best.f) return c; x.font = `700 ${best.f}px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle'; const L = Q.length > best.m ? lines(name, best.m) : [name];
  L.forEach((t, i) => { const y = y0 + room / 2 + (i - (L.length - 1) / 2) * best.f * 1.18; x.fillStyle = TONE.white(.8); x.fillText(t, a / 2, y + .7); x.fillStyle = TONE.text; x.fillText(t, a / 2, y); }); return c;
}
// 没拾到的：星盘上只刻一枚签的浅印，不写名字
function trace(make, a, b, D, W) {
  const [c, x] = canvas(make, a, b, D), e = a * .24; x.strokeStyle = TONE.die; x.globalAlpha = .42; x.lineWidth = W * .003; x.setLineDash([W * .012, W * .009]); x.beginPath(); poly(x, [[e, 1], [a - e, 1], [a - 1, e], [a - 1, b - 1], [1, b - 1], [1, e]]); x.stroke(); x.setLineDash([]); x.beginPath(); x.arc(a / 2, b * .13, W * .014, 0, 7); x.stroke(); return c;
}
// 铝框下边的名字：一行放不下就两行、三行
function caption(name, w, W) { let best = null; for (let m = 1; m <= 3; m += 1) { const L = m === 1 ? [name] : lines(name, Math.ceil([...name].length / m)), f = Math.min(W * .036, w / Math.max(...L.map((t) => [...t].length))); if (!best || f > best.f + .3) best = { L, f }; if (best.f >= W * .026) break; } return best; }
// 结局那句话：银墨直接印在纸上，上下各一道收尖的线，正中一颗星
function quote(make, a, b, D, said) {
  const text = flat(said), [c, x] = canvas(make, a, b, D), W = a / .9; let f = Math.min(W * .054, b * .24), L;
  for (;;) { L = lines(text, Math.max(4, Math.floor(a * .94 / f))); if (f <= W * .030 || (L.length * f * 1.5 <= b - W * .07 && Math.max(...L.map((t) => [...t].length)) * f <= a * .96)) break; f *= .95; }
  const h = L.length * f * 1.5, y0 = b / 2 - h / 2, line = (y) => { x.fillStyle = TONE.die; x.globalAlpha = .7; for (const d of [-1, 1]) { x.beginPath(); x.moveTo(a / 2 + d * W * .03, y - .45); x.lineTo(a / 2 + d * a * .44, y); x.lineTo(a / 2 + d * W * .03, y + .45); x.fill(); } x.globalAlpha = 1; star(x, a / 2, y, 1.1, 4.6); };
  line(y0 - W * .022); line(y0 + h + W * .022); x.font = `600 ${f}px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = TONE.die; x.shadowColor = TONE.frame(.9); x.shadowBlur = f * .5 * D; // 底下星盘的线从字后面过，字边上压暗一点
  for (let k = 0; k < 2; k += 1) L.forEach((t, i) => x.fillText(t, a / 2, y0 + (i + .5) * f * 1.5)); return c;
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
  for (let c = 1; c <= n; c += 1) { const q = Math.ceil(n / c), a = Math.min((w - G * (c - 1)) / c, (h - G * (q - 1)) / q / 1.14, W * .3); if (!best || a > best.a + .5) best = { a, b: a * 1.14, c, q }; }
  return best;
}
// 数着数着的那一行字：没轮到的时候是空的，由外面写原来的标题
const title = (beats, till) => (t) => { if (t >= till + 160) return ''; let s = ''; for (const [a, m, d, say] of beats) if (t >= a) s = say(Math.min(m, 1 + Math.floor((t - a) / d))); return s; };
/* 每样东西 {id, name, up, w, h, x, y 左上角, rot 度, at 什么时候落, paint(D) 给画布, pins, with 跟着谁走}
   stops: [{name, image}]，clues: [字]，items: [{id, name, image}]，said 结局那句话，image 是读好的图 */
const MOST = 12;
function layout({ trip, stops, clues = [], items = [], said = '' }, { W, H }, seed) {
  const P = W * .05, w = W - P * 2, h = H - P * 2, G = W * .034, r = random(seed + 41), z = W * .036, tilt = (k) => (r() - .5) * 2 * k, list = [], beats = [];
  const put = (id, name, up, a, b, x, y, rot, at, paint, pins, more) => list.push({ id, name, up, w: a, h: b, x, y, rot, at, paint, pins, z, ...more });
  const beat = (at, n, d, say) => beats.push([at, n, d, say]);
  const its = items.filter((e) => e && (e.image || e.name || e.missed)).slice(0, MOST), has = its.length ? its : stops.filter((s) => s.image).slice(0, MOST), n = has.length, kept = (trip.items && trip.items.length > MOST ? trip.items : has).filter((e) => !e.missed).length, walked = trip.done || stops.length;
  if (walked) beat(FROM, walked, Math.min(90, 560 / walked), (i) => `走过 ${i} 站${trip.km ? `\u2002${(trip.km * i / walked).toFixed(1)} 公里` : ''}`);
  if (n) {
    const { a, b, c, q } = n > 1 ? grid(n, w, h, G, W) : its.length ? { a: h * .84, b: h * .96, c: 1, q: 1 } : { a: w * .84, b: h * .96, c: 1, q: 1 }, dt = Math.min(90, 560 / n), gx = c > 1 ? Math.min((w - a * c) / (c - 1), a * (its.length ? .8 : .5)) : 0, x0 = (W - a * c - gx * (c - 1)) / 2, y0 = (H - b * q - G * (q - 1)) / 2, pins = [[0, -b / 2 + z * .42]];
    const face = (s, i) => (!its.length ? (make, D) => plate(make, s.image, a, b, W, D, seed + i) : !s.image ? (make, D) => tag(make, a, b, D, seed + 20 + i, s.name, W) : (make, D) => { const cap = s.name ? caption(s.name, a * .92, W) : null, m = W * .042, src = etch(make, s.image, (a - m) * D, (b - m - (cap ? cap.L.length * cap.f * 1.12 : 0)) * D), c1 = plate(make, src, a, b, W, D, seed + 20 + i, false, cap); src.width = src.height = 1; return c1; });
    has.forEach((s, i) => { const l = Math.floor(i / c), m = l === q - 1 ? n - c * l : c, off = (c - m) * (a + gx) / 2; if (s.missed) { put(`miss-${i}`, '', true, a, b, x0 + off + i % c * (a + gx), y0 + l * (b + G), tilt(1.6), FROM + i * dt, (make, D) => trace(make, a, b, D, W), null, { missed: true }); return; } put(`${its.length ? 'item' : 'stop'}-${i}`, s.name || trip.route, true, a, b, x0 + off + i % c * (a + gx), y0 + l * (b + G), tilt(1.6), FROM + i * dt, face(s, i), its.length && !s.image ? [[0, -b / 2 + b * .13]] : pins); });
    if (its.length && kept) beat(FROM + 580, kept, 560 / 3 / kept, (i) => `${i} 件东西`);
  }
  const clue = clues[clues.length - 1], { dice } = trip, top = clue || dice.length, two = clue && dice.length && !said, th = top ? h * (said ? (clue && dice.length > 2 && [...said].length < 25 ? .56 : .47) : two ? .47 : .7) : 0; // two：没有那句话，线索一整条，骰子排在它下面
  const rows = (clue ? 1 : 0) + (dice.length ? 1 : 0) + (said ? 1 : 0), y1 = P + (said || two ? 0 : (h - th) / 2); let at = FROM + 640; const step = (TILL - 240 - at) / (rows || 1);
  if (clue) {
    const a = two ? w * .94 : dice.length ? w * .60 : w, set = setClue(clue, a, z * 3.7, W, th); beat(at, clues.length, 60, (i) => `${i} 条线索`);
    put('clue', clue, false, a, th, two ? (W - a) / 2 : P, y1, -.7, at, (make, D) => slab(make, a, th, D, seed + 9, set), [[-a / 2 + z * .95, 0], [a / 2 - z * .95, 0]]); at += step;
  }
  if (dice.length) {
    const side = clue && !two, a = side ? w * .355 : w, x0 = side ? P + w * .645 : P, tri = side && dice.length === 3, dh = two ? h * .47 : th, dy = two ? P + h - dh : y1, g = tri ? Math.min(th * .54, a * .50) : Math.min(dh, a / dice.length * .97); beat(at, dice.length, 80, (i) => `${i} 颗骰子`);
    const spot = (i) => (tri ? [[.25, .27], [.75, .27], [.5, .75]][i] : [(i + .5) / dice.length, .5]);
    dice.forEach((d, i) => put(`die-${i}`, `掷出 ${d.n}`, false, g, g, x0 + a * spot(i)[0] - g / 2, dy + dh * spot(i)[1] - g / 2, tilt(7), at + i * 80, (make, D) => hexa(make, g, D, d.n), null, { roll: (make, D) => Array.from({ length: ROLL }, (_, j) => hexa(make, g, D, d.n, j / (ROLL - 1), seed + i)) })); at += step;
  }
  if (said) { const b = h - (top ? th + G * .5 : 0); put('said', said, false, w, b, P, H - P - b, 0, at, (make, D) => quote(make, w, b, D, said)); }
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
