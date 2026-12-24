'use strict';
// 连线自测：node chengyinhub-xcx/tests/playrun/m5-3/match.test.js
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const D = path.resolve(__dirname, '../../../pages/playrun/components/q-match');
const { createModel, layout } = require(path.join(D, 'engine/model.js'));
const { edges, setType } = require(path.join(D, 'engine/type.js'));

const MATS = ['stardust', 'paper', 'survival', 'cyber'];
let ok = 0;
const test = (name, fn) => { fn(); ok += 1; console.log(`过  ${name}`); };

// 一局：假时钟，60 帧一秒。right[i] = 第 i 条其实配哪一行（只有这里知道，model 不知道）
function game(o) {
  const log = [];
  const x = Object.assign({ mat: 'paper', N: 3, SN: 4, step: true, right: [2, 0, 1, -1] }, o);
  const H = 100;
  const m = createModel({
    mat: x.mat, N: x.N, SN: x.SN, H, xs: 186, sw: 356, y: 60, step: x.step, reduced: x.reduced, rand: () => 0.5, kick() {}, moved() {},
    bite: (k, i) => log.push(['ask', k, i]), all: (p) => log.push(['all', JSON.stringify(p)]),
    settle: (d) => log.push(['settle', d.ok, d.at || null]), feel: (n) => log.push(['feel', n]), busy: (b) => log.push(['busy', b]), count: (n) => log.push(['count', n]),
  });
  let t = 5;
  const run = (sec) => { let go = true; for (let i = 0; i < Math.round(sec * 60); i += 1) { t += 1 / 60; go = m.step(1 / 60, t); } return go; };
  const slot = (i) => m.g.S[i].slot;
  const push = (i, k, keep) => {
    const p = [280, (slot(i) + 0.5) * H];
    m.down(1, p);
    for (let n = 1; n <= 10; n += 1) { m.move(1, [p[0], p[1] + ((k + 0.5) * H - p[1]) * (n / 10)]); run(1 / 60); }
    run(0.25);
    for (let n = 1; n <= 10; n += 1) { m.move(1, [p[0] - 3.5 * n, (k + 0.5) * H]); run(1 / 60); }
    run(0.35);
    if (!keep) m.up(1);
  };
  if (!x.early) run(1.4);
  return { idle: (sec) => { t += sec; }, m, log, run, push, slot, H, of: (n) => log.filter((q) => q[0] === n), tell: (k) => { const i = m.g.R[k].s.i; m.receive({ ok: x.right[i] === k, rows: [k] }); } };
}

test('推上去碰住就发，一对一发；对了咬死，不能再拿；全连上收尾，多出来的淡掉', () => {
  MATS.forEach((mat) => {
    const x = game({ mat });
    [[1, 0], [2, 1], [0, 2]].forEach(([i, k], n) => {
      x.push(i, k);
      assert.deepStrictEqual(x.of('ask')[n], ['ask', k, i], `${mat} 第 ${n + 1} 对`);
      x.tell(k);
      x.run(0.8);
      assert.ok(x.m.g.S[i].done && x.m.g.S[i].slot === k && Math.abs(x.m.g.S[i].x) < 0.6);
    });
    assert.strictEqual(x.m.down(1, [280, 50]) && x.m.g.S[1].x > 5, false, '咬死的又被拿动了');
    x.run(4);
    const s = x.of('settle');
    assert.strictEqual(s.length, 1);
    assert.ok(s[0][1] && s[0][2].h >= 300 && s[0][2].x >= 0 && s[0][2].x + s[0][2].w <= 390);
    assert.strictEqual(x.m.g.S[3].al, 0);
    assert.strictEqual(x.run(0.1), false, '演完还在空转');
  });
});

test('等的时候看不出对错：对的那条和错的那条每一刻都一样', () => {
  MATS.forEach((mat) => {
    const a = game({ mat });
    const b = game({ mat });
    a.push(1, 0);
    b.push(1, 0);
    for (let i = 0; i < 60; i += 1) { a.run(1 / 60); b.run(1 / 60); assert.deepStrictEqual(a.m.look(a.m.g.R[0]), b.m.look(b.m.g.R[0])); }
    const z = a.m.look(a.m.g.R[0]);
    assert.ok(z.R === 0 && z.bad === 0 && z.ts === 0 && z.mode === 0);
    assert.ok(a.m.g.S.every((s) => s.home === s.i), '还没判就把纹理接过去了');
  });
});

test('等、咬住、弹开三种样子数值上分得开', () => {
  MATS.forEach((mat) => {
    const w = game({ mat }); w.push(1, 0); w.run(1);
    const y = game({ mat }); y.push(1, 0); y.tell(0); y.run(1);
    const n = game({ mat }); n.push(0, 0); n.tell(0); n.run(0.6);
    assert.ok(w.m.g.S[1].x < 4, `${mat} 等的时候没贴着`);
    assert.ok(y.m.look(y.m.g.R[0]).R > 200);
    assert.ok(n.m.g.S[0].x > 8, `${mat} 没弹开 ${n.m.g.S[0].x}`);
  });
});

test('错：只弹开这一条，说一声演完；还能再推，再问一次', () => {
  const x = game();
  x.push(1, 0);
  x.tell(0);
  x.run(0.6);
  x.push(0, 1);
  x.tell(1);
  x.run(1);
  assert.deepStrictEqual(x.of('settle').map((s) => s[1]), [false]);
  assert.ok(x.m.g.S[1].done && !x.m.g.S[0].on === false || x.m.g.R[1].off > 0 || !x.m.g.R[1].t);
  x.run(3);
  assert.ok(!x.m.g.R[1].t && !x.m.g.S[0].on);
  x.push(2, 1);
  assert.strictEqual(x.of('ask').length, 3);
});

test('手一直按着：在口子上抖，过一会儿自己松开', () => {
  const x = game();
  x.push(0, 0, true);
  x.tell(0);
  x.run(1);
  assert.strictEqual(x.m.g.R[0].off, 0);
  x.run(1.2);
  assert.ok(x.m.g.R[0].off > 0 || !x.m.g.R[0].t);
  x.m.up(1);
});

test('等一对的时候别的条还能拿、能推上去排队；在等的那条拿不动；回来得慢也各演各的', () => {
  const x = game();
  x.push(1, 0);
  x.m.down(1, [280, 50]);
  x.m.move(1, [340, 50]);
  x.run(0.3);
  x.m.up(1);
  assert.ok(x.m.g.S[1].x < 1 && x.m.g.S[1].on);
  x.push(2, 1);
  assert.strictEqual(x.of('ask').length, 2);
  assert.ok(!x.m.g.R[0].tv && !x.m.g.R[1].tv);
  x.run(3);
  x.tell(0);
  x.run(0.5);
  assert.ok(x.m.g.S[1].done && !x.m.g.S[2].done);
  x.tell(1);
  x.run(0.5);
  assert.ok(x.m.g.S[2].done);
});

test('回执比手感快：碰住的停顿还是原型那么长', () => {
  const x = game();
  x.push(1, 0, true);
  const r = x.m.g.R[0];
  x.m.receive({ ok: true, rows: [0] });
  assert.ok(r.tv - r.t >= 0.4 - 1e-9);
});

test('没交上：松开一条缝，别的照样能动；碰它一下，同一对再交；外壳的再交一次不重复发', () => {
  const x = game();
  x.push(1, 0);
  x.m.back();
  x.run(1);
  assert.ok(x.m.g.S[1].x > 5 && x.m.g.S[1].on);
  assert.strictEqual(x.run(0.1), false, '没交上还在空转');
  x.m.down(1, [280, 50]);
  x.m.up(1);
  assert.deepStrictEqual(x.of('ask'), [['ask', 0, 1], ['ask', 0, 1]]);
  x.m.back();
  x.run(1);
  x.m.rejoin();
  x.run(0.5);
  assert.strictEqual(x.of('ask').length, 2);
  assert.ok(x.m.g.S[1].x < 1);
  x.tell(0);
  x.run(0.6);
  assert.ok(x.m.g.S[1].done);
});

test('不逐项判：全碰住才交一次；没交之前能拿开；对就从上到下一对一对，错就全部松开留在原处', () => {
  const y = game({ step: false });
  y.push(1, 0);
  y.push(2, 1);
  assert.strictEqual(y.of('all').length, 0);
  y.push(2, 3 - 1);                          // 又拿开，换到第三行
  assert.strictEqual(y.of('all').length, 0);
  y.push(2, 1);
  y.push(0, 2);
  assert.deepStrictEqual(y.of('all'), [['all', '[[0,1],[1,2],[2,0]]']]);
  assert.strictEqual(y.of('ask').length, 0);
  y.m.receive({ ok: true, rows: null });
  const tv = y.m.g.R.map((r) => r.tv);
  assert.ok(tv[0] < tv[1] && tv[1] < tv[2]);
  y.run(5);
  assert.ok(y.of('settle')[0][1]);
  const n = game({ step: false });
  n.push(0, 0); n.push(1, 1); n.push(2, 2);
  n.m.receive({ ok: false, rows: null });
  n.run(4);
  assert.deepStrictEqual(n.of('settle').map((s) => s[1]), [false], '错了只说一次');
  assert.deepStrictEqual([0, 1, 2].map(n.slot), [0, 1, 2]);
  assert.ok(n.m.g.S.every((s) => !s.on && s.x > 10));
});

test('不想拖：点右边一条，再点左边一行', () => {
  const x = game();
  const tap = (p) => { x.m.down(1, p); x.m.up(1); x.run(0.05); };
  tap([280, (x.slot(1) + 0.5) * 100]);
  tap([90, 50]);
  x.run(0.6);
  assert.deepStrictEqual(x.of('ask'), [['ask', 0, 1]]);
});

test('画面停了几秒以后再叫示范，还是探得出来', () => {
  const x = game();
  x.run(3);
  x.idle(5);
  x.m.demo();
  x.run(0.3);
  assert.ok(x.m.g.S.find((s) => s.slot === 0).x < 15);
});

test('示范只探一下，不碰上；手一碰就停；来电打断，条回到原处', () => {
  const x = game();
  x.m.demo();
  x.run(0.3);
  assert.ok(x.m.g.S.find((s) => s.slot === 0).x < 15);
  x.run(1);
  assert.strictEqual(x.of('ask').length, 0);
  x.push(1, 3, true);
  x.m.cancel();
  x.run(1);
  assert.strictEqual(x.of('busy').pop()[1], false);
  assert.ok(x.m.g.S[1].x > 10 && !x.m.g.S[1].on);
});

test('重进：连上的直接在位；全连上的直接给成品图；转屏：在等的还贴着', () => {
  const a = game();
  const m = createModel({ mat: 'paper', N: 3, SN: 4, H: 100, xs: 186, sw: 356, step: true, rand: () => 0.5, kick() {}, moved() {}, feel() {}, busy() {}, count() {}, bite() { throw new Error('重进又问了一次'); }, settle(d) { a.log.push(['re', d.ok]); } });
  m.restore({ pairs: [[0, 1]], slots: [2, 0, 1, 3], wait: [[1, 2, true]] });
  for (let i = 0; i < 60; i += 1) m.step(1 / 60, 1 + i / 60);
  assert.ok(m.g.S[1].done && m.g.S[1].x === 0 && m.g.S[2].on === m.g.R[1]);
  m.receive({ ok: true, rows: [1] });
  m.restore({ pairs: [[2, 0]] });
  for (let i = 0; i < 300; i += 1) m.step(1 / 60, 3 + i / 60);
  assert.ok(a.of('re').length === 1);
  const b = game();
  b.m.restore({ pairs: [[0, 1], [1, 2], [2, 0]] });
  b.run(0.1);
  assert.ok(b.of('settle')[0][1]);
});

test('晚到的判对：手上已经换了别的条，也摆得回来', () => {
  const x = game();
  x.push(1, 0);
  x.m.back();
  x.push(2, 2);
  x.m.skip([[0, 1], [1, 2], [2, 0]]);
  x.run(0.1);
  assert.deepStrictEqual([1, 2, 0].map(x.slot), [0, 1, 2]);
  assert.ok(x.of('settle').pop()[1] && x.m.g.S[3].al === 0);
});

test('弹开以后马上又抓同一条：演完那一声照样说，只说一次', () => {
  const x = game();
  x.push(0, 0);
  x.m.receive({ ok: false, rows: [0] });
  x.m.up(1);
  x.run(0.65);
  const n = x.of('settle').length;
  x.m.down(3, [280, (x.slot(0) + 0.5) * 100]);
  x.run(1.5);
  x.m.up(3);
  assert.deepStrictEqual([n <= 1, x.of('settle').length], [true, 1]);
});

test('还没撕开就叫示范：进场 2.2 秒时动一次', () => {
  const x = game({ early: true });
  x.m.demo();
  x.run(2.0);
  assert.ok(x.m.g.S[0].x > 12);
  x.run(0.5);
  assert.ok(x.m.g.S[0].x < 12);
});

test('减弱动态：马上到位，还是问服务器', () => {
  const x = game({ reduced: true });
  x.push(1, 0);
  assert.strictEqual(x.of('ask').length, 1);
  x.tell(0);
  x.run(0.1);
  assert.ok(x.m.g.S[1].done);
});

// 网页：x.wrong(null, 城市 .8，别的 .6)，不看减弱动态
MATS.forEach((mat) => [false, true].forEach((reduced) => test(`${mat}${reduced ? '，减弱动态' : ''}：没咬住，那句话照网页等 ${mat === 'cyber' ? 0.8 : 0.6} 秒`, () => {
  const x = game({ mat, reduced });
  x.push(1, 1);
  x.tell(1);
  let n = 0;
  while (!x.of('feel').some((q) => q[1] === 'wrong') && n < 60) { x.run(1 / 60); n += 1; }
  assert.ok(n < 60, '没说错');
  n = 0;
  while (!x.of('settle').length && n < 120) { x.run(1 / 60); n += 1; }
  assert.ok(Math.abs(n / 60 - (mat === 'cyber' ? 0.8 : 0.6)) < 0.035, `${n / 60} 秒`);
})));

test('五种屏幕、2～7 条都摆得下', () => {
  [[320, 300], [360, 420], [390, 590], [430, 680]].forEach(([W, h]) => [2, 3, 4, 5, 6, 7].forEach((n) => {
    const L = layout(n, W, 30, 30 + h);
    assert.ok(L.H >= 40 && L.H <= 126 && L.y >= 30 && L.y + n * L.H <= 30 + h + 1 && 8 + L.sw + 26 <= W);
  }));
});

test('撕口每一行同一个形状，两头接得上', () => {
  MATS.forEach((mat) => { const e = edges(mat, 100, 780); assert.ok(Math.abs(e[0] - 128) < 2 && Math.abs(e[1023 * 2] - 128) < 2); });
});

test('字号两边一样，最长的也放得进', () => {
  const g = { font: '', measureText(t) { return { width: Array.from(t).length * Number(/([\d.]+)px/.exec(this.font)[1]) }; } };
  const T = ['断了弦的琴，琴箱里塞着一封没寄出去的信', '写着「别打开」的饼干盒', '总在桥下等船的小姑娘，她只记得那天下雨', '自己偷偷打开过的那个人，后来再也不提这件事'];
  const F = setType(g, T, 'paper', 178, 82, 'x');
  F.l.forEach((l) => assert.ok(l.length * F.lh <= 82, JSON.stringify(F)));
  F.l.forEach((l, i) => assert.strictEqual(l.join(''), T[i]));
});

test('宠物台词不写死名字；底下不够一颗头就缩小', () => {
  const pet = require(path.join(D, 'pet.js'));
  assert.ok(!/阿蓬/.test(fs.readFileSync(path.join(D, 'pet.js'), 'utf8')));
  assert.strictEqual(pet.spot({ h: 844 }, { low: 810 }).by, 0.54);
  assert.strictEqual(pet.spot({ h: 844 }, { low: 700 }).by, 0.9);
});

test('点选右边那条：原地不动，只抬起影子（照网页）', () => {
  MATS.filter((m) => m !== 'stardust').forEach((mat) => {
    const x = game({ mat }); const s = x.m.g.S[1]; const at = s.x;
    x.m.tap(1); x.run(0.6);
    assert.ok(Math.abs(s.x - at) < 0.2, `${mat} 挪了 ${s.x - at}`); assert.ok(s.up > 0.55);
  });
});

test('判错那条还没弹开就点左边：记下来，弹开以后自己接上，后面再点不会配错', () => {
  MATS.forEach((mat) => {
    const x = game({ mat });
    x.push(0, 0); x.tell(0);                                    // 第 0 条贴在第 0 行，是错的，还没弹开
    x.m.tap(1); x.m.tapLeft(0);                                 // 对的是第 1 条：先点它，再点第 0 行
    assert.strictEqual(x.m.sel(), null, '还拿着，下一下会配错');
    x.run(0.1); assert.strictEqual(x.of('ask').length, 1); assert.ok(x.m.g.S[1].up > 0.3, '看不出它在等');
    x.m.tapLeft(2); x.run(0.1);                                 // 又点了别的行：手里没有东西，什么也不发生
    x.run(2);
    assert.deepStrictEqual(x.of('ask').slice(1), [['ask', 0, 1]], mat);
    x.tell(0); x.run(1); assert.ok(x.m.g.R[0].ok);
    assert.strictEqual(x.of('settle').filter((s) => !s[1]).length, 1, '多扣了一颗心');
  });
});

test('点的那一行后来判对了：手里那条留着，能去别的行；再点它一下就放下', () => {
  const x = game({}); x.push(1, 0); x.m.tap(2); x.m.tapLeft(0); x.tell(0); x.run(1);
  assert.strictEqual(x.m.sel(), x.m.g.S[2]); x.m.tapLeft(1); x.run(0.6);
  assert.deepStrictEqual(x.of('ask').pop(), ['ask', 1, 2]);
  const y = game({}); y.push(0, 0); y.tell(0); y.m.tap(1); y.m.tapLeft(0); y.m.tap(1); y.m.tap(1); y.run(3);
  assert.strictEqual(y.of('ask').length, 1); assert.strictEqual(y.m.sel(), null);
});

console.log(`\n${ok} 项都过`);

test('谁压着谁：没连上的一条在上一条在下，影子才落得到隔壁；连上的从上往下，行缝不漏影子', () => {
  const { piled } = require('../../../pages/playrun/components/q-match/engine/draw.js');
  const s = (i, o) => Object.assign({ i, slot: i, home: i, y: i * 100, up: 0, done: false }, o);
  assert.deepStrictEqual(piled([0, 1, 2, 3].map((i) => s(i))).map((x) => x.i), [1, 3, 0, 2]);
  assert.deepStrictEqual(piled([s(0, { home: 3, done: true }), s(1, { home: 0, done: true }), s(2, { home: 1, done: true }), s(3, { home: 2, done: true })]).map((x) => x.home), [0, 1, 2, 3]);
  assert.strictEqual(piled([s(0, { up: 1 }), s(1), s(2)]).pop().i, 0);
});

test('相纸行缝：次序不动，被下面那条盖住的影子由下面那条自己画出来，缝底下垫纸', () => {
  const { shade } = require('../../../pages/playrun/components/q-match/engine/draw.js');
  const s = (i, o) => Object.assign({ i, slot: i, home: i, x: 0, y: i * 100, up: 0, al: 1, done: false }, o), far = () => 999, near = () => 0;
  const q = shade([s(0), s(1), s(2, { y: 202 }), s(3)], 100, near);
  assert.strictEqual(q[0], null, '最上面一条上面没有东西');
  assert.strictEqual(q[1][2], 0, '1 先画、0 后画：影子自己就落上来');
  assert.strictEqual(q[2][2], 1, '2 盖住了 1 的影子：补上');
  assert.strictEqual(q[2][1], -4, '漂开 2 像素');
  assert.ok(q.slice(1).every((x) => x[3] === 1), '每道缝都垫');
  assert.strictEqual(shade([s(0), s(1, { up: 1 })], 100, near)[1][3], 0, '拎起来的不垫');
  const done = [s(0, { done: true }), s(1, { done: true })];
  assert.strictEqual(shade(done, 100, near)[1][2], 1); assert.strictEqual(shade(done, 100, far)[1][2], 0, '都连上、长合了就没有影子');
});
