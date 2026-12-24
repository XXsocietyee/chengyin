/* 掷骰那块地：星点跟着灯重画、圈被骰子脚下那一摊盖住、宠物比原图还亮的那一份。node --test run-ground/test/duel.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const { create } = require('../ground.js'), { createFx } = require('../fx.js'), { theme } = require('../themes.js'), { view } = require('../../run-pet/space.js');
/* 记账的假画布：每张画了多少个点、贴了谁 */
function desk() {
  const all = [], make = (w, h) => { const c = { width: w, height: h, dots: 0, puts: [], getContext: () => x }, x = new Proxy({ globalAlpha: 1 }, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' ? (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }) : /Gradient$/.test(k) ? () => ({ addColorStop(p, v) { c.stops = (c.stops || []).concat([[p, v]]); } }) : k === 'drawImage' ? im => { c.puts.push(im); } : k === 'fillRect' || k === 'fill' ? () => { c.dots++; } : () => {}), set: (o, k, v) => { o[k] = v; return true; } }); all.push(c); return c; };
  return { all, make };
}
const V = { ...view('duel', 390, 844) }, T = theme('stardust', 'red', 'duel') /* default 已经是场景图 */, at = (d, da) => ({ die: { X: 0, d }, pet: { X: -6, d: 40 }, dc: da ? [38, 38, 37] : null, da: da || 0 });
function star(still) {
  const D = desk(), g = create(D.make), out = D.make(390, 844), x = out.getContext(); g.prepare(V, T, 1); while (!g.work(50)); let t = 0; const big = D.all[1];
  return { D, g, out, big, go(ms, L) { let most = 0; for (let i = 0; i < ms; i += 16) { t += .016; const n = D.all.reduce((s, c) => s + (c === out ? 0 : c.dots), 0); out.puts = []; g.paintGround(x, V, T, t, { light: typeof L === 'function' ? L(i) : L, still }); most = Math.max(most, D.all.reduce((s, c) => s + (c === out ? 0 : c.dots), 0) - n); } return most; } };
}
test('灯停稳以后星点按新地方重画一遍，分三帧画；灯还在动、停着没动都不画', () => {
  const s = star(); s.go(400, at(14.4)); assert.equal(s.go(400, at(14.4)), 0, '没挪不重画'); const n0 = s.D.all.length;
  assert.equal(s.go(600, i => at(15 + i / 40)), 0, '还在动就不画'); const live = () => s.D.all.filter(c => c.width === s.big.width && c.height === s.big.height && c !== s.out && c.width > 1);
  assert.ok(s.go(500, at(30)) > 0, '停稳了要画'); assert.equal(s.go(600, at(30)), 0, '只画一遍'); assert.ok(s.D.all.length > n0); assert.equal(s.big.width, 1, '旧的那张还回去'); assert.ok(live().length <= 2, '一张星点一张合好的，剩 ' + live().length);
});
test('减弱动态：灯一挪就一次画完，不淡', () => { const s = star(true); s.go(32, at(14.4)); assert.ok(s.go(16, at(30)) > 0); assert.equal(s.big.width, 1); s.g.free(); assert.ok(s.D.all.filter(c => c !== s.out).every(c => c.width === 1), '全还回去'); });
test('骰子脚下那一摊调过颜色时，圈越靠近骰子越淡；没调就是原来那样', () => {
  for (const da of [0, .94]) { const D = desk(), fx = createFx(D.make), c = D.make(390, 844); fx.ring({ X: 0, s: 130 + 20 }, .6); for (let i = 0; i < 12; i++) fx.step(.016, T); fx.low(c.getContext(), V, T, 1, { s: 130 }, 1, false, at(20, da)); if (!da) { assert.equal(c.stops, undefined); continue; } const a = c.stops.slice(0, 11).map(q => +q[1].split(',')[3].replace(')', '')); assert.ok(a[0] <= a[10] * .1 + .002, a.join()); assert.ok(a.every((v, i) => !i || v >= a[i - 1] - 1e-9), a.join()); }
});
