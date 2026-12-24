'use strict';
// 竹简单选：手停 2 秒还没选成，自己往下压一小截、别的行暗下去，再弹回来。node tests/playrun/q-demo/bamboo.test.js
// 真外壳、真题组件、假画布（feel/phone.js）；没有掷骰、减弱动态的用手感那一层单独测。
const { test } = require('node:test');
const A = require('node:assert/strict');
const { ready } = require('../feel/phone.js');
const { createModel } = require('../../../pages/playrun/components/q-choice/engine/model.js');

const near = (a, b, e, say) => A.ok(Math.abs(a - b) <= e, `${say}：${a} 不是 ${b}`);
const T = ['她早就忘了这件事', '她找不到这间屋子', '她以为带子没送到'];

// 一格一格走，记下每次示范第几秒开始、多长、压到几成、暗到几成、留的是哪一句、一帧最多跳多少
async function watch(step, m, sec) {
  const r = { at: [], len: [], deep: 0, dark: 0, keep: [], jump: 0 };
  const read = () => ({ s: m.g.rows.map((q) => q.s), d: m.g.rows.map((q) => q.dim || 0) });
  const s0 = read().s;
  let was = read(), on = Math.max(...was.d) > 0;
  for (let t = 0; t < sec; t += 0.016) {
    await step(0.016);
    const x = read(), now = Math.max(...x.d) > 0;
    if (now && !on) { r.at.push(t); r.keep.push(x.d.map((v, i) => (v ? '' : i)).join('')); }
    if (!now && on && r.at.length) r.len.push(t - r.at[r.at.length - 1]);
    x.s.forEach((v, i) => { r.deep = Math.max(r.deep, Math.abs(v - s0[i])); r.jump = Math.max(r.jump, Math.abs(v - was.s[i]), Math.abs(x.d[i] - was.d[i])); });
    r.dark = Math.max(r.dark, ...x.d);
    was = x; on = now;
  }
  r.end = was;
  return r;
}
const flat = (w) => A.ok(w.end.s.every((v) => v === 0) && w.end.d.every((v) => v === 0), '弹回来、亮回来');

async function shell(look, fn) {
  const P = await ready('choice', look);
  P.k = P.kid(); P.m = P.k.m;
  P.watch = (sec) => watch((s) => P.go(s * 1000), P.m, sec);
  P.at = (i) => { const q = P.m.g.rows[i]; return [195, q.y + P.m.height(q) / 2]; };
  P.touch = async (i) => { P.down(P.at(i)); await P.go(80); P.up(P.at(i)); };
  try { await fn(P); } finally { P.free(); }
}

for (const look of ['paper', 'cyber']) {
  test(`${look}：点一条没选成，停 2 秒示范一次，1.2 秒弹回来，隔 4 秒再来，一共两次；留的是点的那条`, () => shell(look, async (P) => {
    await P.touch(2);
    const feel = P.feels.length;
    const w = await P.watch(16);
    A.equal(w.at.length, 2);
    near(w.at[0], 2, 0.1, '第一次'); near(w.len[0], 1.2, 0.1, '多长'); near(w.at[1] - w.at[0] - w.len[0], 4, 0.1, '隔多久');
    A.ok(w.deep > 0.4 && w.deep < 0.7, `压一小截：${w.deep}`);
    A.ok(w.dark > 0.95, `别的行暗下去：${w.dark}`);
    A.ok(w.jump < 0.12, `一帧跳了 ${w.jump}`);
    A.deepEqual(w.keep, ['2', '2']);
    flat(w);
    A.ok(!P.asked(), '不替他交');
    A.equal(P.feels.length, feel, '不震');
  }));

  test(`${look}：每次手停了都重新数；示范到一半手碰上来就收，不跳`, () => shell(look, async (P) => {
    await P.touch(1);
    A.equal((await P.watch(16)).at.length, 2);
    await P.touch(1);
    await P.go(2600);
    A.ok(P.m.g.rows[0].s > 0.4, '压着');
    const was = P.m.g.rows[0].s;
    P.down(P.at(1));
    near(P.m.g.rows[0].s, was, 0.02, '碰上的那一刻不跳');
    const w = await P.watch(1);
    A.ok(w.jump < 0.4, `一帧跳了 ${w.jump}`);
    A.ok(P.m.g.rows.every((q) => !q.dim && q.s < 0.1), '收干净');
    A.equal((await P.watch(6)).at.length, 0, '手还按着');
    P.up(P.at(1));
    A.equal((await P.watch(16)).at.length, 2);
  }));

  test(`${look}：示范的时候手指再点一次只顶一下，读屏照样选成；交过以后再也不出`, () => shell(look, async (P) => {
    await P.touch(1);
    await P.go(2500);
    await P.touch(1);
    await P.go(900);
    A.equal(P.asked(), undefined, '手指点第二下不交');
    P.kid().onPick({ currentTarget: { dataset: { i: 1 } } });
    await P.go(900);
    A.ok(P.asked(), '选成了');
    A.equal(P.m.g.sel.i, 1);
    A.equal((await P.watch(4)).at.length, 0, '等结果');
    P.judge();
    await P.go(4500);
    A.equal((await P.watch(12)).at.length, 0, '答错以后');
  }));
}

test('没碰过：摊开以后停 2 秒示范，一共两次，不多出别的示范', () => shell('cyber', async (P) => {
  // ready 走完进场以后还多等了一会儿，第一次可能已经在演
  const from = P.m.due ? P.m.due() : 0;
  const w = await P.watch(20);
  A.ok(from >= 0 && w.at.length >= 1 && w.at.length <= 2, `${w.at.length} 次`);
  A.ok(w.deep > 0.4);
  flat(w);
}));

for (const look of ['paper', 'cyber']) test(`${look}：没碰时示范过一次、在等第二次，这时点一条，还是从松手数 2 秒`, () => shell(look, async (P) => {
  const left = () => (P.m.due() ? P.m.due() - P.k.clk.now() : 0);
  for (let i = 0; i < 400 && !(left() > 2.6); i += 1) await P.go(16);   // 第一次演完了，第二次还要等两秒半以上
  A.ok(left() > 2.6, `还剩 ${left()}`);
  await P.go(500);   // 纸本这时已经停帧，叫醒第二次的那个挂着
  await P.touch(1);
  near((await P.watch(5)).at[0], 2, 0.1, '第一次');
}));

test('纸本示范完就停帧，不空画', () => shell('paper', async (P) => {
  await P.touch(1); await P.go(12000);
  P.draws = 0; await P.go(3000);
  A.equal(P.draws, 0);
}));

function rig(x) {
  const m = createModel(Object.assign({ options: T.map((label, i) => ({ id: `o${i}`, label })), mat: 'cyber', dice: true, W: 390, top: 200, bottom: 808, measure: (s, z) => Array.from(s).length * z, answer() {}, settle() {}, feel() {}, mark() {} }, x));
  let at = 0;
  const step = async (s) => { at += s; m.step(s, at); };
  return { m, step, run: async (sec) => { for (let t = 0; t < sec; t += 0.016) await step(0.016); }, tap(i) { const q = m.g.rows[i]; m.down('a', 195, q.y + 10); m.up('a'); } };
}

test('点哪条留哪条；留最上面那条的时候从下面往上压', async () => {
  for (const i of [0, 1, 2]) {
    const r = rig(); await r.run(1.6); r.tap(i); await r.run(2.6);
    const s = r.m.g.rows.map((q) => q.s > 0.3);
    A.deepEqual(s, [[false, false, true], [true, false, false], [true, false, false]][i]);
    A.deepEqual(r.m.g.rows.map((q) => q.dim > 0.9), [0, 1, 2].map((k) => k !== i));
  }
});

test('已经压掉一条再松手：接着压剩下的，不展开', async () => {
  const r = rig(); await r.run(1.6);
  const q = r.m.g.rows[0];
  r.m.down('a', 195, q.y + 4); for (let d = 0; d <= q.H; d += 6) r.m.move('a', 195, q.y + 4 + d); r.m.up('a');
  await r.run(1.5);
  const w = await watch(r.step, r.m, 14);
  A.equal(w.at.length, 2);
  A.deepEqual(w.end.s, [1, 0, 0]);
});

test('减弱动态：只有明暗，一点不挪', async () => {
  const r = rig({ reduced: true }); await r.run(0.1); r.tap(1);
  const w = await watch(r.step, r.m, 16);
  A.equal(w.at.length, 2); A.equal(w.deep, 0); A.ok(w.dark > 0.95);
});

test('没轮到他做的时候不示范', async () => {
  let free = false;
  const r = rig({ free: () => free });
  A.equal((await watch(r.step, r.m, 10)).at.length, 0);
  free = true;
  A.equal((await watch(r.step, r.m, 16)).at.length, 2);
});

test('没开掷骰的照旧：开场顶一下，不暗，点过就不再出', async () => {
  const r = rig({ dice: false });
  let top = 0;
  for (let t = 0; t < 2.4; t += 0.016) { await r.step(0.016); if (t > 1.4) top = Math.max(top, r.m.g.a.n); }
  A.ok(top > 0.15, `开场那一下还在：${top}`);
  r.tap(1); await r.run(1);
  const w = await watch(r.step, r.m, 14);
  A.equal(w.at.length, 0); A.equal(w.deep, 0);
});
