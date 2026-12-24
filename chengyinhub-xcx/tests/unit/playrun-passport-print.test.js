'use strict';
// 末世、纸本两本护照的数：时刻落在 times.js 里、同一刻算两遍一样、清点的东西不出页、合上能接上
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const DIR = path.resolve(__dirname, '../../subpackagePass/run-passport');
const need = (n) => require(path.join(DIR, n));
const { layout, falling, pressing, closing, turning, lying, ticket, TOP, SPAN } = need('print-gl.js');
const T = need('times.js');
const { measure, fit } = need('kit.js');
const survival = need('survival.js');
const paper = need('paper.js');
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} 不接近 ${b}`);

test('落下：影子一开始就在，碰到桌面那一刻正好不高不歪', () => {
  assert.ok(falling(T.pass.shade)[3] > 500);
  falling(T.pass.land).forEach((v) => near(v, 0));
  let h = Infinity;
  for (let t = T.pass.shade; t <= T.pass.land; t += 20) { const [, , , z] = falling(t); assert.ok(z <= h); h = z; }
});

test('两本都是合着接住、停稳了交出去', () => {
  for (const [name, b] of [['survival', survival], ['paper', paper]]) {
    const a = b.at(T.pass.open[0]), z = b.at(T.pass.ms);
    assert.equal(a.q, 0, name); assert.equal(a.v, 0, name);
    near(z.q, 1, 1e-6); near(z.v, 1, 1e-6);
  }
  survival.at(T.pass.ms).sw.forEach((v) => near(v, 0));
  assert.equal(paper.at(T.pass.ms).flash, 9);
});

test('盖章：碰到纸的那一刻章在落点上，抬走以后看不见', () => {
  const { tool, shade } = pressing(T.press.hit);
  near(tool.x, 0); near(tool.y, 0); near(tool.k, 1); assert.equal(tool.o, 1); assert.ok(shade.o > 0.9);
  const before = pressing(T.press.hit - 0.01).tool; near(before.x, 0, 0.1); near(before.y, 0, 0.1); near(before.h, 0, 0.01);
  assert.equal(pressing(T.press.gone).tool.o, 0); assert.equal(pressing(T.press.gone).shade.o, 0);
});

test('自己翻：从平躺翻到头，时刻照 times.js', () => {
  assert.equal(turning(T.tally.turn[0], 200), null);
  const e = turning(T.tally.turn[1], 200); near(e.t, TOP); near(e.k, 0);
});

const sizes = [[390, 844], [320, 568], [430, 932]];
test('清点的东西都在页里，都在说好的时段里落完；没有的不出现', () => {
  for (const [sw, sh] of sizes) {
    const { W, H } = measure(sw, sh);
    for (const stubs of [0, 1, 2]) for (const snaps of [0, 1, 2]) for (const dice of [0, 1, 3]) {
      const L = layout({ w: W, h: H, stubs, snaps, dice, seed: 7 });
      assert.equal(L.length, stubs + snaps + dice);
      L.forEach((q) => { assert.ok(q.x >= 0 && q.x + q.w <= W && q.y >= 0 && q.y + q.h <= H, `${sw} ${JSON.stringify(q)}`); assert.ok(q.at >= 0 && q.at + 270 <= SPAN); });
      lying(L, T.tally.items[1]).forEach((q) => { assert.equal(q.on, 1); near(q.lift, 0); });
      lying(L, T.tally.items[0]).forEach((q) => assert.equal(q.on, 0));
    }
  }
  const o = { w: 359, h: 220, stubs: 2, snaps: 2, dice: 3, seed: 7 };
  assert.deepEqual(layout(o), layout(o));
});

test('合上：到点盖到底，退走以后藏在票背后，灯也暗了', () => {
  for (const [sw, sh] of sizes) {
    const Z = measure(sw, sh), F = fit(Z), a = closing(0, Z, F), b = closing(T.home.shut, Z, F), c = closing(T.home.go[1], Z, F), k = ticket(sw, sh);
    near(a.q, 1); near(a.a, 7); near(b.q, 0); near(b.a, 180); assert.equal(c.dark, undefined, '桌面不先暗下去，直接化成票夹的底');
    near(sw / 2 + F.shut[0] + c.mv.x, k.x + k.w / 2, 0.5 + Math.abs(F.shut[0]));
    assert.ok(c.mv.k < b.mv.k);
  }
});

test('组件里不写颜色，不碰 wx 和页面，不用小程序没有的画法', () => {
  for (const f of fs.readdirSync(DIR).filter((n) => /^(print|survival|paper).*\.js$/.test(n))) {
    const s = fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    assert.doesNotMatch(s, /'#[0-9a-f]{3,8}'|['`]rgba?\(/i, f);
    assert.doesNotMatch(s, /\bwx\.|\bdocument\b|\bwindow\b|createConicGradient|\.filter\s*=|roundRect|Path2D/, f);
  }
});
