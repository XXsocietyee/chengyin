// 护照 · 末世：一本传了很多手的临时通行证。接法见 BOOK.md。书、章、清点、时刻在 print-gl.js，这里只有它自己的纸、灯、动作和灰。
// 从网页 book-survival.js（85bab4f3）搬来，不碰 wx。飞进来、连翻在 survival-move.js，会动的桌面在 survival-bg.js
const { SEAL, SHOT, RAD, LIFT, clamp: cl, mix: mx, smooth: sm, random, pacer, guard } = require('./kit.js');
const TIMES = require('./times.js');
const M = require('./survival-move.js');
const { book, seg, lying, ticket, TOP, print: { photo, stick } } = require('./print-gl.js');
const { PAPER, PAPER2, HOLE, CLOTH, TIN, CREASE, FS } = require('./survival-gl.js');
const P = require('./survival-paint.js');
const { draw: seal } = require('./stamp.js');
const { MAX_SIDE, freeCanvas } = require('./lib/core/canvas.js');
const { lifter } = require('./ticket.js');
const { paintStop, paintLine, paintSeals, route, TINY } = require('./survival-stop.js');
const BAG = require('./survival-bag.js');
const { createCalm } = require('./calm.js');
const { rest: resting } = require('./survival-rest.js');
const { onto, noted, shown } = require('./tail.js');
const paintTail = onto(require('./survival-sum.js'), require('./skins/passport-survival.js').red);
const tone = require('./skins/passport-survival.js');
const { pass: PASS, press: PRESS, tally: TALLY, home: HOME } = TIMES;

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

const ALONE = { x: .5, y: -.40, w: .66, q: .52, r: -2 };   // 只有一张照片时摆在哪，单位同 SHOT
async function paint(E, B, { trip, sticker, photos, line }) {
  const { Z: { W, H, E: rim, sw, sh }, k, S, seed, make, rest, lap } = B, kk = Math.min(k, MAX_SIDE / W);
  const half = (up) => { const c = make(W * kk, H * kk), x = c.getContext('2d'); x.setTransform(kk, 0, 0, kk, 0, up ? H * kk : 0); return [c, x]; };
  // 只有一张照片：只走过一站、或站名多得在旁边排不下，照片就放大占满；最后一站的图就是这张照片，线头不再放一遍
  const end = (trip.stops || []).slice(-1)[0] || {}, one = line.names.length < 2, same1 = photos.length === 1 && (line.image === photos[0] || !!(end.pics && end.pics[0] && trip.photos[0] && end.pics[0].url === trip.photos[0].url));
  const alone = photos.length === 1 && (one || route({ x: 0, y: 0, w: W * .5, h: H * .82 }, line.names.length, null, W, Math.max(...line.names.slice(0, -1).map((s) => [...s].length))).f < W * TINY), at = alone ? [ALONE] : SHOT;
  const plain = [], full = [];
  for (const up of [1, 0]) { const [c, x] = half(up); P.plates(x, W, H); plain.push(E.tex(c, 1)); P.marks(x, W, H);
    // 没拍照，上半页印走过的那条线，只有一站就印这一站的图或站名；只有一张，线印在它旁边
    if (up && !photos.length && one) { x.translate(0, -H); x.save(); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = .8; x.fillStyle = tone.solid; x.fillRect(0, 0, W, H); x.restore(); await paintStop(x, { W, H }, { stops: [{ name: line.names[0], time: '', image: line.image }], wide: true }, { up: 1, k: kk, seed, date: trip.date, route: trip.route, make, rest }); } else if (up && photos.length < 2 && !alone) { const a = photos.length ? W * .455 : W * .045, box = { x: a, y: H * .10 - H, w: W * .955 - a, h: H * .82 }; x.save(); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = .72; x.fillStyle = tone.solid; x.fillRect(a, -H, W - a, H); x.restore(); await paintLine(x, box, same1 ? { ...line, image: null } : line, { W, k: kk, seed, date: trip.date, route: trip.route, make, rest }); }
    full.push(E.tex(c)); lap('底纹'); await rest(); }
  const [c, x] = half(0); P.letters(x, W, H, trip, S); const ink = E.tex(c); lap('字'); await rest(); const z = SEAL.r * 2 * W / .96 * k, s = make(z, z);
  await seal(s, { stop: ((trip.stops || []).slice(-1)[0] || {}).time || '', name: trip.to || trip.from, date: trip.date, route: trip.route, ink: tone.red, seed }, rest); const stamp = E.tex(s); lap('印'); await rest();
  E.sheet = compose(E, B, { fs: PAPER, seed, prints: full, al: 1, ink, stamp }); lap('纸'); await rest();
  // 没有图的站不垫公用的底纹，留一张只有纸的
  E.raw = compose(E, B, { fs: PAPER2, seed: seed + 38, prints: [], both: 1 }); { const w = Math.round(W * k), h = Math.round(H * k), g = E.g; E.clean = E.into(E.blank(w, h * 2), w, h * 2, (R) => { E.quad(E.raw, R, [0, 0, w, h * 2]); g.enable(g.BLEND); g.blendFuncSeparate(g.DST_COLOR, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE); plain.forEach((t, i) => E.quad(t, R, [0, i * h, w, h], .46)); }); } [...plain, ...full, ink, stamp].forEach(E.drop); lap('第二张纸'); await rest();
  const w = W + rim * 2, h = H + rim, m = E.tex(P.stencil(make, W, H, rim, Math.min(k, MAX_SIDE / w), trip.date.slice(0, 4))), fw = Math.round(w * k * .75), fh = Math.round(h * k * .75);
  E.front = E.into(E.blank(fw, fh), fw, fh, (R) => E.once(CLOTH, 'cloth', R, { S: [w / W, h / W], Z: ((seed || 1) % 97) / 97 }, m)); E.drop(m); lap('封面'); await rest();
  E.desk = E.into(E.blank(...E.size), ...E.size, (R) => E.once(TIN, 'tin', R, { S: [1, sh / sw], Z: (seed % 97) / 97, uC: tone.desk })); { const cw = 512, ch = Math.round(cw * H * 2 / W); E.patch = E.into(E.blank(cw, ch), cw, ch, (R) => E.once(CREASE, 'crease', R, { S: [1, H * 2 / W] })); } lap('桌面'); await rest();

  // 照片、胶带、回形针。n 记着随机数用到第几个，放大重画时裂纹还在原处
  let n = 0; const R0 = random(seed + 9), R = () => { n += 1; return R0(); };
  photos.forEach((im, i) => { const q = at[i], a = q.w * W, b = q.q * W, from = n, draw = (D, r) => P.old(photo(make, tone.print, W, D, im, a, b), W, D, r); B.cards.push({ c: draw(k, R), id: 'photo' + i, name: '照片', print: 1, x: q.x * W, y: q.y * W, w: a, h: b, r: q.r * RAD, t: 1400 + i * 170, big: (D) => { const r = random(seed + 9); for (let j = 0; j < from; j++) r(); return draw(D, r); } }); });
  const pin = (o, of, a, b, r, t) => B.cards.push({ c: o.c, of, x: a * W, y: b * W, w: o.w, h: o.h, r: r * RAD, t });
  const corner = (q, sx, sy) => { const c = Math.cos(q.r * RAD), n = Math.sin(q.r * RAD), a = sx * (q.w / 2 - .02), b = sy * (q.q / 2 - .03); return [q.x + a * c - b * n, q.y + a * n + b * c]; };
  if (photos[0]) { const q = at[0], m = alone ? [corner(q, -1, -1), corner(q, 1, 1)] : [[q.x - .170, q.y - .217], [q.x + .178, q.y + .233]]; pin(P.tape(make, k, W * .150, W * .046, R), 'photo0', ...m[0], -44, 1700); pin(P.tape(make, k, W * .140, W * .046, R), 'photo0', ...m[1], -40, 1770); }
  if (photos[1]) pin(P.clip(make, W, k), 'photo1', SHOT[1].x - .110, SHOT[1].y - .222, 2, 1850);
  if (sticker) B.cards.push(stick(B, sticker, photos.length < 2 && !alone && !one));
  lap('照片');
}

// 前面第 i 个跨页：两面各画一张透明的墨，正片叠到纸上。k 比页面密几倍
async function stops(E, B, { trip, pages }, i, k) {
  const { g } = E, { Z: { W, H }, make, rest, lap, seed } = B, w = Math.round(W * k), h = Math.round(H * k), ink = [], count = (p) => (!p || p.up.kind ? 0 : p.up.wide ? 1 : p.up.stops.length + p.down.stops.length), nth = pages.slice(0, i).reduce((n, p) => n + count(p), 0), face = (up) => pages[i][up ? 'up' : 'down'], plain = (up) => !face(up).kind && face(up).stops.every((s) => !s.image);
  try {
    for (const up of [1, 0]) {
      const c = make(w, h), x = c.getContext('2d'); try { x.scale(w / W, h / H); const o = { up, odd: !!((i * 2 + (up ? 0 : 1)) % 2), seed: seed + i * 53 + up * 19, nth: nth + (up || pages[i].up.wide || pages[i].up.kind ? 0 : pages[i].up.stops.length), date: trip.date, route: trip.route, make, rest, k, note: noted(face(up)) }; if (face(up).kind) await paintTail(x, { W, H }, face(up), up, o); else await paintStop(x, { W, H }, face(up), o); ink.push(E.tex(c)); } finally { freeCanvas(c); } lap('各站'); await rest();
    }
    return E.into(E.blank(w, h * 2), w, h * 2, (to) => { [1, 0].forEach((up, n) => E.quad((plain(up) && E.raw) || E.clean, to, [0, n * h, w, h], 1, [0, n / 2, 1, .5])); g.enable(g.BLEND); g.blendFuncSeparate(g.DST_COLOR, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE); ink.forEach((t, n) => E.quad(t, to, [0, n * h, w, h])); });
  } finally { ink.forEach(E.drop); }
}
// 清点那一跨页的纸：结局那句话印在下半页；没有东西也没有图，上半页盖满这一路的章。没有那句话就喷日期和主题名
async function closingPage(E, B, { trip, said, blank, names }, say) {
  const { Z: { W, H }, k, make, rest, seed } = B;
  const w = Math.round(W * k), h = Math.round(H * k), ink = (n) => { const c = make(w, h), x = c.getContext('2d'); x.scale(w / W, h / H); return [c, x]; }; let top = null;
  if (blank) { const [c, x] = ink(); await paintSeals(x, { W, H }, names, { W, k, seed: seed + 23, date: trip.date, route: trip.route, make, rest }); top = E.tex(c); await rest(); }
  const [c, x] = ink(); if (said) BAG.words(x, said, say, W); else BAG.sign(x, trip.date, trip.route, say, W, seed + 8);
  const t = E.tex(c), p = E.into(E.blank(w, h * 2), w, h * 2, (to) => { E.quad(E.clean, to, [0, 0, w, h * 2]); E.over(); if (top) E.quad(top, to, [0, 0, w, h]); E.quad(t, to, [0, h, w, h]); }); [t, top].forEach((v) => v && E.drop(v)); return p;
}

/* ---------- 动作 ----------
   掀的那条曲线自己的钟：UP 起掀，布从外沿先起来，立起来时沉一下，再翻过去，外沿慢半拍；FLAT 中缝落平，外沿跟着拍下去；照片、胶带、回形针一样一样按上去；提灯最后停正 */
const UP = 400, HALF = 790, FLAT = 1100, STOP = 2560, SU = (1490 - UP) / (STOP - UP), CU = (1396 - UP) / (STOP - UP);
const sway = (s) => { const e = Math.pow(1 - cl(s / 3500), 1.5), w = s / 1000 * 6.28 / 1.25; return [Math.sin(w + .5) * .62 * e, Math.cos(w * .93 + 1.1) * .20 * e]; };
const REST = { q: 1, v: 1, sweep: .36, shine: .16, rain: 0, sw: [0, 0], beam: [9, 0], ink: [1, 0, 0, 1], bend: 0, curl: 0, t: 1e9 }, BARE = [0, 0, 0, 0];
function lift(u) {
  const s = mx(UP, STOP, u), d = Math.max(0, s - FLAT), e = 1 - sm(.75, 1, u); let q, b = 0;
  if (s < HALF) { const n = cl((s - UP) / (HALF - UP)); q = .58 * (n < .5 ? 2 * n * n : 1 - 1.4 * (1 - n) * (1 - n) - .3 * (1 - n)); b = -20 * Math.sin(Math.PI * cl((s - UP) / 130)); } else if (s < FLAT) { const n = (s - HALF) / (FLAT - HALF); q = .58 + .42 * (.32 * n + .68 * Math.pow(n, 2.2)); } else q = 1 - .035 * Math.abs(Math.sin(d / 95 * 1.5708)) * Math.exp(-d / 90) * (d < 380 ? 1 : 0);
  const a = mx(180, 7, q); if (s > UP + 130) b = Math.min(88 * sm(UP + 130, HALF - 40, s) * (1 - sm(FLAT - 130, FLAT + 80, s)), 176 - a);
  return { q, v: sm(0, 1, (s - UP + 40 * cl((s - UP) / 120)) / (FLAT - UP)) + (d ? .016 * Math.sin(d / 38) * Math.exp(-d / 80) : 0), sw: sway(s).map((v) => v * e), beam: REST.beam, bend: b * RAD, curl: b > 0 ? b : 0, t: s, ink: BARE };
}
const lifted = (t, H = 220, n) => M.unfold(t, lift, SU, CU, H, n);
// 提灯：被震一下，晃几下停住，段末正好回到原位
const swing = (t, a, b, s) => { if (t <= a || t >= b) return [0, 0]; const u = (t - a) / (b - a), e = Math.pow(1 - u, 1.6) * sm(0, .12, u) * s, w = (t - a) / 1000 * 6.28 / .82; return [Math.sin(w) * .5 * e, Math.sin(w * .9 + .6) * .18 * e]; };
// 盖下去：抬走那一刻墨边还是齐的，往外洇，再慢慢干
function press(t, o, p, { Z: { W } }) {
  return { ...o, rm: 1.16 / 3, sw: swing(t, PRESS.hit, 1680, .9), ink: p < 0 ? BARE : p >= 890 ? REST.ink : [.12 + .87 * (1 - Math.pow(1 - cl((p - 60) / 640), 2)), 1 - sm(380, 890, p), Math.exp(-Math.max(0, p - 130) / 170), 1], rg: p < 0 ? 0 : SEAL.r * W * mx(1 / 3, 1.35, seg(p, 60, 360, (u) => 1 - (1 - u) * (1 - u))), mv: { ...o.mv, y: o.mv.y * 1.5, x: p > 0 ? 2.4 * Math.exp(-p / 70) * Math.sin(p / 15) : 0 } };
}
function tune(o, H) {
  if (!(o.q < 1 && o.q > 0)) return o;
  /* 合上时软布面外沿慢半拍才跟过来；露在外面的照片边，趁甩起来那一下收掉 */ const b = -Math.min(o.a - 3, 58 * Math.sin(Math.PI * cl(1 - o.q))) * (1 - sm(120, 168, o.a));
  return { ...o, bend: b * RAD, curl: b < -1 && o.a < 100 ? 1 : 0, drop: [0, 1, 2].map(() => [0, 1 - sm(42, 78, o.a)]), leaf: { ...o.leaf, k: -b * RAD / H } };
}

/* 每帧的灯：影子、折痕、墨都跟着提灯走 */
const landed = (o, c) => cl((o.t - c.t) / 170);
function light(o, B) {
  const { W, H } = B.Z, lx = -.78 + o.sw[0], ly = -1.05 + o.sw[1], uA = new Float32Array(8), a = mx(180, 7, o.q) * RAD + o.bend * .6;
  B.cards.filter((c) => c.print).forEach((c, i) => { const u = landed(o, c); if (u > 0) { const g = 1 + (1 - u) * .5; uA.set([c.x - W / 2 + (1 - u) * W * .06, c.y + (1 - u) * W * .10, c.w / 2 * g, c.h / 2 * g], i * 4); } });
  return { ...(o.bend ? { uO: [Math.cos(a), Math.sin(a), sm(.62, 1, o.q), 1 - sm(.93, 1, o.q)] } : {}), uRg: o.rg == null ? 1e5 : o.rg, uRm: o.rm || 1, uBeam: o.beam, uBd: o.bend, uBk: o.curl > 0 ? 1 : 0, uInk: o.leaves && o.low ? REST.ink : o.ink, uPt: B.pt, uSt: [(SEAL.x - .5) * W, SEAL.y * H, SEAL.r * W], uLamp: [lx, ly, 1.42], uS: [-lx / .78, -ly / 1.05], uA };
}
// 贴上去的一样东西：从手里落下来，拍到纸上。没到就不画
function card(c, i, o, u, B) {
  const n = landed(o, c); if (n <= 0) return null; if (n >= 1) return {};
  const e = 1 - n * n, { W } = B.Z, s = 1 + e * .42, M = u.uM, p = [c.x - W / 2, c.y * u.uF[1], -c.y * u.uF[2]], r = [0, 1].map((j) => (M[j] * p[0] + M[3 + j] * p[1] + M[6 + j] * p[2]) * u.uV[3]);
  return { uFd: cl(n * 4), uV: [u.uV[0], u.uV[1], u.uV[2], u.uV[3] * s], uC: [u.uC[0] - r[0] * (s - 1), u.uC[1] - r[1] * (s - 1) + e * W * .05] };
}

// 灰：章砸下来，边上溅起一点。每一粒在哪只跟 t 有关。落到桌上、合上时的灰在桌面着色器里
function puffs({ seed, spot }) { const N = random(seed + 31), L = []; for (let i = 0; i < 60; i++) { const n = N() * 6.283, [x, y] = spot(Math.cos(n) * .36, Math.sin(n) * .36), big = i < 12; L.push({ x, y, a: n, v: big ? 26 : 18 + N() * N() * 80, r: big ? 13 + N() * 16 : .4 + N() * N() * 1.4, big, l: 300 + N() * 560, w: N() * 9, g: 8 + N() * 36, k: N() }); } return L; }
function dust(name, t, B) {
  const L = [], u = t - PRESS.hit; if (name !== 'press' || u <= 0 || u >= 900) return L; if (!B.puffs) B.puffs = puffs(B);
  B.puffs.forEach((p) => { const n = u / p.l; if (n >= 1) return; const s = p.v * (1 - Math.exp(-u / 210)), f = u / 1000, a = Math.pow(1 - n, 1.4) * cl(u / 45), x = p.x + Math.cos(p.a) * s + Math.sin(f * 2.4 + p.w) * 5 * f, y = p.y + Math.sin(p.a) * s + p.g * f * f - 8 * f; L.push(p.big ? { x, y, r: p.r * (1 + n * 1.5), q: 1, a: a * .17, big: 1, hot: 0, w: 0 } : { x, y, r: p.r, q: .5 + .5 * Math.abs(Math.cos(f * 7 + p.w)), a: a * (.45 + .5 * p.k), big: 0, hot: p.k > .8 ? 1 : 0, w: p.w }); });
  return L;
}

// 什么时候给手感：封面掀到底，每张翻过去，照片按上去
const press1 = (s) => Math.round(mx(PASS.rest[0], PASS.rest[1], ((s - UP) / (STOP - UP) - CU) / (1 - CU)));
const cues = (n) => [[PASS.cover[1] - 60, 'snap'], ...(n ? PASS.flip.slice(-n) : []).map(([a, d]) => [Math.round(a + d * .92), 'tick']), [press1(1570), 'tick'], [press1(1740), 'tick']];
const X = { fs: FS, soft: 1, tone, SH: tone.shell, PG: tone.block, shade: tone.shade, shadeStops: tone.shadeStops, REST, light, card, press, dust, tool: P.stamper, stub: P.plaque, calm: Infinity };

/* 一本。书怎么画、章、灰都用 print-gl 的；这里把每一刻摆成一帧交给它：它的 pass 那一段照 X.open 给的样子画一帧，now.o 就是那一帧。
   减弱动态：没有飞、翻、落，直接是盖好的、清点好的样子，背景不动；合上那一段先暗下去，再把票亮出来 */
const TURN = [[TALLY.flip[0][0], 1040]];   // 预演只翻一次，落定时按实际插页数取清点页
const MOST = 4;   // 前面的跨页最多几个同时在显卡里
const THRIFT = { slow: 24, run: 12, most: 1 };   // 1 桌面画小一号、雨少两层、灰粗一点
const NONE = new Float32Array(8), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
// 清点要的几样。没有东西放各站的图，图也没有就盖满这一路的章（那条线一本书只印一次，在盖章那一页）
function tallied({ trip, pages = [], line, items = [], clues = [], said = '' }) {
  const names = (trip.stops || []).map((s) => s.name).filter(Boolean), l = line || { names: names.length ? names : [trip.to || trip.from || trip.route || trip.date], image: null }, pics = [], add = (im) => { if (im && !pics.includes(im)) pics.push(im); };
  pages.forEach((p) => [...p.up.stops, ...(p.up.wide ? [] : p.down.stops)].forEach((s) => add(s.image))); add(l.image);
  return { line: l, names: names.length ? names : l.names, items: items.slice(0, 12), stubs: items.length ? [] : pics.slice(0, 12), clue: clues[clues.length - 1] || '', dice: trip.dice.slice(0, 3), said, blank: !items.length && !pics.length};
}
// 让帧：备书的时候干够 SPARE 毫秒才真让，零碎的小步并在一格里，总时间不因为步子多而变长。备好以后步步都让：手里拿着纸的时候外面靠它停住
const SPARE = 12;
const open = (o) => guard(o, async (q) => {
  let t = Date.now(), done = false; const rest = async () => { if (!done && Date.now() - t < SPARE && (!q.alive || q.alive())) return; await q.rest(); t = Date.now(); };
  const b = await start({ ...q, rest }); done = true; return b;
});
async function start(o) {
  const tail = o.tail || [], last = () => tail.length + 1, now = { o: null, bg: {}, all: [], pins: [], hid: 0, bare: false }, pages = o.pages || [], S = pages.length, N = Math.min(S, MOST), pg = new Map(), live = !o.backdrop, { gl } = o; let E, B, Z, F, box, dead = false, lite = false, kept = '', snap = null, low = null;
  // 书里的编号从盖章那一跨页算起：前面几个是负的，0 盖章，往后是 tail 那几个，last() 清点。对外从书的第一张算（BOOK.md），差 S
  const t = tallied(o), k0 = Math.min(o.dpr, 1.5);
  const base = await book({ ...o, photos: [], backdrop: o.backdrop || (() => {}) }, { ...X, cues: cues(N), open: () => now.o,
    async paint(e, b, q) {
      E = e; B = b; B.last = last; ({ Z, F } = b); await paint(E, B, { ...q, photos: o.photos.slice(0, 2), line: t.line });
      for (let i = S - N; i < S; i += 1) pg.set(i - S, { t: await stops(E, B, { trip: q.trip, pages }, i, k0), k: k0, was: seen(i) });
      if (o.here) pg.set(0, { t: await stops(E, B, { trip: q.trip, pages: book_() }, S, kf()), k: kf(), was: seen(S) });
      box = await BAG.pack(t, { W: Z.W, H: Z.H, k: B.S * 1.5, make: B.make, rest: B.rest, seed: B.seed }); const p = await closingPage(E, B, { ...t, trip: q.trip }, box.say); pg.set('end', { t: p }); B.lap('清点'); await B.rest();
      gl.useProgram(E.P.page.p); gl.uniform1i(gl.getUniformLocation(E.P.page.p, 'uSn'), 3);
      const raw = now.raw = E.draw; E.draw = (k, m, u, t) => {
        if (k === 'card' && (now.bare || (u.uF[0] < 0 && u.uLf[2] < .5 && upper() !== 0))) return;   // 照片贴在盖章那一页，前面几页翻开时没有
        u.uLt = lite ? 1 : 0;
        if (k === 'desk' && live) { if (now.calm && now.calm.skip) return; E.over(); const n = { ...u, ...now.bg }; now.last = [m, n, lite]; if (lite) small((R) => raw(k, m, { ...n, uZ: R }, E.desk)); else raw(k, m, n, E.desk); return; }
        if (k !== 'page') { raw(k, m, k === 'card' && u.uLf[2] > .5 && now.pins.some((q) => q.t === t) ? { ...u, uD: [0, 0, -12] } : u, t); return; }
        const under = !u.uF_low && u.uLf[2] < .5 && covered();
        raw(k, m, { ...u, ...worn(u), uHid: under ? 1 : now.hid }, sheet(u, t));
      };
    },
    bag: (list) => { list.forEach((q) => freeCanvas(q.c)); return box.list; },
    tune(name, t, q) { if (q.lay && !now.all.length) now.all = q.lay; if (name !== 'home') return q; const v = { ...tune(q, Z.H), lay: q.lay, mv: aim(q) }; if (v.leaves) { v.up = Math.min(0, v.low); v.leaves = v.leaves.filter((l) => l.i >= 0).map((l) => ({ ...l, k: v.leaf.k })); now.o = v; } return v; },
  });
  // 轻一档：桌面先画成小一号的，再铺满。书、章、票不动
  function lowly() {
    if (!low) { const R = E.size.map((v) => Math.round(v * .6)), t = E.blank(...R), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); low = { R, t, f }; }
  }
  function small(run) {
    lowly();
    gl.bindFramebuffer(gl.FRAMEBUFFER, low.f); gl.viewport(0, 0, ...low.R); run(low.R); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, ...E.size); E.quad(low.t, E.size, [0, 0, ...E.size]);
  }
  // 上页是不是整个被翻过去的纸盖着
  function covered() { const f = now.o; return !!f && !!((f.leaves && f.leaves[0] && f.leaves[0].rest) || (f.leaf && f.leaf.t === TOP)); }
  // 上页、下页、半空那张的两面，各是第几个跨页
  const upper = () => (now.o && now.o.up != null ? now.o.up : 0);
  const which = (u, t) => { const f = now.o; if (u.uLf[2] > .5) return (f && f.leaves ? f.leaves.find((q) => q.t * RAD === u.uLf[0] && q.k === u.uLf[1]).i : 0) + (u.uWt[2] > 0 ? 0 : 1); return u.uF_low ? (f && f.leaves ? f.low : t === E.sheet ? 0 : 1) : upper(); };
  function sheet(u, t) { const n = which(u, t), p = pg.get(n === last() ? 'end' : n); return n || o.here ? (p ? p.t : E.clean) : E.sheet; }
  // 照片的影子只落在盖章那一页，翻的时候跟着纸走；半空那张的影子落在上页
  function worn(u) { const n = which(u), f = now.o, leaf = u.uLf[2] > .5; if (leaf) return n === 0 && u.uWt[2] < 0 && f && f.pins ? { uA: B.shadows, uO: [0, 0, 1, 0] } : null; return u.uF_low ? null : { ...(n ? { uA: NONE } : null), ...(f && f.shade ? { uLs: f.shade } : null) }; }
  // 翻到头躺着的那张要是在盖章那一页前面，它就是上页：不另画一张
  function open1(f, pins) { if (!f.leaves) return f; const top = f.leaves.find((l) => l.rest), up = top ? Math.min(0, top.i + 1) : f.first || 0; return { ...f, up, pins, leaves: f.leaves.filter((l) => !l.rest || l.i >= 0) }; }
  // 合上以后退到票夹那张票的背后：位置照票夹那一页现在画的
  function aim({ mv, go }) { const a = ticket(Z.sw, Z.sh), k = M.card(Z.sw, Z.sh), s0 = mx(1, a.w / Z.sw, go), s = mx(1, k.w / Z.sw, go), y = (c, q) => (c.y + c.h * .40 - Z.sh / 2 - F.shut[1] * q) * go; return { x: (k.x + k.w / 2 - Z.sw / 2 - F.shut[0]) * go, y: mv.y - y(a, s0) + y(k, s), k: mv.k / s0 * s }; }
  const back = (clk, land, shut, br) => { now.bg = { uBg: [land == null ? -1 : land / 1000, shut == null ? -1 : shut / 1000, clk / 1000 % 3600, o.still ? 0 : 1], uBr: [Z.sw, Z.sh, br || 0, F.title + 13] }; };
  const show = (q) => { now.o = q; base.scene('pass', PASS.ms); now.o = null; };
  // 书停着不动、只有桌面在动：先不带贴上去的东西画一遍抄下来，之后书里头照抄，每帧只算桌面和书边。画出来和不抄的一样
  const keep = (key, run, bare = run) => {
    if (kept !== key) { now.bare = true; bare(); now.bare = false; if (!snap) snap = E.blank(1, 1); E.bind(3, snap); gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, ...E.size, 0); kept = key; }
    E.bind(3, snap); now.hid = 2; run(); now.hid = 0;
  };
  const wait = () => show(press(0, { mv: { x: 0, y: 0, k: 1 } }, -1, B));   // 等盖章和章还没碰到纸，书是同一个样子
  const card = lifter(gl, Z, o.make, o.ticket, o.dpr), ms = TIMES.long('survival', o.still); if (card) o.keep(card.off); o.lap('票'); await o.rest();
  if (live && !o.still && !o.once) { const r = now.rest = resting(E, Z, () => now.last, (m, u) => now.raw('desk', m, u, E.desk), () => { lowly(); return low; }); o.keep(r.off); now.calm = createCalm(gl, { size: E.size, desk: r.desk, ready: r.ready, settle: r.settle }); o.keep(now.calm.off); await o.rest(); }
  const arrive = (t, al) => { if (card) card.wall(t, al); if (card && t >= HOME.rise[0]) { const r = M.rise(t, Z.sw, Z.sh); card.draw({ y: r.y, rz: r.rz, s: 1 }, al); } };
  const shot = (p) => { if (dead) return; kept = ''; back(p.clock == null ? TIMES.from.home : p.clock, 1e6); const q = open1({ ...p, first: -S, low: p.low - S, leaves: (p.leaves || []).map((l) => ({ ...l, i: l.i - S })) }, 1); show({ a: q.a, low: q.low, leaves: q.leaves, up: q.up, pins: 1, cast: q.cast, shade: q.shade, hide: p.hide && (p.hide.id || p.hide), lay: [...lying(now.all, p.items == null || p.items === Infinity ? TALLY.ms : p.items), ...now.pins], glow: p.glow }); };
  // 停在第 at 个跨页的样子（从书的第一张数），不给就是清点
  const stay = ({ at = S + last(), items } = {}, clock = 0) => shot({ a: LIFT, low: at, leaves: at ? [{ i: at - 1, t: TOP, k: 0, tw: 0, rest: true }] : [], cast: [0, 1, 0], shade: [0, 1, 0], clock, items });
  const scene = (name, at, clock = TIMES.from[name] + at, where) => {
    if (dead) return;
    const t = Math.min(at, ms[name]), done = { low: last(), leaves: [{ i: last() - 1, t: TOP, k: 0, rest: true }] };
    if (o.still) {
      const u = t / (ms.home / 2); if (name !== 'home' || u < 1) { if (name === 'pass' || name === 'press') { back(0, 1e6); show({}); } else stay(name === 'home' ? where : undefined, 0); if (name === 'home' && card) card.veil(cl(u)); return; } back(0, 1e6);
      base.scene('home', HOME.gone); arrive(HOME.ms, cl(u - 1)); return;
    }
    if (name === 'home' && t <= 0) { stay(where, clock); return; }
    if (name === 'pass') { const g = t - PASS.land, f = t < PASS.open[0] ? { ...lift(0), t: -1e9, ...M.air(t, Z, F) } : open1({ ...lifted(t, Z.H, N), first: -N }); back(clock, g > 0 ? g : null); if (t < PASS.ms) { kept = ''; show(f); } else keep('wait', () => show(f), wait); return; }
    if (name === 'home') { kept = ''; back(clock, 1e6, t > HOME.shut ? t - HOME.shut : null, seg(t, ...HOME.breath)); base.scene(name, t, { ...where, at: where ? where.at - S : last(), first: -S }); now.o = null; arrive(t); return; }
    back(clock, 1e6);
    if (name === 'press') { if (t < PRESS.hit) keep('wait', () => base.scene(name, t), wait); else { kept = ''; base.scene(name, t); } return; }
    if (t <= TALLY.turn[0]) show({});
    else if (t < TALLY.turn[1]) show(open1(M.riffle(t, TURN, 0, Z.H)));
    else { const run = () => show({ ...done, lay: lying(now.all, t), sw: swing(t, TALLY.turn[1], TALLY.turn[1] + 1500, .35) }); if (t >= TALLY.turn[1] + 1500) { keep('tally', run); return; } run(); }
    kept = '';
  };
  // 前面第 i 个跨页（上下两面）画成最密的那一份。图换过、还没画、只有开场用的半张的才画；画到一半被放掉就不要了
  const busy = new Map();
  function kf() { return Math.min(B.k, B.S * 1.6); }
  async function load(i) {
    if (dead || !book_()[i]) return; const id = i - S, old = pg.get(id), was = seen(i); if (old && old.k === kf() && same(old.was, was)) return; const me = {}; busy.set(i, me);
    const t_ = await stops(E, B, { trip: o.trip, pages: book_() }, i, kf()); if (dead || busy.get(i) !== me) { if (!dead) E.drop(t_); return; }
    busy.delete(i); const had = pg.get(id); if (had) E.drop(had.t); pg.set(id, { t: t_, k: kf(), was }); kept = '';
  }
  // 清点那一页换一句结局：纸和东西都重来
  const again = async (said) => { let d = null; const done_ = await base.again(async () => { const q = { ...t, said }; const b = await BAG.pack(q, { W: Z.W, H: Z.H, k: B.S * 1.5, make: B.make, rest: B.rest, seed: B.seed }); d = await closingPage(E, B, { ...q, trip: o.trip }, b.say); box = b; }); E.drop(pg.get('end').t); pg.set('end', { t: d }); now.all = done_; kept = ''; };
  function drop(i) { busy.delete(i); const p = pg.get(i - S); if (!p || dead) return; E.drop(p.t); pg.delete(i - S); kept = ''; }
  function book_() { return [...pages, o.here || null, ...tail]; }
  function seen(i) { const p = book_()[i]; return [p.up, p.down].flatMap(shown); }
  // 翻开以前的几页时，照片跟着盖章那一页的上半页一起走
  B.shadows = new Float32Array(8); B.cards.filter((c) => c.print).forEach((c, i) => B.shadows.set([c.x - Z.W / 2, c.y, c.w / 2, c.h / 2], i * 4)); now.pins = E.cards.map((c) => ({ id: c.id, of: c.of, s: 0, up: 1, m: c.m, t: c.tx, on: 1, lift: 0 }));
  if (!o.here && pages.every((p) => [...p.up.stops, ...p.down.stops].every((s) => s.image))) { E.drop(E.raw); E.raw = null; }
  back(0, 1e6); base.scene('home', 0);   // 先要一次清点的东西，顺便把着色器在显卡上热一遍
  scene('pass', 0);                        // 屏幕上留下的是空桌面，不会闪出摊开的书
  return {
    ...base, ms, calm: now.calm && now.calm.frame, cues: o.still ? { pass: [], press: [], tally: [], home: [] } : { ...base.cues, tally: TURN.map(([a, d]) => [Math.round(a + d * .92), 'tick']), home: [[HOME.shut, 'snap'], [HOME.rise[1], 'tick']] }, scene,
    get level() { return lite ? 1 : 0; }, set level(n) { if (!!n !== lite) { lite = !!n; kept = ''; } }, pace: pacer({ ...THRIFT, get: () => (lite ? 1 : 0), set: () => { lite = true; kept = ''; } }),
    shot,
    sheets: S, load, drop, again,
    get things() { return base.things.map((q) => { const v = box.list.find((n) => n.id === q.id); return { ...q, s: q.s + S, name: v ? v.name : q.name }; }); },
    async lift(id) { const v = box.list.find((q) => q.id === id && !q.of); if (!v) return base.lift(id); return { canvas: await box.big(id, Math.min(1000 / v.w, MAX_SIDE / Math.max(v.w, v.h))), w: v.w, h: v.h }; },
    off: () => { if (dead) return; dead = true; if (now.calm) { now.calm.off(); now.rest.off(); } if (low) gl.deleteFramebuffer(low.f); if (card) card.off(); base.off(); },
  };
}

module.exports = { open, at: lifted };
