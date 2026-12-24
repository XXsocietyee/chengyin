// 结算面板里的三颗骰子（可带写过的那句）。纪念卡已经没有了，它原来和卡面共用的摆法搬到 run-trio
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const play = path.resolve(__dirname, '../../../pages/playrun');
const draw = require(play + '/components/run-trio/draw.js');
const { skin } = require(play + '/skins/index.js');
const { LOOKS, PALS } = require(play + '/core/look.js');
const { recorder } = require('./recorder.js');
let seed = 7;
const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
const roll = (kind, need) => { const n = 1 + rnd(20); const total = kind === 'start' ? n : n + rnd(12); return { kind, n, total, need, ok: total >= need, lucky: rnd(9) === 0 }; };
const some = (n) => [roll('start', 11), roll('mid', 16), roll('end', 22)].slice(3 - n);
const R = (q) => q.size * 18.5 / 40;

test('place：同样的点数永远同样的样子，不改传进来的数组', () => {
  for (let i = 0; i < 200; i += 1) { const a = some(3); const s = JSON.stringify(a); assert.deepEqual(draw.place(a), draw.place(JSON.parse(s))); assert.equal(JSON.stringify(a), s); }
});
test('place：1、2、3 颗各 1000 组，互不重叠、不出边；最险的那颗最大', () => {
  [1, 2, 3].forEach((n) => { for (let i = 0; i < 1000; i += 1) {
    const q = draw.place(some(n));
    assert.equal(q.length, n);
    q.forEach((a, k) => { assert.ok(a.x - R(a) >= 0 && a.x + R(a) <= draw.W && a.y - R(a) >= 0 && a.y + R(a) <= draw.DICE.h, JSON.stringify(a)); q.slice(k + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= R(a) + R(b), '叠了')); });
    const gap = q.map((a) => Math.abs((a.die.kind === 'start' ? a.die.n : a.die.total) - a.die.need));
    assert.equal(gap[q.findIndex((a) => a.top)], Math.min(...gap)); assert.equal(q.filter((a) => a.size === draw.DICE.big).length, 1);
  } });
});
test('写过话：话在上、骰子在下；没写过就是一排小的；什么都没有就不占地方', () => {
  const dice = some(3), a = draw.layout({ dice, said: { text: '{pet}，已领走', stop: 8 }, inks: { 8: { text: '某某，已领走', fs: 26, dwell: '0123' } } }, '某某');
  assert.deepEqual([a.said.text, a.said.dwell, a.h], ['某某，已领走', '0123', 220]); assert.ok(a.dice.every((q) => q.y - R(q) >= draw.SAID.room));
  assert.equal(draw.layout({ dice, said: { text: '别的话', stop: 8 }, inks: { 8: { text: '不一样', dwell: '1' } } }).said.dwell, undefined, '对不上的笔迹不用');
  const b = draw.layout({ dice }); assert.deepEqual([b.said, b.h, b.dice.map((q) => q.x)], [null, 40, [100, 150, 200]]);
  assert.equal(draw.layout(null).h, 0); assert.equal(draw.layout({ dice: [null], said: '  ' }).h, 0);
});
test('四主题 × 五配色都画得出来，写的数就是服务器给的', () => {
  LOOKS.forEach((l) => PALS.forEach((p) => { const r = recorder(), dice = some(3), plan = draw.layout({ dice, said: '把门留着' }); draw.paint(r.ctx, plan, skin(l, p), p, { scale: 1, off: () => null }); const t = r.texts.map((q) => q.text); dice.forEach((d) => assert.ok(t.includes(String(d.kind === 'start' ? d.n : d.total)))); }));
});
