'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const read = file => require('../../subpackagePass/run-passport/' + file);
let def;
global.Component = c => { def = c; };
global.Behavior = b => b;
read('index.js');
const passport = def;
require('../../pages/playrun/components/story-ending/index.js');
const ending = def;
const { tree, find } = require('../playrun/m7-g/wxml-tree.js');
const { fakeClock } = read('lib/core/clock.js');
const tick = () => new Promise(resolve => setImmediate(resolve));
const noop = () => {};

function host(t) {
  const images = [], canvases = [];
  function make(size) {
    const ctx = { drawImage: noop, getImageData: () => ({ data: [0, 0, 0, 255] }) };
    const canvas = { ...size, getContext: () => ctx, createImage() {
      const im = { width: 4032, height: 3024 };
      images.push(im);
      return im;
    } };
    canvases.push(canvas);
    return canvas;
  }
  global.wx = { createOffscreenCanvas: make, getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568, pixelRatio: 2 }) };
  const job = { all: [null, { trip: { photos: [], date: '' } }], trips: [], sheets: new Map(), from: make({ width: 1, height: 1 }),
    dpr: 2, k: 2, box: { pw: 294, ph: 180 }, gone: 1, seen: false, sound: { hush: noop, off: noop }, clock: fakeClock() };
  const vm = { ...passport.methods, _job: job, _ready: true, data: { ...passport.data, show: true, on: true, look: 'stardust', scene: true, data: {} },
    setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); }, triggerEvent: noop };
  t.after(() => { vm._close(); delete global.wx; });
  return { vm, job, images, canvases, make };
}

test('星尘未画完时不出两块色纸，首帧后才显示', () => {
  const file = path.resolve(__dirname, '../../subpackagePass/run-passport/index.wxml');
  const v = { ...passport.data, look: 'stardust', on: true, scene: true, blank: {}, data: {} };
  const view = tree(file, v);
  assert.equal(find(view, 'rp__blank').length, 0);
  assert.match(find(view, 'rp__scene')[0][1].class, /is-off/);
  assert.doesNotMatch(find(tree(file, { ...v, ready: true }), 'rp__scene')[0][1].class, /is-off/);
});

test('首次打开首帧不回，后台不切换，回来只降级当前这本', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { vm, job } = host(t);
  let flats = 0;
  vm._open = (from, flat) => { assert.ok(flat); flats++; };
  vm._watch(job);
  passport.pageLifetimes.hide.call(vm);
  t.mock.timers.tick(6000);
  assert.equal(flats, 0);
  passport.pageLifetimes.show.call(vm);
  t.mock.timers.tick(5000);
  assert.equal(flats, 1);
});

test('两张大照片绘制后及时卸载原图，关闭后清掉自有缓冲', async t => {
  const { vm, job, images, make, canvases } = host(t);
  job.pics = read('pics.js').createPics({ canvas: job.from, make: (width, height) => make({ width, height }), rest: async () => {} });
  const pending = vm._photos(job, [{ url: '1' }, { url: '2' }]);
  images.forEach(im => im.onload());
  await pending;
  const kept = canvases.filter(c => c.width > 1);
  assert.equal(job.photos.length, 2);
  assert.ok(images.every(im => im.src === ''));
  assert.equal(job.loading.size, 0);
  assert.equal(kept.length, 2);
  assert.ok(job.photos.every(im => kept.includes(im) && im.width >= 418 && im.height >= 252));
  assert.ok(kept.reduce((n, c) => n + c.width * c.height * 4, 0) <= 2 * 640 * 480 * 4);
  vm._close();
  assert.ok(kept.every(c => c.width === 1 && c.height === 1));
});

test('平页绘制抛错也归还未入缓存的画布', t => {
  const { vm, job, canvases } = host(t);
  assert.throws(() => vm._sheet(job, 1));
  assert.equal(job.sheets.size, 0);
  assert.deepEqual([canvases.at(-1).width, canvases.at(-1).height], [1, 1]);
});

test('未显示的结局收到尺寸变化不得重建画布', () => {
  let mounts = 0;
  const vm = { _live: true, _m: {}, _flow: null, _lay: noop, _paintAll() { mounts++; } };
  ending.pageLifetimes.resize.call(vm);
  assert.equal(mounts, 0);
});

test('首次打开两种画布都不可用时，仍能读这一趟并只交回一次', async t => {
  const { vm } = host(t);
  const trip = read('lib/model.js').passport({ enabled: true, card: { serial: String(9) } }, { topicName: String(8) });
  vm.data.data = { trips: [trip] };
  let done = 0;
  vm.fireFeel = noop;
  vm.fireDone = () => { done++; };
  vm._scene = async () => false;
  vm._canvas = async () => null;
  vm._come = noop;
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  vm._open();
  await tick();
  t.mock.timers.tick(32);
  await tick();
  assert.ok(vm.data.ready && vm.data.plain.includes(trip.route) && vm.data.btn);
  vm.onButton();
  vm.onButton();
  assert.equal(done, 1);
});

function faultGl() {
  const held = new Set();
  const gl = new Proxy({
    getShaderParameter: () => true, getProgramParameter: () => true,
    createTexture() { const id = {}; held.add(id); return id; },
    deleteTexture(id) { assert.ok(held.delete(id)); },
    texImage2D() { throw Error('upload'); },
  }, { get: (o, k) => k in o ? o[k] : noop });
  return { gl, held };
}

test('翻页贴图上传失败时只放这张贴图', () => {
  const { gl, held } = faultGl();
  const turn = read('turn-gl.js').createTurn(gl, {}, 1);
  const sheet = { width: 2, height: 2, getContext: () => ({ getImageData: () => ({ data: new Uint8Array(16) }) }) };
  assert.throws(() => turn.load(1, sheet), /upload/);
  assert.equal(held.size, 0);
  gl.texImage2D = noop;
  turn.load(1, sheet);
  assert.equal(held.size, 1);
  turn.free();
  assert.equal(held.size, 0);
});

test('揭图上传失败，放掉桌面和未传完的贴图，恢复翻页', async t => {
  const { vm, job } = host(t), { gl, held } = faultGl();
  job.hold = read('hold-gl.js').createHoldGl(gl, { sw: 320, sh: 568 });
  job.film = { idle: true, hand: { at: 0 }, hold: f => f(noop), off: noop };
  job.tap = { x: 1, y: 1 };
  job.books = [{}];
  vm.fireFeel = noop;
  const pick = read('pick.js');
  t.mock.method(pick, 'pick', () => ({ facts: [] }));
  t.mock.method(pick, 'made', async () => ({ thing: {}, free: noop }));
  assert.ok(vm._look(job));
  await tick();
  assert.deepEqual([held.size, vm.data.lifted, job.picking], [0, false, false]);
});

test('大图解码前离开再进入，旧回调不能替换新书', async t => {
  const { vm, job, images, canvases } = host(t);
  const pending = vm._photos(job, [{ url: '1' }]);
  const late = images[0].onload;
  vm._close();
  const next = { photos: [] };
  vm._job = next;
  try {
    late();
    await pending;
    assert.equal(images[0].src, '');
    assert.equal(canvases.length, 1);
    assert.deepEqual(next.photos, []);
    assert.equal(job.all, null);
  } finally { vm._job = null; }
});

test('创建画布失败也保留本趟文字和返回', t => {
  const { vm } = host(t);
  const trip = read('lib/model.js').passport({ enabled: true, card: { serial: String(9) } }, { topicName: String(8) });
  vm.data.data = { trips: [trip] };
  wx.createOffscreenCanvas = () => { throw Error('canvas'); };
  vm._open();
  assert.ok(vm.data.ready && vm.data.plain.includes(trip.route) && vm.data.btn);
});

test('翻页上传失败停在原页，仍能用平页翻动', async t => {
  const { vm, job } = host(t);
  job.all = Array(6).fill({ trip: { route: String(8) } });
  job.book = read('book.js').createBook(6, 1);
  job.flat = [null, null];
  job.sound.play = vm.fireFeel = noop;
  vm.data.reduced = true;
  vm._sheet = () => ({});
  let freed = 0;
  job.turn = { has: () => false, load() { throw Error('upload'); }, free() { freed++; } };
  vm._show(job);
  assert.deepEqual([job.book.at, freed, vm.data.turning], [1, 1, false]);
  vm._turn(job, 1);
  await tick();
  assert.equal(job.book.at, 2);
});

test('场景上传前按纸面双倍采样卸原图，上传后只留缩略图', async t => {
  const { vm, job, images, canvases, make } = host(t);
  job.all[1].trip.photos = [{ url: '1' }];
  job.books = [{ tail: [] }];
  vm._pet = vm._extra = async () => {};
  vm._pics = () => { job.pics = read('pics.js').createPics({ canvas: job.from, make: (width, height) => make({ width, height }), rest: async () => {} }); };
  vm._canvas = async () => ({ canvas: { getContext: () => ({ getExtension: () => null }) } });
  vm._late = noop;
  let during;
  t.mock.method(read('stardust.js'), 'open', async ({ photos, sw, sh, dpr }) => {
    const { W, H } = read('kit.js').measure(sw, sh);
    during = { src: images[0].src, width: photos[0].width, height: photos[0].height, minW: .71 * W * dpr * 2, minH: H * dpr * 2 };
    return { off: noop };
  });
  const pending = vm._scene(job);
  await tick();
  images[0].onload();
  assert.ok(await pending);
  assert.equal(during.src, '');
  assert.ok(during.width >= during.minW && during.height >= during.minH && during.width < 4032);
  assert.deepEqual(canvases.filter(c => c.width > 1), [job.pics.get('1')]);
  vm._close();
  assert.ok(canvases.every(c => c.width === 1 && c.height === 1));
});
