// 护照 · 纸本：淡虹彩的纸、扭索花、木柄邮戳。接法见 BOOK.md。书、章、清点、时刻在 print-gl.js，这里只有它自己的纸、光和动作。
// 从网页 book.js（efa680f8）搬来，掀开和合上照 finale/book-scene 的新时刻，不碰 wx
const { SEAL, SHOT, RAD, clamp: cl, mix: mx, smooth: sm, random } = require('./kit.js');
const { pass: PASS, press: PRESS, tally: TALLY } = require('./times.js');
const { book, seg, slope, print: { photo, stick } } = require('./print-gl.js');
const { FS, FIELD } = require('./paper-gl.js');
const P = require('./paper-paint.js');
const { draw: seal } = require('./stamp.js');
const { MAX_SIDE } = require('../../core/canvas.js');
const tone = require('../../skins/passport-paper.js');

async function paint(E, B, { trip, sticker }) {
  const { g } = E, { Z: { W, H, E: rim, sw, sh }, k, S, seed, make, rest, lap, photos } = B, kk = Math.min(k, MAX_SIDE / W), w = Math.round(W * k), h = Math.round(H * 2 * k), half = (i) => [0, i * h / 2, w, h / 2];
  const layer = (up, run) => { const c = make(W * kk, H * kk), x = c.getContext('2d'); x.setTransform(kk, 0, 0, kk, 0, up ? H * kk : 0); run(x, up); return E.tex(c); }, pair = (run) => [1, 0].map((up) => layer(up, run));
  const base = E.tex(P.paper(make, W, H)), lines = pair((x) => { x.strokeStyle = P.waveInk(x, W, H); P.waves(x, W, H, S, random(seed + 7)); }); lap('纸和底线'); await rest();
  const art = pair((x, up) => { if (!up) P.bloom(x, W, H, S); P.marks(x, W, H, P.busy(W, H)); }), icons = pair((x) => P.marks(x, W, H)); lap('扭索和图标'); await rest();
  const ink = layer(0, (x) => P.letters(x, W, H, trip, S)), ring = layer(0, (x) => P.ghost(x, W, H)), z = SEAL.r * 2 * W / .96, mark = (color) => { const s = make(z * k, z * k); seal(s, { stop: trip.to || trip.from, date: trip.date, route: trip.route, ink: color, seed }); return s; }, stamp = E.tex(mark(tone.ink)); lap('字和印'); await rest();
  // 一页纸：底线、花、图标正片叠底，再盖印，再是字
  const sheet = (prints, run) => E.into(E.blank(w, h), w, h, (R) => { E.quad(base, R, [0, 0, w, h]); g.enable(g.BLEND); g.blendFuncSeparate(g.DST_COLOR, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE); prints.forEach((L) => L.forEach((t, i) => E.quad(t, R, half(i)))); E.over(); if (run) run(R); });
  // 没盖印的那一小块另存一份，盖下去才换成盖好的
  const r = SEAL.r * W * 1.32 * k, a = Math.max(0, Math.floor(SEAL.x * W * k - r)), b = Math.floor((H + SEAL.y * H) * k - r), n = Math.ceil(r * 2), m = Math.min(n, w - a), l = Math.min(n, h - b); B.pt = [a / w, b / h, m / w, l / h];
  E.sheet = sheet([lines, art], (R) => { E.patch = E.blank(1, 1); E.bind(0, E.patch); g.copyTexImage2D(g.TEXTURE_2D, 0, g.RGBA, a, b, m, l, 0); E.quad(stamp, R, [(SEAL.x * W - z / 2) * k, (H + SEAL.y * H - z / 2) * k, z * k, z * k]); E.quad(ink, R, half(1)); });
  E.into(E.patch, m, l, (R) => { E.over(); [ring, ink].forEach((t) => E.quad(t, R, [-a, h / 2 - b, w, h / 2])); });
  E.clean = sheet([lines, icons]); [base, stamp, ink, ring, ...lines, ...art, ...icons].forEach(E.drop); lap('两张纸'); await rest();
  /* 光扫过去时会亮起彩色的线：扭索和底线；绿色那层是印，刚盖上去的墨是湿的，光要认得出哪儿有墨 */
  { const f = Math.min(k * .75, MAX_SIDE / (H * 2)), c = make(W * f, H * 2 * f), x = c.getContext('2d'); x.fillStyle = tone.solid; x.fillRect(0, 0, c.width, c.height); x.setTransform(f, 0, 0, f, 0, H * f); x.strokeStyle = tone.foilLine; P.waves(x, W, H, S, random(seed + 7)); P.rose(x, P.flower(W, H), S, tone.foilRose); x.globalCompositeOperation = 'lighter'; const s = mark(tone.foilSeal); x.drawImage(s, SEAL.x * W - z / 2, SEAL.y * H - z / 2, z, z); s.width = s.height = 1; E.fo = E.tex(c); } lap('闪线'); await rest();
  E.front = E.tex(P.cover(make, W, H, rim, Math.min(k, MAX_SIDE / (W + rim * 2)), S, trip.date.slice(0, 4), random(seed + 3))); lap('封面'); await rest();
  const rings = E.tex(P.contours(make, sw, sh, Math.min(E.size[0] / sw, MAX_SIDE / Math.max(sw, sh)), seed)); E.desk = E.into(E.blank(...E.size), ...E.size, (R) => { E.once(FIELD, 'field', R, { uC: tone.desk }); E.over(); E.quad(rings, R, [0, 0, ...E.size]); }); E.drop(rings); lap('桌面'); await rest();
  photos.forEach((im, i) => { const q = SHOT[i], pw = q.w * W, ph = q.q * W, big = (D) => photo(make, tone.print, W, D, im, pw, ph); B.cards.push({ c: big(k), id: 'photo' + i, name: '照片', print: 1, x: q.x * W, y: q.y * W, w: pw, h: ph, r: q.r * RAD, big }); });
  if (sticker) B.cards.push(stick(B, sticker)); lap('照片');
}

/* ---------- 动作 ----------
   光一来就扫过封面，同时往上翻；照片一张接一张落到纸上；一道亮带从左上走到右下，过到哪里花和底线就亮起彩色。
   自己的钟，前 END 毫秒摊在 times.js 的 open 里，最后一点收尾走到 pass 完 */
const REST = { q: 1, v: 1, sweep: .36, shine: .34, rain: .15, flash: 9 }, OPEN = [120, 1080], DROP = [960, 1110, 1300], FLASH = [1500, 2450], END = 2350;
const clock = (t) => (t - PASS.open[0]) / (PASS.open[1] - PASS.open[0]) * END;
// 落：越落越快，碰到纸轻轻弹一下。[离纸多高, 看不看得见]
const fall = (u) => [u <= 0 ? 1 : u < .66 ? 1 - (u / .66) ** 2 : u < 1 ? .2 * (u - .66) / .34 * (1 - (u - .66) / .34) : 0, sm(0, .16, u)];
function open(t) {
  const s = Math.max(0, clock(t)), q = slope((s - OPEN[0]) / (OPEN[1] - OPEN[0])), v = sm(0, 1, (s - 40) / 1060), k = sm(0, 1, (s - 1050) / 1250), drop = DROP.map((a) => fall((s - a) / 340)), f = cl((s - FLASH[0]) / (FLASH[1] - FLASH[0]));
  return s < 620 ? { q, v, drop, got: 0, sweep: mx(1.35, -.1, cl(s / 620)), shine: .30, rain: .3 } : { q, v, drop, got: 0, sweep: mx(.95, REST.sweep, k), shine: mx(.5, REST.shine, k), rain: mx(.45, REST.rain, k), flash: f > 0 && f < 1 ? mx(.98, -.98, f) : 9, dim: Math.min(1, 4 * f * (1 - f)) };
}
// 抬起来以后墨从章底下洇开，先湿后干。got：洇到离圆心多远，没给就是盖好了
function press(t, o, p, { Z: { W } }) {
  return { ...o, got: p < 0 ? 0 : t < PRESS.gone + 60 ? SEAL.r * W * mx(1 / 3, 1.25, seg(p, 40, 300, (u) => 1 - (1 - u) * (1 - u))) : null, wet: p < 0 ? 0 : 1 - seg(t, 1000, 1660, (u) => (u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2)) };
}
const tune = (name, t, o) => (name === 'home' ? { ...o, sweep: mx(REST.sweep, 1.35 - .9 * o.go, 1 - o.q), rain: mx(REST.rain, .3, 1 - o.q) } : o);
const light = (o, B) => ({ uPt: B.pt, uSe: [(SEAL.x - .5) * B.Z.W, SEAL.y * B.Z.H, o.got == null ? 1e5 : o.got] });

const when = (s) => Math.round(PASS.open[0] + s / END * (PASS.open[1] - PASS.open[0]));
const X = { fs: FS, tone, SH: tone.shell, PG: tone.block, shade: tone.shade, shadeStops: tone.shadeStops, REST, paint, light, open, press, tune, tool: P.stamper, stub: P.perforated, calm: TALLY.turn[1], cues: [[when(OPEN[1]), 'snap'], [when(DROP[0] + 225), 'tick'], [when(DROP[1] + 225), 'tick']] };

module.exports = { open: (o) => book(o, X), at: open, fall };
