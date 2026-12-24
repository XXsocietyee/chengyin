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
