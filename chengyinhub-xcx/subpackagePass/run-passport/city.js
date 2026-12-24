// 城市那本从头到尾：画好几张贴图、交给 WebGL、按毫秒出每一帧。接口在 BOOK.md，不碰 wx。
const { LIFT, RAD, FOOT, clamp, mix, smooth, measure, fit, seedOf, pacer, guard } = require('./kit.js');
const move = require('./stardust-move.js');
const { paint, empty, sheet, spots } = require('./city-paint.js');
const { falling, riffle, unfold, rising, away, THRIFT } = require('./city-move.js');
const { lifter } = require('./ticket.js');
const { createCalm } = require('./calm.js');
const { rest: resting } = require('./city-rest.js');
const { layout, fill, large, FROM } = require('./city-bag.js');
const { engine, shoot, hold, hold2, hold3, quick, press, scene, lower, flying, bits, CLEAR, at, rest: REST, LONG, HIT, STILL } = require('./city-gl.js');
const { cityTint } = require('./skins/passport.js');
const { gone: GONE } = require('./skins/passport-cyber.js');
const { MAX_SIDE, freeCanvas } = require('./lib/core/canvas.js');
const T = require('./times.js');

const { FLAT, u01 } = move;
const over_ = (r) => ({ low: r, leaves: [{ i: r - 1, t: FLAT, k: 0 }], slip: [-.10, -.10] }); // 停在盖章后面的跨页，露在外面的照片收进夹层
const FROM_ = 480, LAST_ = 3015, OPENED = [1700, 1288].map((t) => (t - FROM_) / (LAST_ - FROM_)); // 掀开那条曲线用哪一段；掀到底是几成、第一张照片来是几成
const bell = (t, a, w) => Math.exp(-(((t - a) / w) ** 2));

// 准备的时候干满 7 毫秒才让一帧，不为一小步白等
const BUSY = 7, batch = (rest) => { let t = Date.now(); return async () => { if (Date.now() - t < BUSY) return; await rest(); t = Date.now(); }; };

// 画好、上显卡、盖章那一拍的整图备好
async function build({ gl, trip, photos, line, sticker, lamps, sw, sh, dpr, make, rest, lap, keep }) {
  const Z = measure(sw, sh), seed = seedOf(trip.id), k = Math.min(dpr * 2, MAX_SIDE / (Z.H * 2)), blank = await empty({ seed, Z, D: dpr, k, make, rest }); lap('网'); const art = await paint({ trip, photos, line, seed, blank, Z, D: dpr, k, make, rest, lap });
  const cards = sticker ? [{ c: sticker, x: Math.min(.85 * Z.W, Z.W - 48.5), y: Math.min(-.19 * Z.W, -62), w: 97, h: 97 * sticker.height / sticker.width, r: -6 * RAD }] : [];
  if (sticker) { const q = cards[0]; q.c = make(Math.min(400, sticker.width), Math.min(400, sticker.width) * q.h / q.w); q.c.getContext('2d').drawImage(sticker, 0, 0, q.c.width, q.c.height); }
  const view = { Z, seed, lamps, tint: cityTint, ...art, cards }, E = await engine(gl, view, rest, keep);
  [art.lines, art.deep, art.glow, art.halo, art.front, ...art.pics.map((p) => p.c), ...art.spare, ...cards.map((q) => q.c)].forEach(freeCanvas);
  lap('上显卡');
  const F = fit(Z, FOOT);
  await rest();
  hold(E, view, F, sticker ? 1 : 0);
  lap('盖章备好');
  return { Z, F, E, view, seed, k, blank };
}

// 掀开那条曲线，u 是 0～1；走到章来以前，最后一点高光收干净
const opening = (u, pop) => { const t = mix(FROM_, LAST_, u), b = u01(t, 1790, 2060) - 1, p = at(t); return { ...p, dy: 0, tool: 0, seal: 0, shine: p.shine * smooth(1, .95, u), pop: pop && b > -1 ? 1 + 2.2 * b * b * b + 1.2 * b * b : 0 }; };
// 盖章：影子先在纸上收紧，章后到；碰到以后和原来那一下一样，只有章抬走的快慢照表
function pressing(t, pop) {
  const { hit, gone } = T.press, h = t - hit; if (h >= LONG - HIT) return { ...REST, pop };
  if (h >= 0) { const p = at(HIT + h), z = h * 330 / (gone - hit); return { ...p, pop, tool: 1 - smooth(150, 330, z), high: 90 * u01(z, 80, 330) ** 2 }; }
  const f = u01(t, 0, hit); return { ...REST, pop, seal: 0, shade0: [84 * (1 - f * f), smooth(0, 150, t) * (1.45 - .45 * f)], high: 420 * (1 - u01(t, 210, hit) ** 2.1), tool: smooth(210, 330, t) };
}
// 合上：边上的灯收下去，扣上那一下亮一瞬，亮带从封面上走过去。at 停在哪个跨页就合哪个（0 是盖章，负的是前面各站），n 前面各站几张
function closing(t, Z, F, at = 1, n = 0) {
  const p = { ...move.closing(t, Z, F), mv: away(t, Z, F) }, { shut, go: [, end] } = T.home;
  return { ...REST, ...p, low: at, slip: [0, 0], show: at ? [0, 0] : [1, 1], blank: at < 0, leaves: at && at > -n ? [{ i: at - 1, t: 180 - p.a - .6, k: 0 }] : [], edge: mix(.45, 1, p.q) + .8 * bell(t, shut, 80), sweep: !at && t < shut - 50 ? mix(1.3, -.9, u01(t, 0, shut - 50)) : mix(-.9, 1.2, u01(t, shut - 50, end)), shine: .8 * smooth(shut - 50, shut + 50, t) * (1 - smooth(end - 200, end, t)) };
}
// 掀到底、两张照片插到位、章落下、翻到清点、扣上、票升到位。票夹现在那一页票上没有章，就不震「章落在票上」那一下
const cues = () => { const { land, cover, rest: [a, b] } = T.pass, [, first] = OPENED, one = (t) => Math.round(a + ((t - FROM_) / (LAST_ - FROM_) - first) / (1 - first) * (b - a)); return { pass: [[land, 'slam'], [cover[1] - 60, 'snap'], [one(1500), 'tick'], [one(1640), 'tick']], press: [[T.press.hit, 'slam']], tally: [[TURN[0] + TURN[1] - 30, 'snap']], home: [[T.home.shut, 'snap'], [T.home.rise[1], 'tick']] }; };
// 前面几张纸什么时候翻：照表上那几下，张数少就匀着挑几下，多就挤密一点，从头到尾一样长
function flips(n) {
  const L = T.pass.flip, m = L.length; if (n <= 1) return n ? [L[m - 1]] : [];
  return Array.from({ length: n }, (_, i) => { const u = i / (n - 1) * (m - 1), a = Math.min(m - 2, Math.floor(u)), k = u - a; return [0, 1].map((j) => Math.round(L[a][j] + (L[a + 1][j] - L[a][j]) * k)); });
}
// 清点前只翻一张，中间没有空页
const TURN = [T.tally.turn[0], T.tally.turn[1] - T.tally.turn[0] - 180];

// 清点那一页要放车票时：各站的图照走的先后，最后一站在末尾；没有 pages 就拿照片顶上
function each(pages, trip, line, photos) {
  const L = pages.flatMap((p) => (p.up.wide ? p.up.stops : [...p.up.stops, ...p.down.stops])); if (!L.length && !line.image) return photos.map((image) => ({ image }));
  return [...L, { name: trip.to || trip.from, image: line.image }];
}
/* 接口同 BOOK.md，另要 lamps：两种灯色，各 [r, g, b]（0～1）。stops、items、clues、title(t) 和 stardust.js 一样；trip.stops 里可以带 place（地名）。
   石板一直在动，停着等玩家按的时候也要接着画。合上以后升上来的票和票夹的底在 ticket.js */
// 开场要的那几张先画成 QUICK 倍的，停下来再由 load 换成满的
const QUICK = .62;
const open = (o) => guard(o, start);
async function start(o) {
  const { gl, trip, sticker = null, sw, sh, dpr, make, lap, still = false } = o, make0 = make, rest = batch(o.rest), photos = (o.photos || []).slice(0, 2), pages = o.pages || [], K = pages.length, tail = o.tail || [], FLIP_ = flips(K), names = (trip.stops || []).map((q) => q.name).filter(Boolean), line = o.line || { names: names.length ? names : [trip.from || trip.route].filter(Boolean), image: null }, { Z, F, E, view, seed, k, blank } = await build({ ...o, photos, line, sticker, rest }), { W, H } = Z, pop = sticker ? 1 : 0;
  let bag = layout({ trip, stops: o.stops || each(o.here && o.here.up.stops ? pages.concat(o.here) : pages, trip, line, photos), clues: o.clues, items: o.items, walk: trip.stops, said: o.said }, Z, seed), { things: drawn, sheet: pocket } = await fill(bag.list, make, { Z, D: dpr, k, blank, rest });
  lap('清点'); E.blank = E.tex(blank); await rest();
  // 各站的那层：E.pg[i - K] 是第 i 个跨页的，0 是照片和印，1 往后是得到的、数、路线卡，再是清点。tail 后来还会多一个
  E.here = !!o.here; const all_ = () => [...pages, o.here || null, ...tail]; E.front_ = K; E.last_ = () => tail.length + 1; const at_ = { trip, lamps: o.lamps, seed, Z };
  const leaf_ = async (i, q, mk, wait) => { const c = await sheet(i, { ...at_, pages: all_(), k: k * q, make: mk, rest: wait }); try { const t = await E.slow(c, wait), old = E.pg[i - K]; if (dead) { E.toss(t); return; } E.pg[i - K] = t; if (old) E.toss(old); } finally { freeCanvas(c); } };
  let dead = false; for (let i = 0; i < K; i += 1) { await leaf_(i, K > 6 ? .5 : QUICK, make, rest); lap('各站'); } if (o.here) await leaf_(K, 1, make, rest); freeCanvas(blank);

  E.clean = E.tex(pocket); let lying = drawn.map((q) => { const t = E.thing(q); freeCanvas(q.c); return t; }); freeCanvas(pocket); lap('东西上显卡'); await rest(); hold2(E, view, F, { ...REST, ...over_(E.last_()), pop }); lap('清点备好'); await rest();
  const open_ = (u) => opening(u, pop); hold3(E, view, F, unfold(T.pass.cover[1], open_, OPENED, FLIP_)); lap('连翻备好');

  const lift = lifter(gl, Z, make, o.ticket, dpr); if (lift) o.keep(lift.off); lap('票'); await rest();
  let calm_ = null; if (!still && !o.once) { calm_ = resting(E, Z); o.keep(calm_.off); E.calm = createCalm(gl, { size: [gl.canvas.width, gl.canvas.height], desk: calm_.desk }); o.keep(E.calm.off); await rest(); }
  const LAY = T.tally.items[0] - FROM, [T0, T1] = T.tally.turn, back = { ...REST, pop }, fell = (t) => (t === undefined || t === Infinity ? move.lying(lying, Infinity) : move.lying(lying, t - LAY));
  // 停在第二个跨页：书是整图，只画上面的东西和盖着它们的面板
  const upTo = (S) => { const A = (180 - FLAT) * RAD, ca = Math.cos(A), sa = Math.sin(A); return { ...S.lo, ...CLEAR, uF: [-1, ca, sa], uF_low: 0, uSg: [-1, 1], uVd: S.see(S.V[1] * ca - S.V[2] * sa, S.V[1] * sa + S.V[2] * ca) }; }; // 翻过去那一张的背面
  const second = (q) => { const S = quick(E, view, F, { ...back, ...over_(E.last_()), ...q }, 2); bits(E, S, { ...S.lo, ...CLEAR }, false); bits(E, S, upTo(S), true); };
  // 壳和底下那几页不动，只有下页和半空的几张现算。n 是 held 里第几张
  const turning = (p, n) => { const S = quick(E, view, F, p, n); lower(E, S); flying(E, S); };
  const { land, open: [OPEN], cover: [, FLIP] } = T.pass, DONE = K ? Math.max(...FLIP_.map(([a, d]) => a + d)) : FLIP;
  const gone = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.canvas.width, gl.canvas.height); gl.clearColor(...GONE, 1); gl.clear(gl.COLOR_BUFFER_BIT); };
  const arrive = (t, on) => { if (lift) lift.wall(t, on); if (lift && t >= T.home.rise[0]) { const r = rising(t, sw, sh); lift.draw({ y: r.dy, rz: r.rz, s: 1 }, on); } };
  const play = {
    pass(t, clk) {
      const p = { ...unfold(t, open_, OPENED, FLIP_), bg: { clk, land: t > land ? t - land : null, still } };
      if (t < OPEN) shoot(E, view, F, { ...p, ...falling(t, Z, F) }); else if (t >= FLIP && t < DONE) turning(p, 3); else if (t >= T.pass.rest[1]) press(E, view, F, { ...back, seal: 0, bg: p.bg }); else shoot(E, view, F, p);
    },
    press(t, clk) { press(E, view, F, { ...pressing(t, pop), bg: { clk, still } }); },
    tally(t, clk) {
      const bg = { clk, still }; if (t <= T0) { press(E, view, F, { ...back, bg }); return; } if (t >= T1) { second({ bg, lay: move.lying(lying, t - LAY) }); return; }
      const p = { ...back, ...riffle(t, [TURN], 0), bg }, [f] = p.leaves.filter((q) => q.i === 0), d = -.10 * smooth(95, 165, f ? f.t : p.low > 0 ? FLAT : 0), q = { ...p, slip: [d, d] };
      if (!d) turning(q, 0); else if (p.leaves[0].rest) turning(q, 2); else shoot(E, view, F, q);
    },
    // 停在第几个跨页（从书的第一张数起）就从那儿合，不给就是清点
    home(t, clk, { at = K + E.last_(), items } = {}) {
      if (t >= T.home.gone) { gone(); arrive(t); return; }
      const bg = { clk, still, shut: t > T.home.shut ? t - T.home.shut : null }; if (t <= 0) { shot({ a: LIFT, low: at, leaves: at ? [{ i: at - 1, t: FLAT, k: 0, tw: 0, rest: true }] : [], cast: [0, 1, 0], shade: [0, 1, 0], clock: clk, items }); return; }
      const p = closing(t, Z, F, at - K, K); shoot(E, view, F, { ...p, ...(at === K && { pop }), bg, lay: p.a < 172 ? fell(items) : null }); arrive(t);
    },
  };
  const ms = T.long('cyber', still);
  // 减弱动态：每一段直接是演完的样子；合上那一段先暗下去，再把票亮出来
  const brief = (name, t, where) => { if (name !== 'home') { play[name](T[name].ms, 0); return; } const u = t / (ms.home / 2); if (u < 1) { play.home(0, 0, where); if (lift) lift.veil(clamp(u)); return; } gone(); arrive(T.home.ms, clamp(u - 1)); };
  const scene_ = (name, t, clock = T.from[name] + t, where) => { if (dead) return; if (still) brief(name, t, where); else play[name](Math.min(t, ms[name]), clock, where); };
  // 手翻。露在外面的照片，纸盖过来就收进去，翻回去就滑出来
  const shot = (p) => {
    if (dead) return;
    p = { ...p, low: p.low - K, leaves: (p.leaves || []).map((q) => ({ ...q, i: q.i - K })) };
    const N = p.leaves.find((q) => q.i === -1), on = N && N.rest, ahead = p.low < 0 || p.leaves.some((q) => q.i < 0 && !(q.i === -1 && q.rest)); if (on) p.leaves = p.leaves.filter((q) => q !== N); // 停在章那一页：上页就是照片那面，不用再画那张纸
    const L = p.leaves.find((q) => q.i === 0), far = !L && p.leaves.some((q) => q.i > 0 && q.rest), tuck = N && !on ? -.10 * (1 - smooth(95, 170, N.t + N.k * H / 2 / RAD)) : 0, d = tuck || (far ? -.10 : L ? -.10 * smooth(95, 165, L.t + L.k * H / 2 / RAD) : 0), q = { ...back, ...p, a: p.a, slip: [d, d], lay: fell(p.items), hand: true, blank: ahead && K > 0, bg: { clk: p.clock == null ? T.from.home : p.clock, still } };
    const kept = p.a === LIFT && !/^(photo|sticker)/.test(p.hide || ''), n = far || (L && L.rest) ? 2 : 0; if (ahead || (o.here && !n) || !kept || (d && n !== 2)) shoot(E, view, F, q); else turning(q, n);
  };

  const things = () => spots(photos.length).map((s, i) => ({ id: `photo-${i}`, s: K, up: 1, x: (s.x - .5) * W, y: -s.y * W, w: s.w * W, h: s.q * W, rz: s.r, z: 0, name: trip.route || '照片' }))
    .concat(view.cards.map((q) => ({ id: 'sticker', s: K, up: 1, x: q.x - W / 2, y: -q.y, w: q.w, h: q.h, rz: q.r / RAD, z: 2, name: '贴纸' })))
    .concat(bag.list.map((q) => ({ id: q.id, s: K + E.last_(), up: q.up ? 1 : 0, x: q.x + q.w / 2 - W / 2, y: q.up ? H - q.y - q.h / 2 : q.y + q.h / 2, w: q.w, h: q.h, rz: q.rot, z: 0, name: q.name })));
  const big = async (id) => {
    const q = bag.list.find((v) => v.id === id); if (q) return large(q, make);
    const c = things().find((v) => v.id === id); if (!c) return null; const im = id === 'sticker' ? sticker : photos[Number(id.slice(6))], s = Math.min(1000 / c.w, 1300 / c.h), canvas = make(Math.round(c.w * s), Math.round(c.h * s)), v = Math.max(canvas.width / im.width, canvas.height / im.height);
    canvas.getContext('2d').drawImage(im, (canvas.width - im.width * v) / 2, (canvas.height - im.height * v) / 2, im.width * v, im.height * v); return { canvas, w: c.w, h: c.h };
  };
  // 停着的时候叫：第 i 个跨页的两面照整分辨率重画、换上。画到一半人走了就放干净
  const own = async (run) => { const held = [], wait = async () => { await rest(); if (dead) throw new Error('passport: 已经关了'); }; try { await run((w, h) => { const c = make0(w, h); held.push(c); return c; }, wait); } finally { held.forEach(freeCanvas); } };
  const load = (i) => (dead || !all_()[i] ? Promise.resolve() : own((mk, wait) => leaf_(i, 1, mk, wait)));
  // 清点那一页换一句结局重排一遍，换上
  const again = (said) => own(async (mk, wait) => {
    const b = layout({ trip, stops: o.stops || each(o.here && o.here.up.stops ? pages.concat(o.here) : pages, trip, line, photos), clues: o.clues, items: o.items, walk: trip.stops, said }, Z, seed), bare = await empty({ seed, Z, D: dpr, k, make: mk, rest: wait }), f = await fill(b.list, mk, { Z, D: dpr, k, blank: bare, rest: wait }), L = [], page = await E.slow(f.sheet, wait); // 不透明的，乘不乘一样
    try { for (const q of f.things) { L.push(E.thing(q)); await wait(); } } catch (e) { L.forEach((q) => E.toss(q.t)); E.toss(page); throw e; }
    lying.forEach((q) => E.toss(q.t)); E.toss(E.clean); E.clean = page; bag = b; lying = L;
  });
  const drop = (i) => { const t = E.pg[i - K]; if (dead || !t) return; delete E.pg[i - K]; E.toss(t); };
  return { Z, F, ms, spent: () => { [1, 3].forEach((i) => { if (!dead && E.held[i]) { E.toss(E.held[i]); E.held[i] = null; } }); }, sheets: K, load, drop, again, cues: still ? { pass: [], press: [[0, 'slam']], tally: [], home: [] } : cues(), scene: scene_, shot, calm: E.calm && E.calm.frame, get things() { return things(); }, lift: big, title: (t) => bag.title(Math.min(t, T.tally.ms) - LAY), get level() { return E.light; }, set level(v) { E.light = v; }, pace: pacer({ ...THRIFT, get: () => E.light, set: (v) => { E.light = v; } }), off: () => { if (!dead) { dead = true; if (E.calm) { E.calm.off(); calm_.off(); } if (lift) lift.off(); E.off(); } } };
}

module.exports = { open, opening, pressing, closing, cues, flips };
