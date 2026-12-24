/* 预先画好的骰子接进整场较量：图是假的，清单是出图那边真的那一份。看到的数从「这一格抠自哪张图第几格」反算。 */
'use strict';
{ const g = require('../../run-die/engine/glyph.js'), blank = { id: null, sub() {}, free() {} }; g.atlas = () => ({ tex: blank, left: 0, work() {} }); g.single = () => blank; }   // 只查点数，WebGL 那边不画数字
const test = require('node:test'), assert = require('node:assert/strict'), { rig } = require('./rig.js'), { createServer, CASES } = require('../demo.js'), { seed } = require('../../run-die/test/help.js'), { paper, small, face } = require('../../run-die-film/test/help.js'), { createPick } = require('../../run-die-film/engine/pick.js'), book = require('../../../../../../tools/run-die-film/manifest.json');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], PALS = ['default', 'yellow', 'red', 'blue', 'white'];
function film(kind, net) { const v = {}; return { v, pick: createPick({ store: { get: () => (kind === 'film' ? 'film:none' : ''), set: (k, x) => { v[k] = x; } } }), manifest: book, base: '', canvas: () => paper({ net }, [], () => 0), canvas2d: small }; }
function deal(c, o) { const v = createServer(c), f = film(o.by, o.imgs), x = rig(Object.assign({ kind: c.kind, run: v.state(), frame: 32, canvas: o.by === 'film' ? f.canvas() : undefined, film: f, net: (t, p) => ({ ms: o.ms || 200, run: v.act(t, p) }) }, o)); x.v = v; x.f = f; return x; }
const quiet = async x => { for (let i = 0; i < 12 && !x.s.die.body.drawn.cv; i++) await x.go(32); };
const table = (dice, luck) => ({ kind: 'mid', dice, stat: { hp: 2, sta: 5, luck }, deeds: [] });

/* 每个数 50 次，分四份各跑各的 */
const part = p => test(`图上的数等于服务器给的数：20 面各 50 次（${p + 1}/4）`, async () => {
  seed(p + 5);
  for (let n = p * 5 + 1; n <= p * 5 + 5; n++) for (let i = 0; i < 50; i++) {
    const x = deal(table([n], i % 6), { by: 'film', look: LOOKS[i % 4], pal: PALS[i % 5], ms: i < 24 ? 0 : i < 38 ? 300 : i < 47 ? 2000 : 7900 }), tag = `${n} 第 ${i} 次`; await x.until('wait'); assert.equal(x.s.scene.film, true); assert.equal(x.flat, false);
    x.s.flow.cast(i % 3 ? [Math.random() * 3 - 1.5, -Math.random() * 3] : undefined); await x.until('sum'); await quiet(x); assert.equal(face(x.s.die.body), n, tag); assert.equal(x.s.flow.cur.n, n); assert.equal(x.sent.length, 1);
    const c = x.s.die.at(), r = x.s.rival.at(); assert.ok(c.x - c.r >= 12 && c.x + c.r <= 378, tag + ' 出画'); assert.ok(Math.hypot(c.x - r.x, c.y - r.y) >= c.r + r.r, tag + ' 压到对手'); assert.ok(x.s.scene.art.peak <= 3); x.free();
  }
});
module.exports = { part, deal, film, face, quiet, table, CASES, LOOKS, PALS, test, assert };
