const test = require('node:test'), {assert, flush, F} = require('./help'), {createPlay} = require('../engine/play'), demo = require('../demo');
const make = (name, o = {}) => { const ev = [], s = demo.states[name], p = createPlay({canvas: null, W: 390, H: 844, dpr: 2, clock: F.clock(), ...s, ...o, say: (k, d) => ev.push([k, d])}); return {p, s, ev, acts: () => ev.filter(e => e[0] === 'act').map(e => e[1]), done: () => ev.filter(e => e[0] === 'done').map(e => e[1]), feels: () => ev.filter(e => e[0] === 'feel').map(e => e[1].name), async go(ms) { for (let t = 0; t < ms; t += 20) { p.scene.tick(20); await flush(); } }}; };

test('拎起来甩出去：只问一次；回执来两次只演一次；迟到的旧回执不理', async () => {
  const x = make('路上，三颗幸运'); await x.go(1200); const c = x.p.die.at(); x.p.down({x: c.x, y: c.y}, 0); for (let i = 1; i < 12; i++) { x.p.move({x: c.x + i * 8, y: c.y - i * 12}, i * 16); await x.go(20); } x.p.up(); x.p.cast();
  assert.deepEqual(x.acts(), [{type: 'roll', payload: {at: 'mid'}}]); await x.go(500); const r = demo.answer(x.s, 14); x.p.take(r); x.p.take(r); await x.go(4000); x.p.take(r); x.p.take({...x.s.run, stateVersion: 1, mid: {n: 2}}); await x.go(500);
  assert.deepEqual(x.done(), [{n: 14, face: 14}]); assert.ok(['grab', 'shake', 'bounce', 'slam'].every(n => x.feels().includes(n))); x.p.free();
});
test('断网：8 秒没回就回手里、要求重读；重读带着点数回来，再扔一次直接演，不再问', async () => {
  const x = make('开局，等你扔'); await x.go(1200); x.p.cast(); assert.deepEqual(x.acts(), [{type: 'start', payload: {}}]); await x.go(7800); assert.equal(x.p.st, 'roll'); await x.go(1200); assert.equal(x.p.st, 'wait'); assert.deepEqual(x.acts()[1], {type: 'refresh', payload: {}});
  x.p.take(demo.answer(x.s, 20)); await x.go(300); assert.equal(x.done().length, 0); x.p.cast(); await x.go(4500); assert.equal(x.acts().length, 2); assert.deepEqual(x.done(), [{n: 20, face: 20}]); assert.ok(x.feels().includes('crit')); x.p.free();
});
test('五秒没动再示范一次', async () => {
  const x = make('路上，一颗幸运'); let n = 0; const h = x.p.die.hint; x.p.die.hint = () => { const r = h(); if (r) n++; return r; }; await x.go(1700); assert.equal(n, 1); await x.go(5200); assert.equal(n, 2); x.p.free();
});
test('已经掷完的直接摆好，不再演、不再问；重掷再演一次', async () => {
  const x = make('已经掷完'); await x.go(300); assert.equal(x.done().length, 0); assert.equal(x.p.die.body.num, 14); x.p.cast(); assert.equal(x.acts().length, 0);
  x.p.take({...x.s.run, stateVersion: 9, stat: {luck: 0}, mid: {n: 9, rerolled: true}}); await x.go(5000); assert.deepEqual(x.done(), [{n: 9, face: 9}]); assert.equal(x.p.die.body.luck, 0); x.p.free();
});
test('每个状态、五个宠物、减弱动态都能开能关', async () => {
  for (const k of Object.keys(demo.states)) for (const pet of ['peng', 'douya', 'gudu', 'mashu', 'mian']) { const x = make(k, {pet}); await x.go(200); x.p.free(); assert.equal(x.p.scene.size.layers, 0); }
  const x = make('减弱动态'); x.p.cast(); x.p.take(demo.answer(x.s, 6)); await flush(); assert.deepEqual(x.done(), [{n: 6, face: 6}]); assert.ok(x.feels().includes('slam')); x.p.free();
});
