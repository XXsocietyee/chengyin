'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const read = file => require('../../subpackagePass/run-passport/' + file);
let component;
global.Behavior = b => b;
global.Component = c => { component = c; };
read('index.js');
const { measure, fit, FOOT } = read('kit.js');
const { passport } = read('lib/model.js');
const beat = () => new Promise(resolve => setImmediate(resolve));
const noop = () => {};

// 真实组件、翻书时钟和两面纸。只替代平台、图片解码和显卡，首帧仍由 film 调度。
function mount(t) {
  const trip = passport({ enabled: true, card: { serial: String(123) } }, { topicName: String(456) });
  const log = { fault: '', shots: 0, freed: 0, events: [], images: [], trips: [] };
  const Z = measure(320, 568);
  t.mock.method(read('sticker.js'), 'art', async () => '');
  t.mock.method(read('stardust.js'), 'open', async ({ trip }) => {
    log.trips.push(trip);
    return { Z, F: fit(Z, FOOT), ms: {}, off() { log.freed++; }, pace: noop,
      shot() { if (log.fault === 'draw') throw Error(); log.shots++; } };
  });
  const gl = { getExtension: () => null, getError: () => log.fault === 'upload' ? 0x505 : 0,
    isContextLost: () => log.fault === 'lost' };
  function canvas(size) {
    const c = { ...size, text: [], drawn: [], createImage() {
      const image = { width: 32, height: 24, set src(v) { if (v) log.images.push(this); } };
      return image;
    } };
    const ctx = new Proxy({
      measureText: s => ({ width: s.length * 8 }), fillText: s => c.text.push(s),
      drawImage(im) { if (im.bad) throw Error(); c.drawn.push(im); },
      createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }),
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
    }, { get: (o, k) => k in o ? o[k] : noop });
    c.getContext = k => k === 'webgl' ? log.fault === 'init' ? null : gl : ctx;
    return c;
  }
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  global.wx = { getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568, pixelRatio: 2 }), createOffscreenCanvas: canvas };
  const actions = [{ type: 'share' }, { type: 'record' }];
  const vm = { ...component.behaviors[0].methods, ...component.methods,
    data: { ...component.data, look: 'stardust', show: true, data: { seen: true, trips: [trip], actions } },
    setData(d, cb) { Object.assign(this.data, d); if (cb) cb(); },
    triggerEvent(name, detail) { if (name === 'act') log.events.push(detail.type); },
    createSelectorQuery() {
      let id;
      const q = { select(s) { id = s; return q; }, fields: () => q, exec(cb) {
        if (id === '#up' && log.fault === 'init' && !log.missed) {
          log.missed = true;
          cb([]);
          return;
        }
        const node = canvas();
        if (id === '#scene' && log.fault === 'stall') {
          node.requestAnimationFrame = f => { log.late = f; return 1; };
          node.cancelAnimationFrame = noop;
        }
        cb([{ node }]);
      } };
      return q;
    } };
  const show = on => { vm.data.show = on; component.observers['show, data'].call(vm, on, vm.data.data); };
  component.lifetimes.attached.call(vm);
  t.after(() => { component.lifetimes.detached.call(vm); delete global.wx; });
  const advance = async ms => { t.mock.timers.tick(ms); await beat(); };
  const paint = async () => { await beat(); await advance(20); await advance(20); await advance(20); };
  const reopen = async (fault, photo) => {
    await paint();
    assert.equal(vm.data.ready, true);
    assert.ok(log.shots > 0);
    show(false);
    assert.equal(log.freed, 1);
    log.fault = fault;
    log.shots = 0;
    if (fault === 'poster') vm.data.data.ticket = { image: String(2), title: '', sub: '', tag: '' };
    if (photo) trip.photos = [{ url: String(1) }];
    show(true);
    assert.deepEqual([vm.data.blank.up, vm.data.blank.down, vm.data.acts, vm.data.ready], ['#141f58', '#2a2a78', actions, false]);
    await paint();
    await advance(20);
  };
  return { vm, trip, log, show, reopen, advance, paint };
}

function checkPages(vm, trip) {
  assert.equal(vm.data.scene, false);
  assert.equal(vm.data.ready, true);
  const job = vm._job;
  assert.equal(job.book.at, 1 + job.front);
  const [up, down] = job.flat.map(c => c.drawn.at(-1));
  assert.ok(up.text.join('').includes(trip.route));
  assert.ok(down.text.join('').includes(trip.serial));
  assert.ok(job.seal && down.drawn.includes(job.seal));
}

for (const fault of ['init', 'upload', 'lost', 'draw']) test('星尘重开盖章页，显卡异常仍画本趟两面和印 ' + fault, async t => {
  const { vm, trip, log, reopen, show } = mount(t);
  await reopen(fault);
  checkPages(vm, trip);
  for (const type of ['record', 'back']) vm.onAct({ currentTarget: { dataset: { type } } });
  assert.deepEqual(log.events, ['record', 'back']);
  const sheets = [...vm._job.sheets.values()];
  show(false);
  assert.ok(sheets.every(c => c.width === 1 && c.height === 1));
});

test('重进首帧无回调，隐藏时不换书，恢复后重画，旧帧不能回写', async t => {
  const { vm, trip, log, reopen, advance, paint } = mount(t);
  await reopen('stall');
  const old = vm._job;
  component.pageLifetimes.hide.call(vm);
  await advance(7000);
  assert.equal(vm._job, old);
  component.pageLifetimes.show.call(vm);
  await advance(5500);
  await paint();
  checkPages(vm, trip);
  assert.ok(old.closed && !old.gl && !old.sceneBook);
  log.late();
  assert.equal(log.shots, 0);
});

test('重开平页先画路线，照片晚到补画，关闭后不再补', async t => {
  const { vm, trip, log, reopen, show } = mount(t);
  await reopen('init', true);
  checkPages(vm, trip);
  const up = vm._job.flat[0], count = up.drawn.length;
  const photo = log.images.at(-1);
  photo.onload();
  await beat();
  assert.ok(up.drawn.length > count && up.drawn.at(-1).drawn.includes(photo));
  show(false);
  photo.onload();
  await beat();
  assert.equal(vm._job, null);
});

test('坏照片读回抛错，仍用原星尘场景重开，不重演盖章', async t => {
  const { vm, trip, log, reopen, paint, advance } = mount(t);
  await reopen('', true);
  const im = log.images.at(-1);
  im.bad = true;
  im.onload();
  await paint();
  assert.deepEqual(log.trips.at(-1).photos, []);
  assert.ok(vm.data.ready && vm.data.scene && vm._job.film.open);
  await advance(7000);
  assert.equal(log.freed, 1);
});

test('重进时票面导出不返回，仍出盖章页并释放交接图', async t => {
  const { vm, trip, log, reopen, paint, advance } = mount(t);
  let pending;
  wx.canvasToTempFilePath = options => { pending = options; };
  await reopen('poster');
  log.images.at(-1).onload();
  await paint();
  assert.ok(pending && pending.canvas.width > 1);
  const old = vm._job;
  await advance(5200);
  await paint();
  checkPages(vm, trip);
  assert.equal(pending.canvas.width, 1);
  pending.success({ tempFilePath: String(3) });
  await beat();
  assert.ok(old.closed && !old.poster && !vm._job.poster);
});

test('重进时照片始终不回，原场景仍能在七秒内画出盖章页', async t => {
  const { vm, log, reopen, paint, advance } = mount(t);
  await reopen('', true);
  await advance(4050);
  await paint();
  assert.ok(vm.data.scene && vm.data.ready && vm._job.film.open);
  assert.ok(log.shots > 0);
  assert.equal(log.trips.at(-1).photos.length, 0);
});
