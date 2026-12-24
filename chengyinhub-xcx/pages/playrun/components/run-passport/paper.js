// 护照 · 纸本：淡虹彩的纸、扭索花、木柄邮戳。接法见 BOOK.md。书、章、清点、时刻在 print-gl.js，这里只有它自己的纸、光和动作。
// 从网页 book.js（85bab4f3）搬来：飞进来、连翻在 paper-flip.js，会动的绒布在 paper-bg.js，前面盖过章的页和升上来的票在 paper-visa.js。不碰 wx
const { SEAL, SHOT, RAD, clamp: cl, mix: mx, smooth: sm, random, pacer, guard } = require('./kit.js');
const TIMES = require('./times.js');
const { book, seg, slope, TOP, print: { photo, stick } } = require('./print-gl.js');
const { riffle, unfold, flight, END: FLIPPED } = require('./paper-flip.js');
const { uni } = require('./paper-bg.js');
const V = require('./paper-visa.js');
const { slot, lifter } = require('./ticket.js');
const { createCalm } = require('./calm.js');
const { FS, FIELD } = require('./paper-gl.js');
const P = require('./paper-paint.js');
const { draw: seal } = require('./stamp.js');
const { MAX_SIDE } = require('../../core/canvas.js');
const tone = require('../../skins/passport-paper.js');
const { pass: PASS, press: PRESS, tally: TALLY, home: HOME } = TIMES;

async function paint(E, B, { trip, sticker }) {
  const { g } = E, { Z: { W, H, E: rim, sw, sh }, k, S, seed, make, rest, lap, photos } = B, kk = Math.min(k, MAX_SIDE / W), w = Math.round(W * k), h = Math.round(H * 2 * k), half = (i) => [0, i * h / 2, w, h / 2];
  const layer = (up, run) => { const c = make(W * kk, H * kk), x = c.getContext('2d'); x.setTransform(kk, 0, 0, kk, 0, up ? H * kk : 0); run(x, up); return E.tex(c); }, pair = async (run, name) => { const L = []; for (const up of [1, 0]) { L.push(layer(up, run)); lap(name); await rest(); } return L; };
  const base = E.tex(P.paper(make, W, H)); lap('纸'); await rest();
  const lines = await pair((x) => { x.strokeStyle = P.waveInk(x, W, H); P.waves(x, W, H, S, random(seed + 7)); }, '底线');
  const art = await pair((x, up) => { if (!up) P.bloom(x, W, H, S); P.marks(x, W, H, P.busy(W, H)); }, '扭索和图标'), icons = await pair((x) => P.marks(x, W, H), '图标');
  const ink = layer(0, (x) => P.letters(x, W, H, trip, S)), ring = layer(0, (x) => P.ghost(x, W, H)); lap('字'); await rest();
  const z = SEAL.r * 2 * W / .96, mark = async (color) => { const s = make(z * k, z * k); await seal(s, { stop: trip.to || trip.from, date: trip.date, route: trip.route, ink: color, seed }, rest); return s; }, stamp = E.tex(await mark(tone.ink)); lap('印'); await rest();
  // 一页纸：底线、花、图标正片叠底，再盖印，再是字
  const sheet = (prints, run) => E.into(E.blank(w, h), w, h, (R) => { E.quad(base, R, [0, 0, w, h]); g.enable(g.BLEND); g.blendFuncSeparate(g.DST_COLOR, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE); prints.forEach((L) => L.forEach((t, i) => E.quad(t, R, half(i)))); E.over(); if (run) run(R); });
  // 没盖印的那一小块另存一份，盖下去才换成盖好的
  const r = SEAL.r * W * 1.32 * k, a = Math.max(0, Math.floor(SEAL.x * W * k - r)), b = Math.floor((H + SEAL.y * H) * k - r), n = Math.ceil(r * 2), m = Math.min(n, w - a), l = Math.min(n, h - b); B.pt = [a / w, b / h, m / w, l / h];
  E.sheet = sheet([lines, art], (R) => { E.patch = E.blank(1, 1); E.bind(0, E.patch); g.copyTexImage2D(g.TEXTURE_2D, 0, g.RGBA, a, b, m, l, 0); E.quad(stamp, R, [(SEAL.x * W - z / 2) * k, (H + SEAL.y * H - z / 2) * k, z * k, z * k]); E.quad(ink, R, half(1)); });
  E.into(E.patch, m, l, (R) => { E.over(); [ring, ink].forEach((t) => E.quad(t, R, [-a, h / 2 - b, w, h / 2])); });
  E.clean = sheet([lines, icons]); E.w = w; E.h = h; [base, stamp, ink, ring, ...lines, ...art, ...icons].forEach(E.drop); lap('两张纸'); await rest();
  E.pg = await V.pages(E, B, trip, w, h, V.N);
  /* 光扫过去时会亮起彩色的线：扭索和底线；绿色那层是印，刚盖上去的墨是湿的，光要认得出哪儿有墨 */
  { const f = Math.min(k * .75, MAX_SIDE / (H * 2)), c = make(W * f, H * 2 * f), x = c.getContext('2d'); x.fillStyle = tone.solid; x.fillRect(0, 0, c.width, c.height); x.setTransform(f, 0, 0, f, 0, H * f); x.strokeStyle = tone.foilLine; P.waves(x, W, H, S, random(seed + 7)); x.getImageData(0, 0, 1, 1); lap('闪线'); await rest(); P.rose(x, P.flower(W, H), S, tone.foilRose); x.globalCompositeOperation = 'lighter'; lap('闪线'); await rest(); const s = await mark(tone.foilSeal); x.drawImage(s, SEAL.x * W - z / 2, SEAL.y * H - z / 2, z, z); s.width = s.height = 1; E.fo = E.tex(c); } lap('闪线'); await rest();
  E.front = E.tex(await P.cover(make, W, H, rim, Math.min(k, MAX_SIDE / (W + rim * 2)), S, trip.date.slice(0, 4), random(seed + 3), async () => { lap('封面'); await rest(); })); lap('封面'); await rest();
  const rings = E.tex(P.contours(make, sw, sh, Math.min(E.size[0] / sw, MAX_SIDE / Math.max(sw, sh)), seed)); lap('等高线'); await rest(); E.desk = E.into(E.blank(...E.size), ...E.size, (R) => { E.once(FIELD, 'field', R, { uC: tone.desk }); E.over(); E.quad(rings, R, [0, 0, ...E.size]); }); E.drop(rings); lap('桌面'); await rest();
  photos.forEach((im, i) => { const q = SHOT[i], pw = q.w * W, ph = q.q * W, big = (D) => photo(make, tone.print, W, D, im, pw, ph); B.cards.push({ c: big(k), id: 'photo' + i, name: '照片', print: 1, x: q.x * W, y: q.y * W, w: pw, h: ph, r: q.r * RAD, big }); });
  if (sticker) B.cards.push(stick(B, sticker)); lap('照片');
}

/* ---------- 动作 ----------
   光一来就扫过封面，同时往上翻；照片一张接一张落到纸上；一道亮带从左上走到右下，过到哪里花和底线就亮起彩色。
   这条自己的钟是 0～END 毫秒，paper-flip.js 的 unfold 把它摊到 times.js 上，中间插进连翻的六张 */
const REST = { q: 1, v: 1, sweep: .36, shine: .34, rain: .15, flash: 9 }, OPEN = [120, 1080], DROP = [960, 1110, 1300], FLASH = [1500, 2450], END = 2350;
// 落：越落越快，碰到纸轻轻弹一下。[离纸多高, 看不看得见]
const fall = (u) => [u <= 0 ? 1 : u < .66 ? 1 - (u / .66) ** 2 : u < 1 ? .2 * (u - .66) / .34 * (1 - (u - .66) / .34) : 0, sm(0, .16, u)];
function lift(u) {
  const s = u * END, q = slope((s - OPEN[0]) / (OPEN[1] - OPEN[0])), v = sm(0, 1, (s - 40) / 1060), k = sm(0, 1, (s - 1050) / 1250), drop = DROP.map((a) => fall((s - a) / 340)), f = cl((s - FLASH[0]) / (FLASH[1] - FLASH[0]));
  return s < 620 ? { q, v, drop, got: 0, sweep: mx(1.35, -.1, cl(s / 620)), shine: .30, rain: .3 } : { q, v, drop, got: 0, sweep: mx(.95, REST.sweep, k), shine: mx(.5, REST.shine, k), rain: mx(.45, REST.rain, k), flash: f > 0 && f < 1 ? mx(.98, -.98, f) : 9, dim: Math.min(1, 4 * f * (1 - f)) };
}
const lifted = (t, H = 1) => unfold(t, lift, H);
// 抬起来以后墨从章底下洇开，先湿后干。got：洇到离圆心多远，没给就是盖好了
function press(t, o, p, { Z: { W } }) {
  return { ...o, got: p < 0 ? 0 : t < PRESS.gone + 60 ? SEAL.r * W * mx(1 / 3, 1.25, seg(p, 40, 300, (u) => 1 - (1 - u) * (1 - u))) : null, wet: p < 0 ? 0 : 1 - seg(t, 1000, 1660, (u) => (u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2)) };
}
// 往后再翻三张，停在清点那一页
function tally(t, H) { const [a, b] = TALLY.turn; return t <= a ? {} : t < b ? riffle(t, TALLY.flip, 0, H) : { leaf: { t: TOP, k: 0 } }; }
const light = (o, B) => ({ uPt: B.pt, uSe: [(SEAL.x - .5) * B.Z.W, SEAL.y * B.Z.H, o.got == null ? 1e5 : o.got] });

// 掉帧就省，默认全开，用 kit.js 的 pacer。1 不飞绒毛；2 落地不起褶，空中的纸取图粗一点；3 绒布不动，只剩影子
const THRIFT = { slow: 24, run: 8, most: 3 };

const when = (s) => { const u = s / END, c = 955 / END; return Math.round(PASS.rest[0] + (u - c) / (1 - c) * (PASS.rest[1] - PASS.rest[0])); };
const land = (L) => L.map(([a, d]) => [Math.round(a + d * .92), 'tick']);
const X0 = { fs: FS, tone, SH: tone.shell, PG: tone.block, shade: tone.shade, shadeStops: tone.shadeStops, REST, paint, press, tool: P.stamper, stub: P.perforated, calm: Infinity, cues: [[PASS.cover[1], 'snap'], ...land(PASS.flip), [when(DROP[0] + 225), 'tick'], [when(DROP[1] + 225), 'tick']] };

// 同一个 t 和钟，画出来就一模一样。钟等玩家按的时候也接着走，绒布上的光才不停。票在 ticket.js，没给就只剩黑底
const open = (o) => guard(o, start);
async function start(o) {
  let now = {}, flip = null, save = 0;
  const back = o.backdrop || (() => {}), X = {
    ...X0,
    light: (q, B) => ({ ...light(q, B), ...uni(B.Z, { ...now, save }) }),
    open: (late) => { const t = late - PASS.open[0], q = lifted(t, me.B.Z.H); flip = q.leaves ? q : null; return t < PASS.open[0] ? { ...q, ...flight(t, me.B.Z, me.F) } : q; },
    tune: (name, t, q, B) => (name === 'tally' ? tally(t, B.Z.H) : name === 'home' ? { ...q, sweep: mx(REST.sweep, 1.35 - .9 * q.go, 1 - q.q), rain: mx(REST.rain, .3, 1 - q.q) } : q),
    async paint(E, B, a) {
      const { draw } = E; me.E = E; me.B = B; B.moving = !!o.backdrop;
      /* 共用的 shoot 只认两张纸。连翻的时候前面那几页各有各的章，在这里换上 */
      E.draw = (k, m, u, t) => {
        if (k === 'desk') { if (me.calm && me.calm.skip) return; me.last = [m, u, t]; }
        let p = t;
        if (k === 'page' && flip) { const up = u.uF[0] < 0, l = u.uLf[2] && flip.leaves.find((n) => n.t * RAD === u.uLf[0] && n.k === u.uLf[1]), i = l ? l.i + (up ? 1 : 0) : up ? (flip.blank ? 1 : 0) : flip.low; p = i < 0 ? E.pg[i + E.pg.length] : i ? E.clean : E.sheet; }
        draw(k, m, u, p);
      };
      await paint(E, B, a);
    },
  }, me = {};
  const b = await book({ ...o, backdrop: back }, X), { sw, sh } = b.Z, card = lifter(o.gl, b.Z, o.make, o.ticket, o.dpr), k = slot(sw, sh), ms = TIMES.long('paper', o.still); if (card) o.keep(card.off); o.lap('票'); await o.rest();
  if (!o.still && !o.once) { me.calm = createCalm(o.gl, { size: me.E.size, scale: 1 / 4, desk: (clk, R) => { const [m, u, t] = me.last; me.E.draw('desk', m, { ...u, uBg: [u.uBg[0], u.uBg[1], clk / 1000 % 3600, u.uBg[3]], uZ: R }, t); me.last = [m, u, t]; } }); o.keep(me.calm.off); await o.rest(); }
  const up = card && ((t, al) => { if (t >= HOME.rise[0]) card.draw(V.rise(t, sh, k), al); });
  me.F = b.F;
  // 减弱动态：不飞、不翻、绒布不动，直接是每一段最后的样子；合上那一段换成暗下去、票夹亮起来
  const still = (name, t) => {
    now = { still: 1 }; const end = name === 'home' ? 'tally' : name, u = t / (ms.home / 2);
    if (name !== 'home' || u < 1) { b.scene(end, TIMES[end].ms + (end === 'pass' ? PASS.open[0] : 0)); if (name === 'home' && card) card.veil(cl(u)); return; }
    b.scene('home', HOME.gone); if (up) up(HOME.ms, cl(u - 1));
  };
  return {
    ...b,
    ms,
    cues: o.still ? { pass: [], press: [], tally: [], home: [] } : { ...b.cues, tally: land(TALLY.flip), home: [[HOME.shut, 'snap'], ...(up ? [[HOME.hit, 'slam']] : [])] },
    scene(name, at, clk = TIMES.from[name] + at) {
      flip = null; const t = Math.min(at, ms[name]);
      if (o.still) { still(name, t); return; }
      now = { clk, still: o.still, land: name === 'pass' && t < FLIPPED ? (t > PASS.land ? t - PASS.land : null) : 1e6, shut: name === 'home' && t > HOME.shut ? t - HOME.shut : null };
      /* 共用那份在掀开以前走它自己的老飞法，绕过去：整段往后挪，时刻由上面的 open 挪回来 */
      b.scene(name, name === 'pass' ? t + PASS.open[0] : t);
      if (up && name === 'home') up(t);
    },
    shot(p) { flip = null; now = { clk: p.clock == null ? TIMES.from.home : p.clock, still: o.still, land: 1e6 }; b.shot(p); },
    calm: me.calm && me.calm.frame,
    get level() { return save; }, set level(n) { save = n; }, pace: pacer({ ...THRIFT, get: () => save, set: (n) => { save = n; } }),
    off() { if (me.calm) me.calm.off(); if (card) card.off(); b.off(); },
  };
}

module.exports = { open, at: lifted, tally };
