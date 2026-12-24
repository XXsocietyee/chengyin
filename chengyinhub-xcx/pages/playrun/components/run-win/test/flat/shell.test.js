/* 真的 run-duel 外壳，手机没有 WebGL：换成放图的，输赢的光跟着换。挂着、点开、切后台、换画布、连开关、半路离开 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), { paper, KIT } = require('./help.js'), sheets = require('../../../run-die-film/test/sheets.js'), { ground } = require('../../../run-duel/test/fake/ground.js'), { createServer, CASES } = require('../../../run-duel/demo.js');
const DUEL = path.join(__dirname, '../../../run-duel'), wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, m) => { for (let i = 0; i < 700; i++) { if (f()) return; await wait(10); } throw new Error('没等到 ' + m); };
let def, P = paper(), saved = 'film:none', got = []; vm.runInThisContext('this').Behavior = d => d;
const wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenHeight: 844, statusBarHeight: 47, pixelRatio: 3, safeArea: { bottom: 810 } }), getMenuButtonBoundingClientRect: () => ({ left: 296, bottom: 87, width: 87 }), createOffscreenCanvas: o => P.make(o.width, o.height), getStorageSync: () => saved, setStorageSync: (k, v) => { saved = v; } };
vm.runInNewContext(fs.readFileSync(path.join(DUEL, 'index.js'), 'utf8'), { require: q => require(path.join(DUEL, q)), Component: d => { def = d; }, wx, setTimeout, clearTimeout, Object, Math });
/* 一块真画布：第一次要什么就只能是什么；没有 WebGL */
function canvas() { const c = P.make(300, 150), g = c.getContext; c.frames = 0; let kind = ''; c.getContext = k => { if (kind && kind !== k) return null; kind = k; return k === '2d' ? g() : null; }; c.createImage = () => ({ width: 2048, height: 1024, set src(v) { got.push(v); setTimeout(() => this.onload(), 1); } }); c.requestAnimationFrame = f => { c.frames++; return setTimeout(() => { c.frames--; f(); }, 8); }; c.cancelAnimationFrame = id => { c.frames--; clearTimeout(id); }; return c; }
function mount(name, more) {
  const ev = [], cvs = new Map(), all = Object.assign({}, def.behaviors[0].properties, def.properties), pet = ground(390, 844), c = { data: JSON.parse(JSON.stringify(def.data)), ev, cvs, pet, triggerEvent: (n, d) => ev.push([n, d]), selectComponent: () => pet }; Object.keys(all).forEach(k => { c.data[k] = all[k].value; }); c.properties = c.data; Object.assign(c, def.behaviors[0].methods, def.methods);
  c.setData = (q, f) => { Object.assign(c.data, q); if (f) setTimeout(f, 0); }; c.createSelectorQuery = () => { const a = [], q = { select: () => ({ boundingClientRect() { a.push(() => ({ left: 0, top: 0, width: 390, height: 844 })); return q; }, fields() { a.push(() => { const id = c.data.live && c.data.cvs[0] && c.data.cvs[0].id; if (!id) return null; if (!cvs.has(id)) cvs.set(id, canvas()); return { node: cvs.get(id) }; }); return q; } }), exec: f => setTimeout(() => f(a.map(g => g())), 0) }; return q; };
  c.set = q => { Object.assign(c.data, q); for (const k in q) if (def.observers[k]) def.observers[k].call(c, q[k]); if ('look' in q || 'pal' in q) def.observers['look, pal'].call(c, c.data.look, c.data.pal); }; def.lifetimes.attached.call(c);
  const v = c.v = createServer(CASES[name]); c.set(Object.assign({ look: 'paper', run: v.state(), data: { kind: CASES[name].kind, film: { manifest: sheets.manifest('paper', 'default'), base: '' } } }, more)); c.set({ show: true }); return c;
}
const bye = async c => { def.lifetimes.detached.call(c); await wait(30); assert.equal(KIT.size, 0, '小图没还'); [...c.cvs.values()].forEach(v => assert.equal(v.frames, 0)); assert.equal(c._timers.length, 0); };

test('挂着：图和小图都先下好画好，一帧不走；点开用的就是那一份，不再建', async () => {
  got = []; const c = mount('mid-win', { park: true }); await until(() => c._parked && c._lit && !c._s.busy && got.length > 1, '挂好'); await wait(60); assert.ok(c._s.scene.film); assert.equal(c.cvs.size, 1); assert.equal([...c.cvs.values()][0].frames, 0, '挂着不许有帧'); assert.ok(got.some(f => /loop/.test(f)) && got.some(f => /ground/.test(f)) && got.some(f => /wait/.test(f)), got.join()); assert.equal(KIT.size, 1);
  const s = c._s, n = got.length, kit = [...KIT.values()][0].size; c.data.data = Object.assign({}, c.data.data, { from: { x: 200, y: 500, w: 40 } }); const t = Date.now(); c.set({ park: false }); assert.ok(Date.now() - t < 40); assert.equal(c._s, s); assert.equal(s.busy, true); await until(() => c._s.flow.st === 'wait', '轮到我'); assert.equal(got.length, n, '点开又去下图了'); assert.equal([...KIT.values()][0].size, kit); assert.equal(c.cvs.size, 1); await bye(c);
});
test('切后台、换配色、挂着没用就走', async () => {
  const c = mount('mid-win'); await until(() => c._lit, '备好'); def.pageLifetimes.hide.call(c); assert.equal([...c.cvs.values()][0].frames, 0); def.pageLifetimes.show.call(c); assert.equal([...c.cvs.values()][0].frames, 1); c.set({ look: 'cyber' }); await wait(80); assert.equal(c._s.scene.look, 'cyber'); assert.equal(KIT.size, 1); assert.ok([...KIT.keys()][0].startsWith('cyber')); await bye(c);
  for (const ms of [0, 5, 40, 150]) { const d = mount('mid-win', { park: true }); await wait(ms); d.set({ show: false }); await wait(20); assert.ok(!d._s); await bye(d); }
});
test('手机没有 WebGL：换一块二维画布，小图跟着备好；一直只有一块掷骰画布', async () => {
  saved = ''; const c = mount('mid-win'); await until(() => c._s && c._s.scene.film && c._lit, '换上放图'); assert.equal(c.data.film, true); assert.equal(c.data.cvs.length, 1); assert.equal(c.cvs.size, 2); assert.equal([...c.cvs.values()][0].frames, 0); assert.equal(c.data.flat, false); assert.equal(saved, 'film:none'); await bye(c);
});
test('连开关 30 次：小图、画布、定时器都不涨', async () => { P = paper(); const c = mount('mid-win'); let base = 0; for (let i = 0; i < 30; i++) { await wait(i % 4 ? 15 : 260); c._free(); [...c.cvs.values()].forEach(v => { v.width = v.height = 1; }); assert.equal(KIT.size, 0); if (i === 4) base = P.live(); if (i > 4) assert.ok(P.live() <= base, `第 ${i} 次 ${P.live()} > ${base}`); c.set({ show: true }); } await bye(c); });
test('真的演一把：光画出来了，放图时也叫得到 done', async () => {
  const c = mount('mid-win'); await until(() => c._lit, '备好'); await until(() => c._s.flow.st === 'wait' && c.data.hand, '能掷'); let pen = 0, ran = 0; const S = c._s.scene, add = S.add; S.add = l => { if (l.draw2d && (l.z === -10 || l.z === 41)) { ran++; const d = l.draw2d; l.draw2d = (g, v) => { pen++; d(g, v); }; } return add(l); };
  c._s.flow.cast(); await until(() => c.ev.some(e => e[0] === 'act'), '发掷'); const a = c.ev.find(e => e[0] === 'act')[1]; c.set({ result: c.v.act(a.type, a.payload) }); await until(() => c.ev.some(e => e[0] === 'done'), '演完'); assert.equal(ran, 2); assert.ok(pen > 40, '画了 ' + pen); await bye(c);
});
