'use strict';
// 星尘每一面都有内容：只查这一套自己的数。node --test artifacts-full/star/stardust-full.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../../chengyinhub-xcx'), DIR = path.join(ROOT, 'pages/playrun/components/run-passport');
const S = require(path.join(DIR, 'stardust.js')), B = require(path.join(DIR, 'stardust-bag.js')), { createSheets, MOST } = require(path.join(DIR, 'stardust-sheets.js'));
const { measure } = require(path.join(DIR, 'kit.js')), T = require(path.join(DIR, 'times.js')), Samples = require(path.join(ROOT, 'tests/playrun/passport-samples.js'));
const image = { width: 400, height: 300 }, eight = Array.from({ length: 8 }, (_, i) => ({ name: `第${i + 1}处`, image })), trip = { route: '最后一件失物', done: 8, km: '1.5', dice: [{ n: 12 }, { n: 20 }, { n: 17 }] };

for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) test(`${w} 宽，清点：有背包就放背包，没有才放站点图；最多 12 件；都在页里，按时落完，互不盖住`, () => {
  const Z = measure(w, h), clues = ['带子走到头，又自己倒了回去'], said = '伞还了回去，雨也停了。', many = Array.from({ length: 15 }, (_, i) => ({ name: `写着名字的旧雨伞第${i}把`, image: i % 2 ? image : null }));
  for (const [o, n] of [[{ clues }, 8 + 1 + 3], [{ clues, items: [{ image }, { name: '怀表' }] }, 2 + 1 + 3], [{ clues, said, items: many }, 12 + 1 + 3 + 1], [{ said }, 8 + 3 + 1], [{ items: many.slice(0, 1) }, 1 + 3]]) {
    const { list } = B.layout({ trip, stops: eight, ...o }, Z, 7); assert.equal(list.length, n);
    list.forEach((q, i) => {
      assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= Z.W + 1e-6 && q.y + q.h <= Z.H + 1e-6, `${q.id} 出页`); assert.ok(!i || q.at >= list[i - 1].at); assert.ok(q.at + 270 + T.tally.items[0] - B.FROM <= T.tally.items[1], `${q.id} 落晚了`);
      list.slice(i + 1).filter((v) => v.up === q.up).forEach((v) => { const g = /^die/.test(q.id) && /^die/.test(v.id) ? q.w * .15 : .5; assert.ok(q.x + q.w <= v.x + g || v.x + v.w <= q.x + g || q.y + q.h <= v.y + g || v.y + v.h <= q.y + g, `${q.id} 盖住 ${v.id}`); });
    });
    assert.equal(new Set(list.map((q) => q.id)).size, n);
  }
});

test('线索很长：放得下就放全，放不下截在一句话的末尾，不出板，字不小', () => {
  const { W } = measure(390, 844), long = '第一段说的是伞。\n第二段说的是那天的雨，从下午一直下到末班车开走，站台上的人都散了。\n第三段没有写完，只剩半句，墨水洇开了，看得出是一个地址，后面跟着三个数字和一个问号。最后一行是另一个人的字。';
  for (const [w, h] of [[194, 86], [194, 60], [323, 86]]) { const { L, f } = B.setClue(long, w, 48, W, h), s = L.join(''); assert.ok(long.replace(/\n/g, '').startsWith(s)); assert.match(s, /[。！？]$/); assert.ok(L.every((t) => [...t].length * f <= w - 48 + .5) && L.length * f * 1.36 <= h + .5, `${L.length} 行 ${f}`); assert.ok(f >= W * .0235); }
  const { L, f } = B.setClue('字'.repeat(300), 194, 48, W, 60); assert.match(L.join(''), /…$/); assert.ok(L.length * f * 1.36 <= 60.5 && f >= W * .0235, `${L.length} ${f}`);
});

test('前面有几张就翻几张，落平的时刻不变；一张都没有就直接到盖章；手感跟着翻的张数', () => {
  const { H } = measure(390, 844), { flip } = T.pass, [a, d] = flip[flip.length - 1];
  for (const m of [1, 2, 4]) { const seen = new Set(); for (let t = T.pass.cover[0]; t < a + d; t += 10) { const p = S.passing(t, H, m); p.leaves.forEach((q) => seen.add(q.i)); assert.ok(p.low >= -m && p.low <= 0); } assert.equal(seen.size, m); assert.equal(S.cues(m).pass.length, 2 + m + 2); }
  assert.equal(S.passing(a + d, H, 0).leaves, undefined);
});

/* ---------- 备页 ---------- */
// 假的画布和显卡，只记账
function rig(name, get) {
  const cans = [], live = new Set(), log = { peak: 0, made: 0 }, o = Samples.open(name, get), Z = measure(390, 844);
  const ctx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? (s) => ({ width: [...s].length * 10 }) : k === 'getImageData' || k === 'createImageData' ? (...a) => { const [w, h] = a.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(120) }; } : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
  const make = (w, h) => { const c = { width: Math.round(w), height: Math.round(h), getContext: () => (c.x = c.x || ctx()) }; cans.push(c); return c; };
  const X = { early: [], async texIn(c, rest) { await rest(); const t = { w: c.width }; live.add(t); log.made += 1; log.peak = Math.max(log.peak, live.size); return t; }, drop: (t) => live.delete(t) };
  const s = createSheets({ bed: { width: 4, height: 4 }, X, Z, k: .4, D: 2, pages: o.pages, seed: 7, trip: o.trip, make, rest: () => new Promise((r) => { setImmediate(r); }), lap() {} });
  return { s, X, o, live, log, left: () => cans.filter((c) => c.width > 1).length };
}
for (const name of Samples.names) for (const got of [true, false]) test(`备页 · ${name}${got ? '' : '（没有图）'}：开场那几页备好；从头到尾每页都备得出，不超过 ${MOST} 张；收完一样不剩`, async () => {
  const r = rig(name, (u) => (got ? { u, ...image } : null)), n = r.o.pages.length; await r.s.first(); assert.equal(r.live.size, Math.min(n, MOST));
  for (let i = 0; i < n; i += 1) { r.s.drop(i - 2); await r.s.load(i); assert.ok(r.X.early[i], `第 ${i} 个跨页没有图`); assert.equal(r.X.early[i].w, Math.round(measure(390, 844).W * .4), '没换成整分辨率'); }
  assert.ok(r.log.peak <= MOST, `最多 ${r.log.peak}`);
  if (n) { const { made } = r.log; await r.s.load(n - 1); assert.equal(r.log.made, made, '没换图又画了一遍'); r.o.pages[n - 1].down.stops[0].image = { ...image }; const was = r.X.early[n - 1]; await r.s.load(n - 1); assert.notEqual(r.X.early[n - 1], was, '迟到的图没换上'); }
  r.s.off(); assert.equal(r.left(), 0, '画布没收');
});
test('备到一半人走了：停手，画布和显卡里的都收', async () => {
  const r = rig('九站', () => image), put = r.X.texIn; r.X.texIn = async (...a) => { const t = await put(...a); r.s.off(); return t; }; const go = r.s.load(0); await assert.rejects(go); assert.equal(r.left(), 0); assert.equal(r.live.size, 0);
});
