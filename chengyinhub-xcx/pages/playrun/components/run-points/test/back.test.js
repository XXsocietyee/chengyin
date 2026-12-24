/* 按返回：每个时刻收一次，拨到哪报出去，再进来还在那儿；交出去的不交第二次 */
const test = require('node:test'), A = require('node:assert'), path = require('path');
const { world, NONE } = require('../../run-open/test/kit/mount.js'), { run, STATES } = require('../demo.js'), DIR = path.join(__dirname, '..'), R = run({ n: 14 });
const nums = m => m.data.cols.map(c => c.n), touch = x => ({ touches: [{ clientX: x, clientY: 0 }], changedTouches: [{ clientX: x, clientY: 0 }] });
const add = (m, k) => m.call('onAdd', { currentTarget: { dataset: { k } } });
const WHEN = {
  光在漏: [async (w) => w.T.go(300), [4, 6, 4]], 等你拨: [async w => w.T.go(2400), [4, 6, 4]], 拨过了: [async (w, m) => { await w.T.go(2400); add(m, 'hp'); await w.T.go(50); }, [5, 5, 4]],
  手里正拖着: [async (w, m) => { await w.T.go(2400); m.call('onDown', touch(24 + m.data.knobs[0].x)); m.call('onMove', touch(24 + m.data.knobs[0].x - 55)); await w.T.go(50); }, null],
  交了在等: [async (w, m) => { await w.T.go(2400); add(m, 'hp'); m.call('onGo'); await w.T.go(300); }, [5, 5, 4]]
};
for (const [name, [walk, want]] of Object.entries(WHEN)) for (const reduced of [false, true]) test(name + (reduced ? '（减弱动态）' : '') + '：收一次，拨到哪还在哪', async () => {
  const w = world(); try {
    const m = w.mount(DIR, { show: true, run: R, reduced, data: {} }); await walk(w, m); const v = want || Object.values(m.c._flow.value), sent = m.of('act').filter(a => a.type === 'points').length;
    if (!want) A.notDeepEqual(v, [4, 6, 4]); A.equal(m.data.on, true); m.set({ data: { back: true } }); A.equal(m.data.back, true); const kept = m.of('act').filter(a => a.type === 'keep'); A.equal(kept.length, 1); A.deepEqual(['hp', 'sta', 'luck'].map(k => kept[0].payload.state[k]), v); const k = m.c.events.length;
    m.set({ data: { back: true, focus: 'watch' } }); m.set({ geo: null }); m.call('onMove', touch(300)); m.call('onUp'); m.call('onGo'); add(m, 'luck'); m.call('onHurry'); m.call('fail'); m.set({ run: STATES['交上去了'].run });   // 再按、再点、回执到了
    await w.T.go(reduced ? 120 : 500); A.equal(m.data.on, true, '淡完以前还在'); await w.T.go(180); A.equal(m.data.on, false); await w.T.go(9000); A.equal(m.c.events.length, k, '收的时候不再报'); A.deepEqual(w.left(), NONE); m.detach();
    const q = w.mount(DIR, { show: true, run: R, reduced, data: { kept: kept[0].payload.state } }); await w.T.go(2400); A.deepEqual(nums(q), v, '拨到哪还在哪'); q.call('onGo'); A.equal(q.of('act').filter(a => a.type === 'points').length, 1); A.ok(sent <= 1); q.detach(); A.deepEqual(w.left(), NONE);
  } finally { w.end(); }
});
test('别的局、别的点数、坏掉的那一份不认，照服务器给的来', async () => {
  const w = world(); try { for (const kept of [{ at: '1:14', hp: 5, sta: 5, luck: 4 }, { at: '9000001:14', hp: 5, sta: 5, luck: 5 }, { at: '9000001:14' }, 'x', null]) { const m = w.mount(DIR, { show: true, run: R, data: { kept } }); await w.T.go(2400); A.deepEqual(nums(m), [4, 6, 4]); m.detach(); } } finally { w.end(); }
});
test('没拆就再打开：从光漏下来重新开始', async () => {
  const w = world(); try { const m = w.mount(DIR, { show: true, run: R, data: {} }); await w.T.go(2400); m.set({ data: { back: true } }); await w.T.go(700); m.set({ data: {} }); await w.T.go(2400); A.deepEqual([m.data.on, m.data.back, m.data.ready], [true, false, true]); m.detach(); A.deepEqual(w.left(), NONE); } finally { w.end(); }
});
test('进出 30 次：定时器不涨', async () => {
  const w = world(); try { const list = Object.values(WHEN); for (let i = 0; i < 30; i++) { const m = w.mount(DIR, { show: true, run: R, data: {} }); await list[i % list.length][0](w, m); m.set({ data: { back: true } }); await w.T.go(i % 3 ? 640 : 96); m.detach(); A.deepEqual(w.left(), NONE, '第 ' + (i + 1) + ' 次'); A.ok(!m.c.late); } } finally { w.end(); }
});
