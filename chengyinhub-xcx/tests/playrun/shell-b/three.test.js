'use strict';
// node chengyinhub-xcx/tests/playrun/shell-b/three.test.js   画布不超过两块；分类空的几类不停在空纸上；选图判错晚到马上演。还有外壳那几样的接线
const { test } = require('node:test'), A = require('node:assert/strict');
const { load } = require('../m5-0/load.js'), { world } = require('../m5-0/wx.js'), { KITS, clone, run } = require('../m5-0/kits.js');
const { createModel } = require('../../../pages/playrun/components/q-sorting/model.js'), { makeField, fillField } = require('../../../pages/playrun/components/q-sorting/layout.js');
const image = require('../../../pages/playrun/components/q-image/engine/model.js'), S = require('../../../pages/playrun/components/q-image/engine/shape.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js'), J = require('../m5/fake-judge.js');
const SH = 'pages/playrun/components/q-shell', RP = 'pages/playrun/components/run-pet', tick = async (n = 6) => { for (let i = 0; i < n; i++) await null; };

/* ---------- 外壳：真的 index.js / wxml、真的题组件和宠物 ---------- */
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? (s) => ({ width: s.length * 16 }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
async function shell(name, o = {}) {
  let now = 0, L = []; const put = (ms, fn) => { const x = { at: now + Math.max(0, ms), fn }; L.push(x); return () => { L = L.filter((y) => y !== x); }; };
  const clk = { now: () => now, after: put, frames: () => { let off = false; return { now: () => now, raf: (f) => put(16, () => { if (!off) f(now); }), free() { off = true; } }; } };
  const P = { got: [], done: [], run: { v: 1, enabled: false }, kit: { ...clone(KITS[name].kit), ...o.kit }, x: {} };
  const env = world({ load: (d) => load(o.real || !/\/q-(?!shell)[a-z]+$/.test(d) ? d : SH + '/ph'), before(i) { i._qsClock = clk; }, measure: (i, sel, k) => (sel === '.qs__p' && P.blind-- > 0 ? null : k === 'rect' ? { left: 0, top: 0, width: 334, height: 64 } : { node: { width: 1, height: 1, getContext: () => ctx, requestAnimationFrame() {}, cancelAnimationFrame() {}, createImage: () => ({}) }, width: 390, height: 200 }) });
  const count = (i) => env.find(i, (n) => n.tag === 'canvas').length + [...i._kids.values()].reduce((s, k) => s + count(k), 0);
  const props = () => ({ show: true, look: o.look || KITS[name].look, pal: 'default', pet: 'mian', reduced: false, run: P.run, data: { kit: P.kit, node: '9004', from: o.from || [], ...P.x } });
  const s = P.s = env.mount(SH, props(), { act: (e) => P.got.push(e.detail), done: (e) => P.done.push(e.detail), feel() {} });
  Object.assign(P, { env, count: () => count(s), put: (x) => { Object.assign(P, x); s.setProps(props()); }, see: (c) => env.find(s, (n) => (' ' + (n.at.class || '') + ' ').includes(' ' + c + ' ')), txt: (c) => P.see(c).map((h) => env.text(h.n)).join('|'), tap: (c) => env.tap(s, c),
    async go(ms, each) { const end = now + ms; for (;;) { const x = L.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; L = L.filter((y) => y !== x); now = Math.max(now, x.at); x.fn(); await tick(3); if (each) each(); } now = end; await tick(); } });
  await tick(); return P;
}
test('画布：进场那块收掉以后宠物再出来，同屏最多两块', async (t) => {
  const was = global.wx; t.after(() => { global.wx = was; }); global.wx = { ...was, createOffscreenCanvas: ({ width, height }) => ({ width, height, getContext: () => ctx, createImage: () => ({}) }) };
  for (const name of ['choice', 'match', 'sorting', 'spell', 'order', 'image', 'story', 'choice-dot']) {
    const P = await shell(name, { real: true, from: [{ text: '十七号的窗户，正对着这间屋子。', x: 28, y: 430, z: 18, w: 334, h: 34, lh: 34 }] }); let both = 0, most = P.count();
    await P.go(9000, () => { most = Math.max(most, P.count()); if (P.see('qs__entry').length) { A.equal(P.see('qs__pet').length, 0, name); if (P.see('qs__kid').length) both += 1; } });
    A.ok(both > 0, name + ' 没走到题和进场画布同时在'); A.deepEqual([P.see('qs__entry').length, P.see('qs__pet').length], [0, 1], name); A.ok(most <= 2 && P.count() <= 2, name + ' 有 ' + most + ' 块'); P.s.detach();
  }
});
test('接线：限时那一行、到点的话和按钮；重开发的是旧面板那个动作', async () => {
  const P = await shell('choice', { kit: { limitSeconds: 3 } }); await P.go(10); A.equal(P.txt('qs__time'), '限时 3s'); await P.go(1000); A.equal(P.txt('qs__time'), '限时 2s'); await P.go(2100); A.deepEqual([P.txt('qs__time'), P.txt('qs__p'), P.txt('qs__live'), P.see('qs__go').length], ['', '时间到', '时间到', 0]);
  P.put({ kit: { ...P.kit, terminal: true, canRetry: true, sessionStatus: 'EXPIRED' } }); A.equal(P.txt('qs__go'), '重新来过'); P.tap('qs__go'); A.deepEqual(P.got.pop(), { type: 'kitaction', payload: { type: 'qa', action: 'retry', detail: {} } }); A.equal(P.done.length, 0);
  P.put({ kit: { ...clone(KITS.choice.kit), sessionId: 's2' } }); await P.go(50); A.deepEqual([P.see('qs__kid').length, P.txt('qs__go')], [1, '']);
});
test('接线：次数用完点「重新来过」，局号不变也把题组件重开；上一轮做到哪不带回来', async () => {
  const P = await shell('choice'); P.put({ x: { kept: { bad: ['a'] } } }); await P.go(10); A.deepEqual(P.s.data.keep, { bad: ['a'] }); const kid = P.s.selectComponent('.qs__kid');
  P.put({ kit: { ...P.kit, finished: true, terminal: true, sessionStatus: 'FAILED', canRetry: true } }); await P.go(200); A.equal(P.txt('qs__go'), '重新来过'); P.tap('qs__go');
  P.put({ kit: clone(KITS.choice.kit) }); await P.go(50); const now = P.s.selectComponent('.qs__kid'); A.ok(now); A.notEqual(now, kid); A.deepEqual([P.s.data.keep, P.s.data.phase, P.txt('qs__go')], [null, 'play', '']);
});
test('接线：「重新来过」点得到，题从头摆；返回一直能按', async () => {
  const P = await shell('match'), j = (x) => P.put({ run: { v: 1, enabled: false, judges: { 9004: { nodeId: '9004', kind: 'match', ...x } } } }); await P.go(10); j({ seq: 1, result: 'wrong', bad: ['l2', 'r1'], done: { pairs: [['l1', 'r1']] } }); await P.go(6100); A.equal(P.txt('qs__again'), '重新来过'); const kid = P.s.selectComponent('.qs__kid');
  P.tap('qs__again'); A.deepEqual(P.got.pop(), { type: 'check', payload: { nodeId: '9004', payload: { again: true } } }); j({ seq: 2, result: '', bad: [], done: { pairs: [] } }); await P.go(20); A.notEqual(P.s.selectComponent('.qs__kid'), kid); A.equal(P.txt('qs__again'), ''); P.tap('qs__back'); A.equal(P.got.pop().type, 'close');
});
test('接线：句号题收了以后颜色换回来；第一次量不到字有多高，字和按钮照样出来', async () => {
  const P = await shell('choice-dot'); await P.go(10); P.s.onTone({ detail: { dark: false, bg: '#ffffff', ink: '#0a0a0a' } }); A.equal(P.s.data.ink, '#0a0a0a'); P.blind = 3; P.put({ kit: { ...P.kit, finished: true, terminal: true, sessionStatus: 'FAILED', canRetry: true } }); await P.go(20); A.equal(P.s.data.view.show, undefined); await P.go(200); A.deepEqual([P.s.data.ink, P.s.data.view.show, P.txt('qs__go')], ['', true, '重新来过']);
  P.s.onTone({ detail: { dark: false, bg: '#ffffff', ink: '#0a0a0a' } }); A.equal(P.s.data.ink, '');
});

/* ---------- 分类：最后几类都是空的 ---------- */
const AREA = { w: 390, h: 844, top: 206, bottom: 828, dpr: 2 }, measure = (f, t) => Array.from(t).length * Number(/([\d.]+)px/.exec(f)[1]);
function sort(bins, cls, o = {}) {
  let kit = { type: 'classify', prompt: '分一分', attempts: 0, bins: Array.from({ length: bins }, (_, i) => ({ id: 'b' + i, label: `第${i}类` })), items: cls.map((_, i) => ({ id: 'i' + i, label: '东西' + i })) }, st = { stop: 3, run: { enabled: true, judges: o.judge ? { 3: o.judge } : {} } }, t = 0, blank = 0; const step = o.step !== false, log = [];
  const key = { cats: kit.bins.map((b) => b.id), placement: Object.fromEntries(cls.map((c, i) => ['i' + i, 'b' + c])) }, data = () => C.question(kit, 'paper', step ? st : {}), rec = () => C.receipt(kit, data(), step ? st : {});
  const m = createModel({ data: data(), area: AREA, look: 'paper', face: 'x', measure, receipt: rec(), now: () => t, emit: (n, d) => { if (n !== 'kick') log.push([n, d]); } });
  const R = { m, log, rec, of: (n) => log.filter((x) => x[0] === n).map((x) => x[1]), blank: () => blank, adv(s) { for (let i = s / 0.016; i > 0; i--) { t += 0.016; m.step(0.016, t); if (!m.G.L.rows.length) blank += 1; } },
    split(first) { m.G.L.rows.forEach((q, i) => { m.tap(i); if (!first(q)) m.tap(i); }); R.adv(0.5); m.tap(-1); },
    reply() { const s = C.submit(data(), R.of('answer').pop()); A.ok(s, '交上去的不合接口'); if (s.via === 'check') st = J.check(st, s.payload, key); else { const ok = kit.items.every((q) => s.detail.placement[q.id] === key.placement[q.id]); kit = { ...kit, attempts: kit.attempts + 1, passed: ok }; } m.receive(rec()); } }; R.adv(0.6); return R;
}
const sharp = (R) => { const f = makeField(390, 400); fillField(R.m.G, f, R.m.G.L.top - 16, true); return f; };
test('分类：后面几类都没有条目，自己问完就收成一张，不停在空纸上', () => {
  for (const n of [3, 4]) { const R = sort(n, [0, 0, 0]); R.split(() => true); for (let i = 0; i < n - 1; i++) { R.reply(); R.adv(3); } A.equal(R.of('answer').length, n - 1); A.deepEqual(R.of('answer').slice(1), Array.from({ length: n - 2 }, (_, i) => ({ bin: 'b' + (i + 1), rows: [], in: [] }))); A.ok(R.rec().all); R.adv(2); A.deepEqual([R.m.G.ph, R.of('final').length, R.m.G.L.rows.length, R.blank()], ['final', 1, 3, 0]); sharp(R); }
});
test('分类：重进时只剩空的几类，也接着问完', () => {
  const R = sort(3, [0, 0], { judge: { stop: 3, kind: 'sorting', seq: 1, result: 'step', bad: [], done: { placement: { i0: 'b0', i1: 'b0' }, cats: { b0: 1 } } } }); A.deepEqual(R.of('answer'), [{ bin: 'b1', rows: [], in: [] }]); A.equal(R.of('final').length, 0); R.reply(); R.adv(1); A.deepEqual([R.m.G.ph, R.of('final').length, R.m.G.L.rows.length, R.blank()], ['final', 1, 2, 0]);
});
test('分类：整份交，全划到第一类也交得出去；错了回第一类，线还在', () => {
  const R = sort(3, [0, 1, 0], { step: false }); R.split(() => true); R.adv(4); A.deepEqual(R.of('answer'), [{ placement: { i0: 'b0', i1: 'b0', i2: 'b0' } }]); R.reply(); R.adv(2); A.equal(R.of('settle').length, 1); A.deepEqual([R.m.G.round, R.m.G.L.rows.map((q) => q.side), R.blank()], [0, [1, 1, 1], 0]);
  const Q = sort(3, [0, 0], { step: false }); Q.split(() => true); Q.adv(4); Q.reply(); Q.adv(3); A.deepEqual([Q.m.G.ph, Q.of('final').length, Q.blank()], ['final', 1, 0]);
});

/* ---------- 选图：没交上以后判错才到 ---------- */
function pick(o = {}) {
  let t = 0; const log = [], m = image.createModel({ n: 4, look: 'paper', W: 390, H: 600, y0: 34, y1: 560, seed: 0, reduced: !!o.reduced, kick() {}, answer: (i) => log.push(['answer', i]), feel: (n) => log.push(['feel', n]), busy() {}, step() {}, settle: (d) => log.push(['settle', d, t]) }), R = { m, log, of: (n) => log.filter((x) => x[0] === n), run(s) { for (let i = 0; i < s * 60; i++) { t += 1 / 60; m.step(1 / 60, t); } }, now: () => t };
  m.place([1, 1, 1, 1]); m.ready([1, 1, 1, 1]); R.run(1); return R;
}
test('选图：没交上以后判错才到，马上坏掉，演完就交代，不等外壳的 6 秒', () => {
  const R = pick(); R.m.choose(1); R.m.receive({ kind: 'back' }); R.run(3); A.equal(R.m.g.ph, 'off'); const t0 = R.now(); R.m.receive({ kind: 'wrong', pick: 1 }); A.equal(R.m.g.ph, 'bad'); A.deepEqual(R.of('feel').pop(), ['feel', 'wrong']); R.run(0.1); A.ok(R.m.g.badT > 0); R.run(2); A.equal(R.of('settle').length, 1); A.ok(R.of('settle')[0][2] - t0 < 1.8); A.ok(R.m.g.bad[1] > 0); A.equal(R.m.g.ph, 'play');
});
test('选图：判错到的时候手已经在画下一笔，手里这一笔不断，马上交代', () => {
  const R = pick(); R.m.choose(1); R.m.receive({ kind: 'back' }); R.run(1); const P = S.ring(R.m.g.R[2], 2, 60, 1); R.m.down(1, P[0]); P.slice(1, 20).forEach((p) => { R.m.move(1, p); R.run(1 / 60); }); R.m.receive({ kind: 'wrong', pick: 1 }); A.deepEqual(R.of('settle').map((x) => x[1]), [{ ok: false, pick: 1 }]); P.slice(20).forEach((p) => { R.m.move(1, p); R.run(1 / 60); }); R.m.up(1); A.deepEqual(R.of('answer').pop(), ['answer', 2]);
});
