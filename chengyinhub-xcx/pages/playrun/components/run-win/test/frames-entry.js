/* 比颜色用的小程序那一半：真的骰子、真的地面和宠物、真的输赢，站位照网页量来的那一刻摆，假时钟一格 16 毫秒。只在 frames.js 里用，不进小程序。 */
'use strict';
const { createScene } = require('../../run-die/engine/scene.js'), { makeDie, restDie } = require('../../run-die/engine/die.js'), ground = require('../../run-ground/scene.js'), { petPort } = require('../../run-duel/engine/pet-port.js'), { createLamp } = require('../../run-duel/engine/lamp.js'), { fakeClock } = require('../../../core/clock.js'), { playWin, prepareWin } = require('../engine/win.js'), { groundOf } = require('../engine/skin.js');
const TALL = 186 * .86 / .3, soft = (dt, k) => 1 - Math.exp(-dt * k), ART = ['idle', 'sniff', 'cheer', 'sad', 'poke', 'walkf', 'walkb', 'walkq', 'walkr'];
/* w：网页那一刻 {W, H, dz, dx, before, die:{p, q}, rival:[x, d], pet:[x, d], opt:{…}}；o：{look, pal, pet, reduced} */
async function mount(o, w) {
  const doc = document, { W, H } = w, box = doc.getElementById('w'), cvs = ['a', 'b'].map(k => doc.getElementById(k)), clock = fakeClock(16), make = (a, b) => { const c = doc.createElement('canvas'); c.width = a; c.height = b; return c; }, img = {};
  await Promise.all(ART.map(n => new Promise(r => { const i = new Image(); i.onload = () => { img[n] = i; r(); }; i.onerror = r; i.src = `/pets/${o.pet || 'peng'}/${n}.webp`; }))); cvs[0].width = W * 2; cvs[0].height = H * 2;
  const g = ground.createScene({ base: clock.now, W, H, pet: o.pet || 'peng', look: o.look, pal: o.pal, mode: 'duel', reduced: !!o.reduced, scale: 2, data: { tall: TALL }, make, load: () => new Image(), onView() {}, emit() {}, sheets: () => ({ keep() {}, ready: n => !!img[n], get: n => img[n], failed: n => !img[n], clear() {} }) }), x = cvs[0].getContext('2d'); g.top = 0;
  const S = createScene({ canvas: cvs[1], W, H, dpr: 2, look: o.look, pal: o.pal, reduced: !!o.reduced, clock, canvas2d: make }), V = S.view, comp = Object.assign(Object.create(g), { _s: g, _cv: cvs[0], _ctx: x, _frame() { g.frame(); }, rest() {} }), port = petPort(V, comp, () => {}, .98, TALL), lamp = createLamp({ pet: port, ground: groundOf(o.look, o.pal), still: !!o.reduced }), q = w.opt, errs = [];
  const die = makeDie(S, { luck: q.luck, hidden: false }), rival = restDie(S, { n: q.need, d: w.rival[1], x: w.rival[0], scale: 1.34 }), B = die.body;
  /* 骰子脚下那摊调成什么颜色，照网页这一把的 */
  const tint = w.under && w.under.a > .01 ? w.under : null, glow = port.glow; if (tint) port.glow = q => glow(Object.assign({}, q, { dc: tint.c, da: tint.a }));
  port.place({ x: w.pet[0], d: w.pet[1] }); die.throw([0, -1], { tense: 0 }); const p = die.land(q.n, { tense: 0 }); die.skip(); await p; if (q.total !== q.n && q.n !== 20) die.face(String(q.total), { ms: 0 }); B.p = w.die.slice(); rival.heat(.8);
  let win = null, L = { z: 1, x: 0, y: 0, up: 0 }; const adv = ms => { clock.adv(ms); const dt = ms / 1000; V.dz += (0 - V.dz) * soft(dt, 3.2); V.dx += (0 - V.dx) * soft(dt, 5); if (!win) { die.heat(1); rival.heat(.8); } S.tick(ms); lamp.step(dt, die.pos, port.here); port.step(dt); };
  const paint = () => { g.repaint(); g.frame(); x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, W, H); g.paint(x); };
  V.dz = w.dz; V.dx = w.dx; for (let i = Math.max(4, Math.round(w.before / 16)); i > 0; i--) { V.dz = w.dz; V.dx = w.dx; adv(16); g.frame(); B.p = w.die.slice(); } V.dz = w.dz; V.dx = w.dx; S.draw(); paint();
  const warm = prepareWin({ scene: S, look: o.look, pal: o.pal, who: o.pet });
  win = playWin(Object.assign({ scene: S, die, rival, pet: port, clock, look: o.look, pal: o.pal, who: o.pet, reduced: !!o.reduced, landed: clock.now() - w.before, org: [0, -130], onError: e => errs.push(e.message), canvas2d: make, under: tint, lens: l => { L = l; box.style.transformOrigin = `${l.x}px ${l.y}px`; box.style.transform = `translateY(${-l.up}px) scale(${l.z})`; } }, q));
  const far = q => { const k = L.z; return Object.assign({}, q, { x: L.x + (q.x - L.x) * k, y: L.y + (q.y - L.y) * k - L.up, r: q.r * k }); }, seen = () => { const b = port.box(), y = v => L.y + (v - L.y) * L.z - L.up; return { x: L.x + (b.x - L.x) * L.z, top: y(b.top), bottom: y(b.bottom) }; };
  let t = 0; return { win, S, go(to) { while (t < to) { const d = Math.min(16, to - t); t += d; adv(d); g.frame(); } S.draw(); paint(); return { errs, die: far(die.at()), foe: far(rival.at()), pet: seen(), gl: S.gl.getError(), tier: win.marks, over: win.over, U: Object.assign({}, win.state), z: L.z, L: Object.assign({}, L) }; }, skip() { win.skip(); S.tick(0); paint(); }, warm };
}
module.exports = { mount };
