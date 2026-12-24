// 星尘那本从头到尾：画好贴图、交给 WebGL、按毫秒出每一格。接口在 BOOK.md，不碰 wx。
// 动作的曲线从网页 book-stardust.js 的 at、tune 搬来，飞进来、连翻、合上在 stardust-move.js；几点开始、几点停只读 times.js
const { SHOT, LIFT, RAD, mix, smooth, measure, seedOf } = require('./kit.js');
const move = require('./stardust-move.js');
const { paint, plate, visas } = require('./stardust-paint.js');
const { layout, fill, large, FROM } = require('./stardust-bag.js');
const { engine, shoot, hold, quick, lit, lower, flying, bits, stamp, begin, flatly } = require('./stardust-gl.js');
const card = require('./stardust-ticket.js');
const { MAX_SIDE, freeCanvas } = require('../../core/canvas.js');
const T = require('./times.js');

const { FLAT, u01, out3, SHORT } = move;
const REST = { v: 1, a: LIFT, sweep: .30, shine: .62, inked: 1 };          // 摊开停着
const OVER = { low: 1, leaves: [{ i: 0, t: FLAT, k: 0 }] };                // 停在第二个跨页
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
function passing(t, H) {
  const { cover, flip, rest } = T.pass, [a, d] = flip[flip.length - 1];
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
// 合上：退到票的背后，桌面跟着暗下去
function closing(t, Z, F) {
  const p = move.closing(t, Z, F), on = 1 - smooth(12, 70, p.a);
  return { ...REST, ...OVER, ...p, leaves: [{ i: 0, t: 180 - p.a - .6, k: 0 }], cards: [0, 1, 2].map(() => [0, 0, 0, 0, on]), dark: p.go, sweep: mix(REST.sweep, 1.35 - .9 * p.go, 1 - p.q) - .06 };
}

// 桌面上的银丝绕着这一趟的站走。没有坐标，站就排成一条慢慢拐的线
function wind(n, seed, w, h) {
  const S = Array.from({ length: Math.min(16, Math.max(1, n)) }, (_, i) => [Math.sin(i * 1.25 + seed % 7) * 120, -i * 110]), [X, Y] = [0, 1].map((k) => S.map((s) => s[k])), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y);
  const k = Math.min(w * .7 / Math.max(1, b - a), h * .72 / Math.max(1, d - c)); return S.map((s) => [(s[0] - (a + b) / 2) * k + w / 2, (s[1] - (c + d) / 2) * k + h / 2]);
}
const cues = () => {
  const { land, cover, flip, rest } = T.pass, { hit } = beats(), laid = (a) => Math.round(rest[0] + (a - BARE) / (PLAY - BARE) * (rest[1] - rest[0])), flips = (L) => L.map(([a, d]) => [Math.round(a + d * .92), 'tick']);
  return { pass: [[land, 'slam'], [cover[1], 'snap'], ...flips(flip), ...[1690, 2010].map((a) => [laid(a), 'tick'])], press: [[hit, 'slam']], tally: [...flips(T.tally.flip.slice(0, -1)), [T.tally.turn[1] - 30, 'snap']], home: [[T.home.shut, 'snap'], [T.home.rise[1], 'tick']] };
};
// 桌面的钟：几段连着走。外面给了 clock 就用外面的，等玩家按的时候它也在走，按下去才不跳
const BEFORE = { pass: 0, press: T.pass.ms, tally: T.pass.ms + T.press.ms, home: T.pass.ms + T.press.ms + T.tally.ms };
// 桌面这一格：落下以后几秒、盖到底以后几秒（没到是 -1）、钟、动不动
const desk = (name, t, clock, still) => [name !== 'pass' ? 1e3 : t > T.pass.land ? (t - T.pass.land) / 1e3 : -1, name === 'home' && t > T.home.shut ? (t - T.home.shut) / 1e3 : -1, (still ? 0 : clock) / 1e3 % 3600, still ? 0 : 1];

// 连着掉帧才轻一档，轻了就不再升回去，免得来回跳。隔太久的那一帧（切后台回来）不算
const SLOW = 24, MANY = 8, LAST = 1;
const pacer = (level, set) => { let n = 0; return (gap) => { n = gap > SLOW && gap < 250 ? n + 1 : 0; if (n >= MANY && level() < LAST) { set(level() + 1); n = 0; } return level(); }; };

/* 除了 BOOK.md 写的，还收几样现在没有数据的：stops [{name, image}] 每站的图，items [{name, image}] 道具，clues [字] 线索，图都是读好的。
   没给 stops 就用那两张照片，前面几页的章写第几站。ticket {image 封面, title, sub, tag}：回来的那张票，字和票夹那一页写一样的；没给就只有路线名和「已通关」。
   still：减弱动态，走短版。alive()：回 false 就是人已经走了，备到一半也停手、放干净，open 抛出去。
   scene(名字, t, clock) 多收一个桌面的钟，毫秒，一直往前走；不给就照几段连着放算。t 可以超过那一段的长度，书停住，桌面接着动。
   多给回 ms 每段多长（短版不一样）、ease(n) 轻几档、pace(毫秒) 告诉它上一帧隔了多久，连着掉帧它自己轻一档，回现在第几档。多给回一样 title(t)：清点时数到几，空的就照旧写标题 */
async function open(o) {
  const live = { X: null, held: [] }, sure = () => { if (o.alive && !o.alive()) throw new Error('stardust: 人已经走了'); };
  const make = (w, h) => { const c = o.make(w, h); live.held.push(c); return c; }, rest = async () => { await o.rest(); sure(); };
  try { const book = await prepare({ ...o, make, rest }, live); sure(); return book; } catch (e) { if (live.X) live.X.off(); throw e; } finally { live.held.forEach(freeCanvas); }
}
async function prepare(o, live) {
  const { gl, trip, photos = [], sticker = null, sw, sh, dpr, make, rest, lap, backdrop, still } = o, Z = measure(sw, sh), F = move.seat(Z), seed = seedOf(trip.id), k = Math.min(dpr * 2, MAX_SIDE / (Z.H * 2));
  const art = await paint({ trip, photos: photos.slice(0, 2), sticker, seed, Z, D: dpr, k, make, rest, lap });
  const B = { Z, seed, route: wind(trip.done, seed, sw, sh), ...art }, X = await engine(gl, B, (v) => { live.X = v; }, () => { lap('上显卡'); return rest(); });
  const names = o.stops && o.stops.length ? o.stops.map((s) => s.name) : Array.from({ length: trip.done }, (_, i) => `第 ${i + 1} 站`);
  await visas({ clean: art.clean, names: names.slice(0, -1).filter(Boolean), n: T.pass.flip.length, trip, seed, Z, make, rest, lap, put: async (c) => { X.early.push(await X.texIn(c, rest)); freeCanvas(c); } });
  const t = { title: trip.route, tag: '已通关', ...o.ticket }, tk = move.ticket(sw, sh), back = [], ink = X.blank(1, 1, new Uint8Array([5, 5, 5, 255])); for (const f of [() => card.face(make, t, tk, Math.min(dpr, 2)), () => card.wall(make, t.image, sw, sh)]) { const c = f(); lap('票'); await rest(); back.push(X.tex(c)); freeCanvas(c); lap('票'); await rest(); }
  [art.page, art.clean, art.foil, art.cover, ...art.cards.map((q) => q.c), ...art.spare].forEach(freeCanvas);
  await hold(X, B, F, { wait: passing(T.pass.ms, Z.H), rest: REST, turned: OVER }, () => { lap('整图'); return rest(); });

  const bag = layout({ trip, stops: o.stops || photos.map((image) => ({ image })), clues: o.clues, items: o.items }, Z, seed), drawn = await fill(bag.list, make, Math.min(dpr, 3) * 1.35, rest), seen = new Map();
  const lying = []; for (const q of drawn) { if (!seen.has(q.c)) seen.set(q.c, X.tex(q.c)); lying.push(X.thing(q, seen.get(q.c))); lap('清点'); await rest(); }
  drawn.forEach((q) => [q.c, ...(q.roll || [])].forEach(freeCanvas)); lap('清点');

  const lie = (t) => move.lying(lying, t);
  const LAY = T.tally.items[0] - FROM, [T0, T1] = T.tally.turn, all = lie(Infinity);
  const show = (p, which = 'first') => quick(X, B, F, p, which);
  // 第二个跨页停着：书是整图，只贴上面的东西
  const second = (p) => { const S = show(p, 'second'); bits(X, S, 1, true, { ...S.lo, uF: [-1, Math.cos((180 - FLAT) * RAD), Math.sin((180 - FLAT) * RAD)], uF_low: 0 }); bits(X, S, 1, false, S.lo); };
  // 票夹的底和那张票。wall 底看得见几成，on 票看得见几成
  const full = { x: sw / 2, y: sh / 2, w: sw, h: sh }, arrive = (r) => { begin(X); if (r.wall) flatly(X, back[1], { ...full, on: r.wall }, Z); flatly(X, back[0], r, Z); }, veil = (on) => { if (on) flatly(X, ink, { ...full, on }, Z); };
  // 减弱动态的短版：事情一样不少，只是不飞、不翻、不震
  const brief = {
    pass(t, bg) { show({ ...REST, bg }); veil(1 - u01(t, 0, SHORT.pass * .8)); },
    press(t, bg) { show({ ...REST, bg }); },
    tally(t, bg) { second({ ...REST, ...OVER, bg, lay: all }); },
    home(t, bg) { if (t < 160) { this.tally(t, bg); veil(u01(t, 0, 160)); return; } begin(X); veil(1); const on = u01(t, 160, SHORT.home); arrive({ ...move.rising(T.home.ms, sw, sh), wall: on, on }); },
  };
  const play = still ? brief : {
    pass(t, bg) {
      const p = { ...passing(t, Z.H), bg }; if (t < T.pass.open[0]) { shoot(X, B, F, { ...p, ...move.falling(t, Z, F) }); return; }
      if (t >= T.pass.rest[1]) show(p, 'wait'); else if (p.v === 1 && p.a === LIFT && !p.up) lit(X, B, F, p); else shoot(X, B, F, p); // 掀到底以后影子就不动了
    },
    press(t, bg) { const p = { ...pressing(t), bg }, S = show(p); if (!p.inked || p.flash > .002 || p.die) lower(X, S); stamp(X, S, p.tool); },
    tally(t, bg) {
      if (t <= T0) { show({ ...REST, bg }); return; } if (t >= T1) { second({ ...REST, ...OVER, bg, lay: lie(t - LAY) }); return; }
      const S = show({ ...REST, bg, ...move.riffle(t, T.tally.flip, 0, Z.H) }); lower(X, S); flying(X, S);
    },
    home(t, bg) {
      const r = move.rising(t, sw, sh); if (t >= T.home.gone) { arrive(r); return; }
      if (t <= 0) { second({ ...REST, ...OVER, bg, lay: all }); return; }
      const p = closing(t, Z, F); shoot(X, B, F, { ...p, bg, lay: p.a < 180 ? all : null }); if (r) arrive(r);
    },
  };
  const ms = still ? SHORT : { pass: T.pass.ms, press: T.press.ms, tally: T.tally.ms, home: T.home.ms };
  const scene = (name, t, clock = BEFORE[name] + t) => { if (backdrop) backdrop(gl); const u = Math.min(t, ms[name]); play[name](u, desk(name, u, clock, still)); };
  // 手翻。书没被掀起来、照片也都在的时候，上面那页是整图，只算纸。p.clock 同 scene
  const shot = (p) => {
    if (backdrop) backdrop(gl); const q = { ...REST, ...p, bg: desk('tally', T.tally.ms, p.clock == null ? BEFORE.home : p.clock, still), lay: all, hand: true }, S0 = q.a === LIFT && !art.cards.some((c) => c.id === q.hide); if (!S0) { shoot(X, B, F, q); return; }
    const S = show(q); lower(X, S); bits(X, S, q.low, false, { ...S.lo, uLs: q.cast || [0, 1, 0] }); flying(X, S);
  };

  const { W, H } = Z;
  const things = art.cards.map((q) => ({ id: q.id, s: 0, up: 1, x: q.x - W / 2, y: -q.y, w: q.w, h: q.h, rz: q.r / RAD, z: q.print ? 0 : 2, name: q.print ? trip.route || '照片' : '贴纸' }))
    .concat(bag.list.map((q) => ({ id: q.id, s: 1, up: q.up ? 1 : 0, x: q.x + q.w / 2 - W / 2, y: q.up ? H - q.y - q.h / 2 : q.y + q.h / 2, w: q.w, h: q.h, rz: q.rot, z: 0, name: q.name })));
  const big = async (id) => {
    const q = bag.list.find((v) => v.id === id); if (q) return large(q, make);
    const c = things.find((v) => v.id === id); if (!c) return null;
    if (id === 'sticker') { const canvas = make(sticker.width, sticker.height); canvas.getContext('2d').drawImage(sticker, 0, 0); return { canvas, w: c.w, h: c.h }; }
    const i = Number(id.slice(6)); return { canvas: plate(make, photos[i], SHOT[i].w * W, SHOT[i].q * W, W, 1000 / c.w, seed + i, false), w: c.w, h: c.h };
  };
  return { Z, F, ms, cues: still ? { pass: [], press: [[0, 'slam']], tally: [], home: [] } : cues(), ease: (n) => { X.level = n; }, pace: pacer(() => X.level, (n) => { X.level = n; }), scene, shot, things, lift: big, title: (t) => bag.title(t - LAY), off: X.off };
}

module.exports = { open, opening, passing, pressing, desk, closing, pacer, wind, cues };
