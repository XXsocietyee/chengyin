'use strict';
// node chengyinhub-xcx/tests/playrun/m5-10/plain.test.js   不掷骰的主题也一步一判
const assert = require('assert');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const { Machine } = require('../../../pages/playrun/components/q-shell/machine.js');
const eq = assert.deepStrictEqual; let n = 0; const t = (name, f) => { f(); n += 1; console.log('✓ ' + name); };
const row = (...a) => a.map((id) => ({ id, label: id }));
const KIT = { match: { type: 'match', left: row('a', 'b'), right: row('1', '2', '3') }, order: { type: 'sort', items: row('x', 'y', 'z') } };
/** 页面和假服务器：run 照 GET state 的样子给，act 记下来 */
function rig(kit, o = {}) {
  let k = { attempts: 0, failureSeq: 0, ...kit, ...o.kit }, st = { stop: null, node: 9004, run: 'run' in o ? o.run : { v: 1, enabled: false }, checkFail: 0, checkWait: 0 }, now = 0;
  const m = Machine({ look: 'paper' }), acts = [], pull = () => { m.drain().forEach((e) => { if (e.t === 'act') acts.push({ type: e.type, payload: e.payload }); }); };
  m.open({ kit: k, noEntry: true, ...st }, 0); pull();
  return { m, acts, v: () => m.view(), at: () => now, go: (d) => { now += d; m.tick(now); pull(); }, ans: (a) => { const r = m.answer(a, now); pull(); return r; }, set: (p, kk) => { Object.assign(st, p); k = { ...k, ...kk }; m.update({ kit: k, ...st }, now); pull(); },
    judge: (j) => { st.run = { v: 1, enabled: false, judges: { 9004: { nodeId: '9004', kind: kit.type, ...j } } }; m.update({ kit: k, ...st }, now); pull(); } };
}
t('连线一次一对，按 nodeId 问，全对了再整份交一次', () => {
  const s = rig(KIT.match); eq(s.v().data.step, true);
  s.ans({ pairs: [['a', '1']] }); eq(s.acts, [{ type: 'check', payload: { nodeId: '9004', payload: { pair: ['a', '1'] } } }]);
  s.judge({ seq: 1, result: 'step', bad: [], done: { pairs: [['a', '1']] } }); eq(s.v().phase, 'play');
  s.ans({ pairs: [['b', '3']] }); s.judge({ seq: 2, result: 'wrong', bad: ['b', '3'], done: { pairs: [['a', '1']] } }); eq([s.v().phase, s.v().receipt.wrong], ['wrong', ['b']]); s.m.settle({ seq: 2 }, s.at());
  s.ans({ pairs: [['b', '2']] }); s.judge({ seq: 3, result: 'solved', bad: [], done: { pairs: [['a', '1'], ['b', '2']] } });
  eq(s.v().phase, 'right'); eq(s.acts[3], { type: 'kitaction', payload: { type: 'match', action: 'submit', detail: { pairs: [['a', '1'], ['b', '2']] } } });
});
t('重进从判过的那里接着做', () => { const s = rig(KIT.match, { run: { v: 1, enabled: false, judges: { 9004: { kind: 'match', seq: 1, result: 'step', bad: [], done: { pairs: [['a', '1']] } } } } }); eq([s.v().data.done.pairs, s.v().phase], [[['a', '1']], 'play']); });
t('接口问不到：整份交，和现在一样', () => { for (const run of [null, undefined, {}]) { const s = rig(KIT.order, { run }); eq(s.v().data.step, false); s.ans({ order: ['x', 'y', 'z'] }); eq(s.acts[0].type, 'kitaction'); } });
t('掷骰的局照旧按站号问', () => { eq(C.slot({ run: { v: 1, enabled: true }, stop: 5, node: 9004 }), { stop: 5 }); eq(C.slot({ run: { v: 1, enabled: true }, node: 9004 }), null); eq(C.slot({ run: { v: 1, enabled: false }, stop: 0, node: 9004 }), null); });
t('题目自己的冷却不拦逐步判：错一步马上能再试', () => {
  const s = rig(KIT.order, { kit: { mistakeCooldownSec: 5 } }); s.ans({ order: ['y', 'x', 'z'] }); s.judge({ seq: 1, result: 'wrong', bad: ['x'], done: {} }); s.go(100); s.m.settle({ seq: 1 }, s.at());
  s.ans({ order: ['x', 'y', 'z'] }); eq(s.acts.length, 2);
});
t('排错的大字：服务器只说每一截头一条在第几，后面照交的顺序数', () => {
  const s = rig(KIT.order); s.ans({ order: ['z', 'x', 'y'] }); s.judge({ seq: 1, result: 'wrong', bad: ['x'], done: {}, text: '有一条放错了', peek: { text: '末班船', at: { z: 2, x: 0 } } });
  eq(s.v().data.peek, { text: '末班船', at: { z: 2, x: 0, y: 1 } }); s.m.settle({ seq: 1 }, s.at()); eq(s.v().msg, '有一条放错了');
});
t('大词不掷骰也有；残笔原样带给题', () => {
  eq(C.question(KIT.order, 'paper', { node: 9004, run: { v: 1, enabled: false, words: [{ nodeId: '9004', text: '末班船' }] } }).word, '末班船');
  const stub = { box: [0, 0, 900, 900], o: [1, 0], d: [[0, 0, 10, 10]] }; eq(C.question({ type: 'hangman', inputMode: 'pool', pool: ['灯'], slots: [{ i: 0, kind: 'BLANK', stub }] }, 'paper', {}).slots[0].stub, stub);
});
t('剧情走到只剩一个选项的段，新题面照接；题里没写题目就用站点题干', () => {
  const k = { type: 'branch', sessionId: 's', version: 3, title: '最后', body: '门开了。', stepId: 'z', options: [{ id: 'a', label: '走进去' }], ended: false }; eq(C.kindOf(k, 'paper'), 'story'); eq(C.kindOf({ ...k, options: [], ended: true }, 'paper'), '');
  eq(C.question({ type: 'hangman', inputMode: 'pool', pool: ['灯'], slots: [{ i: 0, kind: 'BLANK' }] }, 'paper', { stem: '船从哪儿开' }).q, '船从哪儿开');
});
t('外壳走完两段剧情，第二段只有一个选项', () => {
  const k1 = { type: 'branch', sessionId: 's', version: 1, title: '门口', body: '灯灭了。', stepId: 'a', options: [{ id: 'x', label: '等' }, { id: 'y', label: '走' }], ended: false }, k2 = { ...k1, version: 2, stepId: 'b', title: '最后', options: [{ id: 'z', label: '走进去' }] }, k3 = { ...k2, version: 3, ended: true, title: '结局', body: '天亮了。', options: [] };
  const s = rig(k1, { kit: {} }); s.ans({ index: 1 }); eq(s.acts.length, 1); s.m.update({ kit: k2, stem: '' }, s.at()); s.go(1500); s.m.settle({ seq: 1 }, s.at()); s.go(1500);
  eq([s.v().open, s.v().kind, s.v().data.options.length], [true, 'story', 1]); s.ans({ index: 0 }); eq(s.acts.length, 2);
});
t('错了还没演完就改好再交：照收，不会一直等', () => {
  const s = rig(KIT.order); s.ans({ order: ['y', 'x', 'z'] }); s.judge({ seq: 1, result: 'wrong', bad: ['x'], done: {} }); s.go(300); eq(s.v().phase, 'wrong');
  s.ans({ order: ['x', 'y', 'z'] }); eq(s.acts.length, 2); s.judge({ seq: 2, result: 'solved', bad: [], done: { order: ['x', 'y', 'z'] } }); eq(s.v().phase, 'right');
});
t('重进以后没有当时那一份：不画错位的大字', () => {
  const run = { v: 1, enabled: false, judges: { 9004: { kind: 'order', seq: 1, result: 'wrong', bad: ['x'], done: {}, peek: { text: '末班船', at: { z: 2, x: 0 } } } } }; eq(rig(KIT.order, { run }).v().data.peek, null);
});
t('分类做对一轮退出再进：没有 cats 也不当成错过', () => {
  const kit = { type: 'classify', prompt: 'p', bins: ['甲', '乙', '丙'].map((l, i) => ({ id: 'b' + i, label: l })), items: ['一', '二', '三'].map((l, i) => ({ id: 'i' + i, label: l })), attempts: 0 };
  const run = (seq) => ({ v: 1, enabled: false, judges: { 9004: { kind: 'sorting', seq, result: 'step', bad: [], done: { placement: { i0: 'b0' } } } } });
  eq([rig(kit, { run: run(1) }).v().first, rig(kit, { run: run(2) }).v().first], [true, false]);
});
t('分类带 rounds：空的一类也算做完；标题和做法分开写的都显示', () => {
  const kit = { type: 'classify', prompt: 'p', bins: ['甲', '乙', '丙', '丁'].map((l, i) => ({ id: 'b' + i, label: l })), items: ['一', '二'].map((l, i) => ({ id: 'i' + i, label: l })), attempts: 0 };
  const v = rig(kit, { run: { v: 1, enabled: false, judges: { 9004: { kind: 'sorting', seq: 2, result: 'step', bad: [], done: { placement: { i0: 'b0' }, rounds: 2 } } } } }).v();
  eq([v.first, v.data.done.rounds], [true, 2]);
  const hang = (p) => C.question(Object.assign({ type: 'hangman', inputMode: 'pool', pool: ['灯'], slots: [{ i: 0, kind: 'BLANK' }] }, p), 'paper', {});
  const both = hang({ title: '门外五个字', prompt: '对照左边的表填' }), one = hang({ title: '门外五个字' });
  eq([both.q, both.body, one.q, one.body], ['门外五个字', '对照左边的表填', '门外五个字', '']);
});
t('五张以上的图先走原来的画面；支线题带图、带语音不丢；支线残笔带着', () => {
  const pics = (n) => ({ type: 'qa', mode: 'pick', options: Array.from({ length: n }, (_, i) => ({ id: 'o' + i, label: 'x', img: 'a.jpg' })) }); eq([C.kindOf(pics(4), 'paper'), C.kindOf(pics(6), 'paper')], ['image', '']);
  const side = (kit, config) => C.sideKit({ side: { question: { kit, config } } }), o = [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }];
  eq([C.kindOf(side('qa', { mode: 'pick', options: o }), 'paper'), C.kindOf(side('qa', { mode: 'pick', options: o, audioUrl: 'a.mp3' }), 'paper')], ['choice', '']);
  eq(side('hangman', { inputMode: 'pool', pool: ['灯'], slots: [{ i: 0, kind: 'BLANK', stub: { box: [0, 0, 9, 9] } }] }).slots[0].stub.box.length, 4);
});
t('重进以后服务器说冷却没过：等够秒数自己再发，不说没交上', () => {
  const s = rig(KIT.order); s.ans({ order: ['x', 'y', 'z'] }); s.set({ checkFail: 1, checkWait: 3 }); eq([s.v().phase, s.v().off], ['judging', false]); s.go(2900); eq(s.acts.length, 1); s.go(200); eq(s.acts.length, 2); eq(s.acts[0], s.acts[1]);
});
t('次数用完：正在等的那一次收下来，不再让答', () => { const s = rig(KIT.order); s.ans({ order: ['y', 'x', 'z'] }); s.set({}, { finished: true, feedback: '到此为止' }); eq([s.v().phase, s.v().receipt.over], ['wrong', true]); s.m.settle({ seq: s.v().receipt.seq }, s.at()); eq(s.ans({ order: ['x', 'y', 'z'] }), false); });
console.log(n + ' 项全过');
