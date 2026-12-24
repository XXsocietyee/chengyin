/* 演一把，记下砸地、震动、抬头、沉：thud.test.js 用 */
'use strict';
const { rig } = require('./rig.js'), { createServer, CASES } = require('../demo.js'), { seed } = require('../../run-die/test/help.js');
async function gate(look, reduced) {
  seed(3); const c = CASES['first-win'], v = createServer(c), x = rig({ kind: c.kind, look, reduced, run: v.state(), net: (t, p) => ({ ms: 200, run: v.act(t, p) }) }), out = { hits: [], top: 0, nod: undefined, points: 0, sank: false, at: [] }, b = { drag: (a, h, dx, dy) => { out.top = Math.max(out.top, dy * 3.2); out.nod = dy; out.at.push(x.pet.at().x); }, loose: () => { out.nod = null; } };
  x.pet._s = { body: b }; x.pet.damp = () => 0.5; await x.until('wait'); const f0 = x.feel.length, un = x.s.die.on((k, d) => { if (k === 'bounce' || k === 'hit') out.hits.push({ i: d.i, v: d.v }); }), rip = x.pet.log.length; x.s.flow.cast([0.2, -1.2]);
  for (let i = 0; i < 700 && x.s.flow.st !== 'sum'; i++) { await x.go(16); if (x.s.scene.view.bob > 0) out.sank = true; out.most = Math.max(out.most || 0, x.s.scene.view.bob / 0.0175); out.points = Math.max(out.points, x.s.grit ? x.s.grit.P.n : 0); }
  await x.go(260); out.left = x.s.grit ? x.s.grit.P.n : -1; await x.go(900); out.feel = x.feel.slice(f0).map(q => q[1]); out.ripples = x.pet.log.slice(rip).filter(q => q[0] === 'ripple').length; out.bob = x.s.scene.view.bob; if (typeof un === 'function') un(); x.free(); return out;
}
module.exports = { gate };
if (require.main === module) (async () => { for (const l of ['stardust', 'survival']) console.log(JSON.stringify(Object.assign(await gate(l, false), { at: undefined }))); console.log(JSON.stringify(await gate('stardust', true))); })();
