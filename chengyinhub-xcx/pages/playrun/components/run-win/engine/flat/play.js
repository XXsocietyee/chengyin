/* 放图的骰子用的输赢：时刻、宠物、震动、镜头、快进全是 ../win.js 自己在走（没有 WebGL 时它照样走完，只是不画），
   这里只看它走到哪一刻，用二维画布画在同一块骰子画布上。接口和 playWin、prepareWin 一样，多收一样 canvas2d(w, h)：建小画布。 */
'use strict';
const win = require('../win.js'), { lightOf, groundOf } = require('../skin.js'), { clamp, sm } = require('../timeline.js'), MASK = require('../mask.js');
const { kitOf, SPAN } = require('./kit.js'), { field, petLit } = require('./field.js'), { cracks, drawCracks, drawPaper, drawJoints } = require('./cracks.js'), { drawFan, dustOf, drawDust, rng } = require('./bits.js');
const LIVE = new WeakMap(), one = c => (Array.isArray(c) ? c : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)), of255 = c => c.map(v => v / 255);
const vec = v => (v.length === 3 ? [v[0], v[1], v[2]] : [v.x, v.y, v.z]);

function colors(o) { const s = o.skin || lightOf(o.look, o.pal), q = { k: s.k, flr: s.floor || 0, raw: s }; ['a', 'f', 'hers', 'miss', 'empty', 'snow', 'g1'].forEach(k => { q[k] = one(s[k]); }); q.gold = s.gold.map(one); q.sky = one(s.sky || s.g1); return q; }
const take = o => { const s = colors(o), who = o.who || 'peng'; return { s, who, kit: kitOf(o.canvas2d, [o.look, o.pal, who, o.skin ? JSON.stringify(o.skin) : ''].join('|'), s, who) }; };
/* 提前把小图画好：分出高下那一刻不卡 */
function prepareWin(o) { let t = take(o); t.kit.warm(true); return { free() { if (t) t.kit.drop(); t = null; } }; }

/* 站位和计划：和 win.js 开头那几行同一个算法，路和格子直接用它的 road、plan */
function layout(o, s, quiet) {
  const { scene: { view }, die, rival, pet } = o, clock = o.clock || o.scene.clock, at = o.at == null ? clock.now() : Math.min(o.at, clock.now()), foot = p => { const D = view.dist(p.y); return vec(view.ground(D, (p.x - view.W / 2) * D / view.f)); };
  const a = die.at(), r = rival && rival.at(), b = pet && pet.box && pet.box(), A = die.pos ? vec(die.pos) : foot({ x: a.x, y: a.y + a.r * .8 }); let B = [A[0] + 4, 1, A[2] - 8];
  if (r) { const y = r.y + r.r * .8, D = view.dist(y), g = foot({ x: r.x, y }); B = [g[0], r.r * D / view.f * .8, g[2]]; }
  const P = b && b.h ? foot({ x: b.x, y: b.bottom }) : [A[0] - 4, 0, A[2] - 12], lum = .3 * s.g1[0] + .59 * s.g1[1] + .11 * s.g1[2], pale = sm(.3, .75, lum);
  const plan = win.plan({ kind: o.kind, ok: o.ok, n: o.n, total: o.total, need: o.need, crit: o.crit, lucky: o.lucky, luck: o.luck, again: o.again, next: o.next, before: o.landed == null ? null : at - o.landed, dPet: Math.hypot(P[0] - A[0], P[2] - A[2]), right: B[0] > P[0] ? 1 : 0, pale, kind3: s.k, quiet });
  return { A, B, P, plan, gain: .62 - .57 * pale, way: win.road(view, A, B, P, plan.need, a, r, plan.past, r ? r.r * (-B[2] - (view.dz || 0)) / view.f : 1) };
}
/* 扬起来的那几小团：时刻从计划里来 */
function puffsOf(L, o, s) {
  const r = rng(o.n * 131 + o.need), out = []; L.plan.cues.forEach(c => { if (c.who !== 'puff') return; const pet = c.what === 'pet', p = pet ? L.P : L.B; for (let i = pet ? 3 : 1; i--;) out.push([[p[0] + (r() - .5) * 1.5, (pet ? 0 : .4) + .3, p[2] + (r() - .5)], c.t / 1000, [(r() - .5) * 5, 1.5 + r() * 2.4, (r() - .5) * 4], pet ? 1 : .5, pet ? s.g1 : s.hers]); }); return out;
}

function playWin(o) {
  const { scene, die, rival, pet } = o, clock = o.clock || scene.clock, quiet = o.reduced != null ? !!o.reduced : !!scene.reduced; { const was = LIVE.get(scene); if (was) was.free(); }
  const { s, who, kit } = take(o), L = layout(o, s, quiet), { A, B, P, plan, way } = L, k = s.k, gnd = groundOf(o.look, o.pal), org = o.org || [0, 0], puffs = puffsOf(L, o, s), dust = quiet ? null : dustOf(k), pc = of255(MASK.TINT[who] || MASK.TINT.peng);
  const map = field({ k, low: of255(gnd.low), sky: s.sky, lamp: of255(gnd.lit), pool: gnd.pool, flr: s.flr, gain: L.gain, org }), pen = { n: 0 }, t0 = o.at == null ? clock.now() : Math.min(o.at, clock.now()); let dead = false, bye = null, cut = false, odd = false, lines = plan.lucky || k === 3 ? cracks(k, A, org, scene.view) : null;   // 光图平常隔一帧算一次，铺开那一段每帧都算
  /* 宠物和它那颗被叫去做什么，在路上记一份：轮廓要跟着换 */
  const shape = { n: 'idle', f: 0, flip: 1, lit: 1, t: t0 }; let sq = 0, sqv = 0, ln = 0, lnv = 0, lt = t0;
  const spy = (who, more) => (who ? Object.assign(Object.create(who), more) : who), pass = (who, m, a) => (typeof who[m] === 'function' ? who[m](...a) : undefined), see = (n, f, q) => { Object.assign(shape, { n, f, flip: q && q.flip ? -1 : 1, lit: q && q.lit ? -1 : 1, t: clock.now() }); };
  const inner = win.playWin(Object.assign({}, o, {
    pet: spy(pet, { act: (...a) => { see(a[0], null); return pass(pet, 'act', a); }, pose: (...a) => { see(a[0], a[1], a[2]); return pass(pet, 'pose', a); }, place: q => { P[0] = q.x; P[2] = -q.d; return pass(pet, 'place', [q]); }, squash: v => { if (!quiet) sqv += v; return pass(pet, 'squash', [v]); }, lean: v => { if (!quiet) lnv += v * 2.4; return pass(pet, 'lean', [v]); } }),
    rival: spy(rival, rival && rival.place ? { place: q => { B[0] = q.x; B[2] = -q.d; return pass(rival, 'place', [q]); } } : {})
  }));

  /* ---------- 这一刻 ---------- */
  const U = {}; function now() {
    const n = clock.now(), u = inner.state, f = bye ? 1 - sm(0, bye.ms, n - bye.t) : 1, t = n - t0; Object.assign(U, u); ['dim', 'ka', 'kb', 'lit', 'glo', 'au', 'core', 'veil', 'op', 'amp', 'petHers'].forEach(q => { U[q] = u[q] * f; });
    U.onp = u.on * f; U.solid = f * Math.min(u.wane ? clamp(u.dim * 2.4 - .1, 0, 1) : 1, quiet || inner.over ? 1 : clamp(t / 143, 0, 1)); U.gold = plan.lucky && (quiet || inner.over || t >= plan.tFlip); U.sec = t / 1000; [U.cA, U.cF] = U.gold ? s.gold : [s.a, s.f]; return U;
  }
  const stick = (g, img, x, y, w, h, a) => { if (a < .01) return; g.globalAlpha = Math.min(1, a); g.drawImage(img, x, y, w, h); pen.n++; };
  function cellAt() { const s = pass(pet || {}, 'drawn', []); if (s) Object.assign(shape, { n: s.name, f: s.frame, flip: s.flip ? -1 : 1 }); const f = shape.f == null ? (shape.n === 'cheer' ? Math.floor((clock.now() - shape.t) / 1000 * 15) % 14 : 0) : shape.f; let b = 0, d = 1e9; MASK.CELLS.forEach((c, i) => { const e = Math.abs(c[1] - f); if (c[0] === shape.n && e < d) { d = e; b = i; } }); return b; }

  /* 一格画在哪、多大：躺在地上的压扁，冲过去的立着 */
  const size = (v, c, up, ember) => { const p = v.proj(c[0], c[1], c[2]), z = -c[2] - (v.dz || 0), w = way.size * (1 + ember * .22) * 1.35; return [p.x, p.y, w, up ? w : Math.max(w * .42, 9.6 * w * 1.55 * Math.hypot(z, c[0] - (v.dx || 0)) / z / z)]; };
  function under(g, v) {
    pen.n = 0; const u = now(), a = die.at(), b = pet && pet.box && pet.box(); if (die.pos) A.splice(0, 3, ...vec(die.pos));
    const D = Math.max(1, -P[2] - (v.dz || 0)), H = b && b.h ? b.h / .98 : 0; g.save();
    if (u.solid > .004) { map.place(v, A, B, P, [Math.max(1, H * D / v.f), Math.max(1, H * D / v.f)], a); const pad = kit.pad('map', map.w, map.h); if (pad.by !== me) { pad.by = me; pad.fresh = true; map.stale(); } const t = clock.now() - t0; if (pad.fresh || (odd = !odd) || plan.ok && t > plan.tFree - 20 && t < plan.tFree + plan.turn + 700) { pad.fresh = false; map.paint(pad, u, u.cA, u.cF, s.hers); } pen.n++; stick(g, pad.cv, 0, 0, v.W, v.H, 1); }
    if (k === 3 && (u.lit > .02 || u.ka > .05)) { drawJoints(g, lines, v, u, pen); }
    if (u.au > .004) { drawCracks(g, lines, k, v, u, pen); }
    if (k === 1 && u.lit > .1 && u.R > 3 && u.R < 120) drawPaper(g, A, v, u, pen);
    if (u.glo > .01) drawFan(g, k, v.W, a, u, u.cA, u.cF, pen);
    /* 宠物在底下那块画布：把它的样子挖出来，再给它自己的明暗 */
    if (H) {
      const c = clamp(sq, -.4, .35), img = kit.pet(cellAt()), sil = () => { g.save(); g.transform((1 - c * .7) * shape.flip, 0, -ln * (1 + c), 1 + c, b.x, b.bottom); }, box = [-.75 * H, -1.4 * H, 1.5 * H, 1.5 * H];
      sil(); g.globalCompositeOperation = 'destination-out'; stick(g, img, ...box, 1); g.restore();
      if (u.dim > .004 || u.onp > .004) { const small = kit.pad('lit', 12, 12), tmp = kit.pad('cut', img.width, img.height), x = a.x - b.x, y = b.bottom - b.h * .5 - a.y, l = Math.hypot(x, y) || 1; petLit(small, u, u.cA, s.hers, pc, [x / l * shape.flip * shape.lit, y / l], pet.gain); const q = tmp.g; q.globalCompositeOperation = 'copy'; q.drawImage(img, 0, 0); q.globalCompositeOperation = 'source-in'; q.drawImage(small.cv, 0, 0, tmp.w, tmp.h); pen.n += 3; sil(); stick(g, tmp.cv, ...box, 1); g.restore(); }
    }
    /* 放开以后亮着的格子一直留着，这时还有尘：连成一笔填，先压一圈深边 */
    if (u.op > .004 && (u.wane || u.dust >= 0)) {
      const all = way.cells.filter((c, i) => (u.bk ? i < plan.need : u.head - i > .5)).map(c => size(v, c, way.cells.indexOf(c) >= plan.need, 0)); [[1.3, u.cF.map(x => x * .16), .55], [.96, u.cA, 1]].forEach(([z, c, al]) => {
        g.beginPath(); all.forEach(([x, y, w, h]) => { const a = w / 1.35 * .6 * z, b = h / 1.35 * .6 * z; g.save(); g.translate(x, y); g.scale(a, b); if (k === 3) g.rect(-1, -1, 2, 2); else { g.moveTo(1, 0); g.arc(0, 0, 1, 0, 7); } g.restore(); });
        g.fillStyle = 'rgb(' + c.map(x => Math.round(x * 255)).join() + ')'; g.globalAlpha = Math.min(1, u.op) * al; g.fill(); pen.n++; });
    } else if (u.op > .004) way.cells.forEach((c, i) => {
      const past = i >= plan.need, lit = Math.max(clamp(u.head - i, 0, 1), past || !u.bk ? 0 : clamp(i + 1 - (plan.need - u.bk), 0, 1)), miss = !past && i + .5 >= u.tot && u.ember > 0, hot = Math.max(i <= u.head ? Math.exp(-(Math.max(u.head - i - 1, 0) ** 2) * .12) : 0, u.bk > 0 ? Math.exp(-(Math.max(i - (plan.need - u.bk), 0) ** 2) * .08) : 0);
      const [x, y, w, h] = size(v, c, past, miss ? u.ember : 0), put = (img, al) => stick(g, img, x - w, y - h, w * 2, h * 2, al * u.op);
      if (lit > .5) put(kit.cell(hot > .5 ? 'hot' : 'on', u.gold), lit * Math.min(1, .62 + .38 * u.bright)); else if (past) return; else if (miss && u.ember > .5) put(kit.cell('miss'), quiet ? 1 : .88 + .12 * Math.sin(u.sec * 3 + i)); else put(kit.cell('off'), 1);
    });
    g.restore();
  }
  function over(g, v) {
    const u = U; g.save();
    if (!cut) puffs.forEach(([p, at, d, big, c]) => { const e = u.sec - at; if (e < 0 || e > .58) return; const q = v.proj(p[0] + d[0] * e, Math.max(.2, p[1] + d[1] * e - 3.5 * e * e), p[2] + d[2] * e), w = (.8 + e * 2.6) * big * v.f / Math.max(1, -p[2] - (v.dz || 0)); stick(g, kit.puff(c), q.x - w / 2, q.y - w / 2, w, w, .7 - e * 1.2); });
    const a = die.at(), r = rival && rival.at(); if (dust && u.dust >= 0 && u.amp > .004) drawDust(g, k, dust, v, A, u.dust, u.amp, [{ ...a, d: -A[2] - (v.dz || 0) }, r && { ...r, d: -B[2] - (v.dz || 0) }], u.cA, k === 2 && !u.gold ? s.snow : u.cF, pen);
    g.globalCompositeOperation = 'lighter'; const R = a.r * .795 * SPAN, halo = (kind, al) => { for (; al > .01; al -= 1) stick(g, kit.air(kind, u.gold), a.x - R, a.y - R, R * 2, R * 2, al); };
    halo('full', u.core * (1 - u.rim)); halo('hollow', u.core * u.rim); if (u.veil > .004) { const w = v.W * 1.5; stick(g, kit.air('veil', u.gold), a.x - w, a.y - w, w * 2, w * 2, u.veil); } g.restore();
  }
  const step = () => {
    if (dead) return; const n = clock.now(), dt = clamp((n - lt) / 1000, 0, .05); lt = n; for (let j = Math.ceil(dt / .016), h = dt / j; j > 0; j--) { sqv += (-sq * 210 - sqv * 11) * h; sq += sqv * h; lnv += (-ln * 150 - lnv * 8) * h; ln += lnv * h; }
    if (bye && n - bye.t >= bye.ms) free();
  };
  const layers = [{ z: -10, step, draw2d: under }, { z: 41, step() {}, draw2d: over }].map(l => { const d = l.draw2d; l.free = () => {}; l.draw2d = (g, v) => { if (!dead) d(g, v); }; scene.add(l); return l; });

  function free() { if (dead) return; dead = true; inner.free(); layers.forEach(l => scene.remove(l)); kit.drop(); lines = null; if (LIVE.get(scene) === me) LIVE.delete(scene); }
  const skip = () => { if (!inner.over && !dead) cut = true; inner.skip(); };
  const me = { promise: inner.promise, marks: inner.marks, skip, free, pen, tap() { const y = inner.tap(); if (y) cut = true; return y; },
    leave(ms, keep) { if (dead) return Promise.resolve(); if (!bye) { if (!inner.over) cut = true; bye = { t: clock.now(), ms: quiet ? 1 : ms || 300 }; bye.p = inner.leave(ms, keep); } return bye.p; }, get over() { return inner.over; }, get state() { return inner.state; } };
  LIVE.set(scene, me); return me;
}
module.exports = { playWin, prepareWin };
