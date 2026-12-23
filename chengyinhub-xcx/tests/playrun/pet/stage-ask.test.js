/* node stage-ask.test.js   宠物模式接到总控上的两处：问话交给服务器；那一段路的 paper 转成组件认的 carry */
const assert = require('assert'), R = '../../../pages/playrun/components/run-stage/engine/', flow = require(R + 'flow.js'), wire = require(R + 'wire.js'), { dress } = require(R + 'dress.js');
const RUN = { stateVersion: 3, phase: 'PLAY', zero: [], echo: [], deeds: [], ending: {}, road: { now: 1 }, start: { n: 11, final: true }, stat: { hp: 3 } };
(async () => {
  let s = { ...flow.create({ pet: 'peng' }), run: RUN, scene: 'pet', dirty: false }; const go = e => { const r = flow.next(s, e); s = r.state; return r; };
  let r = go({ type: 'act', name: 'pet.ask', payload: { stop: 3, i: 2 } }); assert.deepStrictEqual([r.ask.op, r.ask.args], ['ask', { stop: 3, i: 2 }]);
  const got = []; assert.strictEqual((await wire.run({ ask: async (...a) => { got.push(a); return { ok: true, run: RUN }; } }, r.ask)).ok, true); assert.deepStrictEqual(got, [[3, 2]]);
  r = go({ type: 'answer', id: r.ask.id, res: { ok: false, why: 'refused', msg: '不行' } }); assert.strictEqual(s.notice, null, '没东西送也弹了提示'); assert.strictEqual(r.ask.op, 'state');
  const leg = { stop: 3, paper: 'poster' }, d = dress({ name: 'run-pet-mode', data: {} }, RUN, { petMode: { leg } }); assert.strictEqual(d.leg.carry, 'poster'); assert.strictEqual(leg.carry, undefined);
  assert.strictEqual(dress({ name: 'run-pet-mode', data: {} }, RUN, { petMode: { leg: { paper: 'a', carry: 'b' } } }).leg.carry, 'b'); assert.deepStrictEqual(dress({ name: 'run-pet-mode', data: { x: 1 } }, RUN, {}), { x: 1 });
  console.log('stage-ask: 全过');
})().catch(e => { console.error(e); process.exit(1); });
