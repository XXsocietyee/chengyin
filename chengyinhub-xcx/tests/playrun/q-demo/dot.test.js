'use strict';
// 圆形句号：停稳以后每个圆离左右屏边都不少于 6，圆和圆挨着不叠，字不缩、都在圆里。node tests/playrun/q-demo/dot.test.js
const { test } = require('node:test');
const A = require('node:assert/strict');
const D = '../../../pages/playrun/components/';
const { Dot } = require(`${D}q-dot/engine/model.js`);
const { words } = require(`${D}q-dot/engine/draw.js`);
const { pack } = require(`${D}q-kit/pack.js`);
const { colors } = require(`${D}q-kit/colors.js`);

const wide = (s) => Array.from(s).reduce((n, c) => n + (/[\u2e80-\uffef]/.test(c) ? 1 : 0.56), 0);
const S = (look) => Object.assign(pack(colors(look, 'default'), look, 2), { mc: { font: '', measureText(t) { return { width: wide(t) * Number(/([\d.]+)px/.exec(this.font)[1]) }; } } });
const TEXT = ['窗边的灯', '半张船票', '带子里的那句话', '登记簿', '绣着地址的旧手帕', '修表的人'];
const SCREENS = [[390, 867], [360, 800], [320, 693]];
// 改以前同样的字、同样的屏，一颗圆里字多大（宽 390 算）。改完不许比它小
const RING = [0, 0, 100, 97, 88, 77, 63];

function open(look, w, h, n, more, edge) {
  const k = w / 390;
  const s = S(look);
  const g = Dot(Object.assign({ S: s, small: w < 390, edge: edge == null ? 6 / k : edge, H: h / k, top: 112 / k, data: Object.assign({ q: '哪一样，只有她认得？', options: TEXT.slice(0, n).map((label, i) => ({ id: `o${i}`, label })) }, more) }));
  g.k = k;
  return g;
}
const go = (g, sec) => { for (let i = 0; i < sec * 60; i += 1) g.step(1 / 60); };
function check(g, w, say) {
  const { k } = g;
  const L = g.live().map((q) => ({ q, p: g.pos(q) }));
  L.forEach(({ q, p }) => {
    const [l, r] = [(p[0] - p[2]) * k, w - (p[0] + p[2]) * k];
    A.ok(l >= 5.99 && r >= 5.99, `${say}：「${q.t}」离屏边 ${l.toFixed(1)} / ${r.toFixed(1)}`);
    q.f.L.forEach((row, i) => A.ok(Math.hypot(row[1] / 2, Math.abs(i - (q.f.L.length - 1) / 2) * q.f.lh + q.f.z / 2) <= p[2] + 0.5, `${say}：「${row[0]}」出了圆`));
  });
  L.forEach((a, i) => L.slice(i + 1).forEach((b) => A.ok(Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) >= a.p[2] + b.p[2] + 2, `${say}：「${a.q.t}」和「${b.q.t}」叠在一起`)));
  words(g).forEach((x) => { if (g.live().some((q) => q.f.L.some((l) => l[0] === x.t))) A.ok(x.x >= 0 && x.x + x.w <= 390, `${say}：字「${x.t}」出屏`); });
}

for (const [w, h] of SCREENS) test(`${w}×${h}：两到六个圆，摆好、点一下转到底、示范晃完、没交上、答错收拢，停稳都在屏里`, () => {
  for (const look of ['stardust', 'survival']) for (let n = 3; n <= 6; n += 1) for (let i = 0; i < n; i += 1) {
    const say = `${look} ${n} 个`;
    const g = open(look, w, h, n);
    go(g, 2); check(g, w, `${say} 摆好`);
    g.demo(); go(g, 3); check(g, w, `${say} 示范完`);
    g.tap(i); go(g, 1.5); check(g, w, `${say} 点了第 ${i + 1} 个`);
    g.tap(i); go(g, 1.5);
    g.receipt({ seq: 0, fail: 1 }, 'off'); go(g, 2); check(g, w, `${say} 没交上`);
    // 一个一个答错，剩下的重新围，围到剩一个
    for (let s = 1; g.live().length > 1; s += 1) {
      const q = g.arm || g.live()[(i + s) % g.live().length];
      if (!g.arm) { g.tap(q.i); go(g, 1); }
      g.tap(q.i); go(g, 1.5);
      g.receipt({ seq: s, fail: 1, ok: false, text: '不是它' }, 'wrong'); go(g, 3);
      check(g, w, `${say} 错 ${s} 次`);
    }
  }
});

test('示范晃到最远的那一刻也不出屏（手机上量到出屏 20 就是这一刻）', () => {
  for (const [w, h] of SCREENS) for (let n = 2; n <= 6; n += 1) {
    const g = open('stardust', w, h, n);
    go(g, 2); g.demo();
    let min = 99;
    for (let i = 0; i < 180; i += 1) { g.step(1 / 60); g.live().forEach((q) => { const p = g.pos(q); min = Math.min(min, (p[0] - p[2]) * g.k, w - (p[0] + p[2]) * g.k); }); }
    A.ok(min >= 5.99, `${w} 宽 ${n} 个：最近 ${min.toFixed(1)}`);
  }
});

test('多选：点亮的那一圈边也不出屏', () => {
  for (const [w, h] of SCREENS) for (let n = 3; n <= 6; n += 1) {
    const g = open('stardust', w, h, n, { multi: true });
    go(g, 2); for (let i = 0; i < n; i += 1) g.tap(i);
    go(g, 2);
    g.live().forEach((q) => { const p = g.pos(q); A.ok((p[0] - p[2] - 3.2) * g.k >= 5.99, `${w} 宽 ${n} 个`); });
  }
});

test('字不缩：和圆没收小以前一样大；五个、六个的字不小于 16', () => {
  const { round, near } = require(`${D}q-dot/engine/type.js`);
  for (const [w, h] of SCREENS) for (let n = 3; n <= 6; n += 1) {
    const g = open('stardust', w, h, n);
    go(g, 2);
    const top = [0, 0, 48, 44, 40, 34, 28][n];
    const was = g.o.map((q) => (w < 390 ? near : round)(g.S, q.t, RING[n] * 1.46, RING[n] * 1.2, top, 9.5).z);
    const cap = Math.round(Math.min(...was) * 1.35);
    g.o.forEach((q, i) => {
      A.ok(q.f.z >= Math.min(was[i], cap) - 0.01, `${w} 宽 ${n} 个「${q.t}」${was[i]} → ${q.f.z}`);
      A.ok(q.f.z * g.k >= 16, `${w} 宽 ${n} 个「${q.t}」只有 ${(q.f.z * g.k).toFixed(1)}`);
    });
  }
});

test('没开掷骰的：圆多大、在哪、字多大，和网页的数一样', () => {
  const RAW = [0, 0, [104, 100], [118, 97], [132, 88], [138, 77], [134, 63]];
  for (let n = 2; n <= 6; n += 1) {
    const g = open('stardust', 390, 867, n, null, 0);
    go(g, 2);
    A.equal(g.r, RAW[n][1]);
    g.o.forEach((q) => { const a = q.a0; const p = g.pos(q); A.ok(Math.abs(p[0] - 195 - Math.cos(a) * RAW[n][0]) < 1e-6 && Math.abs(p[1] - g.C - Math.sin(a) * RAW[n][0]) < 1e-6); });
  }
});
