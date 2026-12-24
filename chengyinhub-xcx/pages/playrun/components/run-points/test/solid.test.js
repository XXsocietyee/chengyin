/* 三颗图形配三个数，下面一根分三段的条：1.6 秒内演完，停稳后没有散点，落定不晃；进来宠物高兴；几样东西互不压着 */
const test = require('node:test'), A = require('node:assert'), path = require('path');
const { fakeClock } = require('../../run-open/test/kit/clock.js'), { world } = require('../../run-open/test/kit/mount.js'), { createDuel } = require('../../run-open/test/kit/duel.js');
const { createPoints } = require('../engine/flow.js'), { BAR, TOP, TALL, pics } = require('../engine/dust.js'), { KS } = require('../engine/solid.js'), { dress } = require('../engine/dress.js'), D = require('../engine/deal.js'), { run } = require('../demo.js');
const { WORDS } = require('../../../core/pet-words.js'), { layout } = require('../../run-duel/engine/bubble.js'), { createView } = require('../../run-open/engine/view.js');
const SIZES = [[320, 568], [390, 844], [390, 867]], LOOKS = ['stardust', 'paper', 'survival', 'cyber'], sum = a => a.reduce((x, y) => x + y, 0);
function rig(r, over, feels) {
  const clock = fakeClock(), o = Object.assign({ W: 390, H: 844, reduced: false, pet: 'peng' }, over), cues = [], paints = [], acts = [], t0 = clock.now();
  const f = createPoints({ clock, io: { ui() {}, cue: (w, a, g) => cues.push([clock.now() - t0, w, a, g]), feel: x => feels && feels.push(x), act: (t, q) => acts.push([t, q]), done() {}, paint: () => paints.push(clock.now()) } });
  f.update(Object.assign({ show: true, run: r, data: {}, geo: createDuel({ W: o.W, H: o.H, n: r.start.n }).geo() }, o));
  const free = () => { for (let i = 0; i < 400 && f.state !== 'free'; i++) clock.run(16); return clock.now() - t0; };
  return { f, clock, cues, paints, acts, free, t0, pet: a => cues.filter(c => c[1] === 'pet' && c[2] === a) };
}
const kinds = r => r.f.dust.bars.map(q => q.k), where = r => JSON.stringify([r.f.dust.bars, r.f.dust.heads.map(h => [h.x, h.y]), r.f.ui.knobs, r.f.ui.cols]);
test('先后：心、闪电、星一个接一个，数字跟着数上去，条从左往右长，才能拨，才出「出发」；连示范 1.6 秒；停稳后散点为 0', () => {
  for (const [W, H] of SIZES) for (let n = 6; n <= 20; n++) {
    const r = rig(run({ n }), { W, H }), first = {}; let most = 0, bar = 0, total = 0;
    for (let ms = 16; r.f.state !== 'free' && ms < 3000; ms += 16) { r.clock.run(16); const d = r.f.dust; most = Math.max(most, d.grains.length); d.heads.forEach(h => { if (h.on && !first[h.k]) first[h.k] = ms; }); const c = sum(r.f.ui.cols.map(q => q.n)); A.ok(c >= total && c <= n); total = c; const g = sum(d.bars.map(q => q.w)); A.ok(g >= bar - 1e-6); if (g && !bar) A.ok(first.hp, '条先出来了'); bar = g; d.bars.forEach((q, i) => A.ok(!i || q.w <= d.bars[i - 1].w + 1e-6, '不是从左往右')); }
    const ms = r.clock.now() - r.t0; A.ok(first.hp < first.sta && first.sta < first.luck, JSON.stringify(first)); A.ok(most > 60); A.ok(ms <= 1040, `${n} 点用了 ${ms}`); A.equal(r.f.dust.grains.length, 0); A.equal(total, n); A.equal(r.f.ui.ready, false);
    let last = 0; for (let t = 0; t < 1500; t += 16) { r.clock.run(16); if (r.f.ui.sway || (n === 20 && r.f.ui.hot && t < 500)) last = r.clock.now() - r.t0; } A.ok(last && last <= 1600, '示范到 ' + last); A.equal(r.f.ui.ready, true);
  }
});
test('拨过一格：交界那格换样，涨的胀、少的缩，都是原地一下；0.35 秒内停死，以后横着一个像素都不动', () => {
  const r = rig(run({ n: 14 })); r.free(); r.f.add('hp'); let up = 1, down = 1; const x = []; for (let ms = 0; ms < 350; ms += 16) { r.clock.run(16); const [h, s] = r.f.dust.heads; up = Math.max(up, h.s); down = Math.min(down, s.s); x.push(r.f.dust.bars[4].x); }
  A.ok(up > 1.1 && down < 0.9, up + ' ' + down); A.equal(kinds(r).join(), Array(5).fill('hp').concat(Array(5).fill('sta'), Array(4).fill('luck')).join()); A.ok(x.every((q, i) => !i || q <= x[i - 1] + 1e-9), '冲过头了');
  const still = where(r); for (let ms = 0; ms < 3000; ms += 16) { r.clock.run(16); A.equal(where(r), still); }
});
test('到头：把手只让出一点，那一段原地压一下，那边的箭头变淡，另一边亮着；松手就回', () => {
  const r = rig(run({ n: 14 })); r.free(); const k = () => r.f.knobs[0]; r.f.down(k().x); r.f.move(k().x + 200); A.equal(r.f.value.hp, 5); A.deepEqual([k().l, k().r], [true, false]); A.ok(r.f.at - k().x > 0 && r.f.at - k().x <= 4); let low = 1; for (let i = 0; i < 20; i++) { r.clock.run(16); low = Math.min(low, r.f.dust.bars[0].h); A.equal(r.f.dust.bars[8].h, 1); } A.ok(low < 0.9); A.equal(r.f.dust.bars[0].h, 1); r.f.up(); A.deepEqual(r.f.ui.knobs[0], k());
  const q = rig(run({ n: 20 })); q.free(); A.ok(q.f.ui.knobs.every(b => !b.l && !b.r), '二十点哪边都动不了');
});
test('乱拖乱点：停手以后每一格都对，三个数跟着', () => {
  let s = 7; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647;
  for (const n of [6, 13, 19]) { const r = rig(run({ n })); r.free(); for (let i = 0; i < 40; i++) { r.f.down(rnd() * 342); for (let j = 0; j < 4; j++) { r.f.move(rnd() * 342); r.clock.run(16 + Math.floor(rnd() * 90)); } r.f.up(); } r.clock.run(400); const v = r.f.value, L = D.layout(n, 390); r.f.dust.bars.forEach((q, i) => { A.equal(q.k, i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck'); A.ok(Math.abs(q.x - 24 - L.mid(i, v)) < 0.01); }); A.deepEqual(r.f.ui.cols.map(c => c.n), KS.map(k => v[k])); }
});
test('三颗自己轻轻动：心原地跳、闪电亮、星转一点再回来，都不挪地方；减弱动态一动不动', () => {
  const r = rig(run({ n: 14 })); r.free(); r.clock.run(1500); const at = r.f.dust.heads.map(h => [h.x, h.y]), see = { s: 0, f: 0, r: 0 }; for (let ms = 0; ms < 8000; ms += 16) { r.clock.run(16); const [h, b, l] = r.f.dust.heads; see.s = Math.max(see.s, h.s); see.f = Math.max(see.f, b.f); see.r = Math.max(see.r, l.r); A.ok(h.s >= 1 && h.s < 1.08 && l.r >= 0 && l.r < 0.25); A.deepEqual(r.f.dust.heads.map(q => [q.x, q.y]), at); } A.ok(see.s > 1.05 && see.f > 0.4 && see.r > 0.2, JSON.stringify(see));
  const q = rig(run({ n: 14 }), { reduced: true }); q.clock.run(100); const p = q.paints.length, a = JSON.stringify(q.f.dust.heads); q.clock.run(8000); A.equal(q.paints.length, p); A.equal(JSON.stringify(q.f.dust.heads), a);
});
test('把手同向晃，停 4 秒再晃一次，一共两次；碰过就再也不晃', () => {
  const r = rig(run({ n: 14 })), x = r.f.ui.knobs && r.f.ui.knobs[0].x; r.free(); const on = []; let last = false; for (let t = 0; t < 20000; t += 16) { r.clock.run(16); const m = r.f.ui.sway; if (m !== last) on.push(t); last = m; } A.equal(r.f.ui.knobs[0].x, x);
  A.equal(on.length, 4, on.join()); A.ok(Math.abs(on[1] - on[0] - 560) < 40 && Math.abs(on[2] - on[1] - 4000) < 120, on.join()); const q = rig(run({ n: 14 })); q.free(); q.f.add('hp'); for (let t = 0; t < 9000; t += 16) { q.clock.run(16); A.ok(!q.f.ui.sway); }
  const css = require('node:fs').readFileSync(path.join(__dirname, '../index.wxss'), 'utf8'), at = [...css.match(/@keyframes rp-sway \{.*/)[0].matchAll(/([\d.]+)% \{ transform: translateX\(([-\d.]+)px/g)]; A.ok(at.length > 12); at.forEach(q => { const u = q[1] / 100; A.ok(Math.abs(q[2] - 6 * Math.sin(u * Math.PI * 2) * Math.sin(u * Math.PI)) < 0.01); });
});
test('等服务器：东西的位置一点不动，等多久都一样', () => {
  const r = rig(run({ n: 14 })); r.free(); r.clock.run(600); r.f.add('hp'); r.clock.run(400); r.f.go(); r.clock.run(100); const a = where(r); for (let ms = 0; ms < 3000; ms += 16) { r.clock.run(16); A.equal(where(r), a); }
});
test('进来：说那一句，拍手跳一下再看着你说话；没过也一样，从不难过；快进不剪短它', () => {
  for (const pet of Object.keys(WORDS.deal)) for (const o of [{ n: 14 }, { n: 3, ok: false }]) {
    const r = rig(run(o), { pet }); r.f.hurry(); r.clock.run(2400); A.deepEqual(r.pet('act').map(c => c[3]), [['cheer', 930], ['talk', 1300]]); A.ok(r.pet('act')[1][0] >= 930); A.equal(r.pet('hop').length, 1); A.deepEqual(r.pet('say').map(c => c[3][0]), [WORDS.deal[pet]]); A.ok(r.pet('say')[0][0] >= 930, '手还举着气泡就出来了');
    const q = rig(run(o), { pet, reduced: true }); q.clock.run(1000); A.deepEqual(q.pet('act').map(c => c[3][0]), ['cheer']); A.equal(q.pet('say')[0][3][0], WORDS.deal[pet]);
  }
});
test('生命叫 HP；作者起过名字的照作者的，补的默认名不算', () => {
  const n = hp => rig(run({ n: 14 }), { data: hp === undefined ? {} : { hp } }).f.ui.cols[0].name; A.deepEqual([n(), n(''), n('生命'), n('生命值'), n('灯油')], ['HP', 'HP', 'HP', 'HP', '灯油']);
});
test('再进来直接摆好以后，拨一下照样动、照样画', () => {
  const r = rig(run({ n: 14 }), { geo: null }); A.equal(r.f.state, 'free'); A.equal(r.f.dust.grains.length, 0); r.clock.run(1500); const k = r.paints.length; r.f.add('hp'); r.clock.run(400); A.ok(r.paints.length > k + 8); A.equal(kinds(r)[4], 'hp');
});
test('没有画布：普通视图是同一批图形和条，跟着一起动', async () => {
  const w = world({ noCanvas: true }), m = w.mount(path.join(__dirname, '..'), { show: true, run: run({ n: 14 }), look: 'paper' }); try {
    await w.T.go(2400); A.equal(m.data.flat, true); const k = () => m.data.parts.filter(q => /^b/.test(q.id)).map(q => q.k); A.equal(m.data.parts.length, 17); A.ok(m.data.parts.every(q => m.data.pics[q.k] && !/NaN|undefined/.test(q.css))); A.equal(k()[4], 'b-sta'); m.call('onAdd', { currentTarget: { dataset: { k: 'hp' } } }); await w.T.go(300); A.equal(k()[4], 'b-hp'); m.detach();
  } finally { w.end(); }
});
test('四套材质两两不同；条和把手不描边；普通视图那份只用画得出的写法', () => {
  for (const pal of ['default', 'white']) { const all = LOOKS.map(l => { const d = dress(l, pal); return { ...pics(l, d.light), hand: d.hand }; }); Object.keys(all[0]).forEach(k => { A.equal(new Set(all.map(p => p[k])).size, 4, k); all.forEach(p => { A.ok(!/NaN|undefined|gradient|clip|filter|#/i.test(p[k])); A.equal((p[k].match(/"/g) || []).length, 2); if (/^b-/.test(k)) A.ok(!/stroke=/.test(p[k])); }); }); }
});
test('三个尺寸：气泡、宠物、数字、条、按钮从上到下排着；三列之间、把手和两边的格也不压着', () => {
  for (const [W, H] of SIZES) for (const pet of Object.keys(WORDS.deal)) for (let n = 6; n <= 20; n++) {
    const v = createView({ W, H }), r = rig(run({ n }), { W, H, reduced: true }), foot = v.proj(r.pet('place').pop()[3][0].d, 0, 0, { dz: 1.2, dx: 0 }).y, near = (foot - v.Y(0.1)) / (v.Y(0.96) - v.Y(0.1)), head = foot - 530 * H / 844 * near, bub = layout(WORDS.deal[pet], { W, bottom: Math.round((head - 12) / 4) * 4, top: 0 });
    const top = H - 34 - 64 - 22 - BAR, num = top - TOP, L = D.layout(n, W), icon = L.icon / 2; A.ok(bub.y >= 0 && bub.y + bub.h <= head, '气泡'); A.ok(foot < num, `宠物踩到数字 ${W}×${H} ${foot} ${num}`); A.ok(r.f.dust.heads.every(h => h.y - icon * 1.15 > num - 4 && h.y + icon * 1.15 < num + 60 && h.x - icon >= 0 && h.x + icon <= W)); A.ok(TALL <= BAR);
    for (let hp = 1; hp <= 5; hp++) for (let luck = 0; luck <= 5; luck++) { const s = { hp, sta: n - hp - luck, luck }; if (s.sta < 1 || s.sta > 10) continue; const h = L.heads(s); h.forEach((q, i) => A.ok(q.c - q.w / 2 >= -0.1 && q.c + q.w / 2 <= L.w + 0.1 && (!i || q.c - q.w / 2 - h[i - 1].c - h[i - 1].w / 2 >= 13.9), JSON.stringify([W, s]))); const K = L.knobs(s); for (let i = 0; i < n; i++) K.forEach(k => A.ok(Math.abs(L.mid(i, s) - k) - L.u / 2 >= 15.9, '把手压着格')); }
  }
});
test('大数字不描边，亮底那几种上都有 3 倍对比；幸运是 0 时星还在、暗着不动', () => {
  const C = require('../../../skins/color.js'), { SKY, low } = require('../../run-open/engine/tone.js'), { mix } = require('../engine/solid.js'); A.ok(!/text-shadow|text-stroke/.test(require('node:fs').readFileSync(path.join(__dirname, '../index.wxss'), 'utf8')));
  for (const l of LOOKS) for (const p of Object.keys(SKY[l]).filter(q => dress(l, q).light)) KS.forEach(k => { const bg = mix(SKY[l][p], '#080e18', low(l, p)), c = dress(l, p).vars.match(new RegExp(`--rp-${k}:(#\\w{6})`))[1]; A.ok(C.contrast(c, bg) >= 3, `${l} ${p} ${k} ${c} ${C.contrast(c, bg).toFixed(2)}`); });
  const r = rig(run({ n: 14 })); r.free(); r.f.down(r.f.ui.knobs[1].x); r.f.move(342); r.f.up(); A.equal(r.f.value.luck, 0); r.clock.run(400); for (let i = 0; i < 300; i++) { r.clock.run(16); A.equal(r.f.dust.heads[2].r, 0); } A.equal(r.f.ui.cols[2].zero, true); A.equal(r.f.dust.heads[2].on, true);
});
/* 一块记账的画布：每次擦了哪儿、画了几笔 */
function ledger() { let m = [1, 0, 0]; const log = { clear: [], draw: 0 }, c = new Proxy({}, { get: (o, k) => k === 'clearRect' ? (x, y, w, h) => log.clear.push([w, h]) : k === 'drawImage' ? () => { log.draw++; } : k in o ? o[k] : () => ({ addColorStop() {} }), set: (o, k, v) => { o[k] = v; return true; } }); return { c, log, m }; }
test('画布：没变的一笔不动；过了线只画那一格和跟着走的图形，不整块重画；一格只有一种颜色', () => {
  const r = rig(run({ n: 14 })), L = ledger(), make = () => ({ getContext: () => ledger().c }), draw = () => { L.log.clear = []; L.log.draw = 0; r.f.dust.draw(L.c, 2.4, 162, 390, 682, make, 3); return L.log; }; r.free(); r.clock.run(1500); draw(); const s0 = where(r); A.deepEqual([draw().draw, L.log.clear.length], [0, 0]);
  const k = r.f.knobs[0].x; r.f.down(k); draw(); for (let i = 1; i <= 8; i++) { r.f.move(k - i); r.clock.run(16); const q = draw(); A.ok(q.draw <= 4 && q.clear.every(z => z[0] < 110), JSON.stringify(q)); }
  A.equal(where(r), s0); r.f.move(k - 14); let most = 0; for (let i = 0; i < 20; i++) { r.clock.run(16); const q = draw(); most = Math.max(most, q.draw); A.ok(q.clear.every(z => z[0] < 110 && z[1] < 110), JSON.stringify(q.clear)); } A.ok(most > 0 && most <= 7, '画了 ' + most); A.deepEqual(kinds(r).slice(0, 5), ['hp', 'hp', 'hp', 'sta', 'sta']);
  r.f.repaint(); draw(); A.equal(L.log.clear[0][0], 390, '换了画布要整块画'); A.ok(L.log.draw >= 17); A.equal(draw().draw, 0);
});
test('「出发」当场有反应，再点不重发、轻轻应一下；没交成写「再试一次」，拨好的还在', () => {
  const feels = [], r = rig(run({ n: 14 }), {}, feels); r.free(); r.clock.run(600); r.f.add('hp'); const v = r.f.value; feels.length = 0; r.f.go(); A.equal(r.f.ui.sent, true); A.deepEqual([r.pet('act').pop()[3][0], r.pet('say').pop()[3][0]], ['poke', '']); r.f.go(); r.f.go(); A.deepEqual(feels, ['press', 'drag', 'drag']); A.equal(r.acts.filter(a => a[0] === 'points').length, 1); r.f.fail(); A.equal(r.f.ui.go, '再试一次'); A.equal(r.f.ui.ready, true); A.deepEqual(r.f.value, v);
});
test('每个能点的都有按下的样子', () => {
  const x = require('node:fs').readFileSync(path.join(__dirname, '../index.wxml'), 'utf8'); (x.match(/<view[^>]*bindtap=[^>]*>/g) || []).forEach(t => A.ok(/hover-class=/.test(t), t.slice(0, 60)));
});
