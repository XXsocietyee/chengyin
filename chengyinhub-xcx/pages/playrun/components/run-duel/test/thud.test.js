/* 骰子落得重：影子、溅、沉、震、抬头。数跑的是 engine/thud.js（和网页同一份），接线跑真的整台戏 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), T = require('../engine/thud.js'), { cast } = require('../../run-die/engine/shadow.js'); const { gate } = require('./thud-run.js');
test('影子：抬高 0、1、2、3 颗，越高越大、越淡、越散、离骰子越远；落地那一格最实', () => {
  const a = [0, 1, 2, 3].map(T.shade); for (let i = 1; i < 4; i++) assert.ok(a[i].size > a[i - 1].size + 0.2 && a[i].ink < a[i - 1].ink - 0.08 && a[i].soft > a[i - 1].soft + 0.1 && a[i].off > a[i - 1].off + 0.2, String(i));
  assert.deepEqual([a[0].size, a[0].ink, a[0].off, a[0].core], [1, 1, 0, 1]);
  for (let h = 0; h < 3.5; h += 0.01) assert.ok(Math.abs(T.shade(h).ink - T.shade(h + 0.01).ink) < 0.01, '不许跳');
  for (const l of ['stardust', 'paper', 'survival', 'cyber']) { const q = cast(6, l).sv; assert.ok(Math.abs(Math.hypot(q[0], q[1]) - T.shade(3).off) < 0.02, l); }
});
test('溅：24、8、2、0 颗；都落回地上；停稳 0.22 秒后一颗不剩；连掷 20 次池子不长', () => {
  assert.deepEqual([T.count(0, 1), T.count(1, 0.45), T.count(2, 0.18), T.count(3, 0.05)], [24, 8, 2, 0]);
  for (const m of Object.keys(T.MAT)) { const p = T.pool(5), d = p.d; for (let r = 0; r < 20; r++) { p.hit(m, 0, 1, 0, -12, 2.05, 0); for (let i = 0; i < 100 && p.n; i++) { for (let j = 0; j < p.n; j++) { const q = j * p.F; assert.ok(p.d[q + 1] >= 0); if (p.d[q + 10] !== 4 && p.d[q + 7] - p.d[q + 6] < 0.05) assert.equal(p.d[q + 1], 0); } p.step(1 / 60); } assert.equal(p.n, 0, m); } assert.equal(p.d, d); p.hit(m, 0, 1, 0, 0, 2, 0); p.step(0.1); p.calm(); for (let i = 0; i < 13; i++) p.step(1 / 60); assert.equal(p.n, 0); }
});
test('响度、震动、沉', () => {
  assert.deepEqual([1, 0.45, 0.18].map((k, i) => T.buzz(i, k)), [2, 1, 0]); assert.ok(Math.abs(T.loud(0.45) - 0.2025) < 1e-9);
  let m = 0; for (let i = 0; i <= 130; i++) { const v = T.sink(i, 1); assert.ok(v >= 0 && v <= 3); m = Math.max(m, v); } assert.ok(m > 2.9); assert.equal(T.sink(120, 1), 0);
});
/* 抬多高跟骰子走：旧物理只抛 0.7 颗，提 0.045；22 号的 3 颗，提 0.085 */
for (const look of ['stardust', 'paper', 'survival', 'cyber']) test('整台戏 ' + look + '：第一下重，往后更轻；停稳以后不剩、不沉、头放回去', async () => {
  const g = await gate(look, false); assert.ok(g.hits.length >= 1, '一下都没砸'); assert.equal(g.left, 0, '停稳以后还有'); assert.equal(g.feel.filter(n => n === 'stomp').length, 1, String(g.feel)); assert.ok(g.feel.filter(n => n === 'bounce').length <= 1, String(g.feel)); assert.ok(g.top > 0.03, '没抬头'); assert.equal(g.nod, null, '头没放回去'); assert.ok(g.sank); assert.ok(g.points <= T.POOL); assert.equal(g.bob, 0, '沉下去没回来'); assert.ok(g.most <= 3);
});
test('减弱动态：不溅、不沉，震动照旧由总开关管', async () => { const g = await gate('stardust', true); assert.equal(g.points, 0); assert.ok(!g.sank); });
test('网页和手机是同一份数', { skip: !fs.existsSync(path.join(__dirname, '../../../../../../proto/run/src/thud/core.js')) }, () => { assert.equal(fs.readFileSync(path.join(__dirname, '../../../../../../proto/run/src/thud/core.js'), 'utf8'), fs.readFileSync(path.join(__dirname, '../engine/thud.js'), 'utf8')); });
