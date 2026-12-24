// 星尘那本从头到尾：画好贴图、交给 WebGL、按毫秒出每一格。接口在 BOOK.md，不碰 wx。
// 动作的曲线从网页 book-stardust.js 的 at、tune 搬来，飞进来、连翻、合上在 stardust-move.js；几点开始、几点停只读 times.js
const { LIFT, RAD, FOOT, mix, smooth, measure, fit, seedOf, pacer, guard } = require('./kit.js');
const move = require('./stardust-move.js');
const { paint, plate } = require('./stardust-paint.js');
const { paintLine, paintMarks, write, small, fitName } = require('./stardust-stop.js');
const { createSheets, MOST } = require('./stardust-sheets.js');
const { layout, fill, large, FROM } = require('./stardust-bag.js');
const { engine, shoot, hold, quick, lit, lower, flying, bits, stamp, begin, flatly } = require('./stardust-gl.js');
const card = require('./stardust-ticket.js');
const { dress } = require('./ticket.js');
const { stillScale, MAX_SIDE, freeCanvas } = require('./lib/core/canvas.js');
const { createCalm } = require('./calm.js');
const T = require('./times.js');

const { FLAT, u01, out3 } = move;
const REST = { v: 1, a: LIFT, sweep: .30, shine: .62, inked: 1 };          // 摊开停着
const over_ = (r) => ({ low: r, leaves: [{ i: r - 1, t: FLAT, k: 0 }] });    // 停在盖章后面第 r 个跨页
const PLAY = 2400;                                                         // 掀开那条曲线原来走这么多毫秒
const soft = (u) => u * u * u * (u * (u * 6 - 15) + 10);
// 钢印比木章晚一点。times.js 里有自己的两拍就用自己的
const beats = () => (T.press.look && T.press.look.stardust) || T.press;

/* ---------- 掀开：只掀一次。t 是 0～2400 ---------- */
function opening(t) {
  const e = (a, b) => u01(t, a, b), z = e(1190, 1480), a = mix(180, LIFT, smooth(0, 1, e(500, 1210))) + Math.sin(z * Math.PI) * (1 - z) * 3.2;
  const fly = (t0, d, dx, dy, dz, r) => { const u = e(t0, t0 + d); if (!u) return [0, 0, 0, 0, 0]; const w = 1 - (u < .8 ? out3(u / .8) * .94 : .94 + .06 * ((u - .8) / .2) ** 2); return [dx * w, dy * w, dz * w, r * w, smooth(0, .13, u)]; };
  const q = e(1330, 2560), first = t < 860;
  return {
    v: soft(e(420, 1330)), a, up: soft(e(120, 640)) * (1 - soft(e(1000, 1460))), back: Math.sin(soft(e(420, 1420)) * Math.PI) * .6, inked: 0,
    cards: [fly(1290, 480, -.16, -.34, 230, .30), fly(1610, 480, .16, -.34, 230, -.32), fly(1960, 420, .20, .06, 170, .4)],
    sweep: (first ? mix(1.05, -.62, smooth(0, 1, e(0, 860))) : mix(1.45, REST.sweep, q * q * (3 - 2 * q))) - .06, shine: first ? .95 : mix(1, REST.shine, smooth(.55, 1, q)),
  };
}
/* ---------- 掀开封面，连翻几张，照片落上去。t 从 pass 的 0 算 ---------- */
const SET = 1480, BARE = 1288;                                             // opening 里：封面落平、第一张照片动身之前
const away = () => [0, 1, 2].map(() => [0, 0, 0, 0, 0]);
// m：前面有几张纸可翻，少就从后面几下翻起，落平的时刻不变
function passing(t, H, m = T.pass.flip.length) {
  const { cover, rest } = T.pass, [a, d] = T.pass.flip[T.pass.flip.length - 1], flip = m ? T.pass.flip.slice(-m) : [];
  if (t < a + d) { // 灯先跟着封面走，封面落平以后慢慢走到照片要来的那一刻
    const o = opening(SET * u01(t, ...cover)), g = move.riffle(t, flip, -flip.length, H), c = opening(BARE), k = t < cover[1] ? 0 : u01(t, cover[1], rest[0]);
    return { ...o, ...g, sweep: mix(o.sweep, c.sweep, k), shine: mix(o.shine, c.shine, k), cards: away(), blank: !g.leaves.length || !g.leaves[0].rest };
  }
  const v = mix(BARE, PLAY, u01(t, ...rest)), p = opening(v); if (v >= SET) return p;
  const { a: up, v: cam, up: high, back } = opening(SET); return { ...p, a: up, v: cam, up: high, back };
}
/* ---------- 盖章：影子先落在纸上，变小、变实；印模后到。碰到纸那一下箔全亮、整本一沉；抬起来，箔慢慢沉成平时的银 ---------- */
function pressing(t) {
  const { hit, gone } = beats(), f = u01(t, 300, hit) ** 2.2, up = u01(t, hit + 110, gone) ** 2, down = t < hit, j = down ? 0 : (t - hit) / 1000, J = j ? Math.exp(-j * 17) : 0;
  const h = down ? 1 - u01(t, 0, hit) ** 2 : Math.min(1.1, up * 2.2), sh = down ? smooth(0, 200, t) : 1 - smooth(.2, 1, up), away = down ? 1 - f : up;
  return {
    ...REST, inked: down ? 0 : 1, flash: down ? 0 : Math.exp(-((j / .27) ** 1.5)), die: sh > 0 ? [h, sh] : null,
    tool: t < 300 || t > gone ? null : { on: 1, h: 1 + away * 260, x: 1.05 * away, y: (down ? .22 : .20) * away, hot: down ? .25 * f : Math.exp(-j * 9) },
    jolt: J ? [Math.sin(j * 95) * 1.6 * J, Math.cos(j * 80) * 4.2 * J, .011 * J] : null,
  };
}
// 合上：退到票的背后，桌面跟着暗下去。r 停在第几个跨页就合在哪：0 盖章，负的是前面各站，first 最前面那个
function closing(t, Z, F, r = 1, first = 0) {
  const p = move.closing(t, Z, F), on = 1 - smooth(12, 70, p.a);
  return { ...REST, ...p, low: r, leaves: r && r > first ? [{ i: r - 1, t: 180 - p.a - .6, k: 0 }] : [], cards: [0, 1, 2].map(() => [0, 0, 0, 0, on]), sweep: mix(REST.sweep, 1.35 - .9 * p.go, 1 - p.q) - .06 };
}

// 桌面上的银丝绕着这一趟的站走。没有坐标，站就排成一条慢慢拐的线
function wind(n, seed, w, h) {
  const S = Array.from({ length: Math.min(16, Math.max(1, n)) }, (_, i) => [Math.sin(i * 1.25 + seed % 7) * 120, -i * 110]), [X, Y] = [0, 1].map((k) => S.map((s) => s[k])), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y);
  const k = Math.min(w * .7 / Math.max(1, b - a), h * .72 / Math.max(1, d - c)); return S.map((s) => [(s[0] - (a + b) / 2) * k + w / 2, (s[1] - (c + d) / 2) * k + h / 2]);
}
const cues = (m = T.pass.flip.length) => {
  const { land, cover, rest } = T.pass, flip = m ? T.pass.flip.slice(-m) : [], { hit } = beats(), laid = (a) => Math.round(rest[0] + (a - BARE) / (PLAY - BARE) * (rest[1] - rest[0])), flips = (L) => L.map(([a, d]) => [Math.round(a + d * .92), 'tick']);
  return { pass: [[land, 'slam'], [cover[1], 'snap'], ...flips(flip), ...[1690, 2010].map((a) => [laid(a), 'tick'])], press: [[hit, 'slam']], tally: [[T.tally.turn[1] - 30, 'snap']], home: [[T.home.shut, 'snap'], [T.home.rise[1], 'tick']] };
};
// 桌面这一格：落下以后几秒、盖到底以后几秒（没到是 -1）、钟、动不动
const desk = (name, t, clock, still) => [name !== 'pass' ? 1e3 : t > T.pass.land ? (t - T.pass.land) / 1e3 : -1, name === 'home' && t > T.home.shut ? (t - T.home.shut) / 1e3 : -1, (still ? 0 : clock) / 1e3 % 3600, still ? 0 : 1];

// 盖完章翻到清点：中间没有别的页，只翻一张，和原来最后一张同时落平
const LEAF = [T.tally.flip[1][0], T.tally.turn[1] - T.tally.flip[1][0]];

/* 给回的 title(t)：清点时数到几，空的就照旧写标题。纸的编号从书的第一张算：前面 N 张是各站的，N 是有章那张，N + 1 是最后一张 */
const SHORT = T.still.stardust;
// own：开完以后还要用的画布自己收
const open = (o) => guard({ ...o, own: o.make }, prepare);
async function prepare(o) {
  const { gl, trip, photos = [], sticker = null, sw, sh, dpr, make, rest, lap, backdrop, still, keep, own } = o, pages = o.pages || [], tail = o.tail || [], N = pages.length, lastly = () => N + tail.length + 1, Z = measure(sw, sh), F = fit(Z, FOOT), seed = seedOf(trip.id), k = Math.min(dpr * 2, MAX_SIDE / (Z.H * 2));
  // 走过的站：清点没有东西时放它们的图；一张照片都没有时连成一条线
  const met = [...new Set(pages.flatMap((p) => [p.up, p.down]).flatMap((f) => (f ? f.stops : [])))], line = o.line || { names: (trip.stops || []).map((s) => s.name), image: null };
  const stops = o.stops || (N || o.line ? [...met, { name: line.names[line.names.length - 1], image: line.image }] : photos.map((image) => ({ image })));
  const shown = [...new Map(stops.filter((s) => s.image).map((s) => [s.image, s])).values()]; // 几站共用一张图的只放一次
  let bag = layout({ trip, stops: shown, clues: o.clues, items: o.items, said: o.said }, Z, seed), { W, H } = Z, about = { seed, date: trip.date, route: trip.route, make, rest, k, D: dpr, W };
  const road = (x) => paintLine(x, { x: W * .05, y: H * .07, w: W * .9, h: H * .86 }, line.names.length ? line : { names: [trip.to || trip.from || trip.route], image: line.image }, about);
  const sum = (x) => { const y = write(x, fitName(x, trip.route || trip.serial, W * .8, W * .1, W * .05, 2), W / 2, H * .3, 'center'); small(x, [trip.date, trip.done && `走过 ${trip.done} 站`].filter(Boolean).join('　'), W / 2, y + W * .05, W * .034, 'center'); };
  // 线一本书只印一次。清点那面没有东西也没有图：盖满这一路的章
  const walked = (trip.stops || []).length ? trip.stops : line.names.map((name) => ({ name })), marks = (x) => paintMarks(x, Z, walked.length ? walked : [{ name: trip.route }], about);
  const bed = make(Math.round(W * k), Math.round(H * 2 * k));
  const art = await paint({ bed, trip, photos: photos.slice(0, 2), sticker, seed, Z, D: dpr, k, make, rest, lap, front: photos.length ? null : road, back: { up: bag.list.some((q) => q.up) ? null : marks, down: bag.list.some((q) => !q.up) ? null : sum } });
  const B = { Z, seed, first: N, last: lastly, here: !!o.here, route: wind(trip.done, seed, sw, sh), ...art }, X = await engine(gl, B, (v) => keep(v.off), () => { lap('上显卡'); return rest(); });
  const book = createSheets({ bed, X, Z, k, D: dpr, pages, here: o.here, tail, seed, trip, make: own, rest, lap }), m = Math.min(MOST, N); keep(book.off); await book.first(); freeCanvas(bed);
  const t = { title: trip.route, tag: '已通关', ...o.ticket }, tk = move.ticket(sw, sh), back = [], ink = X.blank(1, 1, new Uint8Array([5, 5, 5, 255])); for (const f of [() => card.face(make, t, tk, Math.min(dpr, stillScale(sw, sh))), () => { const w = card.wall(make, t.image, sw, sh); return t.near ? dress(make, w, t.near, sw, sh, Math.min(dpr, 1.5)) : w; }]) { const c = f(); lap('票'); await rest(); back.push(X.tex(c)); freeCanvas(c); lap('票'); await rest(); }
  [art.page, art.clean, art.foil, art.cover, ...art.cards.map((q) => q.c), ...art.spare].forEach(freeCanvas);
  // 里头的动作按「有章那张是 0」算，交给显卡以前换成全书的编号
  const at = (p) => ({ ...p, low: N + (p.low || 0), leaves: p.leaves && p.leaves.map((q) => ({ ...q, i: N + q.i })) }), m0 = N - m;
  const over = at(over_(lastly() - N)), opened = (t) => { const p = passing(t, H, m); return { ...at(p), board: p.leaves ? m0 : N, from: m0 }; };
  await hold(X, B, F, { wait: opened(T.pass.ms), rest: REST, turned: over }, () => { lap('整图'); return rest(); });

  const drawn = await fill(bag.list, make, Math.min(dpr, 3) * 1.35, rest), seen = new Map();
  let lying = []; for (const q of drawn) { if (!seen.has(q.c)) seen.set(q.c, X.tex(q.c)); lying.push(X.thing(q, seen.get(q.c))); lap('清点'); await rest(); }
  drawn.forEach((q) => [q.c, ...(q.roll || [])].forEach(freeCanvas)); lap('清点');

  // 停着的时候：桌面最后一次怎么铺的记着，换个钟再铺一遍，书拿衣服盖上
  let calm = null, last = null; if (!still && !backdrop && !o.once) { const { plain } = X; X.plain = (k, ...a) => { if (k === 'calm') { if (calm && calm.skip) return; last = a; } plain(k, ...a); }; calm = createCalm(gl, { size: X.view, desk: (clk, coat) => { const [m, n, u, t] = last; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, coat); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, X.still.shade); plain('rest', m, n, { ...u, uBg: [u.uBg[0], u.uBg[1], clk / 1e3 % 3600, u.uBg[3]] }, t); return true; } }); keep(calm.off); await rest(); }

  const lie = (t) => move.lying(lying, t);
  const LAY = T.tally.items[0] - FROM, [T0, T1] = T.tally.turn, fell = (t) => (t == null || t === Infinity ? lie(Infinity) : lie(t - LAY));
  const show = (p, which = 'first') => quick(X, B, F, p, which);
  // 第二个跨页停着：书是整图，只贴上面的东西
  const second = (p) => { const S = show(p, 'second'); bits(X, S, lastly(), true, { ...S.lo, uF: [-1, Math.cos((180 - FLAT) * RAD), Math.sin((180 - FLAT) * RAD)], uF_low: 0 }); bits(X, S, lastly(), false, S.lo); };
  // 停在第 s 个跨页（从书的第一张数），不给就是清点
  const stay = ({ at: s = lastly(), items } = {}, clock = 0) => shot({ a: LIFT, low: s, leaves: s ? [{ i: s - 1, t: FLAT, k: 0, tw: 0, rest: true }] : [], cast: [0, 1, 0], shade: [0, 1, 0], clock, items });
  // 票夹的底和那张票。wall 底看得见几成，on 票看得见几成
  const full = { x: sw / 2, y: sh / 2, w: sw, h: sh }, arrive = (r, wall = r.wall) => { begin(X); if (wall) flatly(X, back[1], { ...full, on: wall }, Z); if (r) flatly(X, back[0], r, Z); }, veil = (on) => { if (on) flatly(X, ink, { ...full, on }, Z); };
  // 减弱动态的短版：事情一样不少，只是不飞、不翻、不震
  const brief = {
    pass(t, bg) { show({ ...REST, bg }); veil(1 - u01(t, 0, SHORT.pass * .8)); },
    press(t, bg) { show({ ...REST, bg }); },
    tally(t, bg) { second({ ...REST, ...at(over_(lastly() - N)), bg, lay: lie(Infinity) }); },
    home(t, bg, where) { if (t < 160) { stay(where); veil(u01(t, 0, 160)); return; } begin(X); veil(1); const on = u01(t, 160, SHORT.home); arrive({ ...move.rising(T.home.ms, sw, sh), wall: on, on }); },
  };
  const play = still ? brief : {
    pass(t, bg) {
      const p = { ...opened(t), bg }; if (t < T.pass.open[0]) { shoot(X, B, F, { ...p, ...move.falling(t, Z, F) }); return; }
      if (t >= T.pass.rest[1]) show(p, 'wait'); else if (p.v === 1 && p.a === LIFT && !p.up) lit(X, B, F, p); else shoot(X, B, F, p); // 掀到底以后影子就不动了
    },
    press(t, bg) { const p = { ...pressing(t), bg }, S = show(p); if (!p.inked || p.flash > .002 || p.die) lower(X, S); stamp(X, S, p.tool); },
    tally(t, bg) {
      if (t <= T0) { show({ ...REST, bg }); return; } if (t >= T1) { second({ ...REST, ...at(over_(lastly() - N)), bg, lay: lie(t - LAY) }); return; }
      const S = show({ ...REST, bg, ...at(move.riffle(t, [LEAF], 0, H)) }); lower(X, S); flying(X, S);
    },
    home(t, bg, where, clock) {
      const { at: s = lastly(), items } = where || {}, r = move.rising(t, sw, sh); if (t >= T.home.gone) { arrive(r); return; }
      if (t <= 0) { stay(where, clock); return; }
      const p = at(closing(t, Z, F, s - N, -N)); shoot(X, B, F, { ...p, board: s < N ? 0 : N, bg, lay: p.a < 180 ? fell(items) : null }); if (r || move.wallAt(t)) arrive(r, move.wallAt(t));
    },
  };
  const ms = T.long('stardust', still);
  const scene = (name, t, clock = T.from[name] + t, where) => { if (backdrop) backdrop(gl); const u = Math.min(t, ms[name]); play[name](u, desk(name, u, clock, still), where, clock); };
  // 手翻。翻在有章那页和清点之间、书没被掀起来、照片也都在：上面那页是整图，只算纸。翻在各站里：封面里头贴着第一站，照片跟着自己那张纸。p.clock 同 scene
  const shot = (p) => {
    if (backdrop) backdrop(gl); const L = p.leaves || [], lying_ = L.find((q) => q.rest), home = !N || (lying_ ? lying_.i >= N - 1 : !L.length && p.low >= N), leaves = home ? L.filter((q) => q.i >= N) : L;
    const q = { ...REST, ...p, leaves, board: home ? N : 0, bg: desk('tally', T.tally.ms, p.clock == null ? T.from.home : p.clock, still), lay: fell(p.items), hand: true };
    if ((!home || (o.here && !(leaves[0] && leaves[0].rest))) && q.a === LIFT) { lit(X, B, F, q); return; } if (q.a !== LIFT || art.cards.some((c) => c.id === q.hide)) { shoot(X, B, F, q); return; }
    const S = show(q); lower(X, S); bits(X, S, q.low, false, { ...S.lo, uLs: q.cast || [0, 1, 0] }); flying(X, S);
  };

  // 清点那一页换一句结局重排，备好了才换
  const again = async (said) => {
    const held = [], mk = (w, h) => { const c = own(w, h); held.push(c); return c; }, b = layout({ trip, stops: shown, clues: o.clues, items: o.items, said }, Z, seed), L = [], at_ = new Map();
    try { for (const q of await fill(b.list, mk, Math.min(dpr, 3) * 1.35, rest)) { if (!at_.has(q.c)) at_.set(q.c, X.tex(q.c)); L.push(X.thing(q, at_.get(q.c))); await rest(); } } finally { held.forEach(freeCanvas); }
    new Set(lying.flatMap((q) => [q.t, ...(q.roll || [])])).forEach(X.drop); lying.forEach((q) => X.forget(q.m)); lying = L; bag = b;
  };
  const things = () => art.cards.map((q) => ({ id: q.id, s: N, up: 1, x: q.x - W / 2, y: -q.y, w: q.w, h: q.h, rz: q.r / RAD, z: q.print ? 0 : 2, name: q.print ? trip.route || '照片' : '贴纸' }))
    .concat(bag.list.map((q) => ({ id: q.id, s: lastly(), up: q.up ? 1 : 0, x: q.x + q.w / 2 - W / 2, y: q.up ? H - q.y - q.h / 2 : q.y + q.h / 2, w: q.w, h: q.h, rz: q.rot, z: 0, name: q.name })));
  const big = async (id) => {
    const q = bag.list.find((v) => v.id === id); if (q) return large(q, make);
    const c = things().find((v) => v.id === id); if (!c) return null;
    if (id === 'sticker') { const canvas = make(sticker.width, sticker.height); canvas.getContext('2d').drawImage(sticker, 0, 0); return { canvas, w: c.w, h: c.h }; }
    const i = Number(id.slice(6)); return { canvas: plate(make, photos[i], c.w, c.h, W, 1000 / c.w, seed + i, false), w: c.w, h: c.h };
  };
  return { Z, F, ms, calm: calm && calm.frame, cues: still ? { pass: [], press: [[0, 'slam']], tally: [], home: [] } : cues(m), get level() { return X.level; }, set level(n) { X.level = n; }, pace: pacer({ slow: 24, run: 8, most: 1, get: () => X.level, set: (n) => { X.level = n; } }), scene, shot, get things() { return things(); }, lift: big, title: (t) => bag.title(Math.min(t, T.tally.ms) - LAY), off() { if (calm) calm.off(); book.off(); X.off(); }, spent() { if (X.still.wait) { X.drop(X.still.wait); X.still.wait = null; } }, sheets: N, again, load: book.load, drop: book.drop, get held() { return book.held; } };
}

module.exports = { open, opening, passing, pressing, desk, closing, wind, cues };
