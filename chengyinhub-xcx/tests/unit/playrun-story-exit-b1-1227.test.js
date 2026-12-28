'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const read = file => require('../../pages/playrun/components/' + file + '.js');
const noop = () => {};
let cfg;
global.Behavior = b => b;
global.Component = def => { cfg = def; };
global.wx = { getDeviceInfo: () => ({ platform: 'android' }),
  getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }),
  nextTick: fn => fn() };
function component(name) { read(name + '/index'); return cfg; }
const pet = component('run-pet'), stage = component('run-stage'), air = component('story-air');
const mood = read('run-pet/mood'), pool = read('run-pet/pool'), { createSheets } = read('run-pet/sheets');
function host(def, data) {
  return { ...def.methods, data: { ...def.data, ...data }, setData(d, cb) { Object.assign(this.data, d); if (cb) cb(); },
    triggerEvent: noop, fireFeel: noop, fireAct: noop, fireDone: noop };
}
const life = (def, c, name) => (def.lifetimes[name] || def.pageLifetimes[name]).call(c);

test('故事进退二十次，角落和题内共享当页状态，离场后没有旧状态、旧监听和回调', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const errors = new Set(), nets = new Set(), previous = [];
  Object.assign(wx, { onError: f => errors.add(f), offError: f => errors.delete(f),
    onNetworkStatusChange: f => nets.add(f), offNetworkStatusChange: f => nets.delete(f) });
  let late = 0;
  for (let i = 1; i <= 20; i++) {
    const c = host(stage, { look: 'stardust' });
    c.getPageId = () => i;
    life(stage, c, 'attached');
    c._api = {}; c._s = {}; c._line = { send: noop }; c._listen();
    c._go = () => { late++; };
    const old = c._net;
    const a = mood.of(i);
    a.see({ hp: 2 }); a.see({ hp: 1 });
    life(stage, c, 'hide');
    assert.equal(mood.of(i).pick(), 1);
    life(stage, c, 'detached');
    assert.equal(errors.size + nets.size, 0);
    previous.push({ c, old, i });
  }
  for (const { c, old } of previous) { c._s = {}; old({ isConnected: true }); }
  t.mock.timers.tick(800);
  assert.equal(late, 0);
  assert.equal(previous.filter(({ i }) => mood.of(i).pick() != null).length, 0);
  assert.ok(previous.every(({ c }) => !c._line && !c._net && !c._err));
});

test('二十次退出后待解码的两张图只通知仍在用它的那一处，晚到的下载不再开图', async () => {
  const images = [], owners = [];
  pool.forget();
  wx.createOffscreenCanvas = () => ({ createImage() { const im = {}; images.push(im); return im; } });
  const make = id => createSheets({ take: (path, use) => pool.take(path, im => { owners.push(id); use(im); }),
    resolve: () => String(1), store: { get: p => Promise.resolve(p) }, still: String(2) });
  const active = make(0);
  active.keep(['idle']); active.still();
  for (let i = 1; i <= 20; i++) {
    const s = make(i);
    s.keep(['idle']); s.still();
    await Promise.resolve();
    s.clear();
  }
  assert.equal(images.length, 2);
  images.forEach(im => im.onload());
  assert.deepEqual(owners, [0, 0]);
  assert.ok(active.ready('idle') && active.still());
  active.clear();
  assert.ok(images.every(im => im.src));
  let calls = 0;
  const later = createSheets({ still: 'http', store: { get: () => Promise.resolve(String(3)) }, take: () => { calls++; } });
  later.still(); later.clear();
  await Promise.resolve();
  assert.equal(calls, 0);
  pool.forget();
});

test('二十次重进，旧尺寸、旧纸片和迟到的测量不得复活画布', () => {
  const frames = new Set();
  for (let i = 0; i < 20; i++) {
    const owner = { data: { d: {} } }, queries = [];
    const c = host(pet, { show: true, pet: 'peng', mode: 'corner', data: {} });
    c.selectOwnerComponent = () => owner;
    c.createSelectorQuery = () => {
      const q = { select: () => q, boundingClientRect: () => q, node: () => q, exec: f => queries.push(f) };
      return q;
    };
    const cv = { getContext: () => ({}), createImage: () => ({ width: 1 }),
      requestAnimationFrame: f => { frames.add(f); return f; }, cancelAnimationFrame: f => frames.delete(f) };
    life(pet, c, 'attached');
    life(pet, c, 'resize');
    const widths = [];
    c._core.resize = w => widths.push(w);
    const result = width => [{ width, height: 844 }, { node: cv }];
    queries[1](result(390)); queries[0](result(320));
    assert.deepEqual(widths, [390]);
    c.carry(String(1));
    const late = c._im.onload;
    life(pet, c, 'resize');
    life(pet, c, 'hide');
    assert.equal(frames.size, 0);
    life(pet, c, 'show');
    assert.equal(frames.size, 1);
    life(pet, c, 'detached');
    owner.data.d['run-ball'] = {};
    late(); queries[2](result(360)); c.box();
    assert.ok(!c._cv && !c._card && !c._stage && !c._core && !c._clk);
    assert.deepEqual([cv.width, cv.height, frames.size], [1, 1, 0]);
  }
});

test('星空撤下或离场后不能再写入场动画', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const layer = { k: 'star', W: 390, H: 844, neb: { w: 400, h: 900 }, stars: [] };
  for (let i = 0; i < 20; i++) {
    const c = host(air, { air: layer });
    life(air, c, 'attached');
    c.data.air = null;
    air.observers.air.call(c);
    t.mock.timers.tick(130);
    assert.equal(c.data.on, false);
    life(air, c, 'detached');
    c.setData = () => assert.fail('离场后仍写入');
    t.mock.timers.tick(1000);
  }
});

test('舞台停用后，切到前台不能再次申请画布', () => {
  const c = host(stage, { look: 'stardust', pal: 'default', pet: 'peng' });
  life(stage, c, 'attached');
  assert.ok(c._dice.left > 0);
  c.stop();
  assert.equal(c._dice.left, 0);
  life(stage, c, 'hide'); life(stage, c, 'show');
  assert.equal(c._dice.left, 0);
  life(stage, c, 'detached');
});

test('二十轮退出后，页面账本、未完成的解码和下载都不能留住原组件', async () => {
  const v8 = require('node:v8'), vm = require('node:vm');
  v8.setFlagsFromString('--expose-gc');
  const gc = vm.runInNewContext('gc');
  const download = new Promise(noop), store = { get: () => download };
  pool.forget();
  wx.createOffscreenCanvas = () => ({ createImage: () => ({}) });
  function close(kind) {
    const owner = {}, ref = new WeakRef(owner);
    if (kind === 0) mood.of(owner).see({ hp: 5 });
    else {
      const sheets = createSheets({ take: pool.take, store, still: String(1), resolve: () => String(2), loader: () => owner });
      if (kind === 1) sheets.still(); else sheets.keep(['idle']);
      sheets.clear();
    }
    return ref;
  }
  const groups = [0, 1, 2].map(kind => Array.from({ length: 20 }, () => close(kind)));
  await new Promise(setImmediate); gc();
  await new Promise(setImmediate); gc();
  assert.deepEqual(groups.map(group => group.filter(ref => ref.deref()).length), [0, 0, 0]);
  assert.equal(store.get(), download);
  pool.forget();
});
