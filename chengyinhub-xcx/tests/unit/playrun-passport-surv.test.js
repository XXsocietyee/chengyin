'use strict';
// 末世那本照新定稿：飞进来、连翻六张、再翻三张、背景的钟、退到票夹那张票背后，时刻都落在 times.js 上
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.resolve(__dirname, '../..'), DIR = path.join(ROOT, 'pages/playrun/components/run-passport');
const need = (n) => require(path.join(DIR, n));
const T = need('times.js'), M = need('survival-move.js'), { measure, fit, FOOT, pose, LIFT } = need('kit.js'), { at } = need('survival.js'), { TOP } = need('print-gl.js'), { FS } = need('survival-gl.js');
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} 不接近 ${b}`);
const sizes = [[390, 844], [320, 568], [430, 932]];

test('飞进来：先在屏幕外面，越落越低，到点正好平在桌上，之后不再动', () => {
  const [x, y, r, z] = M.drop(T.pass.shade); assert.ok(x > 300 && y < -500 && r > 0.8 && z > 600);
  let h = Infinity; for (let t = T.pass.shade; t <= T.pass.land; t += 10) { const q = M.drop(t); assert.ok(q[3] <= h + 1e-9, `${t}`); h = q[3]; }
  M.drop(T.pass.land).forEach((v) => near(v, 0));
  M.drop(T.pass.open[0]).forEach((v) => near(v, 0, 1e-4));
});

test('掀开：六张都从 times.js 起，前后接得上，停在路和照片那一页', () => {
  const H = 220, N = T.pass.flip.length;
  assert.equal(at(T.pass.open[0]).low, -N); assert.equal(at(T.pass.open[0]).blank, true);
  T.pass.flip.forEach(([a, d], i) => {
    assert.ok(!at(a - 1).leaves.some((l) => l.i === i - N && !l.rest), `第 ${i} 张起早了`);
    assert.ok(at(a + d / 2).leaves.some((l) => l.i === i - N), `第 ${i} 张没翻`);
  });
  const e = at(M.END - 0.01); assert.equal(e.low, 0); near(e.leaves[e.leaves.length - 1].t, TOP, 0.1);
  const f = at(M.END); assert.equal(f.leaves, undefined); near(f.q, 1, 0.01);
  for (let t = T.pass.open[0]; t < T.pass.ms; t += 8) { const a = at(t, H), b = at(t + 8, H); assert.ok(Math.abs(a.q - b.q) < 0.12 && Math.abs(a.v - b.v) < 0.12, `${t} 跳了一下`); }
});

test('翻的那几张：同一刻算两遍一样，角度不越过两头，后起的不会超过先起的', () => {
  for (const [L, i0] of [[T.pass.flip, -6], [T.tally.flip, 0]]) {
    const end = Math.max(...L.map(([a, d]) => a + d));
    for (let t = 0; t <= end; t += 16) {
      const q = M.riffle(t, L, i0, 220); assert.deepEqual(q, M.riffle(t, L, i0, 220));
      const S = q.leaves.slice().sort((a, b) => a.i - b.i), m = S.map((l) => l.t + l.k * 220 / 2 * 180 / Math.PI);
      m.forEach((v, n) => { assert.ok(v > -1e-6 && v < TOP + 1e-6); if (n) assert.ok(v <= m[n - 1] + 1e-6, `${t} 穿过去了`); });
      assert.ok(q.leaves.filter((l) => l.rest).length <= 1);
    }
    const z = M.riffle(end, L, i0, 220); assert.equal(z.low, i0 + L.length); assert.equal(z.leaves.length, 1); assert.equal(z.leaves[0].rest, true); near(z.leaves[0].t, TOP);
  }
  assert.ok(Math.max(...T.tally.flip.map(([a, d]) => a + d)) <= T.tally.turn[1]);
});

test('背景的钟四段接着走', () => {
  let at0 = 0; for (const n of ['pass', 'press', 'tally', 'home']) { assert.equal(T.from[n], at0); at0 += T[n].ms; }
});

test('矮屏给底下的按钮留地方，高屏和 kit.js 一样', () => {
  for (const [sw, sh] of sizes) {
    const Z = measure(sw, sh), F = fit(Z), G = fit(Z, FOOT), line = G.title + 13, low = pose(1, LIFT * Math.PI / 180, Z).go([0, Z.H + Z.E, -13], G.s)[1] + G.open[1] + sh / 2;
    assert.ok(low <= sh - FOOT + 14, `${sh} 压到按钮 ${low}`); assert.ok(line > 100 && line < sh / 2);
    assert.ok(G.s <= F.s); assert.deepEqual(G.shut, F.shut); if (sh > 800) { near(G.s, F.s); near(G.open[1], F.open[1], 1e-6); }
  }
});

test('票：位置大小就是票夹那一页的样式，停稳时不歪不偏', () => {
  const css = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.wxss'), 'utf8');
  assert.match(css, /\.deck \{[^}]*top: max\(calc\(50vh - 414rpx\), 290rpx\); height: 865rpx/); assert.match(css, /\.wc, \.wm \{[^}]*left: 86\.5rpx; width: 577rpx; height: 865rpx/);
  for (const [sw, sh] of sizes) {
    const c = M.card(sw, sh), a = M.rise(T.home.rise[0], sw, sh), z = M.rise(T.home.ms, sw, sh); near(c.x * 2 + c.w, sw, 0.01);
    assert.ok(c.y + a.y >= sh); near(z.y, 0); near(z.rz, 0); near(z.side, 1); assert.equal(M.rise(T.home.side[0], sw, sh).side, 0);
  }
});

test('桌面着色器：落下、盖到底、雨、叶子、灰都在，轻一档也不关', () => {
  for (const n of ['vec3 run(', 'vec3 leaf(', 'float specks(', 'vec3 wave(', 'c=bg(', 'c=bgd(c)', 'k=air(p,k)']) assert.ok(FS.desk.includes(n), n);
  assert.doesNotMatch(FS.desk, /if\(uLt>\.5\)return/);
});
