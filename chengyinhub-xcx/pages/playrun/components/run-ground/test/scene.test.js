/* node test/scene.test.js   用假画布跑全部逻辑。要等 run-pet（dice/m4-a）合进来才跑得起来。 */
const assert = require('assert');
const { createScene } = require('../scene.js'), { createSheets } = require('../../run-pet/sheets.js'), { toScreen, view } = require('../../run-pet/space.js'), { LOOKS, PALS } = require('../themes.js'), { bubble } = require('../talk.js');
const ctx = () => new Proxy({ globalAlpha: 1 }, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { if (typeof v === 'number') assert(!Number.isNaN(v), String(k)); o[k] = v; return true; } });
const make = (w, h) => { assert(w <= 1365 && h <= 1365, w + 'x' + h); const x = ctx(); return { width: w, height: h, getContext: () => x }; };
function open(o) {
  let t = 0, seen = []; const ims = [], blank = () => { const im = { width: 2880, height: 1524 }; ims.push(im); return im; };
  const s = createScene({ base: () => t, make, W: 390, H: 844, pet: 'peng', look: 'paper', pal: 'default', mode: 'duel', scale: 1.6, onView() {}, emit() {}, load: blank, sheets: clock => createSheets({ clock, tier: 'stage', pet: 'peng', resolve: (p, n) => 'pet:' + n, loader: blank }), ...o }), raw = ctx();
  const x = new Proxy(raw, { get: (c, k) => (k === 'drawImage' ? im => { if (im.src) seen.push(im.src); } : c[k]), set: (c, k, v) => { c[k] = v; return true; } });
  return { s, drawn: () => seen, adv(ms) { let n = 0; for (let i = 0; i < ms; i += 16) { t += 16; ims.splice(0).forEach(im => (im.src === 'bad' ? im.onerror && im.onerror() : im.onload && im.onload())); if (s.frame()) { n++; seen = []; s.paint(x); } } return n; } };
}
const tick = () => new Promise(r => setImmediate(r));
(async () => {
  for (const look of LOOKS) for (const pal of PALS) for (const mode of ['duel', 'free', 'arrive']) for (const near of [.3, .6, 1]) { const q = open({ look, pal, mode, data: { pos: { x: .1, near } } }); for (let i = 0; i < 400 && !q.s.ready; i++) q.adv(16); assert(q.s.ready, look + mode); q.adv(500); if (look !== 'stardust' || mode === 'duel') assert(Math.abs(q.s.box().bottom - toScreen(view(mode, 390, 844), { x: .1, near }).y) < 1); q.s.stop(); }
  for (const look of LOOKS) for (const mode of ['duel', 'free']) { const q = open({ look, mode, reduced: true }); for (let i = 0; i < 400 && !q.s.ready; i++) q.adv(16); q.adv(500); assert.strictEqual(q.adv(3000), 0, 'reduced 还在画 ' + look + mode); }
  { const q = open({ mode: 'free' }); q.adv(1000); let a, b; q.s.to({ x: -.6, near: .4 }).then(v => { a = v; }); q.adv(300); q.s.to({ x: .5, near: .9 }).then(v => { b = v; }); q.adv(9000); await tick(); assert.deepStrictEqual([a, b], [false, true]); let c; q.s.to({ x: 0, near: .5 }).then(v => { c = v; }); q.adv(100); q.s.stop(); await tick(); assert.strictEqual(c, false); assert.strictEqual(q.s.pending + q.s.jobs, 0); assert.strictEqual(q.s.sheets.size, 0); }
  { const q = open({ mode: 'free' }); q.adv(1000); q.s.road(30); q.adv(12000); assert(Math.abs(q.s.cam.s - 160) < .01); assert.strictEqual(q.s.actor.want, 'idle'); q.s.setMode('duel'); q.adv(4000); assert.strictEqual(q.s.view.tall, view('duel', 390, 844).tall); }
  { /* 离地、松手掉下来、头上顶纸；东西自己取图，取不到不画，换掉不留 */
    const q = open({ look: 'paper', mode: 'free' }); q.adv(1000); const b0 = q.s.box().bottom; q.s.raise(.8); q.adv(50); assert(b0 - q.s.box().bottom > 150, '没离地'); q.s.raise(0); q.adv(1500); assert(Math.abs(q.s.box().bottom - b0) < 1, '没落回去');
    q.s.raise(.5); q.s.gone(); q.adv(50); assert(Math.abs(q.s.box().bottom - b0) < 1, 'gone 没放下');
    q.s.things([{ id: 'a', x: 0, near: .4, src: 'ok', layers: [{ src: 'arm', x: .5, y: .5, w: .2, rot: 1 }] }, { id: 'b', x: .2, near: .5, src: 'bad' }]); q.s.carry('paper'); q.adv(200); const d = q.drawn(); assert(d.includes('ok') && d.includes('arm') && d.includes('paper') && !d.includes('bad'), d.join()); const me = d.findIndex(n => /^pet:/.test(n)); assert(me > d.indexOf('ok') && me > d.indexOf('arm') && me < d.indexOf('paper'), '前后不对 ' + d.join());
    for (let i = 0; i < 80; i++) { q.s.things([{ id: 'a', x: 0, near: .4, src: 'n' + i }]); q.adv(16); } assert(q.s.pics <= 24, '图没放掉 ' + q.s.pics); q.s.stop(); assert.strictEqual(q.s.pics, 0);
    const r = open({ look: 'paper', mode: 'free', reduced: true }); for (let i = 0; i < 400 && !r.s.ready; i++) r.adv(16); const c0 = r.s.box().bottom; r.s.raise(.6); r.adv(20); r.s.raise(0); r.adv(20); assert(Math.abs(r.s.box().bottom - c0) < 1, '减弱动态没直接落地');
  }
  for (const w of [320, 390, 430]) { const b = bubble('绕了一大圈，又绕了一小圈，总算在柜子底下找着了。', { x: w / 2, top: 400, body: 230, W: w, H: 844 }); assert(b.left >= 0 && b.left + b.w <= w && b.lines.length <= 2); }
  console.log('run-ground: 全过');
})().catch(e => { console.error(e); process.exit(1); });
