'use strict';
// 护照等票夹：没下好停在合好的封面上，桌面接着动；下好了接着走完。不给 gate 的和原来一样
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const D = path.resolve(__dirname, '../../pages/playrun/components/run-passport'), { createFilm } = require(path.join(D, 'film.js')), T = require(path.join(D, 'times.js')), { measure, fit, FOOT } = require(path.join(D, 'kit.js')), Z = measure(390, 844);
function play({ gate, still = false, open = 1e9 }) {
  let now = 0, q = null, done = 0; const at = [], waits = [], clock = { now: () => now, raf: (f) => { q = f; return 1; }, caf() { q = null; } }, ok = { v: !gate };
  const book = { ms: T.long('paper', still), Z, F: fit(Z, FOOT), scene: (name, t, c) => at.push([name, t, c]), shot() {}, pace() {} };
  const film = createFilm({ book, clock, still, at: { i: still ? 2 : 3, t: 0, clock: 0, hold: false }, gate: gate && (() => ok.v), on: { frame() {}, button() {}, title() {}, wallet() {}, feel() {}, time() {}, done: () => { done = now; }, wait: (v) => waits.push([v, now]) } });
  film.run(); const run = (ms) => { const end = now + ms; while (now < end && q) { now += 16; if (now >= open) ok.v = true; const f = q; q = null; f(); } };
  return { film, run, at, waits, get done() { return done; } };
}
test('没下好：停在封面合好那一刻，钟接着走，点画面也跳不过去；下好了走完', () => {
  const p = play({ gate: true, open: 8000 }); p.run(7000); assert.equal(p.done, 0); assert.equal(p.waits.length, 1); assert.equal(p.waits[0][0], true);
  const a = p.at.at(-1), b = p.at.at(-60); assert.equal(a[1], b[1]); assert.ok(a[1] > T.home.breath[1] && a[1] < T.home.go[0], '合好了、书还没退走'); assert.ok(a[2] > b[2], '桌面还在动'); assert.equal(p.film.tap(), false);
  p.run(6000); assert.ok(p.done > 8000); assert.equal(p.waits.at(-1)[0], false); assert.equal(p.at.at(-1)[1], T.home.ms);
});
test('没停住以前点快进：也只到封面', () => { const p = play({ gate: true }); p.run(200); p.film.tap(); p.run(3000); assert.equal(p.done, 0); assert.ok(p.at.at(-1)[1] < T.home.go[0]); });
test('早就下好了、没给 gate、减弱动态：都不多停', () => {
  const a = play({ gate: false }), b = play({ gate: true, open: 0 }); a.run(9000); b.run(9000); assert.equal(a.done, b.done); assert.deepEqual(a.at, b.at); assert.ok(b.waits.every((w) => !w[0]));
  const c = play({ gate: true, still: true, open: 2000 }); c.run(1500); assert.equal(c.done, 0); c.run(2000); assert.ok(c.done > 2000);
});
