/* 骰子和宠物脚下的那摊光，照在下面那块画布的地上（run-ground 的 glow、ripple）。
   骰子要是和地一样亮就看不出轮廓：等它停在手边，读一次它在画面上到底多亮，把脚下那摊往亮或往暗挪到差开为止。照原型 stage.js 的 under、look1。 */
'use strict';
const lum = c => { const f = v => { v /= 255; return v <= 0.04 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), con = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const reach = (c, to, ok) => { for (let t = 0; t < 1; t += 0.02) { const q = mix(c, to, t); if (ok(lum(q))) return q; } return to; };
/* g：{low 地, lit 光, pool 光多亮}；d 骰子的亮度 → 脚下那摊要变成什么颜色、多实 */
function under(g, d) {
  const g0 = mix(g.low, g.lit, g.pool), b = lum(g0), R = 1.95; if (con(d, b) >= 1.75) return { a: 0, c: g0 };
  const dn = (d + 0.05) / R - 0.05, up = (d + 0.05) * R - 0.05, dark = dn > 0.003 && (b <= d || up > 0.9 || b - dn < up - b);
  return { a: 0.94, c: dark ? reach(g0, [0, 0, 0], v => v <= dn) : reach(g0, g.lit, v => v >= up) };
}
const SPOT = [[-0.7, 0.1], [0.7, 0.1], [-0.4, 0.8], [0.4, 0.8], [0, -0.8], [-0.6, -0.5], [0.6, -0.5], [0, 0.3], [0, 0]];
function readDie(gl, view, at) { // 刚画完就读，取身上九点的中间值
  const kx = gl.drawingBufferWidth / view.W, ky = gl.drawingBufferHeight / view.H, b = new Uint8Array(4), v = [], u = at.u || at.r / 2.05;   // 点撒在正中一个世界单位里。u：骰子那么远的地方一个世界单位有几个像素，照网页按深度算，不按斜着的距离
  for (const [x, y] of SPOT) { b[3] = 0; gl.readPixels(Math.round((at.x + x * u) * kx), Math.round((view.H - at.y + y * u) * ky), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); if (b[3] > 200) v.push(lum(b)); }
  v.sort((a, c) => a - c); return v.length > 4 ? v[v.length >> 1] : null;
}
function createLamp({ pet, ground, still }) {
  const me = {}, foe = {}; let da = 0, to = 0, tint = null, n = 0, done = false, was = '';
  const follow = (q, p, e) => { if (q.x === undefined) { q.x = p.x; q.d = p.d; } q.x += (p.x - q.x) * e; q.d += (p.d - q.d) * e; };
  return {
    /* 挂在骰子画完以后；ready：骰子停在手边、没人碰 */
    probe(gl, view, at, ready) { if (done || !ready) { if (!ready) n = 0; return; } if (++n < 12) return; done = true; const d = readDie(gl, view, at); if (d === null) return; const w = under(ground, d); to = w.a; tint = w.c.map(Math.round); },
    step(dt, die, body) {
      const e = still ? 1 : 1 - Math.exp(-dt * 6); follow(me, { x: die.x, d: -die.z }, e); follow(foe, body, 1); da += (to - da) * e; if (Math.abs(to - da) < 0.01) da = to;
      const k = [me.x * 8, me.d * 8, foe.x * 8, foe.d * 8, da * 20].map(Math.round).join(); if (k === was) return; was = k;
      const q = { die: pet.toGround(me.d, me.x), pet: pet.toGround(foe.d, foe.x) }; if (tint) { q.dc = tint; q.da = Math.round(da * 100) / 100; } pet.glow(q);
    },
    get tint() { return tint && da ? { c: tint, a: da } : null; },
    hit(p, v) { if (!still) pet.ripple(Object.assign({ v: Math.max(0.25, Math.min(1, v)) }, pet.toGround(-p.z, p.x))); }
  };
}
module.exports = { createLamp, under, lum };
