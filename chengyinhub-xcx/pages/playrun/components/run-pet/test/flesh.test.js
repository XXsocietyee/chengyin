/* 手按在毛上，和网页比幅度。网页那三根弹簧会来回摆，业主定了落定不晃，所以只比：跳得一样高、陷得和歪得差不多深；怎么停看 still.test.js。下面 web() 里的 flesh 和手指那几句是从 proto/dice-run 的 play3d.js（第 39～43、91～97、128 行）原样抄来的，只把取屏幕坐标换成直接给身高坐标。node test/flesh.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const { createBody } = require('../body.js'), { warp, split } = require('../mesh.js'), { paint } = require('../painter.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DT = 1000 / 60;
/* PlaneGeometry(PW, PH, 14, 14) 的 15×15 个点 */
const PH = 508 / 330, PW = PH * 480 / 508, FT = PH * 38 / 508, p0 = []; for (let j = 0; j < 15; j++) for (let i = 0; i < 15; i++) p0.push(-PW / 2 + PW * i / 14, PH - PH * j / 14 - FT, 0);
function web(PU, g) {
  const sf = {x: 0, y: .6, tx: 0, ty: 0, dx: 0, dy: 0, vx: 0, vy: 0, sh: 0, vs: 0, sq: 0, vq: 0, on: 0}, A = p0.slice();
  const flesh = dt => { const n = Math.max(1, Math.ceil(dt / .016)), h = dt / n; for (let i = 0; i < n; i++) { sf.vx += ((sf.tx - sf.dx) * 260 - sf.vx * 13) * h; sf.vy += ((sf.ty - sf.dy) * 260 - sf.vy * 13) * h; sf.dx += sf.vx * h; sf.dy += sf.vy * h; sf.vs += (-sf.sh * 150 - sf.vs * 8) * h; sf.sh += sf.vs * h; sf.vq += (-sf.sq * 210 - sf.vq * 11) * h; sf.sq += sf.vq * h; } const R2 = .1, sy = 1 + clamp(sf.sq, -.4, .35), sx = 1 - clamp(sf.sq, -.4, .35) * .7; for (let i = 0; i < A.length; i += 3) { const x = p0[i], y = p0[i + 1], w = Math.exp(-((x - sf.x) ** 2 + (y - sf.y) ** 2) / R2), hh = clamp((y + .02) / 1, 0, 1.1); A[i] = (x + sf.dx * w) * sx + sf.sh * hh * hh; A[i + 1] = (y + sf.dy * w * Math.min(1, hh * 2)) * sy; } };
  let grab = null, hopY = 0, hopV = 0; const squash = v => { sf.vq += v; }, hop = n => { hopV = 8 + Math.min(n, 4) * 1.7; squash(2.2); };
  return {
    down(x, y) { grab = { mv: 0, l: [x, y], a: [x, y] }; sf.x = x; sf.y = y; },
    move(x, y) { const q = { x, y }; grab.mv = Math.max(grab.mv, Math.hypot(x - grab.a[0], y - grab.a[1]) * 232); if (q.y < 1.05 && q.y > -.05 && Math.abs(q.x) < .6) { sf.x += (q.x - sf.x) * .35; sf.y += (q.y - sf.y) * .35; sf.tx = clamp((x - grab.l[0]) * 3.2, -.16, .16); sf.ty = clamp((y - grab.l[1]) * 3.2, -.12, .12); } grab.l = [x, y]; },
    up() { grab = null; sf.tx = sf.ty = 0; },
    touch(x, y) { const q = { x, y }; sf.x = q.x; sf.y = q.y; if (q.y > .74) { sf.vy -= 5; squash(-3.4); } else if (q.y < .2) { hop(2); } else { sf.vx += (q.x > 0 ? -1 : 1) * 4; sf.vs += (q.x > 0 ? -1 : 1) * 2.2; squash(-1.6); hop(0); } },
    hop, squash,
    frame(ms) { const dt = clamp(ms / 1000, .001, .09); if (grab) { sf.tx *= Math.exp(-dt * 8); sf.ty = grab.mv < 10 ? -.07 : sf.ty * Math.exp(-dt * 8); }
      hopV -= g * dt; const y1 = hopY + hopV * dt, hit = hopY > 0 && y1 <= 0; hopY = Math.max(0, y1); if (hit) squash(hopV * .22); if (!hopY) hopV = Math.max(0, hopV);
      flesh(dt); return { A, hop: hopY / PU }; }
  };
}
/* 我们这边：scene.js 的 press / stroke / loose / prod 就是这几句，这里不带画面跑一遍 */
function ours(PU, g) {
  let t = 0, a = null, l = null, mv = 0; const b = createBody({ clock: () => t }); b.world(PU, g);
  return { b,
    down(x, y) { a = l = [x, y]; mv = 0; b.press(x, y); },
    move(x, y) { mv = Math.max(mv, Math.hypot(x - a[0], y - a[1]) * 232); if (y < 1.05 && y > -.05 && Math.abs(x) < .6) b.drag(x, y, x - l[0], y - l[1], mv < 10); else if (mv >= 10) b.slip(); l = [x, y]; },
    up() { b.loose(); },
    touch(x, y) { const d = x > 0 ? -1 : 1; if (y > .74) { b.kick(0, -5, x, y); b.squash(-3.4); } else if (y < .2) { b.kick(0, 0, x, y); b.hop(2); } else { b.kick(d * 4, 0, x, y); b.lean(d * 2.2 / 2.4); b.squash(-1.6); b.hop(0); } },
    hop: n => b.hop(n), squash: v => b.squash(v),
    frame(ms) { t += ms; const s = b.step(), q = clamp(+s.squash, -.4, .35), f = warp(s.soft, s.lean, [1 - q * .7, 1 + q]), A = []; for (let i = 0; i < p0.length; i += 3) A.push(...f(p0[i], p0[i + 1]), 0); return { A, hop: s.hop, s }; }
  };
}
/* 一串手势：d 按下 m 连着挪 n 帧 u 松手 t 点一下 s 过 n 帧 h 跳 q 压 */
const wave = (n, dx, dy) => ['m', dx, dy, n], PLAY = {
  按住不动: [['d', .1, .5], ['s', 60], ['u'], ['s', 90]],
  才挪一点点: [['d', .1, .5], wave(4, .008, 0), ['s', 30], ['u'], ['s', 60]],
  慢慢摸: [['d', -.2, .4], wave(40, .01, .002), wave(40, -.01, .003), ['u'], ['s', 90]],
  快快摸: [['d', -.2, .4], ...Array(6).fill([wave(5, .08, .01), wave(5, -.08, 0)]).flat(), ['u'], ['s', 90]],
  摸着停住: [['d', 0, .4], wave(8, .04, .02), ['s', 60], wave(8, -.04, 0), ['s', 5], ['u'], ['s', 90]],
  摸出身子: [['d', 0, .8], wave(12, .02, .04), wave(12, -.02, -.04), ['u'], ['s', 60]], 一下滑出去: [['d', .4, .5], ['s', 6], wave(1, .3, 0), ['s', 30], ['u'], ['s', 60]],
  点头: [['t', .02, .85], ['s', 90]], 点肚子左: [['t', -.12, .45], ['s', 90]], 点肚子右: [['t', .12, .45], ['s', 90]], 点脚: [['t', .05, .08], ['s', 120]],
  连点四下: Array(4).fill([['t', .1, .45], ['s', 18]]).flat().concat([['s', 90]]),
  跳着压着还在摸: [['h', 3], ['d', .1, .6], wave(6, .05, .02), ['q', -7], wave(6, -.05, 0), ['u'], ['t', -.1, .4], ['q', 4], ['s', 4], ['d', .2, .3], wave(10, -.03, .02), ['u'], ['s', 100]]
};
function run(o, list, ms, each) {
  let p = [0, 0]; const f = () => each(o.frame(ms()));
  for (const [k, x, y, n] of list) { if (k === 'd') o.down(...p = [x, y]); else if (k === 'm') for (let i = 0; i < n; i++) { o.move(...p = [p[0] + x, p[1] + y]); f(); } else if (k === 'u') o.up(); else if (k === 't') { o.down(x, y); f(); f(); f(); o.up(); o.touch(x, y); } else if (k === 'h') o.hop(x); else if (k === 'q') o.squash(x); else for (let i = 0; i < x; i++) f(); }
}
const steady = () => () => DT, rough = () => { let i = 0; return () => [16, 17, 33, 16, 50, 17, 90][i++ % 7]; };
for (const [name, list] of Object.entries(PLAY)) test('和网页一样高、差不多深：' + name, () => {
  for (const [PU, g] of [[232 * 9.6 * 603 / 390.26 / 603, 34], [186 * 9.6 / 390.26, 18]]) for (const ms of [steady, rough]) {
    const a = [], b = [], deep = l => l.reduce((m, r) => { for (let k = 0; k < p0.length; k += 3) m = Math.max(m, Math.hypot(r.A[k] - p0[k], r.A[k + 1] - p0[k + 1])); return m; }, 0); run(web(PU, g), list, ms(), r => a.push({ A: r.A.slice(), hop: r.hop })); run(ours(PU, g), list, ms(), r => b.push(r)); assert.equal(a.length, b.length);
    a.forEach((q, i) => assert.ok(Math.abs(q.hop - b[i].hop) < .005, '高度差了')); const k = deep(b) / deep(a); assert.ok(deep(b) > .03, '根本没动'); assert.ok(k > .7 && k < 1.35, '深浅是网页的 ' + k.toFixed(2) + ' 倍');
  }
});
test('切成块以后，块里每一点离该在的地方不到两个像素', () => {
  for (const tall of [150, 232, 244]) for (const [soft, lean, k] of [[{ x: .1, y: .5, dx: .16, dy: -.12 }, .1, [1, 1]], [{ x: 0, y: .85, dx: 0, dy: -.2 }, 0, [1.28, .6]], [{ x: -.3, y: .3, dx: -.16, dy: .12 }, -.15, [.8, 1.3]]]) {
    const f = warp(soft, lean, k); let far = 0; for (const q of split(f, tall)) for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const u = (i / 4 - .5) * (q.x1 - q.x0), v = (j / 4 - .5) * (q.y1 - q.y0), p = f((q.x0 + q.x1) / 2 + u, (q.y0 + q.y1) / 2 + v); far = Math.max(far, Math.hypot(q.X + q.a * u + q.c * v - p[0], q.Y + q.b * u + q.d * v - p[1]) * tall); }
    assert.ok(far < 2, tall + '：' + far);
  }
});
test('弹完就停：不再有局部变形，值不再变', () => {
  for (const list of Object.values(PLAY)) { const o = ours(5.7, 34); run(o, list, () => DT, () => {}); for (let i = 0; i < 200; i++) o.frame(DT); assert.equal(o.b.live, false); const s = o.b.step(); assert.deepEqual([s.hop, s.squash, s.lean, s.soft], [0, 0, 0, null]); }
});
test('起跳的同一刻又问了一次位置（气泡要摆在头顶），照样跳得起来', () => {
  let t = 0; const b = createBody({ clock: () => t }); b.hop(2); b.step(); b.step(); let hi = 0; for (let i = 0; i < 20; i++) { t += DT; b.step(); hi = Math.max(hi, b.step().hop); } assert.ok(hi > .3, '只跳了 ' + hi);
});
test('减弱动态：跟手，不晃，点了不弹', () => {
  let t = 0; const b = createBody({ clock: () => t, reduced: true }), go = () => { t += DT; return b.step(); }; b.press(.1, .5); assert.equal(go().soft.dy, -.07); assert.equal(go().soft.dy, -.07);
  b.drag(.12, .5, .02, 0); const a = go().soft; assert.ok(a.dx > .04 && a.dx <= .064); b.loose(); assert.equal(go().soft, null); b.kick(4, -5, 0, .5); b.squash(-3); b.hop(2); b.lean(1); const s = go(); assert.deepEqual([s.hop, s.squash, s.lean, s.soft], [0, 0, 0, null]);
});

/* ---- 连着场景一起看：run-ground/scene.js 的 press / stroke / loose / prod / tuft ---- */
const { createScene } = require('../../run-ground/scene.js');
function scene(o) {
  let t = 0; const n = { draw: 0 }, ctx = () => new Proxy({}, { get: (q, k) => k in q ? q[k] : k === 'drawImage' ? () => { n.draw++; } : k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray(4 * (w || a) * (h || b)) }) : () => ({ addColorStop() {} }), set: (q, k, v) => (q[k] = v, true) }), make = (w, h) => { const c = ctx(); return { width: w, height: h, getContext: () => c }; };
  const s = createScene({ base: () => t, make, W: 390, H: 844, pet: 'peng', look: 'paper', pal: 'default', mode: 'free', emit() {}, onView() {}, sheets: () => ({ get: () => ({ width: 2880, height: 1524 }), ready: () => true, failed: () => false, keep() {}, clear() {} }), ...o });
  const go = k => { let c = 0; for (let i = 0; i < k; i++) { t += DT; if (s.frame()) c++; } return c; }, at = (x, y) => { const b = s.box(), h = b.h / .98; return [b.x + x * h, b.bottom - y * h]; }; go(200); s.pose('idle', 12); go(60); return { s, n, go, at };
}
test('弹完以后 frame() 回到和没碰的时候一样少画', () => {
  const { s, go, at } = scene(), calm = go(120); let p = at(0, .5); s.press(...p); go(6); for (let i = 0; i < 12; i++) { p = [p[0] + 6, p[1]]; s.stroke(...p, 6, 0); go(1); } s.loose(); s.pose('idle', 12); assert.equal(go(6), 6); go(300); assert.ok(go(120) <= calm + 1);
});
test('减弱动态：按下去画一次，松手画一次，其余不画；不掉毛', () => {
  const { s, go, at } = scene({ reduced: true }); assert.equal(go(60), 0); s.press(...at(0, .5)); assert.equal(go(60), 1); s.tuft(...at(0, .5)); assert.equal(go(60), 0); s.loose(); assert.equal(go(60), 1); s.prod(...at(0, .9)); assert.equal(go(60), 0);
});
test('只弯着时才切块，块数有数', () => {
  const st = { name: 'sleep', frame: 0, flip: false, prev: null, mix: 1 }; let c = 0; const x = new Proxy({ globalAlpha: 1 }, { get: (q, k) => k in q ? q[k] : k === 'drawImage' ? () => { c++; } : () => {}, set: (q, k, v) => (q[k] = v, true) }), sheets = { get: () => ({ width: 2880, height: 762 }) }, draw = o => { c = 0; paint(x, st, sheets, { x: 0, y: 0, tall: 232 }, o); return c; };
  assert.equal(draw({}), 1); assert.equal(draw({ squash: -.2 }), 1); assert.ok(draw({ soft: { x: 0, y: .5, dx: 0, dy: -.07 } }) < 60); assert.ok(draw({ soft: { x: -.2, y: .6, dx: -.16, dy: .12 }, lean: .1 }) < 220);
});
