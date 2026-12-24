/* 掷骰那块地：圈被骰子脚下那一摊盖住、宠物比原图还亮的那一份。node --test run-ground/test/duel.test.js */
const test = require('node:test'), assert = require('node:assert/strict');
const { createFx } = require('../fx.js'), { theme } = require('../themes.js'), { view } = require('../../run-pet/space.js');
/* 记账的假画布：每张画了多少个点、贴了谁 */
function desk() {
  const all = [], make = (w, h) => { const c = { width: w, height: h, dots: 0, puts: [], getContext: () => x }, x = new Proxy({ globalAlpha: 1 }, { get: (o, k) => (k in o ? o[k] : k === 'createImageData' ? (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }) : /Gradient$/.test(k) ? () => ({ addColorStop(p, v) { c.stops = (c.stops || []).concat([[p, v]]); } }) : k === 'drawImage' ? im => { c.puts.push(im); } : k === 'fillRect' || k === 'fill' ? () => { c.dots++; } : () => {}), set: (o, k, v) => { o[k] = v; return true; } }); all.push(c); return c; };
  return { all, make };
}
const V = { ...view('duel', 390, 844) }, T = theme('stardust', 'red', 'duel') /* default 已经是场景图 */, at = (d, da) => ({ die: { X: 0, d }, pet: { X: -6, d: 40 }, dc: da ? [38, 38, 37] : null, da: da || 0 });
test('骰子脚下那一摊调过颜色时，圈越靠近骰子越淡；没调就是原来那样', () => {
  for (const da of [0, .94]) { const D = desk(), fx = createFx(D.make), c = D.make(390, 844); fx.ring({ X: 0, s: 130 + 20 }, .6); for (let i = 0; i < 12; i++) fx.step(.016, T); fx.low(c.getContext(), V, T, 1, { s: 130 }, 1, false, at(20, da)); if (!da) { assert.equal(c.stops, undefined); continue; } const a = c.stops.slice(0, 11).map(q => +q[1].split(',')[3].replace(')', '')); assert.ok(a[0] <= a[10] * .1 + .002, a.join()); assert.ok(a.every((v, i) => !i || v >= a[i - 1] - 1e-9), a.join()); }
});
test('灯收到骰子周围：四边压暗，地平线那一行一点不压，往下慢慢到底，看不见横线；位置没变就只贴图，走的时候还掉', () => {
  const { createPic } = require('../pic.js'), stops = [], fills = [], made = [], ctx = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'createLinearGradient' ? (...p) => { const g = { at: p, s: [] }; stops.push(g); return { addColorStop: (n, c) => g.s.push([n, +/([\d.]+)\)$/.exec(c)[1]]) }; } : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'fillRect' ? (...p) => fills.push(p) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  const p = createPic((w, h) => { const x = ctx(), c = { width: w, height: h, getContext: () => x }; made.push(c); return c; }), out = ctx(), put = []; out.drawImage = (...q) => put.push(q); const main = []; out.fillRect = (...q) => main.push(q);
  for (let i = 1; i <= 20; i++) p.gather(out, V, 180, 560, 60, i / 20, 1);
  assert.equal(main.length, 0, '不许直接往地上铺矩形'); assert.equal(put.length, 20); assert.equal(stops.length, 1, '只画一次'); assert.equal(put[0][2], V.hor); const g = stops[0]; assert.equal(g.at[1], 0); assert.ok(g.at[3] >= 120); assert.deepEqual(g.s[0], [0, 0]); assert.ok(g.s.every((q, i) => !i || q[1] >= g.s[i - 1][1] && q[1] - g.s[i - 1][1] < .4)); assert.equal(g.s[g.s.length - 1][1], 1);
  assert.ok(made[0].width * made[0].height < 12000); p.gather(out, V, 200, 560, 60, 1, 1); assert.equal(stops.length, 2); p.free(); assert.ok(made.every(c => c.width === 1 && c.height === 1));
});
