/* node test/scene.test.js   用假画布跑全部逻辑。要等 run-pet（dice/m4-a）合进来才跑得起来。 */
const assert = require('assert');
const { createScene } = require('../scene.js'), { createSheets } = require('../../run-pet/sheets.js'), { toScreen, view } = require('../../run-pet/space.js'), { LOOKS, PALS } = require('../themes.js'), { bubble } = require('../talk.js');
const ctx = () => new Proxy({ globalAlpha: 1 }, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { if (typeof v === 'number') assert(!Number.isNaN(v), String(k)); o[k] = v; return true; } });
const make = (w, h) => { assert(w <= 1365 && h <= 1365, w + 'x' + h); const x = ctx(); return { width: w, height: h, getContext: () => x }; };
function open(o) {
  let t = 0; const ims = [], s = createScene({ base: () => t, make, W: 390, H: 844, pet: 'peng', look: 'paper', pal: 'default', mode: 'duel', scale: 1.6, onView() {}, emit() {}, sheets: clock => createSheets({ clock, tier: 'stage', pet: 'peng', resolve: (p, n) => n, loader: () => { const im = { width: 2880, height: 1524 }; ims.push(im); return im; } }), ...o }), x = ctx();
  return { s, adv(ms) { let n = 0; for (let i = 0; i < ms; i += 16) { t += 16; ims.splice(0).forEach(im => im.onload && im.onload()); if (s.frame()) { n++; s.paint(x); } } return n; } };
}
const tick = () => new Promise(r => setImmediate(r));
(async () => {
  for (const look of LOOKS) for (const pal of PALS) for (const mode of ['duel', 'free', 'arrive']) for (const near of [.3, .6, 1]) { const q = open({ look, pal, mode, data: { pos: { x: .1, near } } }); for (let i = 0; i < 400 && !q.s.ready; i++) q.adv(16); assert(q.s.ready, look + mode); q.adv(500); if (look !== 'stardust' || mode === 'duel') assert(Math.abs(q.s.box().bottom - toScreen(view(mode, 390, 844), { x: .1, near }).y) < 1); q.s.stop(); }
  for (const look of LOOKS) for (const mode of ['duel', 'free']) { const q = open({ look, mode, reduced: true }); for (let i = 0; i < 400 && !q.s.ready; i++) q.adv(16); q.adv(500); assert.strictEqual(q.adv(3000), 0, 'reduced 还在画 ' + look + mode); }
  { const q = open({ mode: 'free' }); q.adv(1000); let a, b; q.s.to({ x: -.6, near: .4 }).then(v => { a = v; }); q.adv(300); q.s.to({ x: .5, near: .9 }).then(v => { b = v; }); q.adv(9000); await tick(); assert.deepStrictEqual([a, b], [false, true]); let c; q.s.to({ x: 0, near: .5 }).then(v => { c = v; }); q.adv(100); q.s.stop(); await tick(); assert.strictEqual(c, false); assert.strictEqual(q.s.pending + q.s.jobs, 0); assert.strictEqual(q.s.sheets.size, 0); }
  { const q = open({ mode: 'free' }); q.adv(1000); q.s.road(30); q.adv(12000); assert(Math.abs(q.s.cam.s - 160) < .01); assert.strictEqual(q.s.actor.want, 'idle'); q.s.setMode('duel'); q.adv(4000); assert.strictEqual(q.s.view.tall, view('duel', 390, 844).tall); }
  for (const w of [320, 390, 430]) { const b = bubble('绕了一大圈，又绕了一小圈，总算在柜子底下找着了。', { x: w / 2, top: 400, body: 230, W: w, H: 844 }); assert(b.left >= 0 && b.left + b.w <= w && b.lines.length <= 2); }
  console.log('run-ground: 全过');
})().catch(e => { console.error(e); process.exit(1); });
