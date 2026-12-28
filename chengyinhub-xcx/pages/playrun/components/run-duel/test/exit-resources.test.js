'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { shell } = require('./shell.js');
const { world } = require('../../run-open/test/kit/mount.js');
const { createScene } = require('../../run-die/engine/scene.js');

for (const ask of [undefined, 'late', 'mute-cv']) test('最后一掷：隐藏期间不建场景，回来只开一次 ' + (ask || '正常'), async t => {
  const s = shell({ name: 'end-lose', ask, props: { look: 'stardust' } });
  t.after(() => s.w.end());
  s.hide();
  await s.go(1800);
  assert.ok(!s.c._s);
  assert.equal(s.left(), 0);
  s.show();
  assert.equal(await s.until('wait'), 'wait');
  s.detach();
  await s.go(1800);
  assert.equal(s.left(), 0);
  assert.equal(s.c.late || 0, 0);
});

test('最后一掷：交给结局前清掉帧和场景资源，不等整屏淡完', async t => {
  const s = shell({ name: 'end-win' });
  t.after(() => s.w.end());
  await s.until('wait');
  const scene = s.c._s.scene, cv = s.c._cv;
  assert.ok(scene.gl && scene.size.owned);
  s.set({ data: { kind: 'end', tale: 'last' }, show: false });
  await s.go(224);
  assert.equal(s.of('act').filter(e => e.type === 'die-canvas-freed').length, 1);
  assert.equal(s.data.live, true);
  assert.equal(scene.size.owned, 0);
  assert.equal(scene.size.layers, 0);
  assert.deepEqual([cv.width, cv.height], [1, 1]);
  assert.ok(Object.values(cv.live).every(n => !n));
  assert.ok(!scene.gl);
  assert.equal(s.c._s.die, null);
  assert.equal(s.c._s.rival, null);
  s.hide(); s.show();
  await s.go(320);
  assert.equal(s.data.live, false);
  s.detach();
  assert.equal(s.left(), 0);
});

test('星尘：真实投掷流程只提交一次，等待回执时隐藏，回来交给结局', async t => {
  const s = shell({ name: 'end-win', props: { look: 'stardust', data: { kind: 'end', tale: 'last' } } });
  t.after(() => s.w.end());
  // 提供可读的二维笔，走立体骰和输赢共用的显卡路径。
  const pen = { measureText: () => ({ width: 64 }), getImageData: (x, y, w, h) => ({ data: new Uint8Array(w * h * 4).fill(255) }) };
  wx.createOffscreenCanvas = () => ({ getContext: () => new Proxy(pen, { get: (o, k) => o[k] || (() => {}) }) });
  await s.until('wait');
  assert.equal(s.data.flat, false);
  s.c.onCast();
  await s.go(500);
  const act = s.of('act')[0], cv = s.c._cv;
  assert.equal(act.type, 'roll');
  s.hide();
  await s.go(2000);
  assert.deepEqual([cv.width, cv.height, cv.live.raf], [1, 1, 0]);
  s.show();
  s.set({ run: s.v.act(act.type, act.payload) });
  assert.equal(await s.until('done'), 'done');
  await s.go(1000);
  assert.equal(s.of('act').filter(e => e.type === 'roll').length, 1);
  assert.equal(s.of('done').length, 1);
  assert.equal(s.left(), 0);
  s.detach();
});

test('首帧未到就隐藏，回来后再判断是否需要降级', async t => {
  const s = shell({ name: 'end-lose', ask: 'dead' });
  t.after(() => s.w.end());
  await s.go(16);
  s.hide();
  assert.equal(s.cvs[0].live.raf, 0);
  await s.go(2000);
  assert.equal(s.data.flat, false);
  s.show();
  await s.go(1600);
  assert.equal(s.data.flat, true);
  s.detach();
  assert.equal(s.left(), 0);
});

test('后台换配色不重建场景，显卡丢失后晚到的替换画布不接管已退场的骰子', async t => {
  const s = shell({ name: 'end-lose' });
  t.after(() => s.w.end());
  await s.until('wait');
  const c = s.c, cv = c._cv;
  s.hide();
  s.set({ pal: 'yellow' });
  assert.deepEqual([cv.width, cv.height], [1, 1]);
  s.show();
  assert.equal(c._s.scene.pal, 'yellow');
  const query = c.createSelectorQuery;
  let finish;
  c.createSelectorQuery = () => {
    const q = query();
    q.exec = f => { finish = f; };
    return q;
  };
  cv.lost = true;
  await s.go(64);
  const spare = { width: 300, height: 300 };
  s.set({ data: { kind: 'end', tale: 'ink' }, show: false });
  await s.go(240);
  finish([{ node: spare }]);
  assert.deepEqual([spare.width, spare.height], [1, 1]);
  assert.equal(c._cv, null);
  s.detach();
  assert.equal(s.left(), 0);
});

test('裁切回调不撑大后台或已归还的画布，换比例时先缩短再加宽', () => {
  let width = 1, height = 1;
  const sizes = [];
  const canvas = {
    get width() { return width; }, set width(v) { width = v; sizes.push(width * height); },
    get height() { return height; }, set height(v) { height = v; sizes.push(width * height); }
  };
  const scene = createScene({ canvas, W: 390, H: 844, dpr: 1, look: 'stardust' });
  sizes.length = 0;
  scene.crop(400, 2);
  assert.ok(Math.max(...sizes) <= Math.max(390 * 844, width * height));
  sizes.length = 0;
  scene.crop(400, 2);
  assert.equal(sizes.length, 0);
  scene.nap(true);
  scene.crop(844);
  assert.deepEqual([width, height], [1, 1]);
  scene.nap(false);
  assert.deepEqual([width, height], [390, 844]);
  scene.free();
  scene.crop(844);
  assert.deepEqual([width, height], [1, 1]);
});

test('结局：后台晚回不画，回来重取同一帧，重复排版与拆除不留画布', async t => {
  const w = world({ wire(c) { c.properties = c.data; } });
  t.after(() => w.end());
  const dir = path.join(__dirname, '../../story-ending');
  const m = w.mount(dir, { ...require('../../story-ending/demo.js').states.圆满, part: 'last', show: false });
  const c = m.c, query = c.createSelectorQuery, jobs = [];
  c.createSelectorQuery = () => {
    const q = query(), exec = q.exec;
    q.exec = fn => exec(r => jobs.push(() => fn(r)));
    return q;
  };
  m.set({ show: true });
  const flow = c._flow, cv = w.canvases[0];
  assert.ok(cv && jobs.length);
  m.hide();
  jobs.shift()();
  await w.T.go(1000);
  assert.ok(cv.width <= 1);
  m.show();
  jobs.shift()();
  assert.equal(c._flow, flow);
  assert.ok(cv.width > 1);
  c._paintAll(); jobs.shift()();
  assert.equal(Object.values(c._cvs).length, 1);
  m.hide();
  assert.deepEqual([cv.width, cv.height], [1, 1]);
  m.show();
  m.detach();
  jobs.forEach(f => f());
  assert.equal(w.left().canvases, 0);
  assert.equal(w.left().timers, 0);
  assert.equal(c.late || 0, 0);
});
