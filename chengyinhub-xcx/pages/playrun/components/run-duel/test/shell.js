/* 组件外壳装起来跑，时间是假的（run-open/test/kit/mount.js）。画布可以不给、不回话、晚给、给了不走 */
'use strict';
const path = require('path'), { world } = require('../../run-open/test/kit/mount.js'), fake = require('../../run-die/test/fake.js'), { ground } = require('./fake/ground.js'), { createServer, CASES } = require('../demo.js');
/* o: {name, ask:'mute' 都不回话 | 'mute-cv' 只有画布不回话 | 'late' 晚 1700 毫秒 | 'dead' 给了不走 | 'null', bad } */
function shell(o) {
  const w = world({ wx: { createOffscreenCanvas: () => { throw new Error('没有'); } }, wire: k => { k.properties = k.data; k.selectComponent = () => (o.nopet ? null : o.pet || pet); } }), cvs = [], pet = ground(390, 844), v = createServer(Object.assign({}, CASES[o.name], o.case));
  const canvas = () => { const c = fake.canvas(); c.width = c.height = 300; c.live.raf = 0; const ids = new Map(); let n = 0; c.requestAnimationFrame = f => { const id = ++n; c.live.raf++; ids.set(id, o.ask === 'dead' ? 0 : setTimeout(() => { ids.delete(id); c.live.raf--; f(); }, 16)); return id; }; c.cancelAnimationFrame = id => { if (ids.has(id)) { clearTimeout(ids.get(id)); ids.delete(id); c.live.raf--; } }; cvs.push(c); return c; };
  const m = w.mount(path.join(__dirname, '..'), {}), c = m.c;
  const one = new Map(), node = () => { const id = c.data.cvs[0] && c.data.cvs[0].id; if (!id) return null; if (!one.has(id)) one.set(id, canvas()); return { node: one.get(id) }; };
  c.createSelectorQuery = () => { const a = []; let cv = false; const q = { select: () => ({ boundingClientRect() { a.push(() => ({ left: 0, top: 0, width: 390, height: 844 })); return q; }, fields() { cv = true; a.push(o.ask === 'null' ? () => null : node); return q; } }), exec: f => {
    if (o.ask === 'mute' || (cv && o.ask === 'mute-cv')) return; if (cv && o.ask === 'late') { const r = a.map(g => g()); setTimeout(() => f(r), 1700); return; } setTimeout(() => f(a.map(g => g())), 0); } }; return q; };
  if (o.before) o.before(c);
  m.set(Object.assign({ look: 'paper', run: v.state(), data: { kind: CASES[o.name].kind } }, o.props)); m.set({ show: true });
  const left = () => cvs.reduce((n, k) => n + Object.values(k.live).reduce((a, b) => a + b, 0), 0) + w.T.size(), tap = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] });
  return Object.assign(m, { w, v, cvs, pet: o.pet || pet, left, tap, go: ms => w.T.go(ms), until: async (st, ms) => { for (let t = 0; t < (ms || 20000) && !(c._s && [].concat(st).includes(c._s.flow.st)); t += 16) await w.T.go(16); return c._s && c._s.flow.st; } });
}
module.exports = { shell };
