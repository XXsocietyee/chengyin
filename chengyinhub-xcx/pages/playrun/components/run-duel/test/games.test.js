/* 用合同的假服务器（contract/dice-run/mock-server.js）走完整局：开局、分点、路上、结尾，断网、丢回执、连点都有。真的状态机、真的骰子、真的输赢 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { call } = require('../../../../../../contract/dice-run/mock-server.js'), { STATE, ACTIONS } = require('../../../core/contract.js'), { rig } = require('./rig.js'), { seed } = require('../../run-die/test/help.js');
seed(9); let who = 0;
const API = { start: '/api/play/check/run/start', points: '/api/play/check/run/points', roll: '/api/play/check/run/roll', reroll: '/api/play/check/run/reroll', accept: '/api/play/check/run/accept', heal: '/api/play/check/run/heal', deed: '/api/play/check/run/deed', side: '/api/play/check/run/side', check: '/api/play/check/run/check', hint: '/api/play/check/run/hint', item: '/api/play/check/run/item', ask: '/api/play/check/run/ask', state: '/api/play/check/run/state' };
function table(topicId, pet) {
  const user = 'r2a' + ++who, api = (m, op, p) => call(user, m, op === 'state' ? STATE : ACTIONS[op].url, Object.assign({ topicId, pet: pet || 'peng' }, p)), dev = (op, p) => call(user, 'GET', '/dev/' + op, Object.assign({ topicId }, p)).data, state = () => api('GET', 'state').data, log = [];
  /* 演一场。how(s, x) 决定问要不要重掷时怎么办；taps 连点几下 */
  async function duel(kind, o) {
    o = o || {}; const look = ['stardust', 'paper', 'survival', 'cyber'][who % 4], x = rig({ kind, run: state(), look, from: kind === 'first' ? null : { x: 100, y: 400, w: 34 }, reduced: o.reduced, net: (t, p) => { log.push(t); const r = t === 'refresh' ? api('GET', 'state') : api('POST', t, p); return r.drop || r.errorCode ? { ms: 150, fail: r.errorCode || 'NET' } : { ms: 150, run: r.data }; } });
    for (let i = 0; i < 12 && x.s.flow.st !== 'done'; i++) { await x.until(['wait', 'ask', 'done']); if (x.s.flow.st === 'wait') for (let j = 0; j < (o.taps || 1); j++) x.s.flow.cast([0.2, -1.2]); else if (x.s.flow.st === 'ask') for (let j = 0; j < (o.taps || 1); j++) o.again ? x.s.flow.again() : x.s.flow.accept(); await x.go(64); }
    assert.equal(x.s.flow.st, 'done', kind); assert.equal(x.done.length, 1, kind + ' 只报一次'); const d = state()[{ first: 'start', mid: 'mid', end: 'end' }[kind]], r = x.done[0][1]; assert.deepEqual([r.n, r.total, r.ok, r.crit, r.lucky, r.rerolled], [d.n, d.total, !!d.ok, !!d.crit, !!d.lucky, !!d.rerolled]); assert.notEqual(d.final, false); assert.equal(x.s.flow.shown, d.total); x.free(); return r;
  }
  return { api, dev, state, duel, log, walk: n => { for (let i = 0; i < n; i++) dev('stop', { kind: 'choice', clean: 0 }); } };
}
const points = (t, hp, sta, luck) => { const r = t.api('POST', 'points', { hp, sta, luck }); assert.equal(r.code, 200, JSON.stringify(r)); };
test('全过', async () => {
  const t = table(1); t.dev('dice', { n: '15,12,19' }); assert.equal((await t.duel('first')).ok, true); points(t, 5, 9, 1); t.walk(3); assert.equal(t.state().canRoll, 'mid'); assert.equal((await t.duel('mid')).ok, true); assert.ok(t.state().side); t.api('POST', 'side', { seq: 0, payload: '{"optionId":"a"}' }); t.walk(5); assert.equal(t.state().canRoll, 'end'); assert.equal((await t.duel('end')).ok, true); const s = t.state(); assert.equal(s.phase, 'DONE'); assert.equal(s.ending.version, 'whole'); assert.deepEqual(t.log, ['start', 'roll', 'roll']);
});
test('开局没过、路上没过、重掷后过', async () => {
  const t = table(1, 'mian'); t.dev('dice', { n: '4,3,18,2' }); const f = await t.duel('first'); assert.equal(f.ok, false); assert.equal(f.base, 6); assert.equal(f.extra, 2); points(t, 1, 4, 1); t.walk(3); const m = await t.duel('mid', { again: true }); assert.equal(m.ok, true); assert.equal(m.rerolled, true); assert.equal(t.state().stat.luck, 0); assert.deepEqual(t.log, ['start', 'roll', 'reroll']);
});
test('两样都归零，撞回来以后照样掷结尾', async () => {
  const t = table(1); t.dev('dice', { n: '6,14,9' }); await t.duel('first'); points(t, 1, 5, 0); t.walk(3); await t.duel('mid'); t.walk(5); t.dev('wrong', { stop: 1, kind: 'choice' }); let s = t.state(); assert.deepEqual([...s.zero].sort(), ['hp', 'sta']); assert.equal(s.canRoll, '');
  assert.equal(t.api('POST', 'heal', { what: 'all', seq: s.heals.hp + s.heals.sta }).code, 200); s = t.state(); assert.deepEqual(s.zero, []); assert.equal(s.canRoll, 'end'); await t.duel('end'); assert.equal(t.state().phase, 'DONE');
});
test('断网、服务器做了没回、同一步点好几次：不多掷、不多扣、不卡住', async () => {
  const t = table(1); t.dev('dice', { n: '13,5,17,20' }); t.dev('fail', { code: 'DROP' }); assert.equal((await t.duel('first', { taps: 5 })).n, 13); assert.deepEqual(t.log.splice(0), ['start', 'refresh', 'start']); points(t, 4, 9, 0); t.api('POST', 'item', {}); t.walk(3);
  t.dev('fail', { code: 'LOST' }); const m = await t.duel('mid', { taps: 5 }); assert.equal(m.n, 5); assert.deepEqual(t.log.splice(0), ['roll', 'refresh']); t.walk(5); t.dev('fail', { code: 'DR_CONFLICT' }); const e = await t.duel('end', { taps: 3 }); assert.equal(e.n, 17); assert.deepEqual(t.log.splice(0), ['roll', 'refresh', 'roll']); assert.equal(t.state().phase, 'DONE');
});
test('重掷那一下丢了回执：重读以后再扔直接演，幸运只烧一次', async () => {
  const t = table(1); t.dev('dice', { n: '12,4,16' }); await t.duel('first'); points(t, 1, 9, 2); t.walk(3); let n = 0; const real = t.log.push.bind(t.log); t.log.push = v => { if (v === 'reroll' && !n++) t.dev('fail', { code: 'LOST' }); return real(v); }; const m = await t.duel('mid', { again: true }); assert.equal(m.n, 16); assert.deepEqual([...t.log], ['start', 'roll', 'reroll', 'refresh']); assert.equal(t.state().stat.luck, 0);
});
test('分支绕过骰子那一站：路上不掷，走到终点直接掷结尾；减弱动态也走得通', async () => {
  const t = table(5); t.dev('dice', { n: '14,20' }); await t.duel('first', { reduced: true }); points(t, 5, 8, 1); t.dev('stop', { kind: 'image' }); t.dev('stop', { kind: 'image', to: 4 }); t.dev('stop', { kind: 'image' }); assert.equal(t.state().canRoll, ''); t.dev('stop', { kind: 'image', to: 8 }); t.dev('stop', { kind: 'image' }); const s = t.state(); assert.equal(s.mid, null); assert.equal(s.canRoll, 'end'); const e = await t.duel('end', { reduced: true }); assert.equal(e.crit, true); assert.equal(e.total, 20); assert.equal(t.state().ending.version, 'whole');
});
