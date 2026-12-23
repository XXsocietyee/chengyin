/* node chengyinhub-xcx/pages/playrun/components/run-pet/test/run-pet.test.js —— 本体的自测，不需要微信。小程序不引用它。 */
const assert = require('assert');
const { CLIP } = require('../clips.js'), { createActor } = require('../actor.js'), { createSheets } = require('../sheets.js'), { createMover } = require('../mover.js'), { createPet, TALL, BOX } = require('../core.js');
const { paint, boxOf } = require('../painter.js'), { view, toScreen, toGround } = require('../space.js'), { layout } = require('../bubble.js'), { SAY, OWN } = require('../pets.js'), { LONG } = require('../demo.js');
const { petLine } = require('../../../core/pet.js'); const N = Object.keys(CLIP); let T = 0, live = 0, peak = 0, made = 0; const q = [];
const tick = async ms => { T += ms; for (let i = q.length - 1; i >= 0; i--) if (q[i].t <= T) q.splice(i, 1)[0].fn(); await null; };
/* 假的图：设了非空 src 才算在用，设成空就算放掉；slow 毫秒后到，fail 里的取不到 */
const net = { slow: 30, fail: () => false };
const loader = () => { let s = ''; const im = { width: 1920, height: 0 }; made++; Object.defineProperty(im, 'src', { get: () => s, set(v) { if (v && !s) live++; if (!v && s) live--; s = v; peak = Math.max(peak, live); if (v) { const n = v.split('/')[1]; im.height = Math.ceil(CLIP[n].n / 8) * 254; q.push({ t: T + net.slow, fn: () => { if (s !== v) return; const f = net.fail(n) ? im.onerror : im.onload; f && f(); } }); } } }); return im; };
const sheets = clock => createSheets({ clock, loader, resolve: (p, n) => p + '/' + n, pet: 'peng', tier: 'small' });
const drawn = []; const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'drawImage' ? (...a) => drawn.push(a) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
const RECT = { x: 100, y: 200, tall: 103 }; const out = []; const ok = (n, s) => { out.push('过  ' + n + (s ? '：' + s : '')); };

(async () => {
  /* 13×13：每一帧都有图、脚下的点不动、最多两张 */
  let frames = 0;
  for (const slow of [0, 30, 400]) { net.slow = slow; for (const a of N) for (const b of N) {
    const sh = sheets(() => T), A = createActor({ clock: () => T, sheets: sh }); A.act(a); while (!A.step().name) await tick(16); A.act(b);
    for (let i = 0; i < 40; i++) { await tick(16); const s = A.step(); drawn.length = 0; assert(paint(ctx, s, sh, RECT), `空帧 ${a}→${b}`); assert(s.frame >= 0 && s.frame < CLIP[s.name].n);
      drawn.forEach(d => { assert.strictEqual(d[5], drawn[0][5]); assert.strictEqual(d[6], drawn[0][6]); assert.strictEqual(d[8], drawn[0][8]); }); assert(live <= 2, '图多于两张'); if (s.prev) assert.strictEqual(s.prev.name, a); frames++; }
    assert.strictEqual(A.step().name, b); sh.clear(); assert.strictEqual(live, 0); } }
  ok('13×13 切换 × 3 种网速', `${frames} 帧，没有空帧、没有位移，在用的图最多 ${peak} 张`);
  net.slow = 30;
  { const sh = sheets(() => T), A = createActor({ clock: () => T, sheets: sh }); for (let i = 0; i < 30; i++) for (const b of ['walk', 'idle', 'cheer']) { A.act(b); for (let j = 0; j < 1 + i % 20; j++) { await tick(16); A.step(); } } assert(live <= 2 && sh.size <= 2); sh.clear(); assert.strictEqual(live, 0); ok('来回换 30 轮', '结束后 0 张'); }
  { const sh = sheets(() => T), A = createActor({ clock: () => T, sheets: sh }); net.fail = n => n === 'cheer'; A.act('talk'); for (let i = 0; i < 20; i++) { await tick(16); A.step(); } const m = made; A.act('cheer'); for (let i = 0; i < 60; i++) { await tick(16); assert(paint(ctx, A.step(), sh, RECT)); } assert.strictEqual(A.state.name, 'idle'); assert.strictEqual(made - m, 3); net.fail = () => false; sh.clear(); ok('取图失败', '重试一次，停在待机'); }
  { const A = createActor({ clock: () => T }); A.step(); A.act('cheer', 900); T += 300; const f = A.step().frame; A.act('cheer', 900); assert.strictEqual(A.step().frame, f); T += 901; assert.strictEqual(A.step().name, 'idle'); A.pose('sad', 7); T += 500; assert.strictEqual(A.step().frame, 7); T += 500; assert.strictEqual(A.step().frame, 7); A.act('sad'); assert.strictEqual(A.step().frame, 7); ok('同一动作重复调、定格、到时间回待机'); }

  /* 走 */
  for (const v of [view('duel', 390, 844), view('free', 320, 640), view('arrive', 430, 932)]) for (const x of [-1, -.3, 0, .7]) for (const near of [.1, .5, 1]) { const g = toGround(v, toScreen(v, { x, near }).x, toScreen(v, { x, near }).y); assert(Math.abs(g.x - x) < .01 && Math.abs(g.near - near) < .01);
    const m = createMover({ view: v, clock: () => T }); let r = null, p = m.at(), turn = 0, act = ''; m.to({ x, near }).then(k => { r = k; }); for (let i = 0; i < 400 && r == null; i++) { await tick(16); const s = m.step(), a = toScreen(v, p), b = toScreen(v, s); assert(Math.hypot(a.x - b.x, a.y - b.y) < 40, '走动跳了'); p = s; if (s.act !== act) { act = s.act; turn++; } } assert.strictEqual(r, true); assert(turn <= 2); assert.deepStrictEqual(m.at(), { x, near }); }
  { const m = createMover({ view: view('free', 390, 844), clock: () => T }), r = []; for (let i = 0; i < 20; i++) m.to({ x: i % 2 ? 1 : -1, near: .5 }).then(k => r.push(k)); m.stop(); await tick(0); assert.deepStrictEqual(r, Array(20).fill(false)); const z = createMover({ view: view('free', 390, 844), reduced: true }); assert.strictEqual(await z.to({ x: 1, near: .2 }), true); ok('走动', '到了 true，打断 false，减弱动态直接到'); }

  /* 组件的行为 */
  const make = (mode, x) => { const ev = [], v = {}, moves = []; const p = createPet({ base: () => T, sheets, W: 390, H: 844, pet: 'peng', mode, onView: d => { Object.assign(v, d); if (d.move) moves.push(d.move); }, emit: (n, d) => ev.push(d.type || n), ...x }); return { p, ev, v, moves }; };
  const play = async (p, ms) => { for (let t = 0; t < ms; t += 16) { await tick(16); p.step(); assert(live <= 2, '图多于两张'); } };
  const over = async (p, pr, ms) => { let r; pr.then(k => { r = k; }); await play(p, ms || 9000); return r; };
  for (const reduced of [false, true]) {
    const k = make('quiz', { reduced });
    assert.strictEqual(await over(k.p, k.p.good({ first: true })), true); assert(!k.p.away); k.p.gone(); assert(k.p.away);
    assert.strictEqual(await over(k.p, k.p.good({ first: false })), true); k.p.gone();
    assert.strictEqual(await over(k.p, k.p.bad({ hp: 3, nth: 1 })), true); assert(k.p.away);
    const a = k.p.bad({ hp: 3, nth: 1 }), b = k.p.bad({ hp: 1, nth: 2 }); assert.strictEqual(await over(k.p, a, 1200), false); assert.strictEqual(k.v.line, SAY.one[0]); assert.strictEqual(await over(k.p, b), true);
    assert.strictEqual(await over(k.p, k.p.bad({ hp: 0 }), 100), false);
    const h = k.p.bad({ hp: 2, nth: 2, hint: true }); await play(k.p, 2000); assert(k.v.tap && k.v.nudge); k.p.bubble(); assert(k.ev.includes('pet.hint')); assert.strictEqual(await over(k.p, h), true); assert(k.p.away);
    const ev = k.ev.length, h2 = k.p.bad({ hp: 2, nth: 2, hint: true }); assert.strictEqual(await over(k.p, h2), true); assert.strictEqual(k.ev.length, ev); k.p.stop(); assert.strictEqual(live, 0);
  }
  ok('做题', '一次对、试过才对、错一次、连错只来一次、只剩一颗、给提示点和不点、生命 0 不来；减弱动态同样走完');
  { const r = []; let n = 0, s = 7; const rnd = m => (s = (s * 1103515245 + 12345) % 2147483648) % m;
    for (const mode of ['quiz', 'corner']) { const { p } = make(mode); for (let i = 0; i < 600; i++) { const c = [() => p.to({ x: rnd(3) - 1, near: .5 + rnd(5) / 10 }), () => p.good({ first: !!rnd(2) }), () => p.bad({ hp: 1 + rnd(3), hint: !!rnd(2) }), () => p.gone(), () => p.enter({ from: ['left', 'right', 'bottom'][rnd(3)] }), () => p.leave({ to: ['left', 'right', 'bottom'][rnd(3)] }), () => p.tuck(!!rnd(2)), () => p.act(N[rnd(13)], rnd(900)), () => p.stop(), () => p.tap(), () => { p.pause(); }][rnd(11)](); p.resume(); if (c && c.then) { n++; c.then(k => r.push(k)); } if (rnd(3)) await play(p, rnd(500)); } p.stop(); p.stop(); await tick(0); assert.strictEqual(p.pending, 0); assert.strictEqual(p.jobs, 0); assert.strictEqual(live, 0); }
    assert.strictEqual(r.length, n); ok('乱调 1200 次', `${n} 个 Promise 全部有结果，剩 0 个等待、0 张图`); }
  { const k = make('corner'); await play(k.p, 22600); assert.strictEqual(k.p.actor.state.name, 'sleep'); k.p.tap(); assert.strictEqual(k.v.line, SAY.wake[0]); assert(k.ev.includes('pet.tap')); k.p.tuck(true); assert.strictEqual(k.v.line, ''); await play(k.p, 600); k.p.tap(); assert(!k.p.tucked); assert.strictEqual(k.v.line, SAY.on[0]);
    const h = k.p.to({ x: 0 }); await play(k.p, 100); const a = k.p.at(); k.p.pause(); for (let i = 0; i < 100; i++) await tick(100); k.p.resume(); assert(Math.abs(k.p.at().x - a.x) < .01, '隐藏时还在走'); assert.strictEqual(await over(k.p, h), true); assert(Math.abs(k.p.at().x) < .01); k.p.stop(); ok('角落', '22 秒睡着、点醒、收起叫出、隐藏停钟回来接着走'); }

  /* 气泡：不出屏、不碰脸、最长两行 */
  let bn = 0; const texts = Object.values(SAY).flat().concat(Object.values(OWN).flatMap(p => Object.values(p).flat()), LONG).map(t => petLine(t, 'peng'));
  for (let W = 320; W <= 430; W += 10) for (const t of texts) { const H = W * 2;
    const at = [['head', W - 57.5 + 4, H - 20.7, .9, 'idle'], ['head', W - 57.5, H - 20.7, .9, 'cheer'], ['side', W - 73, H - 98, .92, 'cheer'], ['side', W - 73.3, H + 31, .9, 'sad'], ['side', W - 341 < 40 ? 60 : W - 341, H + 31, .9, 'sad'], ['low', W - 50, H - 46, .5, 'cheer']];
    for (const [place, x, y, s, act] of at) { const b = layout(t, { x, y, tall: TALL * s, W, H, place, act }); assert(b.lines.length <= 2 && b.lines.every(Boolean)); assert(b.left >= 0 && b.left + b.w <= W && b.bottom >= 0, `出屏 ${W} ${place} ${t}`); const f = boxOf({ x, y, tall: TALL * s }), top = H - b.bottom - b.h, bot = H - b.bottom, face = { l: f.x - f.w / 2, r: f.x + f.w / 2, t: f.top, b: f.top + f.h * .55 }; assert(b.left >= face.r || b.left + b.w <= face.l || bot <= face.t || top >= face.b, `盖住脸 ${W} ${place} ${t}`); if (t !== LONG || W >= 360) assert(b.lines.join('') === t, `句子被截 ${W} ${place} ${t}`); bn++; } }
  ok('气泡', `${bn} 种摆法，320～430 宽都不出屏、不盖脸、不超过两行`);
  assert(BOX.w * 2 <= 1365 && BOX.h * 2 <= 1365); ok('画布', `${BOX.w * 2}×${BOX.h * 2}`);
  console.log(out.join('\n'));
})().catch(e => { console.log(out.join('\n')); setTimeout(() => { throw e; }); });
