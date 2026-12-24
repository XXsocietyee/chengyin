'use strict';
// 连线组件接上真的外壳状态机、真的判题参考实现，走完整局；只有画是假的。
// node chengyinhub-xcx/tests/playrun/m5-3/wire.test.js
const assert = require('node:assert');
const path = require('node:path');
const X = path.resolve(__dirname, '../../..');
const Q = path.join(X, 'pages/playrun/components');
const { fakeClock } = require(path.join(X, 'pages/playrun/core/clock.js'));
const C = require(path.join(Q, 'q-shell/contract.js'));
const { Machine } = require(path.join(Q, 'q-shell/machine.js'));
const J = require('../m5/fake-judge.js');

const swap = (f, exp) => { const id = require.resolve(path.join(X, f)); require(id); require.cache[id].exports = Object.assign({}, require.cache[id].exports, exp); };
let def;
let reader = false;
let gl = true;
let clk;
global.wx = { checkIsOpenAccessibility: (o) => o.success({ open: reader }) };
global.Behavior = (d) => d;
global.Component = (d) => { def = d; };
swap('pages/playrun/core/canvas.js', { pickCanvas: () => Promise.resolve({ canvas: {} }) });
swap('pages/playrun/core/clock.js', { canvasClock: () => { clk = fakeClock(16); clk.free = clk.free || (() => {}); return clk; } });
swap('pages/playrun/components/q-kit/stage.js', { stage: (_, o) => ({ gl: o.type === 'webgl' && gl ? {} : null, ctx: {}, dpr: 2, still: 2, move: () => false, idle: () => false, rest: () => false, free() {} }) });
swap('pages/playrun/components/q-match/engine/draw.js', { openPen: (o) => ({ paint() {}, shot: () => Promise.resolve('tmp/m.png'), lines: { l: o.T.map(() => ['x']), lh: 20 }, free() {} }) });
require(path.join(Q, 'q-match/index.js'));

const TRUTH = [['l0', 'r0'], ['l1', 'r1'], ['l2', 'r2']];
const area = { w: 390, h: 844, top: 208, bottom: 828, dpr: 3 };
const tick = () => new Promise((r) => setImmediate(r));

// 一整局：外壳状态机 + 组件 + 判题。lag 帧后回来；down = true 时不回
async function boot(o) {
  const x = Object.assign({ step: true }, o);
  const kit0 = { type: 'match', nodeId: 1, title: '原来各是谁的？', left: ['钥匙', '琴', '车票'].map((label, i) => ({ id: `l${i}`, label })), right: [['r2', '没回来的人'], ['r0', '老周'], ['rx', '送报的'], ['r1', '林老师']].map(([id, label]) => ({ id, label })) };
  const w = { kit: x.kit || kit0, state: x.state || { run: x.step ? { enabled: true, judges: {}, judge: null } : {}, stop: 1 }, fail: 0, now: 0, sent: [], out: [], net: true, done: null };
  const M = Machine({ look: 'paper' });
  const props = () => ({ kit: w.kit, run: w.state.run, stop: 1, checkFail: w.fail, look: 'paper', noEntry: true, name: '' });
  const c = Object.assign({ data: Object.assign({}, def.data) }, def.behaviors[0].methods, def.methods);
  Object.assign(c.data, { look: 'paper', pal: 'default', reduced: false, area, show: false });
  c.setData = (d, f) => { Object.assign(c.data, d); if (f) f(); };
  c.selectComponent = () => null;
  c.triggerEvent = (n, d) => {
    w.out.push([n, d]);
    if (n === 'answer') { M.answer(d.answer, w.now); w.sync(); }
    if (n === 'settle') { M.settle(d, w.now); w.sync(); }
  };
  w.sync = () => {
    M.drain().forEach((f) => { if (f.t === 'act' && (f.type === 'check' || f.type === 'kitaction')) w.sent.push(f); });
    const v = M.view();
    const d = { data: v.data, receipt: v.receipt, phase: v.phase, show: v.open };
    const ch = Object.keys(d).filter((k) => JSON.stringify(d[k]) !== JSON.stringify(c.data[k]));
    Object.assign(c.data, d);
    if (ch.includes('data') || ch.includes('show')) def.observers['show, look, pal, dice, reduced, area, data.**'].call(c);
    if (ch.includes('receipt') || ch.includes('data')) def.observers['receipt, data'].call(c, d.receipt);
    if (ch.includes('phase')) def.observers.phase.call(c, d.phase);
  };
  w.reply = () => {
    const f = w.sent.shift();
    if (f.type === 'check') w.state = J.check(w.state, f.payload.payload, TRUTH);
    else {
      const ok = f.payload.detail.pairs.every((p) => TRUTH.some((q) => q[0] === p[0] && q[1] === p[1]));
      w.kit = Object.assign({}, w.kit, ok ? { passed: true, feedback: '都认回来了' } : { attempts: (w.kit.attempts || 0) + 1, feedback: '不是一张' });
    }
    M.update(props(), w.now);
    w.sync();
  };
  w.run = async (sec) => { for (let i = 0; i < sec * 60; i += 1) { w.now += 1000 / 60; if (clk && c.r) clk.adv(1000 / 60); M.tick(w.now); w.sync(); if (i % 20 === 0) await tick(); } await tick(); };   // eslint-disable-line no-await-in-loop
  w.push = async (rid, lid) => {
    const { m, y } = c.r;
    const i = c.data.data.right.findIndex((r) => r.id === rid);
    const k = c.data.data.left.findIndex((r) => r.id === lid);
    const { H } = m.g;
    const ev = (p) => ({ changedTouches: [{ identifier: 1, clientX: p[0], clientY: p[1] + c.top + y }] });
    const p = [280, (m.g.S[i].slot + 0.5) * H];
    c.onDown(ev(p));
    for (let n = 1; n <= 10; n += 1) { c.onMove(ev([280, p[1] + ((k + 0.5) * H - p[1]) * (n / 10)])); await w.run(0.017); }   // eslint-disable-line no-await-in-loop
    await w.run(0.25);
    for (let n = 1; n <= 10; n += 1) { c.onMove(ev([280 - 3.5 * n, (k + 0.5) * H])); await w.run(0.017); }   // eslint-disable-line no-await-in-loop
    await w.run(0.3);
    c.onUp(ev([245, (k + 0.5) * H]));
  };
  w.of = (n) => w.out.filter((q) => q[0] === n).map((q) => q[1]);
  M.open(props(), 0);
  def.lifetimes.attached.call(c);
  w.sync();
  await tick(); await tick();
  await w.run(1.5);
  return Object.assign(w, { c, M, props });
}

const A = {
  '逐对判走完：每对问一次，最后整份补交一次，成品图和位置交给外壳': async () => {
    const w = await boot();
    for (const [l, r] of TRUTH) { await w.push(r, l); assert.strictEqual(w.sent.length, 1); assert.deepStrictEqual(w.sent[0].payload.payload, { pair: [l, r] }); w.reply(); await w.run(0.6); }   // eslint-disable-line
    await w.run(3);
    assert.strictEqual(w.sent.length, 1);
    assert.deepStrictEqual(w.sent[0].payload.detail.pairs, TRUTH);
    const s = w.of('settle');
    assert.strictEqual(s.length, 1);
    assert.ok(s[0].image === 'tmp/m.png' && s[0].at.y >= 208 - 30 && s[0].at.y + s[0].at.h <= 828, JSON.stringify(s));
    assert.strictEqual(w.M.view().ph, 'read');
    assert.strictEqual(w.of('step').pop().n, 3);
  },
  '错一对：报「错」的时候就带上题画到多低，宠物不用等那句话': async () => {
    const w = await boot();
    await w.push('r2', 'l0');
    w.reply();
    await w.run(1.2);
    const at = w.out.findIndex((q) => q[0] === 'feel' && q[1].name === 'wrong'), end = w.out.findIndex((q) => q[0] === 'settle');
    assert.ok(at >= 0 && at < end);
    assert.ok(w.out[at][1].box && w.out[at][1].box.low > 208);
    assert.deepStrictEqual(w.out[at][1].box, w.out[end][1].box);
  },
  '错一对：外壳出那句话，回到能动；判题只记一次': async () => {
    const w = await boot();
    await w.push('r2', 'l0');
    w.reply();
    await w.run(1.2);
    assert.strictEqual(w.of('settle').length, 1);
    assert.strictEqual(w.M.view().ph, 'play');
    assert.strictEqual(w.state.run.judges[1].seq, 1);
    await w.run(3);
    await w.push('r0', 'l0');
    assert.strictEqual(w.sent.length, 1);
  },
  '等的时候再推一对：排队，不同时发两个；各判各的': async () => {
    const w = await boot();
    await w.push('r0', 'l0');
    await w.push('r2', 'l1');
    assert.strictEqual(w.sent.length, 1);
    w.reply();
    await w.run(0.1);
    assert.strictEqual(w.sent.length, 1);
    assert.deepStrictEqual(w.sent[0].payload.payload, { pair: ['l1', 'r2'] });
    w.reply();
    await w.run(1.5);
    const { m } = w.c.r;
    assert.ok(m.g.R[0].ok && !m.g.R[1].ok);
    assert.strictEqual(w.state.run.judges[1].seq, 2);
  },
  '没交上时后面还排着一对：再交一次以后两对都判到，不丢不重': async () => {
    const w = await boot();
    await w.push('r0', 'l0');
    await w.push('r1', 'l1');
    w.sent.length = 0;                       // 这一次掉了
    await w.run(8.5);
    assert.strictEqual(w.M.view().ph, 'off');
    assert.ok(w.c.r.m.g.R[0].hold);
    w.M.retry(w.now);
    w.sync();
    assert.deepStrictEqual(w.sent.map((f) => f.payload.payload.pair), [['l0', 'r0']]);
    assert.ok(!w.c.r.m.g.R[0].hold);
    w.reply();
    await w.run(0.2);
    assert.deepStrictEqual(w.sent.map((f) => f.payload.payload.pair), [['l1', 'r1']]);
    w.reply();
    await w.run(1);
    assert.ok(w.c.r.m.g.R[0].ok && w.c.r.m.g.R[1].ok);
    assert.strictEqual(w.state.run.judges[1].seq, 2);
  },
  '没交上以后判对才到：外壳叫 skip，直接摆成全连上，交出成品图': async () => {
    const w = await boot();
    for (const [l, r] of TRUTH.slice(0, 2)) { await w.push(r, l); w.reply(); await w.run(0.6); }   // eslint-disable-line
    await w.push('r2', 'l2');
    const late = w.sent.shift();
    await w.run(8.5);
    assert.ok(w.c.r.m.g.R[2].hold);
    w.state = J.check(w.state, late.payload.payload, TRUTH);
    w.M.update(w.props(), w.now);
    w.sync();
    w.c.skip();
    await w.run(0.3);
    assert.strictEqual(w.of('settle').pop().image, 'tmp/m.png');
    assert.ok(w.c.r.m.g.R.every((r) => r.ok));
  },
  '没开掷骰：全连好才交一份；错了全松开，再来': async () => {
    const w = await boot({ step: false });
    assert.strictEqual(w.c.data.data.step, false);
    await w.push('r2', 'l0'); await w.push('r1', 'l1');
    assert.strictEqual(w.sent.length, 0);
    await w.push('r0', 'l2');
    assert.strictEqual(w.sent.length, 1);
    w.reply();
    await w.run(4);
    assert.strictEqual(w.of('settle').length, 1);
    for (const [l, r] of TRUTH) await w.push(r, l);   // eslint-disable-line
    w.reply();
    await w.run(5);
    assert.strictEqual(w.of('settle').pop().image, 'tmp/m.png');
  },
  '关掉再开、换配色：连上的还在；换配色时在等的还贴着': async () => {
    const w = await boot();
    await w.push('r0', 'l0');
    w.reply();
    await w.run(0.6);
    await w.push('r1', 'l1');
    w.c.data.pal = 'red';
    def.observers['show, look, pal, dice, reduced, area, data.**'].call(w.c);
    await tick(); await tick(); await w.run(0.5);
    let { g } = w.c.r.m;
    assert.ok(g.R[0].ok && g.R[1].t && g.R[1].sent && !g.R[1].tv);
    w.reply();
    await w.run(1);
    assert.ok(g.R[1].ok);
    const v = await boot({ state: w.state });
    g = v.c.r.m.g;
    assert.ok(g.R[0].ok && g.R[1].ok && !g.R[2].t);
    assert.strictEqual(v.of('answer').length, 0);
  },
  '没有 webgl：换二维画布，照样能玩': async () => {
    gl = false;
    const w = await boot();
    await tick(); await tick(); await w.run(1.5);
    assert.strictEqual(w.c.data.gl, false);
    await w.push('r0', 'l0');
    assert.strictEqual(w.sent.length, 1);
    gl = true;
  },
  '读屏：点右边一条、再点左边一行；念得出连着谁': async () => {
    reader = true;
    const w = await boot();
    w.c.onKey({ currentTarget: { dataset: { left: false, i: 1 } } });
    assert.ok(/老周，拿着/.test(w.c.data.keys[4].name));
    w.c.onKey({ currentTarget: { dataset: { left: true, i: 0 } } });
    await w.run(0.6);
    assert.deepStrictEqual(w.sent[0].payload.payload, { pair: ['l0', 'r0'] });
    w.reply();
    await w.run(1);
    assert.ok(/钥匙，连着：老周/.test(w.c.data.keys[0].name));
    reader = false;
  },
};
(async () => {
  for (const k of Object.keys(A)) { await A[k](); console.log(`过  ${k}`); }   // eslint-disable-line no-await-in-loop
  console.log(`\n${Object.keys(A).length} 项都过`);
})().catch((e) => { console.error(e); process.exit(1); });
