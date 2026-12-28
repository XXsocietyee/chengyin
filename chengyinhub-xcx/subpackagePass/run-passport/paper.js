// 护照 · 纸本：淡虹彩的纸、扭索花、木柄邮戳。接法见 BOOK.md。书、章、清点、时刻在 print-gl.js，这里只有它自己的纸、光和动作。
// 从网页 book.js（85bab4f3）搬来：飞进来、连翻在 paper-flip.js，会动的绒布在 paper-bg.js，前面各站的纸和升上来的票在 paper-visa.js，一站怎么印在 paper-stop.js，清点的东西在 paper-bag.js。不碰 wx
const { SEAL, SHOT, RAD, LIFT, clamp: cl, mix: mx, smooth: sm, random, gridOf, pacer, guard } = require('./kit.js');
const TIMES = require('./times.js');
const { book, seg, slope, TOP, print: { photo, stick } } = require('./print-gl.js');
const { riffle, unfold, flight, flips, END: FLIPPED } = require('./paper-flip.js');
const { uni } = require('./paper-bg.js');
const V = require('./paper-visa.js');
const { slot, lifter } = require('./ticket.js');
const { createCalm } = require('./calm.js');
const { rest: resting } = require('./paper-rest.js');
const { FS, FIELD } = require('./paper-gl.js');
const P = require('./paper-paint.js');
const { paintLine } = require('./paper-stop.js');
const { album } = require('./paper-seal.js');
const { pack, saying, sign } = require('./paper-bag.js');
const { draw: seal } = require('./stamp.js');
const { MAX_SIDE } = require('./lib/core/canvas.js');
const tone = require('./skins/passport-paper.js');
const { pass: PASS, press: PRESS, tally: TALLY, home: HOME } = TIMES;

async function paint(E, B, o) {
  const { trip, sticker, photos } = o, line = o.line || { names: (trip.stops || []).map((s) => s.name), image: null };
  const { g } = E, { Z: { W, H, E: rim, sw, sh }, k, S, seed, make, rest, lap } = B, kk = Math.min(k, MAX_SIDE / W), w = Math.round(W * k), h = Math.round(H * 2 * k), half = (i) => [0, i * h / 2, w, h / 2];
  const layer = (up, run) => { const c = make(W * kk, H * kk), x = c.getContext('2d'); x.setTransform(kk, 0, 0, kk, 0, up ? H * kk : 0); run(x, up); return E.tex(c); }, pair = async (run, name) => { const L = []; for (const up of [1, 0]) { L.push(layer(up, run)); lap(name); await rest(); } return L; };
  const base = E.tex(P.paper(make, W, H)); lap('纸'); await rest();
  const lines = await pair((x) => { x.strokeStyle = P.waveInk(x, W, H); P.waves(x, W, H, S, random(seed + 7)); }, '底线');
  const art = await pair((x, up) => { if (!up) P.bloom(x, W, H, S); P.marks(x, W, H, P.busy(W, H)); }, '扭索和图标'), bag = await pack(B, o, trip.dice.length);
  const ink = layer(0, (x) => P.letters(x, W, H, trip, S)), ring = layer(0, (x) => P.ghost(x, W, H)); lap('字'); await rest();
  const z = SEAL.r * 2 * W / .96, mark = async (color) => { const s = make(z * k, z * k); await seal(s, { stop: ((trip.stops || []).slice(-1)[0] || {}).time || '', name: trip.to || trip.from, date: trip.date, route: trip.route, ink: color, seed }, rest); return s; }, stamp = E.tex(await mark(tone.ink)); lap('印'); await rest();
  // 一页纸：底线、花、图标正片叠底，再盖印，再是字
  const sheet = (prints, run) => E.into(E.blank(w, h), w, h, (R) => { E.quad(base, R, [0, 0, w, h]); g.enable(g.BLEND); g.blendFuncSeparate(g.DST_COLOR, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE); prints.forEach((L) => L.forEach((t, i) => E.quad(t, R, half(i)))); E.over(); if (run) run(R); });
  // 没盖印的那一小块另存一份，盖下去才换成盖好的
  const r = SEAL.r * W * 1.32 * k, a = Math.max(0, Math.floor(SEAL.x * W * k - r)), b = Math.floor((H + SEAL.y * H) * k - r), n = Math.ceil(r * 2), m = Math.min(n, w - a), l = Math.min(n, h - b); B.pt = [a / w, b / h, m / w, l / h];
  E.sheet = sheet([lines, art], (R) => { E.patch = E.blank(1, 1); E.bind(0, E.patch); g.copyTexImage2D(g.TEXTURE_2D, 0, g.RGBA, a, b, m, l, 0); E.quad(stamp, R, [(SEAL.x * W - z / 2) * k, (H + SEAL.y * H - z / 2) * k, z * k, z * k]); E.quad(ink, R, half(1)); });
  E.into(E.patch, m, l, (R) => { E.over(); [ring, ink].forEach((t) => E.quad(t, R, [-a, h / 2 - b, w, h / 2])); });
  /* 只有底线的纸：前面各站垫它，清点那一页也从它起 */
  E.lined = sheet([lines]); E.w = w; E.h = h; [base, stamp, ink, ring, ...lines, ...art].forEach(E.drop); lap('两张纸'); await rest();
  /* 走过的那条线一本只印一次：没有照片，印在盖章那一页的上半。这一路的章缩小盖满一面：往后翻的那几张用它；清点上半页一样都没有也是它 */
  const opt = { seed, date: trip.date, route: trip.route, make, rest: async () => { lap('线和章'); await rest(); }, W }, half1 = async (q, run) => { const c = make(W * kk * q, H * kk * q), x = c.getContext('2d'); x.scale(c.width / W, c.height / H); await run(x, { ...opt, k: c.width / W }); return E.tex(c); };
  if (!photos.length) { const t = await half1(1, (x, q) => paintLine(x, { x: W * .05, y: H * .09, w: W * .90, h: H * .84 }, line, q)); E.into(E.sheet, w, h, (R) => { E.over(); E.quad(t, R, half(0)); g.disable(g.BLEND); }); E.drop(t); }
  const past = await half1(bag.bare.up ? 1 : .34, (x, q) => album(x, W, H, line.names.slice(0, 20), q)), copy = (n, m, run) => E.into(E.blank(n, m), n, m, (R) => { E.quad(E.lined, R, [0, 0, n, m]); E.over(); run(R, n, m); g.disable(g.BLEND); });
  E.mid = copy(w >> 1, h >> 1, (R, n, m) => [0, m / 2].forEach((y) => E.quad(past, R, [0, y, n, m / 2])));
  // 清点那一页的纸。换了一句结局就再来一遍
  const tallied = async (bag, said, past) => {
  const words = await pair((x, up) => { if (up) { if (!bag.bare.up) P.marks(x, W, H); return; } P.marks(x, W, H, (bag.said || bag.sign) ? (a, y) => y > H * ((bag.said || bag.sign)[1] - .03) && y < H * .96 : null); if (bag.said) saying(x, W, H, bag.said, said); }, '清点的纸'); if (bag.sign) words.push(await half1(1, (x, q) => sign(x, W, H, bag.sign, trip.date, trip.route, q)));
  if (bag.bare.down) { const f = await mark(tone.ink), c = make(W * kk, H * kk), x = c.getContext('2d'); x.scale(kk, kk); P.rose(x, { x: W / 2, y: H / 2, r0: W * .21, R: W * .285 }, S); x.drawImage(f, W / 2 - z * .45, H / 2 - z * .45, z * .9, z * .9); f.width = f.height = 1; words.push(E.tex(c)); await rest(); }
  const page = copy(w, h, (R) => { words.forEach((t, i) => E.quad(t, R, half(Math.min(i, 1)))); if (bag.bare.up) E.quad(past, R, half(0)); }); words.forEach(E.drop); lap('清点的纸'); await rest(); return page;
  };
  E.clean = await tallied(bag, o.said, past); E.drop(past);
  B.again = async (said) => { const b = await pack(B, { ...o, said }, trip.dice.length), p = b.bare.up ? await half1(1, (x, q) => album(x, W, H, line.names.slice(0, 20), q)) : null, page = await tallied(b, said, p); if (p) E.drop(p); E.drop(E.clean); E.clean = page; B.bag = b; };
  B.bag = bag; E.stops = V.leaves(E, { ...B, trip }, o); await E.stops.rough();
  /* 光扫过去时会亮起彩色的线：扭索和底线；绿色那层是印，刚盖上去的墨是湿的，光要认得出哪儿有墨 */
  { const f = Math.min(k * .75, MAX_SIDE / (H * 2)), c = make(W * f, H * 2 * f), x = c.getContext('2d'); x.fillStyle = tone.solid; x.fillRect(0, 0, c.width, c.height); x.setTransform(f, 0, 0, f, 0, H * f); x.strokeStyle = tone.foilLine; P.waves(x, W, H, S, random(seed + 7)); x.getImageData(0, 0, 1, 1); lap('闪线'); await rest(); P.rose(x, P.flower(W, H), S, tone.foilRose); x.globalCompositeOperation = 'lighter'; lap('闪线'); await rest(); const s = await mark(tone.foilSeal); x.drawImage(s, SEAL.x * W - z / 2, SEAL.y * H - z / 2, z, z); s.width = s.height = 1; E.fo = E.tex(c); } lap('闪线'); await rest();
  E.front = E.tex(await P.cover(make, W, H, rim, Math.min(k, MAX_SIDE / (W + rim * 2)), S, trip.date.slice(0, 4), random(seed + 3), async () => { lap('封面'); await rest(); })); lap('封面'); await rest();
  const rings = E.tex(P.contours(make, sw, sh, Math.min(E.size[0] / sw, MAX_SIDE / Math.max(sw, sh)), seed)); lap('等高线'); await rest(); E.desk = E.into(E.blank(...E.size), ...E.size, (R) => { E.once(FIELD, 'field', R, { uC: tone.desk }); E.over(); E.quad(rings, R, [0, 0, ...E.size]); }); E.drop(rings); lap('桌面'); await rest();
  /* 一张就摆在正中，放大一点 */
  photos.forEach((im, i) => { const q = photos.length > 1 ? SHOT[i] : im.width > im.height ? { x: .5, y: -.355, w: .66, q: .47, r: -2 } : { x: .5, y: -.385, w: .46, q: .54, r: -2 }, pw = q.w * W, ph = q.q * W, big = (D) => photo(make, tone.print, W, D, im, pw, ph); B.cards.push({ c: big(k), id: 'photo' + i, name: '照片', print: 1, x: q.x * W, y: q.y * W, w: pw, h: ph, r: q.r * RAD, big }); });
  if (sticker) B.cards.push(stick(B, sticker, !photos.length && line.names.length > 1)); lap('照片');
}

/* ---------- 动作 ----------
   光一来就扫过封面，同时往上翻；照片一张接一张落到纸上；一道亮带从左上走到右下，过到哪里花和底线就亮起彩色。
   这条自己的钟是 0～END 毫秒，paper-flip.js 的 unfold 把它摊到 times.js 上，中间插进前面各站的那几张 */
const REST = { q: 1, v: 1, sweep: .36, shine: .34, rain: .15, flash: 9 }, OPEN = [120, 1080], DROP = [960, 1110, 1300], FLASH = [1500, 2450], END = 2350;
// 落：越落越快，碰到纸轻轻弹一下。[离纸多高, 看不看得见]
const fall = (u) => [u <= 0 ? 1 : u < .66 ? 1 - (u / .66) ** 2 : u < 1 ? .2 * (u - .66) / .34 * (1 - (u - .66) / .34) : 0, sm(0, .16, u)];
function lift(u) {
  const s = u * END, q = slope((s - OPEN[0]) / (OPEN[1] - OPEN[0])), v = sm(0, 1, (s - 40) / 1060), k = sm(0, 1, (s - 1050) / 1250), drop = DROP.map((a) => fall((s - a) / 340)), f = cl((s - FLASH[0]) / (FLASH[1] - FLASH[0]));
  return s < 620 ? { q, v, drop, got: 0, sweep: mx(1.35, -.1, cl(s / 620)), shine: .30, rain: .3 } : { q, v, drop, got: 0, sweep: mx(.95, REST.sweep, k), shine: mx(.5, REST.shine, k), rain: mx(.45, REST.rain, k), flash: f > 0 && f < 1 ? mx(.98, -.98, f) : 9, dim: Math.min(1, 4 * f * (1 - f)) };
}
const lifted = (t, H = 1, list) => unfold(t, lift, H, list);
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
const NONE = new Float32Array(8);
const X0 = { fs: FS, tone, SH: tone.shell, PG: tone.block, shade: tone.shade, shadeStops: tone.shadeStops, REST, paint, press, tool: P.stamper, stub: P.perforated, calm: Infinity, cues: [[PASS.cover[1], 'snap'], [when(DROP[0] + 225), 'tick'], [when(DROP[1] + 225), 'tick']] };

// 同一个 t 和钟，画出来就一模一样。钟等玩家按的时候也接着走，绒布上的光才不停。票在 ticket.js，没给就只剩黑底
const open = (o) => guard(o, start);
async function start(o) {
  /* 照片只收玩家自己拍的 */
  const own = o.photos.map((im, i) => [im, (o.trip.photos || [])[i]]).filter(([, p]) => !p || p.mine !== false).slice(0, 2), n = (o.pages || []).length, list = flips(n), tail = o.tail || [], last = () => tail.length + 1;
  o = { ...o, photos: own.map(([im]) => im) };
  let now = {}, cur = null, save = 0, front = null;
  const back = o.backdrop || (() => {}), X = {
    ...X0,
    /* 共用的 shoot 每帧先来问灯：趁这时记下这一帧每张纸翻到哪。under 是封面里头那一面属于第几个跨页：从没翻走的那张往下数 */
    light: (q, B) => { const L = q.leaves || (q.leaf ? [{ i: 0, t: q.leaf.t, k: q.leaf.k }] : []); cur = { L, low: q.leaves ? q.low : q.leaf ? 1 : 0, under: me.under != null ? me.under : L.length ? Math.min(0, ...L.map((l) => l.i)) : q.leaves ? q.low : 0, shade: me.under != null && q.shade }; me.under = null; return { ...light(q, B), ...uni(B.Z, { ...now, save }) }; },
    open: (late) => { const t = late - PASS.open[0], q = lifted(t, me.B.Z.H, list); return t < PASS.open[0] ? { ...q, ...flight(t, me.B.Z, me.F) } : q; },
    tune: (name, t, q, B) => (name === 'tally' ? tally(t, B.Z.H) : name === 'home' ? { ...q, sweep: mx(REST.sweep, 1.35 - .9 * q.go, 1 - q.q), rain: mx(REST.rain, .3, 1 - q.q) } : q),
    /* 照片贴在盖章那一跨页的上页：那一页在封面里头才画在这里，被手翻起来的时候跟着纸走 */
    card: () => (cur.under ? null : cur.shade ? { uLs: cur.shade } : {}),
    bag: (L, B) => [...L.map((q) => { const p = B.bag.dice[q.n], c = q.w; return { ...q, ...p, up: 0, c: q.c, pad: q.pad * p.w / c }; }), ...B.bag.list],
    async paint(E, B) {
      const { draw, g } = E; me.E = E; me.B = B; B.last = last; B.moving = !!o.backdrop;
      /* 共用的 shoot 只认两张纸，每一面该是哪张在这里换上 */
      E.draw = (k, m, u, t) => {
        if (k === 'desk') { if (me.calm && me.calm.skip) return; me.last = [m, u, t]; }
        if (k !== 'page') { draw(k, m, u, t); return; }
        const up = u.uF[0] < 0, l = u.uLf[2] ? cur.L.find((n) => n.t * RAD === u.uLf[0] && n.k === u.uLf[1]) : null, s = l ? l.i + (up ? 1 : 0) : up ? cur.under : cur.low, p = (s || o.here) && s !== last() ? front.at(s) : null;
        const v = { ...u }, on = me.hand && l && up && !s && me.pics; if (!l && up && cur.shade) v.uLs = cur.shade; if (!l && up && s) v.uA = NONE; // 照片不在这一页，影子也不在
        if (on) { v.uA = me.pics.uA; v.uQ = me.pics.uQ; v.uH = [0, 1, 0, 1]; v.uO = [1, 0, 1, 0]; }
        draw(k, m, v, p || (!s ? E.sheet : s === (me.deep ? TALLY.flip.length : last()) ? E.clean : E.mid));
        if (on) { g.enable(g.CULL_FACE); g.cullFace(g.BACK); me.pics.list.forEach((c) => draw('card', c.m, { ...u, uD: [0, 0, 0], uSd: -1, uA1: 1, uI1: 0 }, c.tx())); g.disable(g.CULL_FACE); }
      };
      await paint(E, B, o); front = E.stops;
      const { W } = B.Z, at = B.cards.filter((c) => c.print), pics = { uA: new Float32Array(8), uQ: new Float32Array(4) }; at.forEach((c, i) => { pics.uA.set([c.x - W / 2, c.y, c.w / 2, c.h / 2], i * 4); pics.uQ.set([Math.cos(c.r), Math.sin(c.r)], i * 2); });
      pics.list = at.map((c) => ({ tx: () => E.cards.find((q) => q.id === c.id).tx, m: E.put(gridOf(6, 10, (a, b) => { const x = (a - .5) * c.w, y = (b - .5) * c.h, co = Math.cos(c.r), si = Math.sin(c.r); return [c.x - W / 2 + x * co - y * si, -(c.y + x * si + y * co), -(1.5 + 5 * b * b + 10 * (a - .5) * (a - .5) * b)]; }, (a, b) => [a, b])) })); if (at.length) me.pics = pics;
    },
  }, me = {};
  const b = await book({ ...o, backdrop: back, photos: [] }, X), { sw, sh } = b.Z, card = lifter(o.gl, b.Z, o.make, o.ticket, o.dpr), k = slot(sw, sh), ms = TIMES.long('paper', o.still); if (card) o.keep(card.off); o.lap('票'); await o.rest();
  if (!o.still && !o.once) { const r = me.rest = resting(me.E, me.B.Z, () => me.last, (...q) => { const l = me.last; me.E.draw(...q); me.last = l; }); o.keep(r.off); me.calm = createCalm(o.gl, { size: me.E.size, desk: r.desk, ready: r.ready, grey: 1 }); o.keep(me.calm.off); await o.rest(); }
  const up = card && ((t, al) => { card.wall(t, al); if (t >= HOME.rise[0]) card.draw(V.rise(t, sh, k), al); });
  me.F = b.F;
  /* 纸从书的第一张数起，前面 n 张是各站的。平躺在上面、背面是盖章那一页的那张不当纸画，当封面里头那一页画，照片才照旧翘着 */
  const shot = (p) => {
    const L = p.leaves.map((l) => ({ ...l, i: l.i - n })), top = L.find((l) => l.rest && l.i === -1); now = { clk: p.clock == null ? TIMES.from.home : p.clock, still: o.still, land: 1e6 };
    me.under = top ? 0 : null; me.hand = true; me.deep = false; b.shot({ ...p, low: p.low - n, leaves: top ? L.filter((l) => l !== top) : L });
  };
  // 停在第 at 个跨页的样子，不给就是清点
  const rest = ({ at = n + last(), items } = {}, clock = 0) => shot({ a: LIFT, low: at, leaves: at ? [{ i: at - 1, t: TOP, k: 0, tw: 0, rest: true }] : [], cast: [0, 1, 0], shade: [0, 1, 0], clock, items });
  // 减弱动态：不飞、不翻、绒布不动，直接是每一段最后的样子；合上那一段换成暗下去、票夹亮起来
  const still = (name, t, where) => {
    now = { still: 1 }; const u = t / (ms.home / 2);
    if (name !== 'home' || u < 1) { if (name === 'home') rest(where); else b.scene(name, TIMES[name].ms + (name === 'pass' ? PASS.open[0] : 0)); if (name === 'home' && card) card.veil(cl(u)); return; }
    b.scene('home', HOME.gone); if (up) up(HOME.ms, cl(u - 1));
  };
  return {
    ...b,
    ms,
    cues: o.still ? { pass: [], press: [], tally: [], home: [] } : { ...b.cues, pass: [...b.cues.pass, ...land(list)], tally: land(TALLY.flip), home: [[HOME.shut, 'snap'], ...(up ? [[HOME.hit, 'slam']] : [])] },
    scene(name, at, clk = TIMES.from[name] + at, where) {
      const t = Math.min(at, ms[name]);
      if (o.still) { still(name, t, where); return; }
      if (name === 'home' && t <= 0) { rest(where, clk); return; }
      now = { clk, still: o.still, land: name === 'pass' && t < FLIPPED ? (t > PASS.land ? t - PASS.land : null) : 1e6, shut: name === 'home' && t > HOME.shut ? t - HOME.shut : null };
      me.hand = false; me.deep = name === 'tally' && t < TALLY.turn[1]; // deep：这会儿清点那一页压在往后第三张
      /* 共用那份在掀开以前走它自己的老飞法，绕过去：整段往后挪，时刻由上面的 open 挪回来 */
      b.scene(name, name === 'pass' ? t + PASS.open[0] : t, { ...where, at: where ? where.at - n : last(), first: -n });
      if (up && name === 'home') up(t);
    },
    shot,
    calm: me.calm && me.calm.frame,
    sheets: n,
    again: (said) => b.again(() => me.B.again(said)),
    load: (i) => front.load(i),
    drop: (i) => front.drop(i),
    get things() { return b.things.map((q) => ({ ...q, name: (me.B.bag.list.find((v) => v.id === q.id) || q).name || '图' })); },
    async lift(id) { const q = me.B.bag.list.find((v) => v.id === id); if (!q) return b.lift(id); return { canvas: q.big(Math.min(1000 / q.w, MAX_SIDE / Math.max(q.w, q.h))), w: q.w, h: q.h }; },
    get level() { return save; }, set level(n) { save = n; }, pace: pacer({ ...THRIFT, get: () => save, set: (n) => { save = n; } }),
    off() { if (me.calm) { me.calm.off(); me.rest.off(); } front.off(); if (card) card.off(); b.off(); },
  };
}

module.exports = { open, at: lifted, tally };
