'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host.js');
const { create } = require('../../pages/play/utils/dice-pet.js');
const { dress } = require('../../pages/playrun/components/run-stage/engine/dress.js');
const sample = require('../../../contract/dice-run/samples.json')['走故事'];
const root = path.resolve(__dirname, '../..');
const dir = 'pages/playrun/components/';
const state = { ...sample, sessionId: '7', road: { now: 2, nodeId: '2', over: false }, deeds: [], items: [], gifts: [] };

function project(run, kind, extra) {
  const dice = { page: {} };
  const nodes = [{ nodeId: 2, advancedConfig: { [kind]: { enabled: true } } }];
  const page = { data: { dice, nodes, nextNode: { nodeId: 2 }, flowCompass: { state: 'here' }, walkPill: {}, ...extra } };
  const pet = create(page, p => Object.assign(dice, p), Promise.resolve(null));
  try {
    pet.run(run);
    return dress({ name: 'run-pet-mode', data: {} }, run, dice.page);
  } finally { pet.free(); }
}

for (const [kind, thing, part, play] of [
  ['photoCheck', 'camera', 'film', 'pose'], ['branch', 'mailbox', 'stamp', 'toss'], ['qa', 'gate', 'ring', 'code']
]) test('L5-389 故事宿主到整屏，默认零件不进包 ' + kind, async t => {
  const data = project(state, kind);
  assert.deepEqual([data.leg.thing, data.leg.part, data.leg.play], [thing, part, play]);
  if (kind === 'branch') assert.equal(data.leg.count, 6);
  assert.ok(!Object.values(data.leg).includes(undefined));
  const env = createEnv({ root });
  const inst = env.make(dir + 'run-pet-mode/index', { show: true, run: state, data });
  t.after(() => inst.destroy());
  await env.clock.wait(4800);
  inst.tap(inst.find(n => n.at.catchtap === 'tapHeld')[0]);
  await env.clock.wait(700);
  inst.tap(inst.find(n => n.at.bindtap === 'tapPart')[0]);
  assert.equal(inst.self.gs.id, play);
  assert.ok(!inst.events.some(e => e.n === 'act' && e.d.type === 'pet.take'));
  assert.deepEqual(env.errors, []);
});

test('L5-389/390 留空、安静、局已结束、错站都不补，已配保留纸与次数', () => {
  for (const run of [{ ...state, leg: null }, { ...state, place: { quiet: [2] } }, { ...state, enabled: false },
    { ...state, road: { now: 2, nodeId: '3' } }, { ...state, road: { now: 2, nodeId: '2', over: true } }]) {
    assert.equal(project(run, 'branch').leg?.play, undefined);
  }
  const leg = { stop: 2, thing: 'rail', part: 'rope', play: 'catch', count: 9, paper: 'note' };
  const got = project({ ...state, leg, deeds: [2] }, 'branch').leg;
  assert.deepEqual([got.thing, got.part, got.play, got.count, got.carry, got.got, got.done],
    ['rail', 'rope', 'catch', 9, 'note', true, true]);
  assert.ok(!got.localPart);
});

test('L5-288 盖住和切后台分别隔离，全部恢复才重新开放', async t => {
  const env = createEnv({ root });
  const inst = env.make(dir + 'run-pet-mode/index', { show: true, run: state, data: project(state, 'qa') });
  t.after(() => inst.destroy());
  await env.clock.wait(300);
  const check = flag => {
    const a = inst.find(n => n.at['aria-role'] === 'dialog')[0].at;
    assert.equal(a.class.includes('rm--inactive'), flag);
    assert.deepEqual([a.inert, a['aria-hidden'], inst.find(n => n.tag === 'input')[0].at.disabled], [flag, flag, flag]);
  };
  check(false);
  inst.self.freeze(true); check(true);
  inst.page('hide'); inst.self.freeze(false); check(true);
  inst.page('show'); check(false);
  inst.props({ show: false });
  assert.equal(inst.find(n => n.at['aria-role'] === 'dialog').length, 0);
});

const leg = { stop: 2, play: 'ask', thing: 'radio', ask: { items: [{ q: '甲', say: '一' }, { q: '乙', say: '二' }] } };
const run = { ...state, leg };
const next = { ...run, stateVersion: run.stateVersion + 1 };
const proof = { stop: 2, i: 0, receiptId: 'synthetic', routeName: '样例甲' };
async function ask(t, reply) {
  const env = createEnv({ root });
  const stage = env.make(dir + 'run-stage/index', { look: 'paper' });
  t.after(() => stage.destroy());
  let calls = 0;
  const send = async (url, method, args) => {
    if (url.endsWith('/ask')) {
      calls++;
      assert.deepEqual([args.stop, args.i], [2, 0]);
      return { code: 200, data: reply };
    }
    return { code: 200, data: run };
  };
  stage.self.start({ send, topicId: 1, sessionId: run.sessionId });
  await env.clock.wait(1500);
  stage.self.tell('pet-open');
  await env.clock.wait(2200);
  const inst = [...stage.kids.values()].find(k => k.tag === 'run-pet-mode');
  inst.tap(inst.find(n => n.at.bindtap === 'tapPart')[0]);
  const pet = inst.self, acts = [], tell = pet.tell;
  pet.tell = function (op, ...a) { if (op === 'act') acts.push(a[0]); return tell.call(this, op, ...a); };
  const opt = inst.find(n => n.at.bindtap === 'tapOption' || n.at.catchtap === 'tapOption')[0];
  inst.tap(opt);
  await env.clock.wait(100);
  assert.equal(calls, 1);
  assert.deepEqual(env.errors, []);
  return { pet, inst, acts, env, cheers: () => inst.events.filter(e => e.n === 'feel' && e.d.name === 'cheer').length };
}

test('L5-541/547 经真实总控，仅新回执提示路线并欢呼一次', async t => {
  const reply = { ...next, askUnlock: proof };
  const { pet, inst, acts, cheers, env } = await ask(t, reply);
  assert.equal(pet.data.toast, '多了一条路 样例甲');
  assert.ok(inst.find(n => String(n.at.class).includes('is-route')).length);
  assert.ok(acts.includes('cheer'));
  assert.equal(cheers(), 1);
  inst.props({ run: { ...reply, stateVersion: reply.stateVersion + 1 } });
  await env.clock.wait(2500);
  assert.equal(cheers(), 1);
  assert.equal(pet.data.toast, '');
});

test('L5-541/547 物品不是开路凭据，错题序、错站、缺字段、旧版本、离场都静默', async t => {
  const { pet, cheers } = await ask(t, { ...next, items: [{ from: 'ask', stop: 2, name: '样例', in: 'bag' }] });
  assert.match(pet.data.toast, /拿到/);
  const check = pet.watchUnlock({ stop: 2, i: 1 });
  const fresh = { ...next, stateVersion: next.stateVersion + 1, askUnlock: { ...proof, i: 1 } };
  for (const bad of [{ i: 0 }, { stop: 3 }, { receiptId: '' }, { routeName: ' ' }, { receiptId: null }]) {
    check({ ...fresh, askUnlock: { ...fresh.askUnlock, ...bad } });
  }
  check({ ...fresh, sessionId: '8' });
  check({ ...fresh, stateVersion: next.stateVersion });
  check({ ...fresh, leg: { ...leg, stop: 3 } });
  check({ ...fresh, road: { ...fresh.road, over: true } });
  assert.equal(pet.lastUnlock, undefined);
  pet.quit();
  check(fresh);
  assert.equal(pet.lastUnlock, undefined);
  assert.equal(cheers(), 0);
});

test('L5-541 同次送物先显示物品，收起问话后不残留路线，也不重播回执', async t => {
  const reply = { ...next, askUnlock: proof, items: [{ from: 'ask', stop: 2, name: '样例', in: 'bag' }] };
  const { pet, cheers, env } = await ask(t, reply);
  assert.match(pet.data.toast, /拿到/);
  assert.equal(cheers(), 0);
  await env.clock.wait(2410);
  assert.equal(pet.data.toast, '多了一条路 样例甲');
  assert.equal(cheers(), 1);
  pet.watchUnlock({ stop: 2, i: 0 })({ ...reply, stateVersion: reply.stateVersion + 1 });
  pet.quit();
  assert.equal(pet.data.toast, '');
  await env.clock.wait(2500);
  assert.equal(cheers(), 1);
});
