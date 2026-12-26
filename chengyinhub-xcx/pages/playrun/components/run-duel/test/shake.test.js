/* 摇手机：造出来的读数（50 次/秒，带重力和杂音）喂进判定，再喂进整台戏 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { createShaker } = require('../engine/shake.js'), { G, SAY } = require('../engine/guide.js'), { createServer, CASES } = require('../demo.js');
/* rig.js 不认识摇手机那三样，建台子的时候替它补上 */
const S = require('../engine/stage.js'), real = S.createStage; let more = {}; S.createStage = o => real(Object.assign(o, more)); const { rig } = require('./rig.js'); S.createStage = real;
const g0 = 9.80665, sin = Math.sin, PI = Math.PI, bump = (t, at, w, h) => (Math.abs(t - at) < w ? h * Math.cos((t - at) / w * PI / 2) : 0);
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
/* 拿在手里：屏幕朝人仰着 deg 度。up：身子往上的加速度；x、y：手另外给的，都是米/秒² */
const held = (deg, up, x, y) => { const c = Math.cos(deg * PI / 180), s = Math.sin(deg * PI / 180), v = g0 + up; return { x: (x || 0) / g0 + rnd() * 0.06, y: (-v * s + (y || 0)) / g0 + rnd() * 0.06, z: -v * c / g0 + rnd() * 0.06 }; };
/* f(秒) → 读数；前面先拿稳半秒。每次的间隔有快有慢，和真机一样不准 */
function play(f, sec, step = 20) { const s = createShaker(), out = []; let t = 1e6; const end = t + sec * 1000 + 1700; for (; t < end; t += step + rnd() * step * 0.4) { const u = (t - 1e6) / 1000 - 0.5; const e = s.feed(u < 0 ? held(50, 0) : u > sec ? f.after || held(50, 0) : f(u), t); if (e) out.push(Object.assign({ t: u }, e)); } return out; }
const casts = l => l.filter(e => e.k === 'go'), wag = (hz, amp, n, axis) => { const q = u => (u < n / hz ? amp * sin(2 * PI * hz * u) : 0); return u => held(50, 0, axis === 'y' ? 0 : q(u), axis === 'x' ? 0 : q(u)); };
/* 跑：落地一下很重，腾空那一段加速度最多就是 -g。一步下来平均必须是 0（人没有飞走），所以落地越重、占的时间越短 */
const run = (hz, peak) => { const air = v => -g0 * 0.95 * Math.min(1, sin(v * PI) * 1.6), mean = d => { let s = 0; for (let i = 0; i < 400; i++) { const p = (i + 0.5) / 400; s += p < d ? peak * sin(p / d * PI) : air((p - d) / (1 - d)); } return s; }; let lo = 0.05, hi = 0.8; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (mean(m) < 0) lo = m; else hi = m; } return u => { const p = u * hz % 1; return p < lo ? peak * sin(p / lo * PI) : air((p - lo) / (1 - lo)); }; };
const NO = {
  走路: [u => held(50, 3.5 * sin(2 * PI * 1.9 * u) + 1.2 * sin(2 * PI * 3.8 * u), 1.5 * sin(2 * PI * 0.95 * u)), 12],
  小跑: [(r => u => held(50, r(u), 5 * sin(2 * PI * 1.35 * u)))(run(2.7, 22)), 12],
  竖着拿小跑: [(r => u => held(88, r(u), 4 * sin(2 * PI * 1.4 * u)))(run(2.8, 30)), 12],
  上下楼: [u => held(45, 6.5 * sin(2 * PI * 1.7 * u) + bump(u % 0.59, 0.1, 0.05, 6), 2 * sin(2 * PI * 0.85 * u)), 12],
  放进口袋: [u => { const d = 50 + 130 * Math.min(1, u / 0.6); return held(d, bump(u, 0.25, 0.12, 9) + bump(u, 0.75, 0.06, -14), bump(u, 0.45, 0.1, 13), 0); }, 2],
  慢慢倾斜: [u => { const a = 1.3 * sin(u * 1.6); return { x: sin(a) + rnd() * 0.05, y: -0.7 * Math.cos(a) + rnd() * 0.05, z: -0.7 * Math.cos(a) }; }, 8],
  轻晃一次: [wag(2.5, 13, 1, 'x'), 2],
  使劲晃一次: [wag(3, 26, 1, 'x'), 2],
  轻轻晃好几次: [wag(2.5, 7, 8, 'x'), 4],
  桌上放下: [u => held(50 - 50 * Math.min(1, u / 0.5), bump(u, 0.52, 0.02, 38) + (u > 0.54 ? 30 * Math.exp(-(u - 0.54) * 28) * sin(2 * PI * 21 * (u - 0.54)) : 0), u > 0.52 ? 18 * Math.exp(-(u - 0.52) * 30) : 0), 2]
};
for (const k of Object.keys(NO)) test(`不许掷：${k}`, () => { for (const step of [16, 20, 40]) assert.equal(casts(play(...NO[k], step)).length, 0, `${step} 毫秒一次`); });
const YES = { 慢: [2, 17], 平常: [3.5, 22], 快: [6, 34] };
for (const k of Object.keys(YES)) for (const axis of ['x', 'y', 'xy']) test(`掷，只掷一次：${k}，${{ x: '横着', y: '竖着', xy: '斜着' }[axis]}`, () => {
  for (const n of [2.5, 4, 9]) { const [hz, amp] = YES[k], l = play(wag(hz, amp, n, axis), n / hz), go = casts(l); assert.equal(go.length, 1, `来回 ${n}`); const over = go[0].t - n / hz; assert.ok(over > 0.08 && over < 0.4, `停手后 ${over.toFixed(2)} 秒`); assert.equal(l[0].k, 'on'); assert.ok(go[0].v[1] < -0.3, '往前滚'); assert.ok(go[0].v.every(Number.isFinite)); }
});
test('方向取最大那一下；没摇够就停：放回去；摇完再摇还能再来', () => {
  const lean = s => casts(play(u => held(50, 0, u < 1 ? 18 * sin(2 * PI * 3 * u) + s * bump(u, 0.75 + (s > 0 ? 0 : -0.17), 0.08, 20) : 0), 1))[0].v[0]; assert.ok(lean(1) * lean(-1) < 0, '左右分得开');
  const l = play(wag(3, 24, 1, 'x'), 1); if (l.length) assert.equal(l[l.length - 1].k, 'off');
  assert.equal(casts(play(u => held(50, 0, u < 1 || (u > 2 && u < 3) ? 22 * sin(2 * PI * 3 * u) : 0), 3)).length, 2);
});

/* 整台戏 */
const deal = (name, o) => { const v = createServer(Object.assign({}, CASES[name], o && o.case)), ears = []; more = Object.assign({ shake: true, known: false, listen: on => ears.push([0, on]) }, o && 'shake' in o ? { shake: o.shake } : {}, o && o.known ? { known: true } : {}); const x = rig(Object.assign({ kind: CASES[name].kind, run: v.state(), net: (t, p) => ({ ms: 200, run: v.act(t, p) }) }, o)); x.v = v; x.ears = ears; return x; };
const shakeIt = async (x, hz = 3.5, amp = 22, sec = 1) => { for (let u = 0; u < sec + 0.8; u += 0.016) { x.s.shake.feed(held(50, 0, u < sec ? amp * sin(2 * PI * hz * u) : 0), x.clock.now()); await x.go(16); } };
const calm = async (x, ms) => { for (let t = 0; t < ms; t += 16) { x.s.shake.feed(held(50, 0), x.clock.now()); await x.go(16); } };
for (const o of [{}, { gl: false }, { reduced: true }]) test(`摇 → 拎起、字退 → 停手 → 掷一次，点数照服务器${o.gl === false ? '（平面骰子）' : o.reduced ? '（减弱动态）' : ''}`, async () => {
  const x = deal('mid-win', o); await x.until('wait'); await x.go(500); assert.equal(x.view.guide, true); assert.equal(x.view.guideText, SAY.shake); assert.deepEqual(x.ears.map(e => e[1]), [true]); await calm(x, 700);
  let held1 = false, hid = false; for (let u = 0; u < 1; u += 0.016) { x.s.shake.feed(held(50, 0, 22 * sin(2 * PI * 3.5 * u)), x.clock.now()); await x.go(16); if (x.s.flow.held) { held1 = true; hid = hid || x.view.guide === false; } } assert.ok(held1 && hid, '拎起来、字退'); assert.equal(x.sent.length, 0, '没停手不掷');
  await calm(x, 500); assert.equal(x.sent.filter(q => q[1] === 'roll').length, 1); assert.equal(x.ears[x.ears.length - 1][1], false, '掷出去就不听'); await shakeIt(x); await x.until('done'); assert.equal(x.sent.length, 1); assert.equal(x.done[0][1].total, x.v.raw.mid.total); assert.equal(x.view.guide, false); x.free();
});
test('没摇够：骰子回手里，字回来，不发请求', async () => { const x = deal('mid-win'); await x.until('wait'); await calm(x, 1200); let up = false; for (let u = 0; u < 0.34; u += 0.016) { x.s.shake.feed(held(50, 0, 24 * sin(2 * PI * 3 * u)), x.clock.now()); await x.go(16); up = up || x.s.flow.held; } await calm(x, 1600); assert.ok(up); assert.equal(x.s.flow.held, false); assert.equal(x.view.guide, true); assert.equal(x.sent.length, 0); x.free(); });
test('手指按着：字退，摇不算，两样不抢；松手放回去字回来', async () => {
  const x = deal('mid-win'); await x.until('wait'); await calm(x, 1000); x.s.hand.down(x.s.die.at()); await x.go(32); assert.equal(x.view.guide, false); await shakeIt(x); assert.equal(x.sent.length, 0); x.s.hand.up(true); await x.go(32); assert.equal(x.view.guide, false, '先别急着出来'); await x.go(G.back[0]); assert.equal(x.view.guide, true); x.free();
  const y = deal('mid-win'); await y.until('wait'); await calm(y, 1000); for (let u = 0; u < 0.6; u += 0.016) { y.s.shake.feed(held(50, 0, 22 * sin(2 * PI * 3.5 * u)), y.clock.now()); await y.go(16); } assert.ok(y.s.flow.held); y.s.hand.down({ x: 100, y: 500 }); y.s.hand.move({ x: 200, y: 300 }); y.s.hand.up(false); assert.equal(y.sent.length, 0, '摇着的时候碰屏幕不算'); await calm(y, 500); assert.equal(y.sent.length, 1); y.free();
});
test('开局：两行大字读完才出；读完之前不听；一直没说也不干等；摇成过的一轮到就听', async () => {
  const x = deal('first-win'); await x.until('wait'); await x.go(2000); assert.ok(!x.view.guide); assert.equal(x.ears.length, 0); x.s.cue('guide', 'open'); await x.go(32); assert.equal(x.view.guide, true); assert.equal(x.ears.length, 0, '先出字'); await x.go(G.hear + 32); assert.equal(x.ears.length, 1); x.free();
  const y = deal('first-win'); await y.until('wait'); await y.go(G.late + 50); assert.equal(y.view.guide, true); y.free(); const z = deal('first-win', { known: true }); await z.until('wait'); await z.go(32); assert.equal(z.ears.length, 1); assert.ok(!z.view.guide); z.free();
});
test('问要不要再掷：不出、不听；再掷轮到你又出、又听', async () => { const x = deal('mid-again'); await x.until('wait'); await x.go(600); x.s.flow.cast([0, -1]); await x.until('ask'); await x.go(1500); assert.equal(x.view.guide, false); assert.equal(x.ears[x.ears.length - 1][1], false); await shakeIt(x); assert.equal(x.s.flow.st, 'ask'); x.s.flow.again(); await x.until('wait'); await x.go(100); assert.equal(x.view.guide, true); assert.equal(x.ears[x.ears.length - 1][1], true); await calm(x, 300); await shakeIt(x); await x.until('done'); assert.deepEqual(x.sent.map(q => q[1]), ['roll', 'reroll']); x.free(); });
test('切后台、按返回、拆掉：都不听了；回来再听', async () => {
  const x = deal('mid-win'), last = () => x.ears[x.ears.length - 1][1]; await x.until('wait'); await x.go(600); assert.equal(last(), true); x.s.stop(); assert.equal(last(), false); x.s.start(); await x.go(32); assert.equal(last(), true); x.s.back({ x: 100, y: 200, w: 24 }); assert.equal(last(), false); assert.equal(x.view.guide, false); await shakeIt(x); assert.equal(x.sent.length, 0); x.free();
  const y = deal('mid-win'); await y.until('wait'); await y.go(600); y.free(); assert.equal(y.ears[y.ears.length - 1][1], false);
});
test('停 4 秒再晃一次，最多两次；小手机和骰子一起晃，晃完都回原位；不能摇就换成往上划，没有小手机', async () => {
  const x = deal('mid-win'); await x.until('wait'); const at = []; let was = false, side = 0; const x0 = x.s.die.at().x; for (let t = 0; t < 14000; t += 16) { await x.go(16); const on = !!x.view.swing; if (on) side = Math.max(side, Math.abs(x.s.die.at().x - x0)); if (on && !was) at.push(t); was = on || (was && t - at[at.length - 1] < G.swing); } assert.equal(at.length, 2, at.join()); const gap = at[1] - at[0] - G.swing; assert.ok(gap > 3900 && gap < 4200, gap); assert.ok(side > 3, side); assert.equal(x.view.swing, ''); assert.ok(Math.abs(x.s.die.at().x - x0) < 0.5);
  x.s.shake.able(false); await x.go(32); assert.equal(x.view.guideText, SAY.swipe); assert.equal(x.view.phone, false); x.s.shake.able(true); await x.go(32); assert.equal(x.view.guideText, SAY.shake); x.free();
});
test('四种屏：那一句不压骰子、加成、气泡、箭头，不出屏', async () => {
  for (const [W, H, safe] of [[320, 568, 0], [390, 844, 34], [390, 867, 34], [390, 867, 0]]) for (const k of ['first-win', 'mid-win', 'mid-again', 'end-win']) for (const shake of [true, false]) {
    const x = deal(k, { W, H, safe, shake }); await x.until('wait'); x.s.cue('guide', 'open');
    for (let t = 0; t < 1900; t += 48) {
      await x.go(48); const mid = H - safe - (H < 620 ? 68 : 86), top = mid - 24, m = `${W}x${H} ${k} ${t}`, g = { t: top, b: top + 48, w: SAY[shake ? 'shake' : 'swipe'].length * (W < 350 ? 30 : 34) + (shake ? 52 : 0) }; assert.ok(g.w <= W - 48, m);
      for (const d of [x.s.die.at(), x.s.rival.at()]) assert.ok(d.y + d.r <= g.t, `${m} 骰子 ${d.y + d.r} / ${g.t}`); x.s.ui.list.rows.filter(q => q.on && x.view.whyOn).forEach(q => { assert.ok(q.top >= x.s.rival.at().y + x.s.rival.at().r, `${m} 加成高过它那颗的底`); const c = x.s.die.at(); assert.ok(Math.hypot(Math.max(0, q.left - c.x), Math.max(0, q.top - c.y, c.y - q.bottom)) >= c.r, `${m} 骰子压着加成`); assert.ok(q.bottom <= g.t, `${m} 加成压着那一句`); }); const b = x.s.ui.bub; if (b.on) assert.ok(b.y + b.h < g.t, m); assert.ok(x.pet.box().bottom < g.t, m);
    } x.free();
  }
});
test('手机晃了一两下骰子跳起来，这时往上甩照样掷出去，不用甩第二次；只点不划还是不算', async () => {
  const x = deal('mid-win'); await x.until('wait'); await calm(x, 1000); for (let u = 0; u < 0.34 && !x.s.flow.held; u += 0.016) { x.s.shake.feed(held(50, 0, 24 * sin(2 * PI * 3 * u)), x.clock.now()); await x.go(16); } assert.ok(x.s.flow.held, '晃得拎起来了');
  const c = x.s.die.at(); x.s.hand.down({ x: c.x, y: c.y + 80 }); x.s.hand.up(false); assert.equal(x.sent.length, 0, '点一下不算');
  x.s.hand.down({ x: c.x, y: c.y + 80 }); x.s.hand.move({ x: c.x, y: c.y }); x.s.hand.move({ x: c.x, y: c.y - 120 }); x.s.hand.up(false); assert.equal(x.s.flow.st, 'net'); assert.equal(x.sent.filter(q => q[1] === 'roll').length, 1); x.free();
});
