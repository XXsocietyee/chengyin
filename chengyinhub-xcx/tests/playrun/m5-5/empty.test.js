'use strict';
// 有的类一条东西都不该放：空的类在最后、在中间、在最前、连着两个，手划和读屏点两种做法都要走到判对。
// node chengyinhub-xcx/tests/playrun/m5-5/empty.test.js
const A = require('node:assert/strict');
const { test } = require('node:test');
const { createModel } = require('../../../pages/playrun/components/q-sorting/model.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const J = require('../m5/fake-judge.js');

const AREA = { w: 390, h: 844, top: 206, bottom: 828, dpr: 2 };
const measure = (f, t) => Array.from(t).length * Number(/([\d.]+)px/.exec(f)[1]);
// [几类, 每条归第几类, 空在哪]
const CASES = [
  [3, [0, 1, 0, 1], '最后一类空'], [3, [0, 2, 0, 2], '中间一类空'], [3, [1, 2, 1, 2], '最前一类空'],
  [3, [0, 0, 0], '后面连着两类空'], [3, [2, 2, 2], '前面连着两类空'], [3, [1, 1, 1], '前后各一类空'],
  [4, [0, 1, 2, 0], '最后一类空'], [4, [0, 1, 3, 0], '第三类空'], [4, [0, 2, 3, 0], '第二类空'],
  [4, [0, 1, 0, 1], '最后连着两类空'], [4, [0, 3, 0, 3], '中间连着两类空'], [4, [2, 3, 2, 3], '最前连着两类空'],
  [4, [0, 2, 0, 2], '隔着空两类'], [4, [0, 0, 0], '后面三类都空'], [4, [3, 3, 3], '前面三类都空'],
];

function play(n, cls, way, step, wrong, back) {
  let kit = { type: 'classify', prompt: '分一分', attempts: 0, passed: false, bins: Array.from({ length: n }, (_, i) => ({ id: `b${i}`, label: `第${i}类` })), items: cls.map((_, i) => ({ id: `i${i}`, label: `东西${i}` })) };
  const key = { cats: kit.bins.map((b) => b.id), placement: Object.fromEntries(cls.map((c, i) => [`i${i}`, `b${c}`])) };
  let st = { run: { enabled: true, judges: {} }, stop: 3 };
  const data = () => C.question(kit, 'paper', step ? st : {});
  const rec = () => C.receipt(kit, data(), Object.assign({ fail: 0 }, step ? st : {}));
  const log = []; let t = 0; let sent = 0;
  const open = (kept) => createModel({ data: data(), area: AREA, look: 'paper', face: 'x', measure, receipt: rec(), kept, now: () => t, emit: (k, d) => log.push([k, d]) });
  let m = open();
  const adv = (s) => { for (let i = Math.round(s / 0.016); i > 0; i -= 1) { t += 0.016; m.step(0.016, t); } };
  // 交上去的每一份都得合接口，服务器按真规则判
  const serve = () => {
    const all = log.filter((x) => x[0] === 'answer');
    if (all.length === sent) return;
    A.equal(all.length, sent + 1, '没等回执又交了一次'); sent += 1;
    const a = all[sent - 1][1]; const s = C.submit(data(), a);
    A.ok(s, `交上去的不合接口 ${JSON.stringify(a)}`);
    if (s.via === 'check') st = J.check(st, s.payload, key);
    else kit = Object.assign({}, kit, kit.items.every((q) => a.placement[q.id] === key.placement[q.id]) ? { passed: true } : { attempts: kit.attempts + 1 });
    // back：每次回执到以前就退出，再进来照服务器记着的接着做
    if (back) m = open(m.leave()); else m.receive(rec(), data().done);
  };
  const run = (s) => { for (let i = 0; i < s * 10; i += 1) { adv(0.1); serve(); } };
  const draw = (V) => {
    const { G } = m; const R = G.L.rows; let p = [G.tip[0], G.tip[1] - G.scroll];
    const to = (x, y) => { const k = Math.ceil(Math.hypot(x - p[0], y - p[1]) / 6); const a = p; for (let i = 1; i <= k; i += 1) { p = [a[0] + (x - a[0]) * i / k, a[1] + (y - a[1]) * i / k]; m.move(p); adv(0.016); } };
    // 整份判错以后线都还在：点一下要改的那条，不重划
    if (G.full) V.forEach((v, i) => { if (R[i].side !== v) { m.tap(i); adv(0.5); } });
    else {
      A.ok(m.down(p)); for (let i = G.lock; i < V.length; i += 1) { const x = R[i].cx + V[i] * 130; to(x, R[i].y0 - 9); to(x, R[i].y1 + 6); }
      to(p[0], R[V.length - 1].y1 + 22); m.up(); adv(0.3);
    }
    A.deepEqual(R.map((r) => r.side), V);
    A.ok(m.down([210, 260]), `拉不动 ${G.ph} round ${G.round} k ${G.k}`); for (let i = 1; i <= 10; i += 1) { m.move([210 + i * 8, 260]); adv(0.016); } m.up();
  };
  const taps = (V) => { V.forEach((v, i) => { for (let k = 0; k < 3 && m.G.L.rows[i].side !== v; k += 1) m.tap(i); }); adv(0.5); A.equal(m.hits()[0].label, '分开'); m.tap(-1); };
  run(0.6);
  let bad = wrong;
  for (let i = 0; i < n + 3 && m.G.ph !== 'final'; i += 1) {
    A.ok(m.G.L.rows.length, '停在一张空纸上');
    const V = m.G.L.rows.map((q) => (key.placement[q.id] === `b${m.G.round}` ? 1 : -1));
    if (bad) { V[0] = -V[0]; bad = false; }
    (way === '手划' ? draw : taps)(V); run(5);
  }
  run(2);
  A.equal(m.G.ph, 'final', '做不完'); A.ok(rec().all, '没判对'); A.equal(log.filter((x) => x[0] === 'final').length, 1);
}

CASES.forEach(([n, cls, name]) => ['手划', '读屏点'].forEach((way) => test(`${n} 类，${name}，${way}：走到判对`, () => {
  [[true, false, false], [true, true, false], [false, false, false], [false, true, false], [true, false, true]].forEach(([step, wrong, back]) => {
    try { play(n, cls, way, step, wrong, back); } catch (e) { e.message = `${step ? '逐项判' : '整份判'}${wrong ? '，先错一次' : ''}${back ? '，每一步都退出再进' : ''}：${e.message}`; throw e; }
  });
})));
