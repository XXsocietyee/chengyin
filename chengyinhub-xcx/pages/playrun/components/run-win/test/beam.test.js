/* 两颗之间那条光：一整条。中间不断开、赢时走满、输时红的那段等于差的点数。立体那条直接算 shaders.js 里 STEP_FS 的第一行，平面那条看它真填了哪些形状 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), S = require('../engine/shaders.js'), T = require('../engine/timeline.js'), { road, beamMesh } = require('../engine/win.js'), { beamOf } = require('../engine/flat/beam.js'), { makeView } = require('./fake/scene.js'), { fakeGL } = require('./gl-count.js');
const V = makeView(390, 844), way = need => road(V, [0, 1.6, -17], [5, 2.2, -28], [-4, 0, -34], need, null, null), CASES = [[11, 4], [11, 10], [16, 1], [16, 9], [22, 20], [11, 11], [16, 16], [16, 23], [22, 26]], plans = CASES.map(([need, total]) => T.plan({ kind: 'mid', ok: total >= need, n: Math.min(19, total), total, need }));
const line = S.STEP_FS.match(/void main\(\)\{float ([^;]*);/)[1], F = { smoothstep: T.sm, step: (a, b) => (b < a ? 0 : 1), max: Math.max, abs: Math.abs, clamp: T.clamp, mix: (a, b, k) => a + (b - a) * k, sz: 10, dpr: 2 };
const calc = new Function('q', `with(q){const ${line};return {l,m,w,on,cap}}`), at = (p, u, n, side) => calc({ ...F, ...u, cnt: p.need, n, u: side || 0 });
const span = (need, f) => { let k = 0; for (let n = .005; n < need; n += .01) if (f(n)) k++; return k / 100; };
test('立体：一条带子，前后两段共用顶点，从 0 走到要够的点数；顶点不超过原来的两倍', () => {
  for (const need of [1, 2, 11, 16, 22, 30]) {
    const { gl } = fakeGL(), got = []; gl.bufferData = (k, d) => got.push(d); const w = way(need); beamMesh(gl, w, need); const [c, c2, k, ix] = got; assert.ok(c.length / 3 <= need * 8, need + ' 个点 ' + c.length / 3);
    assert.equal(k[1], 0); assert.ok(Math.abs(k[k.length - 1] - need) < 1e-5); for (let i = 6; i < ix.length; i += 6) { const a = ix.slice(i - 6, i), b = ix.slice(i, i + 6); assert.ok(b.includes(a[2]) && b.includes(a[5]), '断开了'); } for (let i = 0; i + 6 < c.length; i += 6) assert.deepEqual([...c2.slice(i, i + 3)], [...c.slice(i + 6, i + 9)]);
  }
});
test('立体：开演、停住、演完，中间每一处都有光，两头收尖', () => {
  for (const p of plans) for (const t of [130, p.tHead, p.tFree + 5, p.tFree + p.turn, p.tEnd]) { const u = T.at(p, t); for (let n = .1; n < p.need - .05; n += .05) { const q = at(p, u, n); assert.ok(q.on > .85 && q.cap > 0, `${p.need} ${p.total} ${n}`); } assert.equal(at(p, u, 0).cap, 0); assert.equal(at(p, u, p.need).cap, 0); }
});
test('立体：赢了走满、一点红都没有；输了亮到自己的点数，红的那段等于差的点数，不再动', () => {
  for (const p of plans) { const u = T.at(p, p.tEnd), red = span(p.need, n => at(p, u, n).m > .5), lit = span(p.need, n => at(p, u, n).l > .001), tag = p.total + '/' + p.need;
    assert.ok(Math.abs(red - Math.max(0, p.need - p.total)) < .12, tag + ' 红 ' + red); assert.ok(Math.abs(lit - Math.min(p.need, p.total)) < .12, tag + ' 亮 ' + lit); if (!p.ok) for (const d of [100, 200]) assert.equal(T.at(p, p.tEnd - d).head, u.head); }
});
test('宽度按屏幕像素定，不跟远近变；着色器里没有按格子分的写法', () => {
  assert.match(S.STEP_VS, /sz\*2\.\/S\*e\.w/); assert.ok(!/floor|fract|cam/.test(S.STEP_VS + S.STEP_FS.replace(S.STEP_FS.slice(0, S.STEP_FS.indexOf('void main')), ''))); const p = plans[0], u = T.at(p, p.tEnd); assert.equal(at(p, u, 2).w, at(p, u, 2.5).w);
});
/* 假画布：记下每一笔填的形状、颜色、多实 */
const pad = () => { const g = { fills: [], beginPath() { g.p = []; g.sub = 0; }, moveTo(x, y) { g.sub++; g.p.push([x, y]); }, lineTo(x, y) { g.p.push([x, y]); }, closePath() {}, fill() { g.fills.push({ p: g.p, sub: g.sub, c: g.fillStyle, a: g.globalAlpha }); } }; return g; };
const SK = { tone: [[.9, 1, .95], [.4, .9, .6]], gold: [[1, .9, .6], [1, .7, .1]], miss: [1, .29, .2], line: [1, 1, 1], pale: false }, RED = 'rgb(255,74,51)';
/* 一个长条的中线沿着路走了几点 */
const reach = (f, w, need) => { const P = w.dots.slice(0, -1).map(d => V.proj(...d)), L = [0]; P.slice(1).forEach((q, i) => L.push(L[i] + Math.hypot(q.x - P[i].x, q.y - P[i].y))); const h = f.p.length / 2, mid = f.p.slice(0, h).map((a, i) => { const b = f.p[f.p.length - 1 - i]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }); let l = 0; mid.slice(1).forEach((q, i) => { l += Math.hypot(q[0] - mid[i][0], q[1] - mid[i][1]); }); return l / L[L.length - 1] * need; };
test('平面：每一层都是连着的一笔；赢了走满，输了红的那段等于差的点数；浅底也一样', () => {
  for (const pale of [false, true]) for (const p of plans) { const w = way(p.need), g = pad(), pen = { n: 0 }, u = { ...T.at(p, p.tEnd), op: 1 }; beamOf(w, p.need, { ...SK, pale })(g, V, u, pen, false); const tag = `${p.total}/${p.need}`;
    assert.equal(pen.n, g.fills.length); assert.ok(pen.n < 24, tag + ' ' + pen.n); g.fills.forEach(f => { assert.equal(f.sub, 1); assert.ok(f.p.every(q => q.every(Number.isFinite))); });
    assert.ok(Math.abs(reach(g.fills[0], w, p.need) - p.need) < .05, tag + ' 细线从头到尾'); const red = g.fills.filter(f => f.c === RED); if (p.ok) assert.equal(red.length, 0, tag); else red.forEach(f => assert.ok(Math.abs(reach(f, w, p.need) - (p.need - p.total)) < .1, tag + ' 红 ' + reach(f, w, p.need)));
    const lit = g.fills.filter(f => f.c !== RED).map(f => reach(f, w, p.need)).slice(1); assert.ok(Math.abs(Math.max(...lit) - Math.min(p.need, p.total)) < .1, tag + ' 亮 ' + Math.max(...lit)); }
});
test('平面：镜头挪远挪近，宽度不变', () => { const w = way(16), wide = dz => { const g = pad(), v = makeView(390, 844, { dz }); beamOf(w, 16, SK)(g, v, { op: 1, head: 16, bk: 0, bright: 1, ember: 0, tot: 99 }, { n: 0 }, false); return Math.max(...g.fills.map(f => { const n = f.p.length; return Math.max(...f.p.slice(0, n / 2).map((q, i) => Math.hypot(q[0] - f.p[n - 1 - i][0], q[1] - f.p[n - 1 - i][1]))); })); }; assert.ok(Math.abs(wide(0) - wide(4)) < .01); });
