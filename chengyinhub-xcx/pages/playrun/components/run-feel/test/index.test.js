/* 把 index.js 放进假的小程序环境，按真实的先后（observer 早于 attached、setData 回调、取画布）跑一遍 */
const test = require('node:test'), assert = require('node:assert');
const ctx = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
let def; const root = require('node:vm').runInThisContext('this'); root.Component = d => { def = d; }; root.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }), getMenuButtonBoundingClientRect: () => ({ left: 296, top: 51, width: 87, height: 32 }) }; require('../index.js');
function mount(props) {
  const c = Object.assign({ sent: [], frames: 0, data: Object.assign({}, def.data) }, def.methods); for (const k in def.properties) c.data[k] = def.properties[k].value;
  const ob = Object.values(def.observers)[0], keys = Object.keys(def.observers)[0].split(', ');
  c.setData = (v, cb) => { Object.assign(c.data, v); if (keys.some(k => k in v)) ob.call(c); if (cb) setTimeout(cb, 5); };
  c.triggerEvent = (n, d) => c.sent.push([n, d]); c.canvas = { width: 0, height: 0, getContext: ctx, requestAnimationFrame: f => (c.frames++, setTimeout(f, 16)), cancelAnimationFrame: clearTimeout };
  c.createSelectorQuery = () => ({ select: () => ({ fields: () => ({ exec: f => setTimeout(() => f([c.data.box ? { node: c.canvas } : null]), 10) }) }) });
  c.setData(props); def.lifetimes.attached.call(c); c.off = () => def.lifetimes.detached.call(c); c.of = n => c.sent.filter(e => e[0] === n).map(e => e[1]); return c;
}
const E = (id, type, k, from, to, at) => ({ event: { id, type, k, from, to, at } });
test('整个组件：掉心、再掉、做完、收起', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const go = ms => { for (let i = 0; i < ms; i += 4) t.mock.timers.tick(4); };
  const c = mount({ show: true, look: 'paper', data: E(1, 'lose', 'hp', 3, 2) }); assert.equal(c.data.say, '生命还剩 2'); assert.equal(c.data.icons.filter(i => i.on).length, 3); go(400); assert.ok(c.data.box); assert.ok(c.canvas.height <= 1365 && c.canvas.height > 1200); assert.ok(c.frames > 10);
  c.setData({ data: E(1, 'lose', 'hp', 3, 2) }); c.setData({ data: E(2, 'lose', 'hp', 2, 1) }); go(3600); assert.deepEqual(c.of('done'), [{ id: 1 }, { id: 2 }]); assert.equal(c.data.box, null); assert.equal(c.data.last, true); assert.equal(c.data.icons.filter(i => i.on).length, 1);
  c.setData({ data: Object.assign(E(2, 'lose', 'hp', 2, 1), { over: true }) }); go(700); assert.equal(c.data.row, null); assert.deepEqual(c.of('stage').map(e => e.type), ['shake', 'dim', 'shake', 'dim']);
  c.setData({ data: E(3, 'gain', 'luck', 2, 3, { x: 100, y: 300 }) }); go(300); c.setData({ show: false }); assert.deepEqual(c.of('done').map(e => e.id), [1, 2, 3]); assert.equal(c.data.box, null); c.off(); });
test('画布不出下一帧也演得完；拆掉以后一声不响；30 次进出', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const go = ms => { for (let i = 0; i < ms; i += 4) t.mock.timers.tick(4); };
  const a = mount({ show: true, data: {} }); a.canvas.requestAnimationFrame = () => 0; a.canvas.cancelAnimationFrame = () => {}; a.setData({ data: E(1, 'lose', 'hp', 2, 1) }); go(2000); assert.deepEqual(a.of('done'), [{ id: 1 }]); a.off();
  for (let i = 0; i < 30; i++) { const c = mount({ show: true, look: 'cyber', data: E(i, 'lose', 'hp', 3, 2) }); go(i * 60); c.off(); const n = c.sent.length; let after = 0; const s = c.setData; c.setData = (v, f) => { after++; s(v, f); }; go(3000); assert.equal(c.sent.length, n); assert.equal(after, 0); } });
