/* 拎、扔、摔、走回来：和网页同样的手指，结果要一样。node test/carry.test.js
   web() 是从原型 play3d.js 的 move / up / frame / land / go 照抄的（只留和拎有关的几行），当标准。 */
const assert = require('assert'), { createScene } = require('../scene.js'), L = require('../lens.js'), { view } = require('../../run-pet/space.js'), { createMover } = require('../../run-pet/mover.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DT = 1 / 60, EYE = 9.6;
const ctx = () => new Proxy({ globalAlpha: 1 }, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } }), make = (w, h) => { const x = ctx(); return { width: w, height: h, getContext: () => x }; };
/* 手指：先按住不动，再照 path 一帧一个 [dx, dy]，松手前停 still 帧 */
const start = v => ({ x: v.w / 2, y: v.foot - v.tall * .6 });
function web(v, space, path, still) {
  const W = v.w, H = v.h, f = 603 * Math.max(.72, H / 844), hor = v.hor, nr = EYE * f / (v.foot - v.hor), PU = v.tall * nr / f, G = space ? 18 : 34; let X = 0, d = nr, hopY = 0, hopV = 0, swing = 0, swv = 0, p = start(v), t = 0, max = 0; const sx = [[p.x, p.y, 0]];
  const carry = () => { const x = (p.x - W / 2) * d / f, y = Math.max(0, EYE - (p.y - hor) * d / f - PU * .82), k = 1 - Math.exp(-DT * 16), nx = X + (x - X) * k, vx = (nx - X) / DT; X = nx; hopY += (y - hopY) * k; swv += (-swing * 60 - swv * 3.4 - vx * 2.2) * DT; swing = clamp(swing + swv * DT, -.7, .7); max = Math.max(max, Math.abs(swing)); t += 1000 / 60; };
  for (const [a, b] of path) { p = { x: p.x + a, y: p.y + b }; sx.push([p.x, p.y, t]); if (sx.length > 6) sx.shift(); carry(); } for (let i = 0; i < still; i++) carry();
  const a = sx[0], b = sx[sx.length - 1], T = Math.max(.03, (b[2] - a[2]) / 1000), vx = (b[0] - a[0]) / T * nr / f, vy = -(b[1] - a[1]) / T * nr / f; const toss = { vx: clamp(vx, -14, 14), vf: clamp(vy * .9, 0, 26), hi: hopY }; hopV = clamp(vy * .7, -4, 22); let n = 0;
  for (;;) { n++; swv += (-swing * 120 - swv * 9) * DT; X += toss.vx * DT; d += toss.vf * DT; toss.hi = Math.max(toss.hi, hopY); hopV -= G * DT; hopY = Math.max(0, hopY + hopV * DT); swing = clamp(swing + swv * DT, -.7, .7); if (!hopY) break; }
  const far = Math.hypot(X, d - nr) > 5; return { max, X, d, n, r: toss.hi > 6 && !far ? 'drop' : far ? 'fly' : 'land', v: [(b[0] - a[0]) / T, (a[1] - b[1]) / T] };
}
async function ours(o, path, still, given) {
  let now = 0, res = 'none', max = 0, n = 0; const s = createScene({ base: () => now, make, W: o.w, H: o.h, pet: 'peng', look: o.look, pal: 'default', mode: 'free', scale: 1, reduced: o.reduced, onView() {}, emit() {}, data: { pos: { x: 0, near: 1 } } }), adv = () => { now += 1000 / 60; s.frame(); max = Math.max(max, Math.abs(s.body.swing || 0)); }; for (let i = 0; i < 60; i++) adv();
  const v = s.view, p = start(v); s.hold(p.x, p.y); max = 0; for (const [a, b] of path) { p.x += a; p.y += b; s.hold(p.x, p.y); adv(); } for (let i = 0; i < still; i++) adv(); const top = max; s.fling(...given).then(r => { res = r; }); while (s.flying && n < 600) { adv(); n++; } await null; await null; const l = L.toLand(s.view, s.at()); s.stop(); return { max: top, X: l.X, d: l.d, n, r: res };
}
const many = (n, a, b) => Array.from({ length: n }, () => [a, b]), PATH = { 不动: [[], 0], 右甩: [[...many(14, 0, -9), ...many(9, 12, 0)], 0], 左甩停住: [[...many(14, 0, -9), ...many(9, 12, 0), ...many(9, 0, 0), ...many(9, -12, 0)], 60], 猛甩: [[...many(20, 0, -8), ...many(8, 22, 0), ...many(8, -40, 0)], 0], 往上往前: [[...many(10, 0, -6), ...many(8, 5, -15)], 0], 使劲扔: [[...many(8, -4, -30)], 0], 轻轻放: [[...many(6, 0, -5), ...many(8, 0, 0)], 10], 高处放: [[...many(24, 0, -13), ...many(8, 0, 0)], 20], 往下按: [[...many(20, 0, -12), ...many(8, 0, 12)], 0], 斜着放: [[...many(20, 3, -8), ...many(8, 0, 0)], 10] };
(async () => {
  const seen = new Set(), rows = []; for (const [w, h] of [[390, 844], [320, 568], [430, 932]]) for (const look of ['paper', 'stardust']) for (const [name, [path, still]] of Object.entries(PATH)) {
    const a = web(view('free', w, h), look === 'stardust', path, still), b = await ours({ w, h, look }, path, still, a.v), at = [w, look, name].join(' '), gap = Math.hypot(a.X - b.X, a.d - b.d); seen.add(a.r); if (w === 390 && look === 'paper') rows.push(name + ' ' + (a.max * 57.3).toFixed(1) + '°/' + (b.max * 57.3).toFixed(1) + '° ' + a.r + ' 差' + gap.toFixed(2));
    assert.strictEqual(b.r, a.r, at); assert(Math.abs(a.max - b.max) < .01, at + ' 摆 ' + a.max + ' / ' + b.max); assert(gap < .3, at + ' 落点差 ' + gap); assert(Math.abs(a.n - b.n) <= 1, at + ' 飞了 ' + a.n + ' / ' + b.n + ' 帧');
    const c = await ours({ w, h, look, reduced: true }, path, 60, a.v); assert(/^(fly|drop|land)$/.test(c.r), at + ' 减弱动态没有结果'); assert.strictEqual(c.n, 0);
  }
  assert.deepStrictEqual([...seen].sort(), ['drop', 'fly', 'land'], '三种落地没有都测到');
  /* fling 一定有结果：没拎就松、连着松两次、收场、停掉、飞着又被拎起来 */
  for (const how of ['没拎', '两次', 'gone', 'stop', '又拎', 'setMode', 'skin', 'resize']) { let now = 0; const s = createScene({ base: () => now, make, W: 390, H: 844, pet: 'peng', look: 'paper', pal: 'default', mode: 'free', scale: 1, onView() {}, emit() {} }), adv = n => { for (let i = 0; i < n; i++) { now += 16; s.frame(); } }, out = []; adv(20); if (how !== '没拎') { s.hold(200, 300); adv(40); } s.fling(300, 900).then(v => out.push(v)); let all = 1; adv(5); if (how === '两次') { all = 2; s.fling(0, 0).then(v => out.push(v)); } else if (how === '又拎') s.hold(200, 300); else if (how === 'setMode') s.setMode('arrive'); else if (how === 'skin') s.skin('stardust', 'default'); else if (how === 'resize') s.resize(320, 568); else if (s[how]) s[how](); adv(400); await new Promise(r => setImmediate(r)); assert.strictEqual(out.length, all, how + ' 没有结果'); s.stop(); assert.strictEqual(s.pending, 0); }
  /* 走回来：和网页的 go() 比时间和朝向 */
  for (const [X, D] of [[8, 35], [-4.6, 15], [0, 50], [-12, 40], [3, 22]]) {
    const v = view('free', 390, 844), nr = EYE * 603 / (v.foot - v.hor); let pos = [X, D], vel = 0, n = 0; const first = (() => { const dx = -X, dz = nr - D, a = Math.abs(Math.atan2(dx, dz)) * 57.3, v0 = a < 24 ? 'walkb' : a < 66 ? 'walkq' : a < 112 ? 'walks' : a < 154 ? 'walk' : 'walkf'; return v0 === 'walk' && dx > 0 ? 'walkr' : v0; })();
    for (;; n++) { const dx = -pos[0], dz = nr - pos[1], d = Math.hypot(dx, dz); if (d <= (vel ? .4 : 1.6)) break; vel += (Math.min(Math.max(20, d * 2.6), d * 3.4 + 1) - vel) * (1 - Math.exp(-DT * 7)); const st = Math.min(d, vel * DT); pos = [pos[0] + dx / d * st, pos[1] + dz / d * st]; }
    let now = 0, k = 0; const m = createMover({ view: v, at: L.toPos(v, { X, d: D }), clock: () => now }); m.to({ x: 0, near: 1 }, { land: 1, home: 1 }); const a0 = m.step().act; while (m.moving && k < 900) { now += 1000 / 60; m.step(); k++; } assert.strictEqual(a0, first, X + ',' + D); assert(Math.abs(k - n) <= 2, '走了 ' + n + ' / ' + k + ' 帧'); }
  console.log(rows.join('\n')); console.log('拎和扔: 全过');
})().catch(e => { console.error(e); process.exit(1); });
