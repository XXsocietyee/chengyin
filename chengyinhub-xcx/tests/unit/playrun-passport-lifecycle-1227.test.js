'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = file => require(path.join(__dirname, '../../subpackagePass/run-passport', file));
let component;
global.Behavior = b => b;
global.Component = c => { component = c; };
read('index.js');
const { fakeClock } = read('lib/core/clock.js');
const { createStock } = read('stock.js');
const { measure, fit, FOOT } = read('kit.js');
const { skin } = read('skin.js');
const share = read('share.js');
const beat = () => new Promise(resolve => setImmediate(resolve));
const size = { windowWidth: 320, windowHeight: 568 };
const blank = () => ({ width: 64, height: 48 });
const noop = () => {};

function host(t) {
  const job = { clock: fakeClock(), sheets: new Map(), from: blank(), sound: { hush() {}, off() {} },
    all: [null, { trip: { date: '', photos: [] } }], books: [{ tail: [] }], seen: true, gone: 1, front: 0, dpr: 1 };
  const vm = { ...component.methods, _job: job, _ready: true, data: { look: 'stardust', data: {}, scene: true },
    setData(d) { Object.assign(this.data, d); }, triggerEvent: noop, fireFeel: noop };
  global.wx = { getWindowInfo: () => size };
  const detach = () => component.lifetimes.detached.call(vm);
  t.after(() => { detach(); delete global.wx; });
  return { job, vm, detach, hide: () => component.pageLifetimes.hide.call(vm), show: () => component.pageLifetimes.show.call(vm) };
}

test('备书时隐藏，重新显示前不启帧，拆卸后不重启', async t => {
  const { job, vm, hide, show, detach } = host(t);
  let finish, frames = 0, stopped = 0;
  const canvas = { ...blank(), getContext: () => ({ getExtension: () => null }), requestAnimationFrame: () => ++frames, cancelAnimationFrame: noop };
  vm._canvas = async () => ({ canvas });
  vm._pet = vm._pics = vm._extra = async () => {};
  const Z = measure(320, 568);
  t.mock.method(read('stardust.js'), 'open', () => new Promise(resolve => { finish = resolve; }));
  const pending = vm._scene(job);
  await beat();
  const before = frames;
  hide();
  finish({ Z, F: fit(Z, FOOT), ms: {}, off() { stopped++; } });
  await beat();
  assert.equal(frames, before);
  assert.ok(!job.film);
  show();
  assert.equal(await pending, true);
  assert.equal(frames, before + 1);
  hide(); show();
  assert.equal(frames, before + 2);
  detach(); show();
  assert.equal(stopped, 1);
  assert.equal(frames, before + 2);
});

test('合上后先放页图，交接最后一帧仍留一秒', t => {
  const { job, vm, detach } = host(t);
  const canvas = job.glCanvas = vm._canvasNode = blank(), sheet = blank(), sticker = job.sticker = blank();
  const timers = [], releases = [];
  t.mock.method(global, 'setTimeout', (fn, ms) => { timers.push({ fn, ms }); });
  job.sheets.set(0, sheet);
  job.gl = { getExtension: () => ({ loseContext() { releases.push('gl'); } }) };
  job.sceneBook = { off() { releases.push('book'); } };
  job.over = true;
  detach();
  assert.equal(vm._canvasNode, null);
  assert.equal(vm._job, null);
  assert.deepEqual([sheet.width, sticker.width, job.sheets.size], [1, 1, 0]);
  assert.equal(canvas.width, 64);
  assert.deepEqual(releases, []);
  timers.find(q => q.ms === 1000).fn();
  assert.equal(canvas.width, 1);
  assert.deepEqual(releases, ['book', 'gl']);
});

test('节点晚回时不覆盖新书的画布，放大原图未返回时清空来源', async t => {
  const { job, vm, detach } = host(t);
  let reply;
  vm.createSelectorQuery = () => ({ select() { return this; }, fields() { return this; }, exec(fn) { reply = fn; } });
  const node = vm._canvas(job, '#scene'), im = blank();
  job.from.createImage = () => im;
  const pending = vm._fine(job, '1', { open: true, swap: () => assert.fail() });
  assert.equal(im.src, '1');
  detach();
  assert.equal(im.src, '');
  const next = vm._canvasNode = blank();
  reply([{ node: blank() }]);
  im.onload();
  await Promise.all([pending, node]);
  assert.equal(vm._canvasNode, next);
  assert.equal(job.loading.size, 0);
});

test('翻页队列关闭时释放已备纹理，取消还没开始的上传', async () => {
  const events = [];
  const stock = createStock({ sheets: 2, load: i => events.push(i), drop: i => events.push(~i) });
  stock.tick(0, 1);
  await beat();
  stock.tick(0, 1);
  stock.off();
  await beat();
  assert.deepEqual(events, [0, -1]);
  assert.deepEqual(stock.held, []);
});

function pen() {
  const data = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  return new Proxy({ getImageData: (x, y, w, h) => data(w, h), createImageData: data, measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) },
  { get: (o, k) => o[k] || noop });
}

for (const cancel of [true, false]) test('票夹交接图等帧后才导出，拆卸 ' + cancel, async t => {
  const { job, vm, detach } = host(t);
  const exports = [], pens = [];
  wx.createOffscreenCanvas = ({ width, height }) => {
    const c = { width, height, getContext: pen };
    pens.push(c);
    return c;
  };
  wx.canvasToTempFilePath = o => { exports.push(o.canvas); o.success({ tempFilePath: '1' }); };
  const pending = vm._poster(job, { image: blank(), title: '', sub: '', tag: '' }, 320, 568);
  job.clock.adv(16);
  await beat();
  assert.ok(pens.length);
  assert.equal(exports.length, 0);
  if (cancel) detach(); else job.clock.adv(16);
  await pending;
  assert.equal(exports.length, cancel ? 0 : 1);
  assert.equal(job.poster?.path, cancel ? undefined : '1');
  assert.ok(pens.every(c => c.width === 1 && c.height === 1));
});

test('分享图使用原尺寸单份像素，逐行核对上下翻转和释放', async t => {
  host(t);
  const Z = measure(320, 568), x = pen(), canvases = [];
  let buffer, checked = 0, off = 0;
  const gl = { getExtension: () => null, readPixels(a, b, w, h, format, type, px) {
    buffer = px.buffer;
    for (let j = 0; j < h; j++) px.fill(j % 251, j * w * 4, (j + 1) * w * 4);
    x.putImageData = im => {
      assert.equal(im.data.buffer, buffer);
      for (let j = 0; j < h; j++) {
        const start = j * w * 4, value = (h - j - 1) % 251;
        assert.equal(im.data[start], value);
        assert.equal(im.data[start + w * 4 - 1], value);
      }
      checked = h;
    };
  } };
  wx.createOffscreenCanvas = ({ type, width, height }) => {
    const c = { width, height, getContext: () => type === 'webgl' ? gl : x };
    canvases.push(c);
    return c;
  };
  wx.canvasToTempFilePath = o => { assert.equal(o.canvas.height, checked); o.success({ tempFilePath: '1' }); };
  const url = await share.scene({ sw: 320, sh: 568, skin: skin('stardust', 'default'), trip: { dice: [] },
    open: async () => ({ Z, F: fit(Z, FOOT), shot: noop, off() { off++; } }) });
  assert.equal(url, '1');
  assert.ok(checked > 0);
  assert.equal(off, 1);
  assert.ok(canvases.every(c => c.width === 1 && c.height === 1));
});
