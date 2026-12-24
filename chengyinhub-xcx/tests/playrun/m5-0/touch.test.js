// 手指按着的那个元素被换掉时，微信不再给松手。下一次只有一根手指，就要当成新的一下。
const assert = require('node:assert/strict');
const path = require('node:path');

const DIR = path.join(__dirname, '../../../pages/playrun/components');
let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('✓', name); };
function comp(kind) {
  let o;
  const was = global.Component;
  global.Behavior = global.Behavior || ((x) => x);
  global.Component = (x) => { o = x; };
  const file = require.resolve(path.join(DIR, kind, 'index.js'));
  delete require.cache[file];
  require(file);
  global.Component = was;
  return Object.assign({ finger: null, triggerEvent() {}, _where() {}, at: (p) => p, _at: (p) => p, busy() {} }, o.methods);
}
const touch = (id, all) => ({ changedTouches: [{ identifier: id, clientX: 100, clientY: 1 }], touches: Array.from({ length: all }, (_, i) => ({ identifier: i, clientX: 100, clientY: 1 })) });
const pen = (log) => ({ down: () => { log.push('down'); return true; }, up: () => log.push('up'), move() {}, cancel: () => log.push('up'), g: {} });
const put = { 'q-sorting': (c, p) => { c._e = { model: p, free() {} }; c._where = () => {}; c._at = (x) => x; }, 'q-dot': (c, p) => { c.scene = p; c.at = (x) => x; }, 'q-story': (c, p) => { c.m = p; c.at = (x) => x; c.busy = () => {}; } };

Object.keys(put).forEach((kind) => t(`${kind}：没收到松手，下一下照样算；真有第二根手指才不接`, () => {
  const log = [];
  const c = comp(kind);
  put[kind](c, pen(log));
  c.onDown(touch(0, 1));
  c.onDown(touch(0, 1));
  assert.deepEqual(log, ['down', 'up', 'down']);
  c.onDown(touch(1, 2));
  assert.equal(log.filter((x) => x === 'down').length, 2);
}));
// review 09-C：节点在，二维和 WebGL 都给不出来，要报 dead，让外壳退回现有画面
(async () => {
  const c = comp('q-sorting');
  const told = [];
  const node = { width: 0, height: 0, getContext: () => null, requestAnimationFrame: () => 0 };
  const q = { select: () => q, fields: () => q, node: () => q, boundingClientRect: () => q, exec: (fn) => fn([{ node, width: 390, height: 600 }]) };
  Object.assign(c, {
    _in: true, data: { flat: false, box: { y: 0 } }, createSelectorQuery: () => q, triggerEvent: (name) => told.push(name),
    setData(d, fn) { Object.assign(this.data, d); if (fn) fn(); },
    properties: { show: true, look: 'paper', pal: 'default', area: { w: 390, h: 844, top: 206, bottom: 828, dpr: 2 }, data: { q: '分', step: true, bins: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }], items: [{ id: 'i', label: '伞' }] } },
  });
  c._sync();
  await new Promise((r) => { setTimeout(r, 50); });
  t('q-sorting：两种画布都拿不到，报 dead，只报一次', () => { assert.equal(c.data.flat, true); assert.deepEqual(told, ['dead']); });
  console.log(`${n} 项全过`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
