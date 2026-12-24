/* 收场：台上那只走到右下角、变小，同一屏从头到尾只有一只。宠物用真的 run-ground/scene.js，画布记下每一格画了几只、画在哪 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { shell } = require('./shell.js'), { createScene } = require('../../run-ground/scene.js'), { CLIP } = require('../../run-pet/clips.js'), { sizeOf } = require('../../run-pet/pets.js'), { HAND } = require('../engine/ease.js');
const CORNER = { x: 325, bottom: 826, h: 90 }, W = 390, H = 844, SHEET = { width: 2880, height: 1524 };
/* 二维画布：只认宠物那几张图的 drawImage，按当时的变换算出脚在哪、多高 */
function pad(log) {
  let m = [1, 0, 0, 1, 0, 0]; const back = [], mul = (a, b, c, d, e, f) => { const n = m; m = [n[0] * a + n[2] * b, n[1] * a + n[3] * b, n[0] * c + n[2] * d, n[1] * c + n[3] * d, n[0] * e + n[2] * f + n[4], n[1] * e + n[3] * f + n[5]]; };
  return new Proxy({ canvas: {}, setTransform: (...a) => { m = a; }, save: () => back.push(m), restore: () => { m = back.pop() || m; }, translate: (x, y) => mul(1, 0, 0, 1, x, y), scale: (x, y) => mul(x, 0, 0, y, 0, 0), clearRect: () => log.push('new'), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }), measureText: () => ({ width: 10 }),
    drawImage: (im, ...a) => { if (!im || !im.pet || a.length !== 8) return; const [, , , , x, y, w, h] = a; log.push({ x: m[0] * (x + w / 2) + m[4], y: m[3] * (y + h * 470 / 508) + m[5], tall: m[3] * h * 330 / 508 }); } }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
}
function ground(who) {
  const log = [], sheets = { keep() {}, ready: () => true, failed: () => false, clear() {}, get: n => (CLIP[n] ? { ...SHEET, pet: n } : null) }, make = (w, h) => { const c = { width: w, height: h }; c.getContext = () => pad([]); return c; };
  const T = { now: () => Date.now() }, s = createScene({ base: T.now, W, H, pet: who, look: 'survival', pal: 'default', mode: 'duel', data: { tall: 533 }, scale: 1, make, sheets: () => sheets, onView() {}, emit() {} }); s.setScale(1);
  const g = { _s: s, _cv: {}, _ctx: pad(log), _f: { top: 0, h: H, k: 1 }, _w: W, _h: H, log, rests: [], rest(on) { g.rests.push(!!on); }, _frame() { if (!s.frame()) return; g._ctx.setTransform(1, 0, 0, 1, 0, 0); g._ctx.clearRect(0, 0, W, H); s.paint(g._ctx); }, say() {}, hush() {} };
  ['act', 'pose', 'put', 'shade', 'hop', 'squash', 'lean', 'glow', 'ripple', 'raise', 'at', 'box'].forEach(k => { g[k] = (...a) => s[k](...a); }); return g;
}
/* 最后一格里画在屏上的那几只 */
const seen = g => { const i = g.log.lastIndexOf('new'); return g.log.slice(i + 1).filter(p => p.x > -80 && p.x < W + 80); };
const WALK = {
  等你扔: async s => { await s.until('wait'); await s.go(900); }, 滚着: async s => { await s.until('wait'); s.c.onCast(); await s.go(300); },
  赢了: async s => { await s.until('wait'); s.c.onCast(); const a = s.of('act').slice(-1)[0]; s.set({ run: s.v.act(a.type, a.payload) }); await s.until('show'); await s.go(900); }
};
for (const [name, go] of Object.entries(WALK)) test(name + '按返回：走的每一格只有一只，走到时和右下角那只对得上', async () => {
  const g = ground('peng'), s = shell({ name: 'mid-win', pet: g, props: { data: { kind: 'mid' } } }), c = s.c; try {
    await go(s); g._frame(); const b = g.box(), n = s.of('cue').length; s.set({ data: { kind: 'mid', back: true, corner: CORNER } }); assert.equal(c.data.walk, true); let t = 0, last = null, first = null;
    while (s.of('cue').length === n && t < 900) { await s.go(16); t += 16; const p = seen(g); assert.equal(p.length, 1, t + ' 毫秒画了 ' + p.length + ' 只'); first = first || p[0]; if (last) assert.ok(p[0].tall <= last.tall + .5 && p[0].x >= last.x - .5, '只往右下走、只变小 ' + t + JSON.stringify([last, p[0]])); last = p[0]; }
    assert.ok(Math.abs(t - HAND) <= 32, '走了 ' + t); assert.ok(Math.abs(first.x - b.x) < 4 && Math.abs(first.y - b.bottom) < 4, '从站的地方起步'); assert.deepEqual(s.of('cue').slice(-1)[0], { who: 'page', do: 'home', args: [] });
    assert.ok(Math.abs(last.x - CORNER.x) < 1 && Math.abs(last.y - CORNER.bottom) < 1 && Math.abs(last.tall - CORNER.h / sizeOf('peng').top) < 1, JSON.stringify(last)); await s.go(200); assert.ok(!c._s); assert.equal(s.of('cue').length, n + 1); assert.equal(s.left(), 0); s.detach();
  } finally { s.w.end(); }
});
test('没给右下角那只在哪、减弱动态：不走，跟着这一屏淡掉；晚一点才给也能从站的地方走', async () => {
  for (const [q, reduced] of [[undefined, false], [CORNER, true]]) { const g = ground('mian'), s = shell({ name: 'mid-win', pet: g, props: { data: { kind: 'mid' }, reduced } }); try { await s.until('wait'); await s.go(400); g._frame(); s.set({ data: { kind: 'mid', back: true, corner: q } }); await s.go(16); assert.equal(s.c.data.walk, false); await s.go(800); assert.ok(!s.c._s); assert.equal(s.of('cue').length, 0); s.detach(); } finally { s.w.end(); } }
  const g = ground('mian'), s = shell({ name: 'mid-win', pet: g, props: { data: { kind: 'mid' } } }); try { await s.until('wait'); await s.go(400); s.set({ data: { kind: 'mid', back: true } }); await s.go(240); g._frame(); s.set({ data: { kind: 'mid', back: true, corner: CORNER } }); assert.equal(s.c.data.walk, true); await s.go(HAND - 40); assert.ok(s.c._s, '还在走'); await s.go(72); assert.equal(s.of('cue').length, 1); await s.go(200); assert.ok(!s.c._s); assert.equal(s.left(), 0); s.detach(); } finally { s.w.end(); }
});
test('走到一半又点开、连着按返回：不留下两只，也不会一只都没有', async () => {
  const g = ground('peng'), s = shell({ name: 'mid-win', pet: g, props: { data: { kind: 'mid' } } }), c = s.c; try {
    await s.until('wait'); await s.go(400); g._frame(); s.set({ data: { kind: 'mid', back: true, corner: CORNER } }); await s.go(200); s.set({ data: { kind: 'mid', back: true, corner: { ...CORNER, x: 300 } } }); await s.go(16); assert.equal(seen(g).length, 1); s.set({ data: { kind: 'mid' } }); await s.go(50); assert.ok(c._s, '又开起来了'); assert.equal(c.data.back, false); assert.equal(c.data.walk, false); await s.until('wait'); assert.equal(c._s.flow.st, 'wait'); assert.equal(s.of('cue').length, 0); s.detach(); assert.equal(s.left(), 0);
  } finally { s.w.end(); }
});
