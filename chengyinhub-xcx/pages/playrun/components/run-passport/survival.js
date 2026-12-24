// 护照 · 末世：一本传了很多手的临时通行证。接法见 BOOK.md。书、章、清点、时刻在 print-gl.js，这里只有它自己的纸、灯、动作和灰。
// 从网页 book-survival.js（ca7b768c）搬来，不碰 wx
const { SEAL, SHOT, RAD, clamp: cl, mix: mx, smooth: sm, random, pose, fold } = require('./kit.js');
const { pass: PASS, press: PRESS, tally: TALLY } = require('./times.js');
const { book, seg } = require('./print-gl.js');
const { PAPER, PAPER2, HOLE, CLOTH, TIN, FS } = require('./survival-gl.js');
const P = require('./survival-paint.js');
const { draw: seal } = require('./stamp.js');
const { MAX_SIDE } = require('../../core/canvas.js');
const tone = require('../../skins/passport-survival.js');

/* ---------- 画一次的 ---------- */
// 一页纸：显卡算纸，两色的底纹正片叠底，印盖得重、往纸里洇，字最后，烧掉的那一角扣掉。prints 上页、下页两张底纹；ink 只有下页有字
function compose(E, B, { fs, seed, prints, al, ink, stamp, both }) {
  const { g } = E, { W, H } = B.Z, w = Math.round(W * B.k), h = Math.round(H * 2 * B.k), sheet = E.blank(w, h), S = [1, H * 2 / W], half = (i) => [0, i * h / 2, w, h / 2], Zs = (seed % 97) / 97;
  const multiply = () => { g.enable(g.BLEND); g.blendFuncSeparate(g.DST_COLOR, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE); };
  E.into(sheet, w, h, (R) => {
    E.once(fs, 'paper', R, { S, Z: Zs });
    multiply(); prints.forEach((t, i) => E.quad(t, R, half(i), al));
    if (stamp) {
      // 没盖印的那一小块另存一份：盖下去才换成盖好的
      const r = SEAL.r * W * 1.12 * B.k, a = Math.floor(SEAL.x * W * B.k - r), b = Math.floor((H + SEAL.y * H) * B.k - r), n = Math.ceil(r * 2), m = Math.min(n, w - a), l = Math.min(n, h - b);
      const bare = E.blank(1, 1); E.bind(0, bare); g.copyTexImage2D(g.TEXTURE_2D, 0, g.RGBA, a, b, m, l, 0); E.fo = bare; B.pt = [a / w, b / h, m / w, l / h];
      const z = SEAL.r * 2 * W / .96, put = (dx, dy, k) => E.quad(stamp, R, [(SEAL.x * W - z / 2 + dx) * B.k, (H + SEAL.y * H - z / 2 + dy) * B.k, z * B.k, z * B.k], k);
      for (const [q, k, c] of [[.0052, .016, 14], [.0022, .05, 10]]) for (let i = 0; i < c; i++) { const t = i / c * Math.PI * 2 + q * 900; put(Math.cos(t) * q * W, Math.sin(t) * q * W, k); }
      put(0, 0, .55); E.over(); put(0, 0, .94);
    }
    if (ink) { E.over(); E.quad(ink, R, half(1)); }
    g.enable(g.BLEND); g.blendFunc(g.ZERO, g.ONE_MINUS_SRC_ALPHA); E.once(HOLE, 'hole', R, { S, Z: (B.seed % 97) / 97, uBoth: both ? 1 : 0 });
  });
  if (ink) { const [x, y, m, l] = [B.pt[0] * w, B.pt[1] * h, Math.round(B.pt[2] * w), Math.round(B.pt[3] * h)]; E.into(E.fo, m, l, (R) => { E.over(); E.quad(ink, R, [-x, h / 2 - y, w, h / 2]); }); }
  return sheet;
}

async function paint(E, B, { trip, sticker }) {
  const { Z: { W, H, E: rim, sw, sh }, k, S, seed, make, rest, lap, photos } = B, kk = Math.min(k, MAX_SIDE / W);
  const half = (up) => { const c = make(W * kk, H * kk), x = c.getContext('2d'); x.setTransform(kk, 0, 0, kk, 0, up ? H * kk : 0); return [c, x]; };
  const plain = [], full = [];
  for (const up of [1, 0]) { const [c, x] = half(up); P.plates(x, W, H); plain.push(E.tex(c, 1)); P.marks(x, W, H); full.push(E.tex(c)); lap('底纹'); await rest(); }
  const [c, x] = half(0); P.letters(x, W, H, trip, S); const ink = E.tex(c), z = SEAL.r * 2 * W / .96 * k, s = make(z, z);
  seal(s, { stop: trip.to || trip.from, date: trip.date, route: trip.route, ink: tone.red, seed }); const stamp = E.tex(s); lap('字和印'); await rest();
  E.sheet = compose(E, B, { fs: PAPER, seed, prints: full, al: 1, ink, stamp }); lap('纸'); await rest();
  E.clean = compose(E, B, { fs: PAPER2, seed: seed + 38, prints: plain, al: .46, both: 1 }); [...plain, ...full, ink, stamp].forEach(E.drop); lap('第二张纸'); await rest();
  const w = W + rim * 2, h = H + rim, m = E.tex(P.stencil(make, W, H, rim, Math.min(k, MAX_SIDE / w), trip.date.slice(0, 4))), fw = Math.round(w * k * .75), fh = Math.round(h * k * .75);
  E.front = E.into(E.blank(fw, fh), fw, fh, (R) => E.once(CLOTH, 'cloth', R, { S: [w / W, h / W], Z: ((seed || 1) % 97) / 97 }, m)); E.drop(m);
  E.desk = E.into(E.blank(...E.size), ...E.size, (R) => E.once(TIN, 'tin', R, { S: [1, sh / sw], Z: (seed % 97) / 97, uC: tone.desk })); lap('封面和桌面'); await rest();

  // 照片、胶带、回形针。n 记着随机数用到第几个，放大重画时裂纹还在原处
  let n = 0; const R0 = random(seed + 9), R = () => { n += 1; return R0(); };
  photos.forEach((im, i) => { const q = SHOT[i], a = q.w * W, b = q.q * W, from = n, draw = (D, r) => P.old(P.photo(make, W, D, im, a, b), W, D, r); B.cards.push({ c: draw(k, R), id: 'photo' + i, name: '照片', print: 1, x: q.x * W, y: q.y * W, w: a, h: b, r: q.r * RAD, t: 1400 + i * 170, big: (D) => { const r = random(seed + 9); for (let j = 0; j < from; j++) r(); return draw(D, r); } }); });
  const pin = (o, of, a, b, r, t) => B.cards.push({ c: o.c, of, x: a * W, y: b * W, w: o.w, h: o.h, r: r * RAD, t });
  if (photos[0]) { pin(P.tape(make, k, W * .150, W * .046, R), 'photo0', SHOT[0].x - .170, SHOT[0].y - .217, -44, 1700); pin(P.tape(make, k, W * .140, W * .046, R), 'photo0', SHOT[0].x + .178, SHOT[0].y + .233, -40, 1770); }
  if (photos[1]) pin(P.clip(make, W, k), 'photo1', SHOT[1].x - .110, SHOT[1].y - .222, 2, 1850);
  if (sticker) { const a = 97, b = a * sticker.height / sticker.width, draw = (D) => { const q = make(a * D, b * D); q.getContext('2d').drawImage(sticker, 0, 0, q.width, q.height); return q; }; B.cards.push({ c: draw(S * 1.5), id: 'sticker', name: '贴纸', x: Math.min(.85 * W, W - a * .5), y: Math.min(-.19 * W, -a * .64), w: a, h: b, r: -6 * RAD, t: 2010, big: draw }); }
  lap('照片');
}

/* ---------- 动作 ----------
   封面先亮一下，掀，布从外沿先起来，立起来时沉一下，再翻过去，外沿慢半拍；中缝落平，外沿跟着拍下去，灰扬起来；照片、胶带、回形针一样一样按上去 */
const UP = 400, HALF = 790, FLAT = 1100, END = 2330;  // 掀开那一段自己的钟，END 是全停稳；整段摊在 times.js 的 open 里
const clock = (t) => cl((t - PASS.open[0]) / (PASS.open[1] - PASS.open[0])) * END;
const sway = (s) => { const e = Math.pow(1 - cl(s / END), 1.5), w = s / 1000 * 6.28 / 1.25; return [Math.sin(w + .5) * .62 * e, Math.cos(w * .93 + 1.1) * .20 * e]; };
const REST = { q: 1, v: 1, sweep: .36, shine: .16, rain: 0, sw: [0, 0], beam: [9, 0], ink: [1, 0, 0, 1], bend: 0, curl: 0, t: 1e9 }, BARE = [0, 0, 0, 0];
function open(t) {
  const s = clock(t), d = Math.max(0, s - FLAT); let q, b = 0;
  if (s < HALF) { const u = cl((s - UP) / (HALF - UP)); q = .58 * (u < .5 ? 2 * u * u : 1 - 1.4 * (1 - u) * (1 - u) - .3 * (1 - u)); b = -20 * Math.sin(Math.PI * cl((s - UP) / 130)); } else if (s < FLAT) { const u = (s - HALF) / (FLAT - HALF); q = .58 + .42 * (.32 * u + .68 * Math.pow(u, 2.2)); } else q = 1 - .035 * Math.abs(Math.sin(d / 95 * 1.5708)) * Math.exp(-d / 90) * (d < 380 ? 1 : 0);
  const a = mx(180, 7, q); if (s > UP + 130) b = Math.min(88 * sm(UP + 130, HALF - 40, s) * (1 - sm(FLAT - 130, FLAT + 80, s)), 176 - a);
  const b1 = cl(s / 430);
  return { q, v: sm(0, 1, (s - UP + 40) / (FLAT - UP)) + (d ? .016 * Math.sin(d / 38) * Math.exp(-d / 80) : 0), sw: sway(s), beam: s < 430 ? [mx(-.75, 1.15, b1), 1.25 * Math.min(1, 5 * b1, 5 * (1 - b1))] : [9, 0], bend: b * RAD, curl: b > 0 ? b : 0, t: s, ink: BARE };
}
// 提灯：被震一下，晃几下停住，段末正好回到原位
const swing = (t, a, b, s) => { if (t <= a || t >= b) return [0, 0]; const u = (t - a) / (b - a), e = Math.pow(1 - u, 1.6) * sm(0, .12, u) * s, w = (t - a) / 1000 * 6.28 / .82; return [Math.sin(w) * .5 * e, Math.sin(w * .9 + .6) * .18 * e]; };
// 盖下去：抬走那一刻墨边还是齐的，往外洇，再慢慢干
function press(t, o, p, { Z: { W } }) {
  return { ...o, rm: 1.16 / 3, sw: swing(t, PRESS.hit, 1680, .9), ink: p < 0 ? BARE : p >= 890 ? REST.ink : [.12 + .87 * (1 - Math.pow(1 - cl((p - 60) / 640), 2)), 1 - sm(380, 890, p), Math.exp(-Math.max(0, p - 130) / 170), 1], rg: p < 0 ? 0 : SEAL.r * W * mx(1 / 3, 1.35, seg(p, 60, 360, (u) => 1 - (1 - u) * (1 - u))), mv: { ...o.mv, y: o.mv.y * 1.5, x: p > 0 ? 2.4 * Math.exp(-p / 70) * Math.sin(p / 15) : 0 } };
}
function tune(name, t, o, { Z: { H } }) {
  if (name === 'tally') return { ...o, sw: swing(t, 120, CALM, .35) };
  if (!(o.q < 1 && o.q > 0)) return o;
  /* 合上时软布面外沿慢半拍才跟过来；露在外面的照片边，趁甩起来那一下收掉 */ const b = -Math.min(o.a - 3, 58 * Math.sin(Math.PI * cl(1 - o.q))) * (1 - sm(120, 168, o.a));
  return { ...o, bend: b * RAD, curl: b < -1 && o.a < 100 ? 1 : 0, drop: [0, 1, 2].map(() => [0, 1 - sm(42, 78, o.a)]), leaf: { ...o.leaf, k: -b * RAD / H } };
}
const CALM = Math.min(1700, TALLY.ms);

/* 每帧的灯：影子、折痕、墨都跟着提灯走 */
const landed = (o, c) => cl((o.t - c.t) / 170);
function light(o, B) {
  const { W, H } = B.Z, lx = -.78 + o.sw[0], ly = -1.05 + o.sw[1], uA = new Float32Array(8), a = mx(180, 7, o.q) * RAD + o.bend * .6;
  B.cards.filter((c) => c.print).forEach((c, i) => { const u = landed(o, c); if (u > 0) { const g = 1 + (1 - u) * .5; uA.set([c.x - W / 2 + (1 - u) * W * .06, c.y + (1 - u) * W * .10, c.w / 2 * g, c.h / 2 * g], i * 4); } });
  return { ...(o.bend ? { uO: [Math.cos(a), Math.sin(a), sm(.62, 1, o.q), 1 - sm(.93, 1, o.q)] } : {}), uRg: o.rg == null ? 1e5 : o.rg, uRm: o.rm || 1, uBeam: o.beam, uBd: o.bend, uBk: o.curl > 0 ? 1 : 0, uInk: o.ink, uPt: B.pt, uSt: [(SEAL.x - .5) * W, SEAL.y * H, SEAL.r * W], uLamp: [lx, ly, 1.42], uS: [-lx / .78, -ly / 1.05], uA };
}
// 贴上去的一样东西：从手里落下来，拍到纸上。没到就不画
function card(c, i, o, u, B) {
  const n = landed(o, c); if (n <= 0) return null; if (n >= 1) return {};
  const e = 1 - n * n, { W } = B.Z, s = 1 + e * .42, M = u.uM, p = [c.x - W / 2, c.y * u.uF[1], -c.y * u.uF[2]], r = [0, 1].map((j) => (M[j] * p[0] + M[3 + j] * p[1] + M[6 + j] * p[2]) * u.uV[3]);
  return { uFd: cl(n * 4), uV: [u.uV[0], u.uV[1], u.uV[2], u.uV[3] * s], uC: [u.uC[0] - r[0] * (s - 1), u.uC[1] - r[1] * (s - 1) + e * W * .05] };
}

/* 灰：掀到一半顿那一下，从纸的上沿抖下来一点；拍到桌上，从书的四边冲出来；章砸下来，边上也溅起一点。每一粒在哪只跟 t 有关 */
function puffs({ Z, F, seed, spot }) {
  const { W, H, sw, sh } = Z, ox = sw / 2, oy = sh / 2, R = random(seed + 31), out = { pass: [], press: [] }, o = open(PASS.open[0] + HALF / END * (PASS.open[1] - PASS.open[0])), Q = pose(o.v, 0, Z), z = mx(F.s0, F.s, o.v), at = [0, 1].map((i) => mx(F.shut[i], F.open[i], o.v)), a0 = mx(180, 7, o.q) * RAD + o.bend * .5;
  for (let i = 0; i < 70; i++) { const [x, y] = Q.go(fold((R() - .5) * W * .98, H * (.94 + R() * .06), 0, a0), z), big = i < 7; out.pass.push({ t: HALF - 60 + R() * 170, x: ox + x + at[0], y: oy + y + at[1], a: Math.PI * (1.1 + R() * .8), v: 5 + R() * 24, r: big ? 22 + R() * 26 : .4 + R() * R() * 1.3, big, l: 420 + R() * 800, w: R() * 9, g: 40 + R() * 70, k: R() }); }
  for (let i = 0; i < 190; i++) { const e = R(), q = R() * 2 - 1, big = i < 34; let x, y, a; if (e < .5) { x = q * W * .5; y = -H; a = -Math.PI / 2 + q * .7; } else if (e < .75) { x = -W * .5; y = -H * R(); a = Math.PI + (R() - .5) * 1.1; } else { x = W * .5; y = -H * R(); a = (R() - .5) * 1.1; } out.pass.push({ t: FLAT, x: ox + F.open[0] + x * F.s, y: oy + F.open[1] + y * F.s, a, v: big ? 26 : 22 + R() * R() * 120, r: big ? 30 + R() * 46 : .45 + R() * R() * 1.8, big, l: 500 + R() * 1150, w: R() * 9, g: 14 + R() * 48, k: R() }); }
  const N = random(seed + 31); for (let i = 0; i < 60; i++) { const n = N() * 6.283, [x, y] = spot(Math.cos(n) * .36, Math.sin(n) * .36), big = i < 12; out.press.push({ t: PRESS.hit, x, y, a: n, v: big ? 26 : 18 + N() * N() * 80, r: big ? 13 + N() * 16 : .4 + N() * N() * 1.4, big, l: 300 + N() * 560, w: N() * 9, g: 8 + N() * 36, k: N() }); }
  return out;
}
function dust(name, t, B) {
  if (!B.puffs) B.puffs = puffs(B);
  const T = name === 'pass' ? clock(t) : t, L = []; if (name === 'press' && (T <= PRESS.hit || T >= PRESS.hit + 900)) return L;
  B.puffs[name].forEach((p) => { const u = T - p.t, n = u / p.l; if (u <= 0 || n >= 1) return; const s = p.v * (1 - Math.exp(-u / 210)), f = u / 1000, a = Math.pow(1 - n, 1.4) * cl(u / 45), x = p.x + Math.cos(p.a) * s + Math.sin(f * 2.4 + p.w) * 5 * f, y = p.y + Math.sin(p.a) * s + p.g * f * f - 8 * f; L.push(p.big ? { x, y, r: p.r * (1 + n * 1.5), q: 1, a: a * .17, big: 1, hot: 0, w: 0 } : { x, y, r: p.r, q: .5 + .5 * Math.abs(Math.cos(f * 7 + p.w)), a: a * (.45 + .5 * p.k), big: 0, hot: p.k > .8 ? 1 : 0, w: p.w }); });
  return L;
}

const when = (s) => Math.round(PASS.open[0] + s / END * (PASS.open[1] - PASS.open[0]));
const X = { fs: FS, soft: 1, tone, SH: tone.shell, PG: tone.block, shade: tone.shade, shadeStops: tone.shadeStops, REST, paint, light, card, open, press, tune, dust, tool: P.stamper, stub: P.plaque, bag: P.pinned, cues: [[when(FLAT), 'snap'], [when(1570), 'tick'], [when(1740), 'tick']] };

module.exports = { open: (o) => book(o, X), at: open, sway, clock, swing };
