/* 把真正的 index.js 装起来，按真实的先后（observer 早于 attached、setData 回调、取画布）跑一遍 */
const test = require('node:test'), assert = require('node:assert'), path = require('path');
const { world, NONE } = require('../../run-open/test/kit/mount.js'), DIR = path.join(__dirname, '..');
const E = (id, type, k, from, to, at) => ({ event: { id, type, k, from, to, at } });
for (const [W, H] of [[320, 568], [390, 844], [430, 932]]) test('整个组件 ' + W + '：掉心、再掉、做完、收起', () => {
  const w = world({ W, H }), c = w.mount(DIR, { show: true, look: 'paper', data: E(1, 'lose', 'hp', 3, 2) }), on = () => c.data.icons.filter(i => i.on).length; assert.equal(c.data.say, '生命还剩 2'); assert.equal(on(), 3); w.T.run(400); assert.ok(c.data.box); const cv = w.canvases[0]; assert.ok(cv.height <= 1365 && cv.width <= 1365 && cv.height > 800);
  c.set({ data: E(1, 'lose', 'hp', 3, 2) }); c.set({ data: E(2, 'lose', 'hp', 2, 1) }); w.T.run(4600); assert.deepEqual(c.of('done'), [{ id: 1 }, { id: 2 }]); assert.equal(c.data.box, null); assert.equal(c.data.last, true); assert.equal(on(), 1); assert.deepEqual(w.left(), NONE);
  c.set({ data: Object.assign(E(2, 'lose', 'hp', 2, 1), { over: true }) }); w.T.run(700); assert.equal(c.data.row, null); assert.deepEqual(c.of('stage').map(e => e.type), ['shake', 'dim', 'shake', 'dim']);
  c.set({ data: E(3, 'gain', 'luck', 2, 3, { x: 100, y: 300 }) }); w.T.run(300); c.set({ show: false }); assert.deepEqual(c.of('done').map(e => e.id), [1, 2, 3]); assert.equal(c.data.box, null); assert.deepEqual(w.left(), NONE); c.detach(); w.end(); });
test('切到后台停在那一刻，回来接着碎完；什么都不剩', () => {
  const w = world(); for (const t of [0, 200, 700, 1200, 1700]) { const c = w.mount(DIR, { show: true, look: 'cyber', data: E('h' + t, 'lose', 'hp', 3, 2) }); w.T.run(t); c.hide(); assert.deepEqual({ ...w.left(), canvases: 0 }, NONE); const n = c.c.sets, d = c.of('done').length; w.T.run(60000); assert.equal(c.c.sets, n); c.show(); if (t < 700) { w.T.run(100); assert.equal(c.of('done').length, d); } w.T.run(4000); assert.equal(c.of('done').length, 1); assert.equal(c.data.row, null); c.detach(); assert.deepEqual(w.left(), NONE); } w.end(); });
test('画布不出下一帧也演得完；拆掉以后一声不响；30 次进出', () => {
  const w = world(), a = w.mount(DIR, { show: true, data: {} }); a.set({ data: E(1, 'lose', 'hp', 2, 1) }); w.canvases[0].requestAnimationFrame = () => 0; w.T.run(3000); assert.deepEqual(a.of('done'), [{ id: 1 }]); a.detach();
  for (let i = 0; i < 30; i++) { const c = w.mount(DIR, { show: true, look: 'cyber', data: E(i, 'lose', 'hp', 3, 2) }); w.T.run(i * 60); c.detach(); assert.deepEqual(w.left(), NONE); const n = c.c.events.length; w.T.run(3000); assert.equal(c.c.events.length, n); assert.equal(c.c.late, undefined); } w.end(); });
