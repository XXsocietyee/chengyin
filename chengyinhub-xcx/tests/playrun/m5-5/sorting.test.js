'use strict';
// 分类题的逻辑。node chengyinhub-xcx/tests/playrun/m5-5/sorting.test.js
// 判题用 m5/fake-judge.js（判法来自 contract/dice-run/rules.js），作答都过 contract.submit。
const A = require('node:assert/strict');
const { test } = require('node:test');
const { createModel } = require('../../../pages/playrun/components/q-sorting/model.js');
const { wrap, sheet, makeField, fillField } = require('../../../pages/playrun/components/q-sorting/layout.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const J = require('../m5/fake-judge.js');

const measure = (f, t) => { const s = Number(/([\d.]+)px/.exec(f)[1]); return Array.from(t).reduce((n, c) => n + (c.charCodeAt(0) < 256 ? s * 0.55 : s), 0); };
const AREA = { w: 390, h: 844, top: 206, bottom: 828, dpr: 2 };
const kitOf = (bins, cls, label) => ({ type: 'classify', prompt: '分一分', attempts: 0, passed: false,
  bins: Array.from({ length: bins }, (_, i) => ({ id: `b${i}`, label: `第${i}类` })), items: cls.map((_, i) => ({ id: `i${i}`, label: label || `东西${i}` })) });

function rig(bins, cls, opt) {
  const o = Object.assign({ step: true, area: AREA }, opt);
  let kit = kitOf(bins, cls, o.label);
  const key = { cats: kit.bins.map((b) => b.id), placement: Object.fromEntries(cls.map((c, i) => [`i${i}`, `b${c}`])) };
  let st = { run: { enabled: true, judges: o.judge ? { 3: o.judge } : {} }, stop: 3 };
  let fail = 0;
  const data = () => C.question(kit, 'paper', o.step ? st : {});
  const rec = () => C.receipt(kit, data(), Object.assign({ fail }, o.step ? st : {}));
  const log = [];
  let t = 0;
  const m = createModel({ data: data(), area: o.area, look: o.look || 'paper', face: 'x', measure, reduced: o.reduced, dice: o.dice, receipt: rec(), now: () => t, emit: (n, d) => { if (n !== 'kick') log.push([n, d]); } });
  const r = {
    m, log, key, rec, data,
    get t() { return t; },
    adv(s, dt = 0.016) { for (let i = Math.round(s / dt); i > 0; i -= 1) { t += dt; m.step(dt, t); } },
    of: (n) => log.filter((x) => x[0] === n).map((x) => x[1]),
    want: () => m.G.L.rows.map((q) => (key.placement[q.id] === `b${m.G.round}` ? 1 : -1)),
    // 手指照原型演示那条路从线头划到底
    draw(V) {
      const { G } = m; const R = G.L.rows; let p = [G.tip[0], G.tip[1] - G.scroll]; const to = (x, y) => { const q = [x, y - G.scroll]; const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6); const a = p; for (let i = 1; i <= n; i += 1) { p = [a[0] + (q[0] - a[0]) * i / n, a[1] + (q[1] - a[1]) * i / n]; m.move(p); r.adv(0.016); } };
      A.ok(m.down(p));
      for (let i = G.lock; i < V.length; i += 1) { const x = R[i].cx + V[i] * 130; to(x, R[i].y0 - 9); to(x, R[i].y1 + 6); }
      to(p[0], R[V.length - 1].y1 + 22 + (G.L.tall ? 60 : 0));
      m.up(); r.adv(0.3);
    },
    pull(d, hold) { const n = Math.ceil(d / 8); A.ok(m.down([210, 260])); for (let i = 1; i <= n; i += 1) { m.move([210 + i * 8, 260]); r.adv(0.016); } if (!hold) m.up(); },
    // 服务器回来
    reply() { const a = r.of('answer').pop(); const s = C.submit(data(), a); A.ok(s, '交上去的东西不合接口'); if (s.via === 'check') st = J.check(st, s.payload, key); else { const good = kit.items.every((q) => a.placement[q.id] === key.placement[q.id]); kit = Object.assign({}, kit, good ? { passed: true } : { attempts: kit.attempts + 1 }); } m.receive(rec()); },
    drop() { fail += 1; m.receive(rec()); },
    round() { r.draw(r.want()); r.pull(80); r.reply(); r.adv(4); },
  };
  r.adv(0.6);
  return r;
}
const flip = (V, i) => V.map((v, k) => (k === i ? -v : v));

test('两类：手一开始拉就交出去，一次对就做完', () => {
  const r = rig(2, [0, 1, 0, 1]);
  r.draw(r.want());
  A.equal(r.of('answer').length, 0);
  r.pull(16);
  A.deepEqual(r.of('answer'), [{ bin: 'b0', rows: ['i0', 'i1', 'i2', 'i3'], in: ['i0', 'i2'] }]);
  r.reply(); r.adv(5);
  A.equal(r.m.G.ph, 'final'); A.equal(r.of('final').length, 1);
  A.deepEqual(r.of('feel').filter((x) => x !== 'touch').slice(-1), ['right']);
  A.deepEqual(r.of('step').pop(), { n: 4, total: 4 });
});

// review 09-B：第一轮交了就退出，重进以后判对才到。原来组件停在旧的一轮，再拉就卡死
[3, 4].forEach((bins) => test(`${bins} 类：重进以后「这一步对了」才到，进下一轮，做得完`, () => {
  const cls = [0, 1, 2, bins - 1, 0, 1];
  const r = rig(bins, cls);
  const was = r.rec();
  r.draw(r.want()); r.pull(80);
  const answer = r.of('answer').pop();
  const again = createModel({ data: r.data(), area: AREA, look: 'paper', face: 'x', measure, receipt: was, now: () => 0, emit: (n) => { if (n === 'settle') again.told = true; } });
  A.equal(again.G.round, 0);
  A.ok(answer);
  r.reply();
  again.receive(r.rec(), r.data().done);
  A.equal(again.G.round, 1); A.equal(again.G.asked, false); A.ok(again.told);
  A.ok(again.G.L.rows.every((q) => q.id !== 'i0' && q.id !== 'i4'), '分好的还在纸上');
}));

test('回执没到：怎么拉都过不去第一条，对和错画出来一样', () => {
  const look = (V) => { const r = rig(2, [0, 1, 0, 1]); r.draw(V); r.pull(600, true); r.adv(3); return r; };
  const good = look([1, -1, 1, -1]);
  const bad = look([-1, 1, -1, 1]);
  [good, bad].forEach((r) => { A.ok(r.m.G.k < 1); A.ok(r.m.G.fy < r.m.G.L.rows[0].y0); A.equal(r.of('answer').length, 1); A.ok(r.m.G.L.rows.every((q) => q.hot === 0)); });
  A.ok(Math.abs(good.m.G.k - bad.m.G.k) < 1e-9);
});

test('错：停在第一条分错的，弹回来，上面的不用重划，改完就对', () => {
  const r = rig(2, [0, 1, 0, 1]);
  r.draw(flip(flip(r.want(), 2), 3)); r.pull(400); r.reply();
  let peak = 0; for (let i = 0; i < 60; i += 1) { r.adv(0.016); peak = Math.max(peak, r.m.G.strain); if (r.m.G.jam >= 0) A.equal(r.m.G.jam, 2); }
  A.equal(peak, 1);
  r.adv(2);
  A.deepEqual(r.of('settle'), [{ seq: 1 }]);
  A.equal(r.m.G.ph, 'draw'); A.equal(r.m.G.lock, 2);
  A.deepEqual(r.m.G.L.rows.map((q) => q.side), [1, -1, 0, 0]);
  r.draw(r.want()); r.pull(30);
  A.deepEqual(r.of('answer').pop(), { bin: 'b0', rows: ['i0', 'i1', 'i2', 'i3'], in: ['i0', 'i2'] });
  r.reply(); r.adv(5);
  A.equal(r.m.G.ph, 'final');
});

test('重划以后再等：裂口不越过还没判的那一条', () => {
  const r = rig(2, [0, 1, 0, 1]);
  r.draw(flip(r.want(), 1)); r.pull(300); r.reply(); r.adv(3);
  r.draw(r.want()); r.pull(500, true); r.adv(2);
  A.ok(r.m.G.k < 2.3); A.ok(r.m.G.L.rows.every((q) => q.hot < 0.02));
});

test('三类、四类：一次划走一类，对了才进下一类，最后一类不用划', () => {
  [[3, [0, 1, 2, 0, 1, 2]], [4, [3, 2, 1, 0, 0, 1, 2, 3]]].forEach(([n, cls]) => {
    const r = rig(n, cls);
    for (let k = 0; k < n - 1; k += 1) { A.equal(r.m.G.round, k); r.round(); }
    r.adv(3);
    A.deepEqual(r.of('answer').map((a) => a.bin), Array.from({ length: n - 1 }, (_, i) => `b${i}`));
    A.equal(r.m.G.ph, 'final'); A.equal(r.m.G.paths.length, n - 1); A.ok(r.rec().all);
  });
});

test('有一类是空的也能划过去', () => { const r = rig(3, [0, 2, 2]); r.round(); A.equal(r.m.G.round, 1); r.round(); r.adv(3); A.equal(r.m.G.ph, 'final'); });

test('不逐项判：最后才交 {placement}；错了整张弹回，线还在，能回第一类改', () => {
  const r = rig(3, [0, 1, 2, 0], { step: false });
  r.draw(flip(r.want(), 3)); r.pull(300); r.adv(4);
  A.equal(r.m.G.round, 1); A.equal(r.of('answer').length, 0);
  r.draw(r.m.G.L.rows.map((q) => (q.id === 'i1' ? 1 : -1))); r.pull(100);
  A.deepEqual(r.of('answer'), [{ placement: { i0: 'b0', i1: 'b1', i2: 'b2', i3: 'b2' } }]);
  A.equal(r.rec().wrong, null); r.reply(); r.adv(3);
  A.equal(r.of('settle').length, 1); A.equal(r.m.G.round, 0); A.equal(r.m.G.ph, 'pull');
  A.deepEqual(r.m.G.L.rows.map((q) => q.side), [1, -1, -1, -1]);
  r.m.tap(3); r.adv(0.5); A.equal(r.m.G.L.rows[3].side, 1);
  r.pull(300); r.adv(4); A.equal(r.m.G.round, 1);
  A.equal(r.m.G.ph, 'pull');
  r.pull(100); r.reply(); r.adv(6); A.equal(r.m.G.ph, 'final'); A.ok(r.rec().all);
});

test('服务器没说哪条：整张弹回，线原样，可以改', () => {
  const r = rig(2, [0, 1, 0, 1], { step: false });
  const V = flip(r.want(), 1); r.draw(V); r.pull(300); r.reply(); r.adv(2);
  A.equal(r.m.G.ph, 'pull'); A.ok(r.m.G.k < 0.02); A.deepEqual(r.m.G.L.rows.map((q) => q.side), V);
});

test('没交上：线还在，再拉一次内容一字不差；外壳替他再交也接得上', () => {
  const r = rig(2, [0, 1, 0, 1]);
  r.draw(r.want()); r.pull(60); r.drop(); r.adv(1);
  A.ok(r.m.G.off); A.ok(r.m.G.k > 0.3 && r.m.G.k < 1); A.equal(r.of('settle').length, 0);
  r.pull(60);
  const a = r.of('answer'); A.equal(a.length, 2); A.equal(JSON.stringify(a[0]), JSON.stringify(a[1]));
  r.drop(); r.adv(1);
  r.m.tap(0); r.adv(0.4);                       // 手又改了一条，外壳却把上一份再交了
  r.m.waiting(); r.adv(0.4); r.reply(); r.adv(5);
  A.equal(r.of('answer').length, 2); A.equal(r.m.G.ph, 'final');
});

test('没交上以后才知道判对了：接着进下一类，不卡', () => {
  const r = rig(3, [0, 1, 2, 0]);
  r.draw(r.want()); r.pull(60); r.drop(); r.adv(1); A.ok(r.m.G.off);
  r.reply(); r.adv(4); A.equal(r.m.G.round, 1); r.round(); r.adv(3); A.equal(r.m.G.ph, 'final');
});

test('同一次作答只发一次；同一份回执重复给不重演', () => {
  const r = rig(2, [0, 1]);
  r.draw(r.want()); r.pull(200, true); r.m.up(); r.pull(100); r.m.tap(-1); A.equal(r.of('answer').length, 1);
  r.reply(); r.m.receive(r.rec()); r.adv(5); r.m.receive(r.rec()); r.adv(2); A.equal(r.of('final').length, 1);
});

test('只点不拖也能做完（读屏）', () => {
  const r = rig(2, [0, 1, 1]);
  A.equal(r.m.hits().length, 4); A.ok(r.m.hits().every((h) => h.h >= 44));
  r.m.tap(-1); A.equal(r.of('answer').length, 0);
  r.m.tap(0); r.m.tap(1); r.m.tap(1); r.m.tap(2); r.m.tap(2); r.adv(0.5);
  A.match(r.m.hits()[2].label, /第1类/); A.equal(r.m.hits()[0].label, '分开');
  r.m.tap(-1); r.reply(); r.adv(5); A.equal(r.m.G.ph, 'final');
});

test('示范两边都走、不算作答，手一碰就收，碰过再也不演', () => {
  const r = rig(2, [0, 1, 0]); const seen = new Set();
  r.log.length = 0; r.m.demo(); for (let i = 0; i < 320; i += 1) { r.adv(0.016); seen.add(r.m.G.L.rows[0].side); }
  A.deepEqual([...seen].sort(), [-1, 0, 1]); A.equal(r.m.G.demo, null); A.equal(r.log.filter((x) => x[0] !== 'rows').length, 0);
  r.m.demo(); r.adv(1); r.m.down([195, 280]); A.equal(r.m.G.L.rows[0].side, 0); r.m.up();
  r.adv(0.5); r.draw(r.want()); r.m.demo(); A.equal(r.m.G.demo, null, '划完了不再示范划线'); A.equal(r.of('answer').length, 0);
});

// 开了掷骰的划完自己交（q-quick/sort-go.test.js），下面是没开掷骰的。第 42 条。没修时：划完停着，只有裂口上下晃五像素，两半一动不动
const watch = (r, sec, k) => { let n = 0, on = false, top = 0; const at = []; for (let i = 0; i < sec / 0.016; i += 1) { r.adv(0.016); const v = r.m.G[k]; top = Math.max(top, v); if (v > 0.02 && !on) { n += 1; at.push(i * 0.016); } on = v > 0.02; } return { n, top, at }; };
test('划完没撕：停 1.5 秒自己拉开一小截再合上，隔 4 秒再来一次，最多两次；不算作答', () => {
  const r = rig(2, [0, 1, 0], { dice: false }); r.draw(r.want()); const w = watch(r, 20, 'tug');
  A.equal(w.n, 2); A.ok(w.top > 0.98); A.ok(Math.abs(w.at[0] - 1.5) < 0.25, String(w.at)); A.ok(Math.abs(w.at[1] - w.at[0] - 1.3 - 4) < 0.25, String(w.at)); A.equal(r.m.G.tug, 0); A.equal(r.m.G.k, 0); A.equal(r.of('answer').length, 0);
});
test('手一碰就停；撕过一次，这一题再也不示范', () => {
  const r = rig(2, [0, 1, 0], { dice: false }); r.draw(r.want()); r.adv(2.2); A.ok(r.m.G.tug > 0.3); r.m.down([195, 300]); A.equal(r.m.G.tug, 0); r.adv(0.016); A.equal(r.m.G.tug, 0); r.m.up(); r.pull(60, true); r.m.up(); r.reply(); r.adv(3);
  A.equal(watch(r, 12, 'tug').n, 0);
});
test('撕错了弹回来、重划完：也不再示范', () => {
  const r = rig(2, [0, 1, 0], { dice: false }), bad = r.want().slice(); bad[2] = -bad[2]; r.draw(bad); r.pull(200); r.reply(); r.adv(3); r.draw(r.want()); A.equal(watch(r, 12, 'tug').n, 0);
});
test('减弱动态：只让裂口亮一下，什么都不挪', () => {
  const r = rig(2, [0, 1, 0], { reduced: true, dice: false }); r.draw(r.want()); r.adv(0.2); const at = () => [r.m.G.fy, r.m.G.dl[0], r.m.G.dr[0]].concat(r.m.G.L.rows.map((x) => x.off)), was = at(), w = watch(r, 20, 'glow');
  A.equal(w.n, 2); A.ok(w.top > 0.98); A.deepEqual(at(), was); r.m.still(false); A.equal(r.m.G.tug, 0);
});

test('划到一半被打断：线留在原地，接着划', () => {
  const r = rig(2, [0, 1, 0]); const R = r.m.G.L.rows;
  r.m.down(r.m.G.tip.slice()); for (let i = 0; i < 40; i += 1) { r.m.move([r.m.G.tip[0] + 6, Math.min(R[0].y1 + 4, r.m.G.tip[1] + 5)]); r.adv(0.016); }
  r.m.up(); r.adv(0.5); A.equal(r.m.G.dn, null); A.equal(R[0].side, 1); A.equal(r.m.G.ph, 'draw');
  r.draw(r.want()); A.equal(r.m.G.ph, 'pull');
});

test('重进：分好的不再出现；全做完的直接摆好，不重演', () => {
  const half = rig(3, [0, 1, 2, 0], { judge: { stop: 3, kind: 'sorting', seq: 4, result: 'step', bad: [], done: { placement: { i0: 'b0', i3: 'b0' }, cats: { b0: 1 } } } });
  A.equal(half.m.G.round, 1); A.deepEqual(half.m.G.L.rows.map((q) => q.id), ['i1', 'i2']); half.round(); half.adv(3); A.equal(half.m.G.ph, 'final');
  const all = rig(2, [0, 1], { judge: { stop: 3, kind: 'sorting', seq: 2, result: 'solved', bad: [], done: { placement: { i0: 'b0', i1: 'b1' } } } });
  A.equal(all.m.G.ph, 'final'); A.equal(all.of('final').length, 1); A.equal(all.of('feel').length, 0); A.deepEqual(all.m.G.L.rows.map((q) => q.side), [1, -1]);
});

test('减弱动态：流程一步不少', () => { const r = rig(3, [0, 1, 2], { reduced: true }); r.round(); r.round(); r.adv(1); A.equal(r.m.G.ph, 'final'); A.equal(r.of('answer').length, 2); });

test('2～10 条、每条 40 字、320 和 430 宽：字不出纸，放不下就跟着手滚', () => {
  const t = '一二三四五六七八九十'.repeat(4);
  [[320, 568], [320, 700], [390, 844], [430, 932]].forEach(([w, h]) => [2, 4, 8, 10].forEach((n) => [2, 4].forEach((b) => {
    const area = { w, h, top: 200, bottom: h - 16, dpr: 3 };
    const r = rig(b, Array.from({ length: n }, (_, i) => i % b), { area, label: t });
    const { L } = r.m.G;
    L.rows.forEach((q) => { [-1, 1].forEach((s) => { const x = q.cx + s * -Math.max(0, Math.min(62, w / 2 - 41 - q.w / 2)); A.ok(x - q.w / 2 >= 36 && x + q.w / 2 <= w - 36, `${w} 宽 ${n} 条出界`); }); });
    if (!L.tall) A.ok(L.bot <= h);
    A.ok(L.s >= 12);
    r.draw(r.want()); A.equal(r.m.G.ph, 'pull', `${w}x${h} ${n} 条 ${b} 类没划到底`);
    r.pull(60); r.reply(); r.adv(8); A.notEqual(r.m.G.ph, 'held');
  })));
});

test('换行不丢字，标点不落行首', () => {
  ['她说：「放这儿吧。我每天都把它擦一遍。」', 'https://example.com/a/very/long/path/that/never/ends', '第1类 · mixed 文字 (abc)'].forEach((s) => { const o = wrap(measure, s, '500 18px x', 120); A.equal(o.L.join('').replace(/\s/g, ''), s.replace(/\s/g, '')); A.ok(o.L.every((l) => !/^[，。」]/.test(l))); });
});

test('宠物：句子齐、不写死名字，纸下面空就多探一点', () => {
  const pet = require('../../../pages/playrun/components/q-sorting/pet.js'); const cue = require('../../../pages/playrun/components/q-shell/cue.js');
  A.equal(pet.ok.length + pet.ok2.length + pet.bad.length, 8); A.ok(!JSON.stringify(pet).includes('阿蓬'));
  A.equal(pet.spot(AREA, { bottom: 480 }).bottom, 40); A.equal(pet.spot(AREA, { bottom: 780 }).bottom, 14); A.equal(pet.spot(AREA, null).bottom, 0);
  // 拽两下照网页 kinds/sorting/pet.js；怎么挪由 run-pet 管，有线索、只剩一颗心时不拽
  const o = { nth: 1, hp: 3, area: AREA, box: { bottom: 480 }, pet: 'peng' }; A.deepEqual(cue.bad(pet, o).tug, { x: [0, 9, 1, 11, -3, 0], turn: 0.5, ms: 900, delay: 420 }); A.equal(cue.bad(pet, { ...o, hp: 1 }).tug, undefined);
});

test('线的两边：线左边是负，右边是正', () => {
  const r = rig(2, [0, 1]); r.draw([1, -1]); const { G } = r.m; const f = makeField(390, 300); const oy = G.L.top - 16; fillField(G, f, oy, false);
  const at = (x, y) => f.near[(Math.floor((y - oy) / 2) * f.gw + Math.floor(x / 2)) * 4] / 255 - 0.5;
  const y = (G.L.rows[0].y0 + G.L.rows[0].y1) / 2; A.ok(at(G.L.rows[0].cx - 60, y) < 0); A.ok(at(370, y) > 0);
});

test('箱名的粗细：文楷不加粗，别的字体比句子重一档', () => {
  const hf = (face) => sheet({ measure: (f, t) => t.length * 15, W: 390, face, names: ['找得到', '找不到'], items: [{ label: '写着名字的课本' }], top: 200, bot: 700 }).hf;
  A.ok(hf('CyWenKai,serif').startsWith('500 ')); A.ok(hf('sans-serif').startsWith('600 '));
});

test('打开时不报进度：外壳把 step 当成玩家动了手，示范会从 2.4 秒推到 6.4 秒；动过以后照报', () => {
  const r = rig(2, [0, 1, 0, 1]);
  r.adv(2); A.deepEqual(r.of('step'), []);
  r.m.demo(); r.adv(6); A.deepEqual(r.of('step'), []);
  r.m.tap(0); A.deepEqual(r.of('step'), [{ n: 1, total: 4 }]);
});

test('拼整张：旧的和新的叠着换，旧的 0.34 秒淡完，新的 0.4 秒到位，0.75 秒后才交成品', () => {
  const r = rig(3, [0, 1, 2]);
  r.round(); r.draw(r.want()); r.pull(80); r.reply();
  for (let i = 0; i < 400 && r.m.G.ph !== 'final'; i += 1) r.adv(0.016);
  A.equal(r.of('layer').length, 1); A.ok(r.m.G.under > 0.9 && r.m.G.I < 0.1);
  r.adv(0.208); A.ok(r.m.G.I > 0.6 && r.m.G.under > 0 && r.m.G.under < 0.3, `${r.m.G.I} ${r.m.G.under}`);
  r.adv(0.208); A.equal(r.m.G.swap, null); A.equal(r.m.G.I, 1); A.equal(r.of('final').length, 0);
  r.adv(0.4); A.equal(r.of('final').length, 1);
});

test('划到一半返回再进来：这一轮划好的几条还在；整份才判的，前几类也还在', () => {
  const again = (r, step) => createModel({ data: r.data(), area: AREA, look: 'paper', face: 'x', measure, receipt: r.rec(), kept: JSON.parse(JSON.stringify(r.m.kept())), now: () => 0, emit: () => {} });
  const a = rig(2, [0, 1, 0, 1]); a.adv(1); a.m.tap(0); a.m.tap(1); const sides = a.m.G.L.rows.map((r) => r.side); A.ok(sides.filter(Boolean).length >= 2 && sides.some((x) => !x));
  const b = again(a); A.deepEqual(b.G.L.rows.map((r) => r.side), sides); A.equal(b.G.round, 0);
  const c = rig(3, [0, 1, 2, 0], { step: false }); c.adv(1); c.draw(c.want()); c.m.tap(-1); c.adv(6); A.equal(c.m.G.round, 1);
  const left = c.m.G.L.rows.map((r) => r.id), d = again(c); A.equal(d.G.round, 1); A.deepEqual(d.G.L.rows.map((r) => r.id), left);
});

test('交出去还没回来就按返回：那一份不存，再进来从头分，不会照着错的再交一次；没交的、看到判错的照存', () => {
  const c = rig(3, [0, 1, 2, 0], { step: false }); c.adv(1); c.draw(flip(c.want(), 0)); c.m.tap(-1); c.adv(6); A.equal(c.m.G.round, 1); A.ok(c.m.leave().placed);
  c.draw(c.want()); A.ok(c.m.leave()); c.pull(80); A.equal(c.of('answer').length, 1); A.equal(c.m.leave(), null);
  const b = createModel({ data: c.data(), area: AREA, look: 'paper', face: 'x', measure, receipt: c.rec(), kept: c.m.leave(), now: () => 0, emit: () => {} });
  A.equal(b.G.round, 0); A.ok(b.G.L.rows.every((r) => !r.side));
  c.reply(); c.adv(6); A.ok(c.m.leave());
  const a = rig(2, [0, 1, 0, 1]); a.adv(1); a.draw(flip(a.want(), 1)); A.ok(a.m.leave()); a.pull(80); A.equal(a.m.leave(), null); a.reply(); a.adv(3); A.ok(a.m.leave());
});
