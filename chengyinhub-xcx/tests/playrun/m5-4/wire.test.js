'use strict';
// 选图组件的接线：外壳给属性、收事件。画换成假的。node chengyinhub-xcx/tests/playrun/m5-4/wire.test.js
const assert = require('node:assert');
const path = require('node:path');
const X = path.resolve(__dirname, '../../..');
const Q = path.join(X, 'pages/playrun/components');
const { createModel } = require(path.join(Q, 'q-image/engine/model.js'));
const S = require(path.join(Q, 'q-image/engine/shape.js'));
const C = require(path.join(Q, 'q-shell/contract.js'));
const J = require('../m5/fake-judge.js');

const swap = (f, exp) => { const id = require.resolve(path.join(X, f)); require(id); require.cache[id].exports = Object.assign({}, require.cache[id].exports, exp); };
let def;
let reader = false;
global.wx = { checkIsOpenAccessibility: (o) => o.success({ open: reader }) };
global.Behavior = (d) => d;
global.Component = (d) => { def = d; };
swap('pages/playrun/core/canvas.js', { pickCanvas: () => Promise.resolve({ canvas: {} }) });
swap('pages/playrun/core/clock.js', { canvasClock: () => ({ free() {} }) });
let gl = true;
swap('pages/playrun/components/q-kit/stage.js', { stage: (_, o) => ({ gl: o.type === 'webgl' && gl ? {} : null, ctx: {}, dpr: 2, still: 2, move: () => false, idle: () => false, rest: () => false, free() {} }) });
swap('pages/playrun/components/q-kit/clock.js', { Clock: () => ({ stop() {}, kick() {} }) });
let live;
swap('pages/playrun/components/q-image/engine/run.js', {
  open(o) {
    let t = 0;
    const m = createModel({ n: o.options.length, look: o.look, W: o.W, H: o.H, y0: 34, y1: o.H - 22, up: o.up, peak: o.peak, reduced: o.reduced, seed: 0, say: o.say, kick() {}, answer: o.answer, feel: o.feel, busy: o.busy, step: o.step, settle: (d) => o.settle(d.ok ? Object.assign({ image: Promise.resolve('tmp/a.png') }, d) : d) });
    live = { m, run(s) { for (let i = 0; i < s * 30; i += 1) { t += 1 / 30; m.step(1 / 30, t); } } };
    Promise.resolve().then(() => { const ar = o.options.map(() => 0.75); m.place(ar); m.ready(ar); o.loaded({ R: m.home() }); });
    return { m, kick() {}, free() {} };
  },
});
require(path.join(Q, 'q-image/index.js'));

const tick = () => new Promise((r) => setImmediate(r));
async function boot(props) {
  const out = [];
  const c = Object.assign({ data: Object.assign({}, def.data) }, def.methods);
  Object.keys(def.properties).forEach((k) => { c.data[k] = def.properties[k].value; });
  (def.behaviors || []).forEach((b) => { if (b && b.methods) Object.assign(c, b.methods, def.methods); });
  c.triggerEvent = (n, d) => out.push([n, d]);
  c.fireFeel = (name) => out.push(['feel', { name }]);
  c.setData = (d, f) => { Object.assign(c.data, d); if (f) f(); };
  c.put = (d) => { Object.assign(c.data, d); if ('receipt' in d) def.observers.receipt.call(c, d.receipt); if ('phase' in d) def.observers.phase.call(c, d.phase); def.observers['show, look, pal, dice, reduced, area, data.**'].call(c); };
  Object.assign(c.data, props);
  def.lifetimes.created.call(c);
  def.lifetimes.attached.call(c);
  await tick(); await tick();
  live.run(0.8);
  c.of = (n) => out.filter((x) => x[0] === n).map((x) => x[1]);
  c.ring = (i) => {
    const P = S.ring(live.m.g.R[i], i, 60, 1);
    const ev = (p) => ({ changedTouches: [{ identifier: 1, clientX: p[0], clientY: p[1] + c.top }] });
    c.onDown(ev(P[0])); P.slice(1).forEach((p) => { c.onMove(ev(p)); live.run(1 / 30); }); c.onUp(ev(P[59]));
  };
  return c;
}
const kit0 = { type: 'qa', mode: 'pick', title: '哪一件？', options: ['a', 'b', 'c', 'd'].map((id) => ({ id, t: '', img: `/${id}.jpg`, alt: `第 ${id}` })) };
const area = { w: 390, h: 844, top: 208, bottom: 800, peak: 112, dpr: 3 };
const props = (kit) => ({ show: true, look: 'paper', pal: 'default', reduced: false, area, data: C.question(kit, 'paper'), receipt: C.receipt(kit, C.question(kit, 'paper')), phase: 'play' });
const A = {
  '圈错、再圈对：事件和内容': async () => {
    const c = await boot(props(kit0));
    c.ring(3);
    assert.deepStrictEqual(c.of('answer'), [{ answer: { index: 3 } }]);
    let kit = J.kit(kit0, C.submit(c.data.data, { index: 3 }).detail, { id: 'c' });
    c.put({ phase: 'wrong', receipt: C.receipt(kit, c.data.data) });
    live.run(2);
    assert.strictEqual(c.of('settle').length, 1);
    assert.ok(!c.of('settle')[0].image && c.of('settle')[0].box.low > 208);
    c.put({ phase: 'play' });
    c.ring(2);
    assert.strictEqual(c.of('answer').length, 2);
    kit = J.kit(kit, C.submit(c.data.data, { index: 2 }).detail, { id: 'c' });
    c.put({ phase: 'right', receipt: C.receipt(kit, c.data.data) });
    live.run(3.5);
    await tick();
    const s = c.of('settle')[1];
    assert.ok(s.image === 'tmp/a.png' && s.at.w > 100 && Math.abs(s.at.y + 12 - area.peak) < 1 && s.at.y + s.at.h <= area.bottom, JSON.stringify(s));
    assert.ok(c.of('feel').length > 3 && c.of('busy').length >= 4 && c.of('step').length > 0);
    // 关掉再开：直接是完成的样子
    c.put({ show: false });
    c.put({ show: true });
    await tick(); await tick(); await tick();
    assert.strictEqual(live.m.g.ph, 'end');
    assert.strictEqual(live.m.g.pick, 2);
  },
  '没交上：答案还在，外壳再交，圈合上，不多发一次': async () => {
    const c = await boot(props(kit0));
    c.ring(1);
    c.put({ phase: 'off', receipt: Object.assign({}, c.data.receipt, { fail: 1 }) });
    live.run(1);
    assert.strictEqual(live.m.g.ph, 'off');
    c.put({ phase: 'judging' });
    assert.strictEqual(live.m.g.ph, 'wait');
    assert.strictEqual(c.of('answer').length, 1);
  },
  '没交上以后判对才到：外壳叫 skip，直接摆成圈好的样子，交出成品图': async () => {
    const c = await boot(props(kit0));
    c.ring(2);
    c.put({ phase: 'off', receipt: Object.assign({}, c.data.receipt, { fail: 1 }) });
    live.run(1);
    const kit = J.kit(kit0, C.submit(c.data.data, { index: 2 }).detail, { id: 'c' });
    c.put({ phase: 'right', receipt: Object.assign(C.receipt(kit, c.data.data), { fail: 1 }) });
    c.skip();
    live.run(0.1);
    await tick();
    assert.strictEqual(c.of('settle').pop().image, 'tmp/a.png');
  },
  '换配色：圈错过的还记着；换题：清掉': async () => {
    const c = await boot(props(kit0));
    c.ring(0);
    c.put({ receipt: C.receipt(J.kit(kit0, { mode: 'pick', index: 0, optionId: 'a' }, { id: 'c' }), c.data.data) });
    live.run(2);
    c.put({ pal: 'red' });
    await tick(); await tick();
    live.run(0.5);
    assert.ok(live.m.g.bad[0] > 0);
    const k2 = Object.assign({}, kit0, { title: '另一题' });
    c.put({ data: C.question(k2, 'paper'), receipt: C.receipt(k2, C.question(k2, 'paper')) });
    await tick(); await tick();
    live.run(0.5);
    assert.ok(!live.m.g.bad.some(Boolean));
  },
  '没有 webgl：换二维画布，照样能答': async () => {
    gl = false;
    const c = await boot(props(kit0));
    await tick(); await tick(); live.run(0.8);
    assert.strictEqual(c.data.gl, false);
    c.ring(2);
    assert.strictEqual(c.of('answer')[0].answer.index, 2);
    gl = true;
  },
  '读屏：每张一个按钮，念得出是什么，点了就交': async () => {
    reader = true;
    const c = await boot(props(kit0));
    assert.ok(c.data.reader && c.data.rows.length === 4 && /圈第 2 张，第 b/.test(c.data.rows[1].name));
    c.onPick({ currentTarget: { dataset: { i: 1 } } });
    assert.strictEqual(c.of('answer')[0].answer.index, 1);
    assert.strictEqual(c.data.live, '在等结果');
    reader = false;
  },
  '拆掉以后来的回执不再理': async () => {
    const c = await boot(props(kit0));
    c.ring(2);
    def.lifetimes.detached.call(c);
    c.put({ show: false, receipt: { seq: 9, all: true, pick: 'c' } });
    assert.strictEqual(c.of('settle').length, 0);
  },
};
(async () => {
  for (const k of Object.keys(A)) { await A[k](); console.log(`过  ${k}`); }   // eslint-disable-line no-await-in-loop
  console.log(`\n${Object.keys(A).length} 项都过`);
})().catch((e) => { console.error(e); process.exit(1); });
