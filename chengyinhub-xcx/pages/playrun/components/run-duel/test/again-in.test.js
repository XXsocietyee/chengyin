/* 掷输了离开再回来，直接落在「认输？」：宠物要站在地上。最后一掷开场让它从半空落，重进那条路没人叫它落，它就一直挂着，头顶被切掉、气泡压到标题上。 */
const test = require('node:test'), assert = require('assert'), { rig } = require('./rig.js'), { createServer, CASES } = require('../demo.js');
for (const [kind, name] of [['end', 'end-lose'], ['mid', 'mid-noluck']]) test(`${name}：输了离开再回来，宠物站在地上`, async () => {
  const lifts = r => r.pet.log.filter(q => q[0] === 'raise').map(q => q[1]), c = CASES[name], v = createServer(c), net = (t, p) => ({ ms: 200, run: v.act(t, p) }), a = rig({ kind, run: v.state(), net });
  await a.until('wait'); await a.go(600); if (kind === 'end') { const q = lifts(a); assert.ok(Math.max(...q) > .1, '头一回开场还是要从半空落'); assert.equal(q[q.length - 1], 0, '开场落完还挂着'); }
  a.s.flow.cast(null); assert.equal(await a.until('ask'), 'ask'); a.free();
  const b = rig({ kind, run: v.state(), net }); await b.go(3000); assert.equal(b.s.flow.st, 'ask'); assert.deepEqual(lifts(b).filter(h => h > 1e-3), [], '回来以后挂在半空'); b.free();
});
