/* 实心图形：停稳以后一个散点都没有；过线的一个接一个翻面；进来宠物高兴；几样东西互不压着 */
const test = require('node:test'), A = require('node:assert'), path = require('path');
const { fakeClock } = require('../../run-open/test/kit/clock.js'), { world } = require('../../run-open/test/kit/mount.js'), { createDuel } = require('../../run-open/test/kit/duel.js');
const { createPoints } = require('../engine/flow.js'), { createDust, T, BAR, sizeOf, liftOf } = require('../engine/dust.js'), { KS, css } = require('../engine/solid.js'), D = require('../engine/deal.js'), { run } = require('../demo.js');
const { WORDS } = require('../../../core/pet-words.js'), { layout } = require('../../run-duel/engine/bubble.js'), { createView } = require('../../run-open/engine/view.js');
const SIZES = [[320, 568], [390, 844], [390, 867]], LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
function rig(r, over) {
  const clock = fakeClock(), o = Object.assign({ W: 390, H: 844, reduced: false, pet: 'peng' }, over), cues = [], paints = [], t0 = clock.now();
  const f = createPoints({ clock, io: { ui() {}, cue: (w, a, g) => cues.push([clock.now() - t0, w, a, g]), feel() {}, act() {}, done() {}, paint: () => paints.push(clock.now()) } });
  f.update(Object.assign({ show: true, run: r, data: {}, geo: createDuel({ W: o.W, H: o.H, n: r.start.n }).geo() }, o));
  const free = () => { for (let i = 0; i < 400 && f.state !== 'free'; i++) clock.run(16); return clock.now() - t0; };
  return { f, clock, cues, paints, free, pet: a => cues.filter(c => c[1] === 'pet' && c[2] === a) };
}
test('6～20 点：1.6 秒以内全停稳，停稳后光点数是 0，每一个都在；之后不再重画', () => {
  for (const [W, H] of SIZES) for (let n = 6; n <= 20; n++) {
    const r = rig(run({ n }), { W, H }); let most = 0, on = 0; for (let i = 0; i < 40; i++) { r.clock.run(16); most = Math.max(most, r.f.dust.grains.length); const k = r.f.dust.list.filter(q => q.on).length; A.ok(k - on <= 2, '不是一个接一个'); on = k; }
    A.ok(most > 40); const ms = r.free(); A.ok(ms <= 1600, `${n} 点用了 ${ms}`); A.equal(r.f.dust.grains.length, 0); const L = r.f.dust.list; A.equal(L.length, n); A.ok(L.every(q => q.on && q.w === 1 && q.h === 1 && q.k === q.goal));
    r.f.down(r.f.ui.knobs[0].x); r.f.up(); r.clock.run(1000); const k = r.paints.length; r.clock.run(3000); A.equal(r.paints.length, k, '停稳了还在重画');
  }
});
test('过线的那一个竖着翻：只压高度，压到最扁才换图，再弹一下，240 毫秒；连着过几个时一个接一个；没有散点', () => {
  const r = rig(run({ n: 14 })); r.free(); r.f.add('hp'); let ms = 0, low = 1, big = 0, at = 0, was = r.f.dust.list[4].k; A.equal(was, 'sta');
  for (; ms < 600; ms += 16) { r.clock.run(16); const q = r.f.dust.list[4]; if (q.h < low) low = q.h; big = Math.max(big, q.h); if (q.k !== was && !at) { at = ms; A.ok(q.h < 0.45, '换图时还没侧过来 ' + q.h); } if (!q.turn && ms > 48) break; }
  A.ok(ms >= 190 && ms <= 270, '翻了 ' + ms); A.ok(low < 0.35 && big > 1.1, low + ' ' + big); A.equal(r.f.dust.list[4].k, 'hp'); A.equal(T.flip, 0.24);
  const q = rig(run({ n: 14 })); q.free(); q.f.down(q.f.ui.knobs[0].x); q.f.move(q.f.ui.knobs[0].x - 60); const swap = {}; for (let t = 0; t < 700; t += 16) { q.clock.run(16); A.equal(q.f.dust.grains.length, 0); q.f.dust.list.forEach((x, i) => { if (i > 0 && i < 4 && x.k === 'sta' && !(i in swap)) swap[i] = t; }); } A.deepEqual(q.f.value.hp, 1); A.ok(swap[3] < swap[2] && swap[2] < swap[1], JSON.stringify(swap));
});
test('乱拖乱点：停手以后每一个都翻成该是的那样，站在自己的位置上', () => {
  let s = 7; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647;
  for (const n of [6, 13, 19]) { const r = rig(run({ n })); r.free(); for (let i = 0; i < 40; i++) { r.f.down(rnd() * 342); for (let j = 0; j < 4; j++) { r.f.move(rnd() * 342); r.clock.run(16 + Math.floor(rnd() * 90)); } r.f.up(); } r.clock.run(1200); const v = r.f.value, L = D.layout(n, 390); r.f.dust.list.forEach((q, i) => { A.equal(q.k, i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck'); A.ok(!q.turn && Math.abs(q.x - 24 - L.mid(i, v)) < 0.5); }); }
});
test('进来：说那一句，拍手跳一下再看着你说话；没过也一样，从不难过；快进不剪短它', () => {
  for (const pet of Object.keys(WORDS.deal)) for (const o of [{ n: 14 }, { n: 3, ok: false }]) {
    const r = rig(run(o), { pet }); r.f.hurry(); r.clock.run(2400); A.deepEqual(r.pet('act').map(c => c[3]), [['cheer', 930], ['talk', 1300]]); A.ok(r.pet('act')[1][0] >= 930); A.equal(r.pet('hop').length, 1); A.deepEqual(r.pet('say').map(c => c[3][0]), [WORDS.deal[pet]]);
    const q = rig(run(o), { pet, reduced: true }); A.deepEqual(q.pet('act').map(c => c[3][0]), ['cheer']); A.equal(q.pet('say')[0][3][0], WORDS.deal[pet]);
  }
});
test('到齐以后两根把手同向晃一次，停 4 秒再晃；「出发」在能拖以后', () => {
  const r = rig(run({ n: 14 })); r.free(); A.equal(r.f.ui.ready, false); const on = []; let last = false; for (let t = 0; t < 12000; t += 16) { r.clock.run(16); const [a, b] = r.f.ui.knobs; A.equal(a.dx, b.dx); A.ok(Math.abs(a.dx) <= 7); const m = !!a.dx; if (m !== last) on.push(t); last = m; }
  A.ok(on[0] < 300 && on[1] - on[0] < 1000); A.ok(Math.abs(on[2] - on[1] - 4000) < 120, on.join()); A.equal(r.f.ui.ready, true);
});
test('再进来直接摆好以后，拨一下照样翻、照样重画', () => {
  const r = rig(run({ n: 14 }), { geo: null }); A.equal(r.f.state, 'free'); A.equal(r.f.dust.grains.length, 0); r.clock.run(1500); const k = r.paints.length; r.f.add('hp'); r.clock.run(100); A.ok(r.f.dust.list.some(q => q.turn)); r.clock.run(600); A.ok(r.paints.length > k + 8); A.equal(r.f.dust.list[4].k, 'hp');
});
test('没有画布：普通视图是同一批实心图形，位置、翻面都跟着走', async () => {
  const w = world({ noCanvas: true }), m = w.mount(path.join(__dirname, '..'), { show: true, run: run({ n: 14 }), look: 'paper' }); try {
    await w.T.go(2400); A.equal(m.data.flat, true); A.equal(m.data.cells.length, 14); const h = () => m.data.cells.map(c => +c.css.match(/scale\([\d.]+,([\d.]+)\)/)[1]); A.ok(h().every(x => x === 1)); m.call('onAdd', { currentTarget: { dataset: { k: 'hp' } } }); let low = 1; for (let i = 0; i < 20; i++) { await w.T.go(16); low = Math.min(low, ...h()); } A.ok(low < 0.4); A.equal(m.data.cells[4].k, 'hp'); m.detach();
  } finally { w.end(); }
});
test('四套材质两两不同，普通视图那份只用画得出的写法', () => {
  for (const light of [false, true]) for (const k of KS) { const all = LOOKS.map(l => css(k, l, light)); A.equal(new Set(all).size, 4); all.forEach(s => { A.ok(!/NaN|undefined|gradient|clip|filter|#/i.test(s)); A.equal((s.match(/"/g) || []).length, 2); }); }
});
test('三个尺寸：气泡、宠物、数字、图形、按钮从上到下排着，谁也不压谁', () => {
  for (const [W, H] of SIZES) for (const pet of Object.keys(WORDS.deal)) for (let n = 6; n <= 20; n++) {
    const v = createView({ W, H }), stood = rig(run({ n }), { W, H, reduced: true }).pet('place').pop()[3][0], foot = v.proj(stood.d, 0, 0, { dz: 1.2, dx: 0 }).y, near = (foot - v.Y(0.1)) / (v.Y(0.96) - v.Y(0.1)), head = foot - 530 * H / 844 * near, bub = layout(WORDS.deal[pet], { W, bottom: Math.round((head - 12) / 4) * 4, top: 0 });
    const bar = H - 34 - 64 - 22 - BAR, num = bar - 8 - 86, L = D.layout(n, W), g = sizeOf(L.u) / 2; A.ok(bub.y >= 0 && bub.y + bub.h <= head, '气泡'); A.ok(foot < num, `宠物踩到数字 ${W}×${H} ${foot} ${num}`); A.ok(BAR / 2 + liftOf(1, L.u) + g < BAR + 22 && BAR / 2 - liftOf(1, L.u) - g > -8, '图形');
    const c = Array.from({ length: n }, (_, i) => [L.mid(i, D.first(null, n, { hp: 5, sta: 10, luck: 5 })), liftOf(i, L.u)]), K = L.knobs(D.first(null, n, { hp: 5, sta: 10, luck: 5 })); c.forEach(([x], i) => { A.ok(x - g > -10 && x + g < L.w + 10); K.forEach(k => A.ok(Math.abs(x - k) - g > 7, '压着把手')); if (i) A.ok(Math.hypot(x - c[i - 1][0], c[i][1] - c[i - 1][1]) >= g * 1.9, '叠在一起'); });
  }
});
