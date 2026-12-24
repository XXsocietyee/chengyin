// 星尘那本从头到尾：画好贴图、交给 WebGL、按毫秒出每一格。接口在 BOOK.md，不碰 wx。
// 动作的曲线从网页 book-stardust.js 的 at、tune 搬来，几本一样的在 stardust-move.js；几点开始、几点停只读 times.js
const { SHOT, LIFT, RAD, mix, smooth, measure, fit, seedOf } = require('./kit.js');
const move = require('./stardust-move.js');
const { paint, plate } = require('./stardust-paint.js');
const { layout, fill, large, FROM } = require('./stardust-bag.js');
const { engine, shoot, hold, quick, lit, lower, flying, bits, stamp } = require('./stardust-gl.js');
const TONE = require('../../skins/passport-stardust.js');
const { MAX_SIDE, freeCanvas } = require('../../core/canvas.js');
const T = require('./times.js');

const { FLAT, u01, out3, lift } = move;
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
  const at = (a) => Math.round(T.pass.open[0] + a / PLAY * (T.pass.open[1] - T.pass.open[0])), { hit } = beats();
  return { pass: [[T.pass.land, 'slam'], [at(1210), 'snap'], [at(1690), 'tick'], [at(2010), 'tick']], press: [[hit, 'slam']], tally: [[T.tally.turn[1] - 30, 'snap']], home: [[T.home.shut, 'snap'], [T.home.hit, 'slam']] };
};

/* 除了 BOOK.md 写的，还收三样现在没有数据的：stops [{name, image}] 每站的图，items [{name, image}] 道具，clues [字] 线索，图都是读好的。
   没给 stops 就用那两张照片。多给回一样 title(t)：清点时数到几，空的就照旧写标题 */
async function open(o) {
  const { gl, trip, photos = [], sticker = null, sw, sh, dpr, make, rest, lap, backdrop } = o, Z = measure(sw, sh), F = fit(Z), seed = seedOf(trip.id), k = Math.min(dpr * 2, MAX_SIDE / (Z.H * 2));
  const art = await paint({ trip, photos: photos.slice(0, 2), sticker, seed, Z, D: dpr, k, make, rest, lap });
  const B = { Z, seed, route: wind(trip.done, seed, sw, sh), ...art }, X = engine(gl, B); lap('上显卡'); await rest();
  [art.page, art.clean, art.foil, art.cover, ...art.cards.map((q) => q.c), ...art.spare].forEach(freeCanvas);
  hold(X, B, F, REST, OVER); lap('整图'); await rest();

  const bag = layout({ trip, stops: o.stops || photos.map((image) => ({ image })), clues: o.clues, items: o.items }, Z, seed), drawn = await fill(bag.list, make, Math.min(dpr, 3) * 1.35, rest), seen = new Map();
  const lying = drawn.map((q) => { if (!seen.has(q.c)) seen.set(q.c, X.tex(q.c)); return X.thing(q, seen.get(q.c)); });
  drawn.forEach((q) => [q.c, ...(q.roll || [])].forEach(freeCanvas)); lap('清点');

  const lie = (t) => move.lying(lying, t);
  const LAY = T.tally.items[0] - FROM, [T0, T1] = T.tally.turn, all = lie(Infinity);
  const show = (p, which = 'first') => quick(X, B, F, p, which);
  // 第二个跨页停着：书是整图，只贴上面的东西
  const second = (p) => { const S = show(p, 'second'); bits(X, S, 1, true, { ...S.lo, uF: [-1, Math.cos((180 - FLAT) * RAD), Math.sin((180 - FLAT) * RAD)], uF_low: 0 }); bits(X, S, 1, false, S.lo); };
  const play = {
    pass(t) {
      const { open: [a, b] } = T.pass, p = opening(u01(t, a, b) * PLAY); if (t < a) return shoot(X, B, F, { ...p, ...move.falling(t, Z, F) });
      return p.v === 1 && p.a === LIFT && !p.up ? lit(X, B, F, p) : shoot(X, B, F, p); // 掀到底以后桌面就不动了
    },
    press(t) { const p = pressing(t), S = show(p); if (!p.inked || p.flash > .002 || p.die) lower(X, S); stamp(X, S, p.tool); },
    tally(t) {
      const u = u01(t, T0, T1), p = { ...REST, ...OVER, lay: lie(t - LAY) }; if (!u) { show(REST); return; } if (u >= 1) { second(p); return; }
      p.leaves = [{ i: 0, t: FLAT * lift(u), k: 1.15 * Math.sin(Math.PI * 2 * u ** .9) / Z.H }]; const S = show(p); lower(X, S); flying(X, S);
    },
    home(t) {
      if (t >= T.home.gone) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(...TONE.gone, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
      if (t <= 0) { second({ ...REST, ...OVER, lay: all }); return; }
      const p = closing(t, Z, F); shoot(X, B, F, { ...p, lay: p.a < 120 ? all : null });
    },
  };
  const scene = (name, t) => { if (backdrop) backdrop(gl); play[name](t); };
  // 手翻。书没被掀起来、照片也都在的时候，桌面和上面那页是整图，只算纸
  const shot = (p) => {
    if (backdrop) backdrop(gl); const q = { ...REST, ...p, lay: all, hand: true }, S0 = q.a === LIFT && !art.cards.some((c) => c.id === q.hide); if (!S0) { shoot(X, B, F, q); return; }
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
  return { Z, F, cues: cues(), scene, shot, things, lift: big, title: (t) => bag.title(t - LAY), off: X.off };
}

module.exports = { open, opening, pressing, closing, wind, cues };
