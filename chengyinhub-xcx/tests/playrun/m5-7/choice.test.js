'use strict';
// node chengyinhub-xcx/tests/playrun/m5-7/choice.test.js
// 前半：手感和状态（engine/model.js）。后半：真的加载 index.js，走一遍外壳会给的属性和事件（没有画布，走普通句子那条路）。
const assert = require('node:assert');
const path = require('node:path');
const { fakeClock } = require('../../../pages/playrun/core/clock.js');
const { createModel } = require('../../../pages/playrun/components/q-choice/engine/model.js');
const { upright } = require('../../../pages/playrun/components/q-kit/shot.js');
const F = require('../m5/fake-judge.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');

let n = 0;
const jobs = [];
const t = (name, fn) => jobs.push([name, fn]);
const T = ['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到', '她已经不住那儿了'];
const opts = (list) => list.map((label, i) => ({ id: `o${i}`, label }));

function rig(x) {
  const log = [];
  const o = Object.assign({ options: opts(T), mat: 'paper', W: 390, top: 200, bottom: 808, measure: (s, z) => Array.from(s).length * z,
    answer: (i) => log.push(['answer', i]), settle: (d) => log.push(['settle', d.ok, d.i]), feel: (f) => log.push(['feel', f]), mark: (i, s) => log.push(['mark', i, s]) }, x);
  const m = createModel(o);
  let at = 0;
  const run = (sec) => { for (let k = Math.round(sec / 0.016); k > 0; k -= 1) { at += 0.016; m.step(0.016, at); } };
  const drag = (id, y, d, keep) => { m.down(id, 200, y); for (let k = 1; k <= 20; k += 1) m.move(id, 200, y + d * k / 20); if (!keep) m.up(id); };
  return { m, log, run, drag, of: (k) => log.filter((e) => e[0] === k), flat: () => m.g.rows.map((r) => (r.s > 0.9 ? 1 : 0)).join('') };
}

t('往下推，上面的一句句压扁；往回拉就展开', () => {
  const r = rig(); r.run(2);
  assert.strictEqual(r.flat(), '0000');
  const h = r.m.g.rows[0].H;
  r.drag('a', 230, h * 1.02, true); r.run(1);
  assert.strictEqual(r.flat(), '1000');
  r.m.move('a', 200, 232); r.run(1);
  assert.strictEqual(r.flat(), '0000');
  r.m.up('a'); r.run(1);
  assert.strictEqual(r.of('answer').length, 0);
});
t('从中间往上推，下面的压扁；两根手指各管一头', () => {
  const r = rig(); r.run(2);
  const [a, , , d] = r.m.g.rows;
  r.drag('up', d.y + 40, -d.H * 2.02, true); r.run(1);
  assert.strictEqual(r.flat(), '0011');
  r.drag('dn', a.y + 10, a.H * 1.02, true); r.run(1);
  assert.strictEqual(r.flat(), '1011');
  r.m.up('up'); r.m.up('dn'); r.run(1);
  assert.deepStrictEqual(r.of('answer'), [['answer', 1]]);
});
t('压到剩一句、手还没松，不交；松了才交，只交一次', () => {
  const r = rig(); r.run(2);
  r.drag('a', 230, 700, true); r.run(2);
  assert.strictEqual(r.of('answer').length, 0);
  r.m.up('a'); r.run(3);
  assert.deepStrictEqual(r.of('answer'), [['answer', 3]]);
  assert.strictEqual(r.m.down('b', 200, 300), false);
});
t('等结果时姿势不变：对和错在回执到之前一帧都不差', () => {
  const look = (v) => { const r = rig(); r.run(2); r.m.choose(2); r.run(4); const s = JSON.stringify(r.m.g.rows.map((q) => [q.y, q.k, q.s, q.fail, q.win])); r.m.receive(v); return s; };
  assert.strictEqual(look({ kind: 'win' }), look({ kind: 'wrong', text: 'x' }));
});
t('错了：坏在原地，写出回的话，整叠弹开；那句不能再选，别的能', () => {
  const r = rig(); r.run(2); r.m.choose(0); r.run(2); r.m.receive({ kind: 'wrong', text: '对岸的灯还亮着' }); r.run(3);
  assert.deepStrictEqual(r.of('mark'), [['mark', 0, '对岸的灯还亮着']]);
  assert.deepStrictEqual(r.of('settle'), [['settle', false, 0]]);
  assert.strictEqual(r.flat(), '0000');
  r.m.choose(0); r.run(1);
  assert.strictEqual(r.of('answer').length, 1);
  // 用手压到只剩坏的那句：弹开，不交
  const d = r.m.g.rows[3];
  r.drag('u', d.y + 40, -700); r.run(1);
  assert.strictEqual(r.of('answer').length, 1);
  assert.strictEqual(r.flat(), '0000');
  r.m.choose(2); r.run(2); r.m.receive({ kind: 'win' }); r.run(4);
  assert.deepStrictEqual(r.of('settle')[1], ['settle', true, 2]);
});
t('没交上：展开，什么都没坏，能再选同一句', () => {
  const r = rig(); r.run(2); r.m.choose(1); r.run(2); r.m.receive({ kind: 'back' }); r.run(2);
  assert.strictEqual(r.flat(), '0000');
  assert.strictEqual(r.of('settle').length, 0);
  r.m.choose(1); r.run(1);
  assert.strictEqual(r.of('answer').length, 2);
});
t('示范只动画面，不算作答；手一碰就停', () => {
  const r = rig(); r.run(2);
  const y0 = r.m.g.rows[0].H;
  r.m.demo(); r.run(0.3);
  assert.ok(r.m.g.rows.some((q) => q.s > 0.02));
  r.m.down('a', 200, 300); r.run(1);
  assert.ok(r.m.g.rows.every((q) => q.s < 0.06) && y0 > 0);   // 只剩按着的那一点点
  r.m.up('a'); r.run(6);
  assert.strictEqual(r.of('answer').length, 0);
});
t('停了几秒再点读屏按钮：还是慢慢压下去，不会一步到底', () => {
  let at = 0; const r = rig({ now: () => at }); for (let k = 0; k < 125; k += 1) { at += 0.016; r.m.step(0.016, at); }
  at += 6; r.m.choose(0); at += 0.016; r.m.step(0.016, at);
  assert.strictEqual(r.m.g.state, 'fall'); assert.ok(r.m.g.b.x < 1);
});
t('来电打断：手没了，放回去，不误交', () => {
  const r = rig(); r.run(2); r.drag('a', 230, 700, true); r.run(1); r.m.cancel(); r.run(1);
  assert.strictEqual(r.of('answer').length, 0);
  assert.strictEqual(r.flat(), '0000');
});
t('2 到 6 句、长短不齐，都在地方里，能选到每一句', () => {
  const long = '她在河边等了一整夜，天亮的时候把船票撕成了两半，一半留给自己，一半丢进了水里';
  for (let k = 2; k <= 6; k += 1) {
    [['paper', T.concat(['不知道', '也许'])], ['cyber', [long, '是', long, '不是', long, '她来过']]].forEach(([mat, list]) => {
      for (let i = 0; i < k; i += 1) {
        const r = rig({ options: opts(list.slice(0, k)), mat, top: 180, bottom: 620 }); r.run(2.5);
        assert.ok(r.m.g.y0 >= 179.5 && r.m.g.y1 <= 620.5, `${k} 句 ${r.m.g.y0} ${r.m.g.y1}`);
        r.m.choose(i); r.run(1);
        assert.deepStrictEqual(r.of('answer'), [['answer', i]]);
      }
    });
  }
});
t('减弱动态：直接到位，一样能做完', () => {
  const r = rig({ reduced: true }); r.run(0.05); assert.strictEqual(r.flat(), '0000');
  r.m.choose(2); r.run(0.5); r.m.receive({ kind: 'win' }); r.run(1);
  assert.deepStrictEqual(r.of('settle'), [['settle', true, 2]]);
});
t('成品图翻正、去掉预乘', () => {
  const px = new Uint8Array([10, 20, 30, 255, 50, 0, 0, 100]);   // 下面一行在前
  assert.deepStrictEqual(Array.from(upright(px, 1, 2)), [127, 0, 0, 100, 10, 20, 30, 255]);
});

/* ---------- 接线 ---------- */
function mount(props) {
  let def = null;
  const clk = fakeClock();
  const old = { C: global.Component, B: global.Behavior, w: global.wx, s: global.setTimeout, n: Date.now };
  global.Behavior = (d) => d;
  global.Component = (d) => { def = d; };
  global.wx = {};
  global.setTimeout = (fn, ms) => clk.raf(() => (ms > 16 ? clk.wait(ms - 16).then(fn) : fn()));
  Date.now = () => clk.now();
  const js = path.resolve(__dirname, '../../../pages/playrun/components/q-choice/index.js');
  ['../q-choice/index.js', '../../core/base-behavior.js'].forEach((f) => delete require.cache[path.resolve(path.dirname(js), f)]);
  require(js);
  const log = [];
  const me = { data: Object.assign({}, def.data), triggerEvent: (k, d) => log.push([k, d]) };
  const ps = Object.assign({}, def.behaviors[0].properties, def.properties);
  Object.keys(ps).forEach((k) => { me.data[k] = ps[k].value; });
  Object.assign(me, def.behaviors[0].methods, def.methods);
  const put = (p) => {
    Object.assign(me.data, p);
    Object.keys(def.observers).forEach((names) => {
      const ks = names.split(',').map((s) => s.trim().replace('.**', ''));
      if (ks.some((k) => k in p)) def.observers[names].apply(me, ks.map((k) => me.data[k]));
    });
  };
  me.setData = (p, cb) => { Object.assign(me.data, p); if (cb) cb(); };
  me.createSelectorQuery = () => ({ select() { return this; }, fields() { return this; }, exec(f) { f([null]); } });
  def.lifetimes.created.call(me);
  Object.assign(me.data, props);
  def.lifetimes.attached.call(me);
  const wait = async (ms) => { for (let k = 0; k < ms; k += 32) { clk.adv(32); await null; await null; } };
  return { me, put, log, wait, of: (k) => log.filter((e) => e[0] === k), end() { def.lifetimes.detached.call(me); global.Component = old.C; global.Behavior = old.B; global.wx = old.w; global.setTimeout = old.s; Date.now = old.n; } };
}
const AREA = { w: 390, h: 844, top: 200, bottom: 808, dpr: 3 };
const KIT = { type: 'qa', mode: 'pick', title: '为什么没来拿', options: T.map((x, i) => ({ id: `o${i}`, t: x })), attempts: 0 };
const tap = (i) => ({ currentTarget: { dataset: { i } } });

t('接线：错一次、断网一次、再选对，事件和外壳要的一样', async () => {
  let kit = KIT;
  const q = C.question(kit, 'paper');
  const g = mount({ show: true, look: 'paper', pal: 'yellow', data: q, area: AREA, phase: 'play', receipt: C.receipt(kit, q) });
  await g.wait(200);
  assert.strictEqual(g.me.data.gl, false);
  assert.strictEqual(g.me.data.rows.length, 4);
  g.me.onPick(tap(0)); await g.wait(300);
  assert.deepStrictEqual(g.of('answer'), [['answer', { answer: { index: 0 } }]]);
  g.put({ phase: 'judging' });
  g.me.onPick(tap(1)); await g.wait(200);
  assert.strictEqual(g.of('answer').length, 1);
  kit = Object.assign(F.kit(kit, C.submit(q, { index: 0 }).detail, { id: 'o2' }), { feedback: '对岸的灯还亮着' });
  g.put({ phase: 'wrong', receipt: C.receipt(kit, q) }); await g.wait(1000);
  assert.deepStrictEqual(g.of('settle'), [['settle', { seq: 1 }]]);
  assert.deepStrictEqual([g.me.data.rows[0].gone, g.me.data.rows[0].said, g.me.data.rows[1].gone], [true, '对岸的灯还亮着', false]);
  g.put({ phase: 'play' });
  g.me.onPick(tap(2)); await g.wait(200);
  g.put({ phase: 'off', receipt: C.receipt(Object.assign({}, kit, { failureSeq: 1 }), q) }); await g.wait(600);
  g.me.onPick(tap(2)); await g.wait(300);
  assert.strictEqual(g.of('answer').length, 3);
  kit = F.kit(kit, C.submit(q, { index: 2 }).detail, { id: 'o2' });
  g.put({ phase: 'right', receipt: C.receipt(kit, q) }); await g.wait(1200);
  assert.strictEqual(g.of('settle').length, 2);
  // 转屏：坏过的那句还是坏的
  g.end();
});
t('没有画布：回执一到就算完，回应写在题面下；来了提示、选对了就收掉', async () => {
  const q = C.question(KIT, 'paper');
  const g = mount({ show: true, look: 'paper', pal: 'yellow', data: q, area: AREA, phase: 'play', receipt: C.receipt(KIT, q) });
  await g.wait(100); g.me.onPick(tap(0)); await g.wait(64);
  let kit = Object.assign(F.kit(KIT, C.submit(q, { index: 0 }).detail, { id: 'o2' }), { feedback: '对岸的灯还亮着' });
  g.put({ phase: 'wrong', receipt: C.receipt(kit, q) }); await g.wait(64);
  assert.strictEqual(g.me.data.word, '对岸的灯还亮着');
  assert.strictEqual(g.me.data.rows[0].t, T[0]);
  assert.strictEqual(g.of('settle').length, 1);
  g.put({ phase: 'play', data: Object.assign({}, q, { hints: ['看看窗外'] }) }); assert.strictEqual(g.me.data.word, '');
  g.me.onPick(tap(2)); await g.wait(64);
  kit = F.kit(kit, C.submit(q, { index: 2 }).detail, { id: 'o2' });
  g.put({ phase: 'right', receipt: C.receipt(kit, q) }); await g.wait(64);
  assert.strictEqual(g.of('settle').length, 2);
  g.end();
});
t('接线：转屏、换配色不丢；换了题就清掉', async () => {
  const q = C.question(KIT, 'paper');
  const bad = C.receipt(Object.assign({}, KIT, { attempts: 1, lastOptionId: 'o1', feedback: '不对' }), q);
  const g = mount({ show: true, look: 'paper', pal: 'yellow', data: q, area: AREA, phase: 'play', receipt: bad });
  await g.wait(100);
  assert.deepStrictEqual([g.me.data.rows[1].gone, g.me.data.rows[1].said], [true, '不对']);
  g.put({ area: Object.assign({}, AREA, { w: 360, bottom: 600 }) }); await g.wait(100);
  assert.strictEqual(g.me.data.rows[1].gone, true);
  g.put({ data: Object.assign({}, q, { q: '另一题' }), receipt: { seq: 0 } }); await g.wait(100);
  assert.strictEqual(g.me.data.rows[1].gone, false);
  g.end();
  assert.strictEqual(g.me.m, null);
});
t('接线：重进已经答对的题，直接是成品', async () => {
  const q = C.question(KIT, 'paper');
  const g = mount({ show: true, look: 'cyber', data: q, area: AREA, phase: 'right', receipt: C.receipt(Object.assign({}, KIT, { attempts: 1, passed: true, lastOptionId: 'o2' }), q) });
  await g.wait(100); g.me.skip(); await g.wait(100);
  assert.strictEqual(g.me.m.g.over, true);
  assert.strictEqual(g.of('settle').length, 1);
  g.end();
});

(async () => {
  for (const [name, fn] of jobs) { await fn(); n += 1; console.log(`✓ ${name}`); }
  console.log(`${n} 项全过`);
})().catch((e) => { console.error(e); process.exit(1); });
