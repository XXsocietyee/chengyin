// node --test design/prototypes/motion-1205/test/spring.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../src/lib.js');

// 简报给的三档(质量 1)与各自声称的过冲。
// 实测:soft 1.4%、standard 2.8%、bouncy 10.8% —— standard 低于简报写的「约 5%」,
// bouncy 比「约 10%」多 0.8 个点。上限按「声称值 + 1 个点」卡,并与解析解逐档对账。
const SPEC = {
  soft: { k: 260, c: 26, claim: 0.02 },
  standard: { k: 400, c: 30, claim: 0.05 },
  bouncy: { k: 300, c: 20, claim: 0.10 }
};
const analytic = (k, c) => { const z = c / (2 * Math.sqrt(k)); return Math.exp(-Math.PI * z / Math.sqrt(1 - z * z)); };

function simulate(s, seconds, dt, each) {
  for (let t = 0; t < seconds && !s.done; t += dt) { s.step(dt); if (each) each(s, t + dt); }
}

for (const [name, p] of Object.entries(SPEC)) {
  test(`${name}: 收敛到目标并停稳`, () => {
    const s = new L.Spring(p.k, p.c, 1); s.x = 0; s.to = 1; s.done = false;
    simulate(s, 3, 1 / 60);
    assert.strictEqual(s.done, true);
    assert.strictEqual(s.x, 1);
    assert.strictEqual(s.v, 0);
  });

  test(`${name}: 过冲与解析解一致,且不超过声称值 + 1 个点`, () => {
    const m = L.measure(p.k, p.c, 1);
    assert.ok(Math.abs(m.overshoot - analytic(p.k, p.c)) < 0.002, `overshoot ${m.overshoot} vs analytic ${analytic(p.k, p.c)}`);
    assert.ok(m.overshoot > 0, '入场应有一次过冲');
    assert.ok(m.overshoot <= p.claim + 0.01, `overshoot ${m.overshoot} > claim ${p.claim} + 1pp`);
  });

  test(`${name}: 只弹一下(第二次越界不到 1.5%)`, () => {
    const s = new L.Spring(p.k, p.c, 1); s.x = 0; s.to = 1; s.restX = 0; s.restV = 0;
    let crossed = false, under = 0;
    for (let t = 0; t < 2; t += 0.001) { s.step(0.001); if (s.x > 1) crossed = true; if (crossed && s.x < 1) under = Math.max(under, 1 - s.x); }
    assert.ok(under < 0.015, `undershoot ${under}`);
  });

  test(`${name}: 帧率无关(60 帧与 120 帧轨迹差不到 0.1%)`, () => {
    const a = new L.Spring(p.k, p.c, 1), b = new L.Spring(p.k, p.c, 1);
    a.to = b.to = 1; a.restX = b.restX = 0;
    for (let i = 0; i < 12; i++) a.step(1 / 60);
    for (let i = 0; i < 24; i++) b.step(1 / 120);
    assert.ok(Math.abs(a.x - b.x) < 0.001, `${a.x} vs ${b.x}`);
  });
}

test('soft 在约 0.35s 内进入 ±1%', () => {
  const m = L.measure(260, 26, 1);
  assert.ok(m.settle > 0.2 && m.settle < 0.4, `settle ${m.settle}`);
});

test('从手指速度起步:初速越大,过冲越多,仍然停在目标', () => {
  const peak = (v0) => { const s = new L.Spring(260, 26, 1, 291); s.x = 0; s.to = 291; s.v = v0; s.done = false; let top = 0; simulate(s, 3, 1 / 60, (q) => { top = Math.max(top, q.x); }); assert.strictEqual(s.x, 291); return top - 291; };
  const rest = peak(0), flick = peak(1500);
  assert.ok(rest > 2 && rest < 6, `零初速过冲 ${rest}px`);
  assert.ok(flick > rest, `甩动过冲 ${flick}px 应大于 ${rest}px`);
  assert.ok(flick < 30, `甩动过冲 ${flick}px 仍应只有几像素到十几像素`);
});

test('打断:改目标后位置与速度连续,不跳、不清零', () => {
  const s = new L.Spring(260, 26, 1); s.x = 0; s.to = 1; s.done = false;
  for (let i = 0; i < 6; i++) s.step(1 / 60);          // 走到半路
  const x0 = s.x, v0 = s.v;
  assert.ok(x0 > 0.1 && x0 < 0.9 && v0 > 0);
  s.to = 0;                                             // 中途掉头
  s.step(0.001);
  assert.ok(Math.abs(s.x - x0) < 0.01, '位置连续');
  assert.ok(Math.abs(s.v - v0) < 0.4, '速度连续');
  assert.ok(s.v > 0, '掉头瞬间仍带着原来的速度往前');
  simulate(s, 3, 1 / 60);
  assert.strictEqual(s.x, 0);
});

test('接住:stop 保留位置、清掉速度,再放手从原地起步', () => {
  const s = new L.Spring(260, 26, 1); s.x = 0; s.to = 1; s.done = false;
  for (let i = 0; i < 6; i++) s.step(1 / 60);
  const x0 = s.x;
  L.stop(s);
  assert.strictEqual(s.x, x0); assert.strictEqual(s.v, 0); assert.strictEqual(s.done, true);
  s.v = -2; s.to = 1; s.done = false; s.step(0.001);   // 带着手指的反向速度放手
  assert.ok(s.x < x0, '先顺着手指方向走');
  simulate(s, 3, 1 / 60);
  assert.strictEqual(s.x, 1);
});

test('impulse:给出的初速让峰值位移等于要求值', () => {
  for (const [k, c, peak] of [[260, 26, 25], [300, 20, 0.3], [300, 20, 0.15]]) {
    const s = new L.Spring(k, c, 1); s.restX = 0; s.restV = 0; s.v = L.impulse(k, c, 1, peak);
    let top = 0; for (let i = 0; i < 2000; i++) { s.step(0.001); top = Math.max(top, s.x); }
    assert.ok(Math.abs(top - peak) / peak < 0.01, `${top} vs ${peak}`);
  }
});

test('按压弹簧是临界阻尼:80ms 内到位 95% 且不过冲', () => {
  const s = new L.Spring(6400, 160, 1); s.to = 1; s.restX = 0; s.restV = 0;
  let top = 0, at80 = 0;
  for (let i = 1; i <= 300; i++) { s.step(0.001); top = Math.max(top, s.x); if (i === 80) at80 = s.x; }
  assert.ok(at80 > 0.95, `80ms 时 ${at80}`);
  assert.ok(top <= 1.0005, `过冲 ${top}`);
});

test('两个成品页内联的就是这份被测的库,且没有任何外链', () => {
  const lib = fs.readFileSync(path.join(__dirname, '../src/lib.js'), 'utf8');
  for (const f of ['wallet.html', 'springs.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(html.includes(lib), `${f} 未内联当前 lib.js,请重新 node build.mjs`);
    assert.ok(!/(src|href)\s*=\s*["'](https?:)?\/\//i.test(html), `${f} 含外链`);
    assert.ok(!/url\(\s*["']?(https?:)?\/\//i.test(html), `${f} 含外链 url()`);
    assert.ok(!/@import|<link\b/i.test(html), `${f} 含 @import / <link>`);
    assert.ok(!/@keyframes/i.test(html), `${f} 含 @keyframes`);
    assert.ok(html.length < 3 * 1024 * 1024, `${f} 超过 3MB`);
  }
});
