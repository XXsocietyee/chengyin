// 城市那本从头到尾：画好几张贴图、交给 WebGL、按毫秒出每一帧。接口在 BOOK.md，不碰 wx。
const { LIFT, RAD, clamp, mix, smooth, measure, fit, seedOf, SHOT } = require('./kit.js');
const move = require('./stardust-move.js');
const { paint } = require('./city-paint.js');
const { layout, fill, large, FROM } = require('./city-bag.js');
const { engine, shoot, hold, hold2, quick, press, scene, lower, flying, bits, CLEAR, at, rest: REST, LONG, HIT, STILL } = require('./city-gl.js');
const { cityTint } = require('../../skins/passport.js');
const { gone: GONE } = require('../../skins/passport-cyber.js');
const { MAX_SIDE, freeCanvas } = require('../../core/canvas.js');
const T = require('./times.js');

const { FLAT, u01 } = move;
const OVER = { low: 1, leaves: [{ i: 0, t: FLAT, k: 0 }], slip: [-.10, -.10] }; // 停在第二个跨页，露在外面的照片收进夹层
const FIRST = 470;                                                              // 原来那条曲线里，书到位、开始掀的那一刻
const bell = (t, a, w) => Math.exp(-(((t - a) / w) ** 2));

// 画好、上显卡、盖章那一拍的整图备好
async function build({ gl, trip, photos, sticker, lamps, sw, sh, dpr, make, rest, lap }) {
  const Z = measure(sw, sh), seed = seedOf(trip.id), k = Math.min(dpr * 2, MAX_SIDE / (Z.H * 2)), art = await paint({ trip, photos, seed, Z, D: dpr, k, make, rest, lap });
  const cards = sticker ? [{ c: sticker, x: Math.min(.85 * Z.W, Z.W - 48.5), y: Math.min(-.19 * Z.W, -62), w: 97, h: 97 * sticker.height / sticker.width, r: -6 * RAD }] : [];
  if (sticker) { const q = cards[0]; q.c = make(Math.min(400, sticker.width), Math.min(400, sticker.width) * q.h / q.w); q.c.getContext('2d').drawImage(sticker, 0, 0, q.c.width, q.c.height); }
  const view = { Z, seed, lamps, tint: cityTint, ...art, cards }, E = engine(gl, view);
  [art.lines, art.deep, art.glow, art.halo, art.front, ...art.pics.map((p) => p.c), ...art.spare, ...cards.map((q) => q.c)].forEach(freeCanvas);
  lap('上显卡');
  const F = fit(Z);
  await rest();
  hold(E, view, F);
  lap('盖章备好');
  return { Z, F, E, view, seed, k };
}

// 只有第一页的那一段，index.js 现在用。gl 已经定好大小；sw、sh 页面像素；lamps 两种灯色，各 [r, g, b]（0～1）；make、rest、lap 见 city-paint.js
async function openCity(o) {
  const { E, view, F } = await build({ ...o, sticker: null });
  return { frame: (t) => (t >= STILL && t < LONG ? press : shoot)(E, view, F, t == null || t >= LONG ? REST : at(t)), off: E.off };
}

// 掀开：落到桌上以后，接着原来那条曲线走到章来以前。t 是 0～1
const opening = (u, pop) => { const t = mix(FIRST, STILL, u), b = u01(t, 1790, 2060) - 1; return { ...at(t), dy: 0, tool: 0, seal: 0, pop: pop && b > -1 ? 1 + 2.2 * b * b * b + 1.2 * b * b : 0 }; };
// 盖章：影子先在纸上收紧，章后到；碰到以后和原来那一下一样，只有章抬走的快慢照表
function pressing(t, pop) {
  const { hit, gone } = T.press, h = t - hit; if (h >= LONG - HIT) return { ...REST, pop };
  if (h >= 0) { const p = at(HIT + h), z = h * 330 / (gone - hit); return { ...p, pop, tool: 1 - smooth(150, 330, z), high: 90 * u01(z, 80, 330) ** 2 }; }
  const f = u01(t, 0, hit); return { ...REST, pop, seal: 0, shade0: [84 * (1 - f * f), smooth(0, 150, t) * (1.45 - .45 * f)], high: 420 * (1 - u01(t, 210, hit) ** 2.1), tool: smooth(210, 330, t) };
}
// 合上：边上的灯收下去，扣上那一下亮一瞬，亮带从封面上走过去
function closing(t, Z, F) {
  const p = move.closing(t, Z, F), u = t - T.home.shut + 600;
  return { ...REST, ...OVER, ...p, slip: [0, 0], show: [0, 0], leaves: [{ i: 0, t: 180 - p.a - .6, k: 0 }], dark: p.go, edge: mix(.45, 1, p.q) + .8 * bell(u, 430, 80), sweep: mix(-.9, 1.2, u01(u, 380, 1100)), shine: .8 * smooth(380, 480, u) * (1 - smooth(900, 1100, u)) };
}
const cues = () => { const [a, b] = T.pass.open, one = (t) => Math.round(a + (t - FIRST) / (STILL - FIRST) * (b - a)); return { pass: [[T.pass.land, 'slam'], [one(1330), 'snap'], [one(1500), 'tick'], [one(1640), 'tick']], press: [[T.press.hit, 'slam']], tally: [[T.tally.turn[1] - 30, 'snap']], home: [[T.home.shut, 'snap'], [T.home.hit, 'slam']] }; };

/* 接口同 BOOK.md，另要 lamps：两种灯色，各 [r, g, b]（0～1）。stops、items、clues、title(t) 和 stardust.js 一样 */
async function open(o) {
  const { gl, trip, sticker = null, sw, sh, dpr, make, rest, lap, backdrop } = o, photos = (o.photos || []).slice(0, 2), { Z, F, E, view, seed, k } = await build({ ...o, photos, sticker }), { W, H } = Z, pop = sticker ? 1 : 0;
  const bag = layout({ trip, stops: o.stops || photos.map((image) => ({ image })), clues: o.clues, items: o.items }, Z, seed), { things: drawn, sheet } = await fill(bag.list, make, { Z, D: dpr, k, seed, rest });
  E.clean = E.tex(sheet); const lying = drawn.map((q) => { const t = E.thing(q); freeCanvas(q.c); return t; }); freeCanvas(sheet); hold2(E, view, F, { ...REST, ...OVER, pop }); lap('清点');

  const LAY = T.tally.items[0] - FROM, [T0, T1] = T.tally.turn, all = move.lying(lying, Infinity), back = { ...REST, pop }, over = { ...back, ...OVER };
  // 停在第二个跨页：书是整图，只画上面的东西和盖着它们的面板
  const upTo = (S) => { const A = (180 - FLAT) * RAD, ca = Math.cos(A), sa = Math.sin(A); return { ...S.lo, ...CLEAR, uF: [-1, ca, sa], uF_low: 0, uSg: [-1, 1], uVd: S.see(S.V[1] * ca - S.V[2] * sa, S.V[1] * sa + S.V[2] * ca) }; }; // 翻过去那一张的背面
  const second = (lay) => { const S = quick(E, view, F, { ...over, lay }, 2); bits(E, S, { ...S.lo, ...CLEAR }, false); bits(E, S, upTo(S), true); };
  const play = {
    pass(t) { const { open: [a, b] } = T.pass, p = opening(u01(t, a, b), pop); shoot(E, view, F, t < a ? { ...p, ...move.falling(t, Z, F) } : p); },
    press(t) { press(E, view, F, pressing(t, pop)); },
    tally(t) {
      const u = u01(t, T0, T1); if (!u) { quick(E, view, F, back, 0); return; } if (u >= 1) { second(move.lying(lying, t - LAY)); return; }
      const d = -.10 * smooth(T0 + 310, T1 - 20, t), p = { ...over, slip: [d, d], leaves: [{ i: 0, t: FLAT * move.lift(u), k: 0 }] }; if (d) { shoot(E, view, F, p); return; }
      const S = quick(E, view, F, p, 0); lower(E, S); flying(E, S);
    },
    home(t) {
      if (t >= T.home.gone) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(...GONE, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
      if (t <= 0) { second(all); return; }
      const p = closing(t, Z, F); shoot(E, view, F, { ...p, lay: p.a < 120 ? all : null });
    },
  };
  const at0 = (name, t) => { if (backdrop) backdrop(gl); play[name](t); };
  // 手翻。露在外面的照片，纸盖过来就收进去，翻回去就滑出来
  const shot = (p) => {
    if (backdrop) backdrop(gl); const L = (p.leaves || []).find((q) => q.i === 0), d = L ? -.10 * smooth(.35, 1, (L.t + L.k * H / 2 / RAD) / FLAT) : 0, q = { ...back, ...p, a: p.a, slip: [d, d], lay: all, hand: true };
    const kept = p.a === LIFT && !/^(photo|sticker)/.test(p.hide || ''), n = L && L.rest ? 2 : 0; if (!kept || (d && n !== 2)) { shoot(E, view, F, q); return; }
    const S = quick(E, view, F, q, n); lower(E, S); flying(E, S);
  };

  const things = photos.map((_, i) => ({ id: `photo-${i}`, s: 0, up: 1, x: (SHOT[i].x - .5) * W, y: -SHOT[i].y * W, w: SHOT[i].w * W, h: SHOT[i].q * W, rz: SHOT[i].r, z: 0, name: trip.route || '照片' }))
    .concat(view.cards.map((q) => ({ id: 'sticker', s: 0, up: 1, x: q.x - W / 2, y: -q.y, w: q.w, h: q.h, rz: q.r / RAD, z: 2, name: '贴纸' })))
    .concat(bag.list.map((q) => ({ id: q.id, s: 1, up: q.up ? 1 : 0, x: q.x + q.w / 2 - W / 2, y: q.up ? H - q.y - q.h / 2 : q.y + q.h / 2, w: q.w, h: q.h, rz: q.rot, z: 0, name: q.name })));
  const big = async (id) => {
    const q = bag.list.find((v) => v.id === id); if (q) return large(q, make);
    const c = things.find((v) => v.id === id); if (!c) return null; const im = id === 'sticker' ? sticker : photos[Number(id.slice(6))], s = Math.min(1000 / c.w, 1300 / c.h), canvas = make(Math.round(c.w * s), Math.round(c.h * s)), v = Math.max(canvas.width / im.width, canvas.height / im.height);
    canvas.getContext('2d').drawImage(im, (canvas.width - im.width * v) / 2, (canvas.height - im.height * v) / 2, im.width * v, im.height * v); return { canvas, w: c.w, h: c.h };
  };
  return { Z, F, cues: cues(), scene: at0, shot, things, lift: big, title: (t) => bag.title(t - LAY), off: E.off };
}

// 手感：掀到底、两张照片插到位、章落下
const CUES = [[1330, 'snap'], [1500, 'tick'], [1640, 'tick'], [HIT, 'slam']];

module.exports = { open, openCity, opening, pressing, closing, cues, LONG, CUES };
