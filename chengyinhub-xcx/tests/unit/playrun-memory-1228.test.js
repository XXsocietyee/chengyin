'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const root = '../../pages/playrun/components/';
const noop = () => {};
const tick = () => new Promise(setImmediate);
const win = { windowWidth: 390, windowHeight: 844, pixelRatio: 2 };
global.wx = { getWindowInfo: () => win, getDeviceInfo: () => ({}), nextTick: f => f(),
  onError: noop, offError: noop, onNetworkStatusChange: noop, offNetworkStatusChange: noop };
global.Behavior = b => b;
function component(name) {
  let def;
  global.Component = d => { def = d; };
  require(root + name + '/index.js');
  const wxml = fs.readFileSync(__dirname + '/' + root + name + '/index.wxml', 'utf8');
  return (data, extra) => {
    const c = { ...def.methods, data: { ...def.data, show: true, pet: 'peng', look: 'survival', pal: 'default', ...data },
      setData(d, done) { Object.assign(this.data, d); if (done) done(); },
      triggerEvent: noop, fireFeel: noop, ...extra };
    c.properties = c.data;
    if (def.lifetimes.created) def.lifetimes.created.call(c);
    def.lifetimes.attached.call(c);
    return { c, detach: () => def.lifetimes.detached.call(c),
      fire(type, detail) { c[wxml.match(new RegExp('bind:' + type + '="(\\w+)"'))[1]]({ detail }); } };
  };
}
const ground = component('run-ground'), photo = component('q-image'), stage = component('run-stage');
const ahead = require(root + 'q-image/engine/ahead.js');

function desk() {
  const images = [], canvases = [], frames = new Set();
  const make = ({ width, height }) => {
    const ctx = { setTransform: noop, drawImage: noop, fillRect: noop, createRadialGradient: () => ({ addColorStop: noop }) };
    const cv = { width, height, getContext: () => ctx, createImage() { const im = {}; images.push(im); return im; },
      requestAnimationFrame(f) { frames.add(f); return f; }, cancelAnimationFrame(f) { frames.delete(f); } };
    canvases.push(cv);
    return cv;
  };
  wx.createOffscreenCanvas = make;
  const node = make({ width: 1, height: 1 });
  const q = { select: () => q, boundingClientRect: () => q, fields: () => q,
    exec: f => f([{ width: 390, height: 844, left: 0, top: 0, node }]) };
  return { images, canvases, frames, createSelectorQuery: () => q };
}

test('末世场景图进出 34 次，退出前已排队的解码不能再烘光照画布', async () => {
  let live = 0, late = 0;
  for (let i = 0; i < 34; i++) {
    const d = desk(), g = ground({ mode: 'duel' }, d);
    await tick();
    g.fire('ready', { src: ['far', 'middle', 'near'] });
    const pair = d.images.filter(im => ['middle', 'near'].includes(im.src));
    assert.equal(pair.length, 2);
    pair[0].onload();
    const done = pair[1].onload;
    g.detach();
    live += pair.filter(im => im.src).length;
    const n = d.canvases.length;
    done();
    late += d.canvases.length - n;
    assert.equal(d.frames.size, 0);
  }
  assert.deepEqual({ live, late }, { live: 0, late: 0 });
});

test('光照任一层失败就释放整组，重试成功仍能画，拆下时收回全部画布', async () => {
  const d = desk(), g = ground({ mode: 'duel' }, d);
  await tick();
  const ready = () => g.fire('ready', { src: ['far', 'middle', 'near'] });
  ready();
  const pair = d.images.slice(-2);
  if (pair[0].onerror) pair[0].onerror();
  assert.ok(pair.every(im => !im.src));
  ready();
  const n = d.canvases.length;
  d.images.slice(-2).forEach(im => im.onload());
  assert.ok(d.canvases.length > n);
  g.detach();
  assert.ok(d.canvases.every(c => c.width <= 1 && c.height <= 1));
});

const question = { gl: false, area: { w: 390, h: 844, top: 200, bottom: 760 },
  data: { options: [{ id: 1, img: 'one' }, { id: 2, img: 'two' }] } };
test('选图进出 34 次，直接取、接过预取和预取失败都不能在退出后继续取图', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let live = 0, extra = 0;
  for (let i = 0; i < 34; i++) {
    const d = desk();
    ahead.want(['one']);
    const p = photo({ ...question, dice: !!(i % 2) }, d);
    await tick();
    assert.ok(p.c.r);
    assert.equal(d.images.length, 2);
    const fail = d.images[0].onerror;
    p.detach();
    ahead.stop();
    live += d.images.filter(im => im.src).length;
    fail();
    await tick();
    extra += d.images.length - 2;
    assert.equal(d.frames.size, 0);
    assert.ok(d.canvases.every(c => c.width <= 1 && c.height <= 1));
  }
  assert.deepEqual({ live, extra }, { live: 0, extra: 0 });
});

async function retained(refs) {
  require('node:v8').setFlagsFromString('--expose-gc');
  const gc = require('node:vm').runInNewContext('gc');
  await tick(); gc(); await tick(); gc();
  return refs.filter(r => r.deref()).length;
}

test('不等字体时，最后一题退出后也能回收', async () => {
  async function close() {
    const p = photo(question, desk());
    await tick();
    p.detach();
    return new WeakRef(p.c);
  }
  assert.equal(await retained([await close()]), 0);
});

test('Skyline 屏外节点不回测量结果，进出 34 次也不能留着舞台', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const callbacks = [], q = { select: () => q, scrollOffset: noop, boundingClientRect: noop, exec: f => callbacks.push(f) };
  t.after(() => { delete global.getCurrentPages; });
  global.getCurrentPages = () => [{ createSelectorQuery: () => q }];
  const refs = Array.from({ length: 34 }, () => {
    const s = stage({});
    s.c._s = { run: { canRoll: 'end' } };
    t.mock.timers.tick(17);
    s.detach();
    return new WeakRef(s.c);
  });
  assert.equal(callbacks.length, 34);
  assert.equal(await retained(refs), 0);
  callbacks.forEach(f => f([]));
});

test('题壳换挂和退出都取消旧 worklet，旧计时器不再改新题', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const live = new Set(), styles = new Set();
  t.after(() => { delete wx.worklet; });
  wx.worklet = {
    shared(value) { const v = { value }; live.add(v); return v; },
    timing: x => x, cancelAnimation: v => live.delete(v),
  };
  const shell = (late = false) => ({ renderer: 'skyline', applyAnimatedStyle(sel, up, opts, done) {
    styles.add(up); this.up = up; this.bound = () => done && done({ styleId: up });
    if (!late) this.bound();
  }, clearAnimatedStyle(sel, ids) { ids.forEach(id => styles.delete(id)); } });
  let current = shell();
  const s = stage({}, { selectComponent: () => current });
  s.c._s = { scene: 'quiz' };
  s.c._api = { free: noop };
  s.fire('stage', { type: 'dim', ms: 500 });
  assert.equal(current.up().opacity, .2);
  current = shell(true);
  s.fire('stage', { type: 'dim', ms: 900 });
  t.mock.timers.tick(550);
  const opacity = current.up().opacity;
  s.detach();
  current.bound(); // 拆下以后才拿到绑定编号
  t.mock.timers.tick(1000);
  assert.deepEqual([opacity, live.size, styles.size], [.2, 0, 0]);
});

test('没有主动丢弃 WebGL 上下文的手机，复用一块画布，编完不再占用程序和着色器', async () => {
  const { createReady } = require(root + 'run-stage/engine/ready.js');
  const { canvas } = require(root + 'run-die/test/fake.js');
  const made = [], queue = [];
  const gl = () => {
    const c = canvas(), ctx = c.getContext();
    c.getContext = () => new Proxy(ctx, { get: (o, k) => k === 'getExtension' ? () => null : o[k] });
    made.push(c);
    return c;
  };
  for (let i = 0; i < 34; i++) {
    const r = createReady({ parts: require(root + 'run-duel/parts.js'), gl, pen: () => null, art: () => '',
      tick(f) { queue.push(f); return () => queue.splice(queue.indexOf(f), 1); },
      room: () => true, look: () => ({ gap: 0 }) });
    r.want({ look: ['paper', 'cyber', 'survival', 'stardust'][i % 4], pal: 'default', pet: 'peng' });
    for (let j = 0; j < 300 && r.left; j++) { queue.shift()(); await Promise.resolve(); }
    assert.equal(r.left, 0);
    r.drop();
  }
  assert.equal(made.length, 1);
  assert.deepEqual(made[0].live, { Program: 0, Shader: 0 });
});

test('断网时发起开掷，故事页拆掉以后不再由旧舞台重读、重试', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { call } = require('../../../contract/dice-run/mock-server.js');
  const requests = [];
  const s = stage({}, { selectComponent: () => null });
  s.c.start({ topicId: 4, send: async (url, method, data) => {
    requests.push(method);
    return method === 'GET' ? call('exit', method, url, data) : { code: 500, intentNotExecuted: true };
  } });
  await tick();
  s.fire('act', { type: 'start' });
  await tick();
  assert.deepEqual(requests, ['GET', 'POST']);
  s.detach();
  t.mock.timers.tick(2500);
  await tick();
  assert.deepEqual(requests, ['GET', 'POST']);
});
