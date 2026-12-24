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
/* 取骰子身上九点的中间值。这几点常落在数字边上，清晰度不一样读到的就不一样，城市会从提亮变成压暗。
   网页在手机上一个像素画两格，这里的画布没那么细，所以读之前把骰子单独按两格画一遍（paint），挪到画布正中读。
   它身上的光一直在闪，网页读到哪一格全凭运气；这里错开九个时刻各读一次取中间，落在网页最常见的那一档 */
const FINE = 2, TIMES = 9;
function readDie(gl, view, at, paint) {
  const ox = Math.round(gl.drawingBufferWidth / 2 - at.x * FINE), oy = Math.round(gl.drawingBufferHeight / 2 - (view.H - at.y) * FINE); gl.viewport(ox, oy, view.W * FINE, view.H * FINE); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); paint();
  const b = new Uint8Array(4), v = [], u = at.u || at.r / 2.05;   // 点撒在正中一个世界单位里。u：骰子那么远的地方一个世界单位有几个像素，照网页按深度算，不按斜着的距离
  /* 九点一次读回来：一点一点读，每读一下显卡都要停下来等 */
  const P = SPOT.map(([x, y]) => [Math.round((at.x + x * u) * FINE) + ox, Math.round((view.H - at.y + y * u) * FINE) + oy]), X = P.map(p => p[0]), Y = P.map(p => p[1]), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0 + 1, h = Math.max(...Y) - y0 + 1, a = new Uint8Array(w * h * 4); gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
  for (const [x, y] of P) { const i = ((y - y0) * w + x - x0) * 4; for (let j = 0; j < 4; j++) b[j] = a[i + j]; if (b[3] > 200) v.push(lum(b)); }
  v.sort((a, c) => a - c); return v.length > 4 ? v[v.length >> 1] : null;
}
function createLamp({ pet, ground, still }) {
  const me = {}, foe = {}; let py = 0, dn = 0; let da = 0, to = 0, tint = null, n = 0, i = 0, all = [], done = false, was = '';
  const follow = (q, p, e) => { if (q.x === undefined) { q.x = p.x; q.d = p.d; } q.x += (p.x - q.x) * e; q.d += (p.d - q.d) * e; };
  return {
    /* 挂在骰子画完以后；ready：骰子停在手边、没人碰 */
    /* 返回真：为了读，画布上的东西擦掉了，整张再画一遍。slow：上面盖着、不怕多画，一格只读一个时刻，不挤在一格里卡一下 */
    probe(gl, view, at, ready, paint, slow) { if (done || !ready) { if (!ready) { n = i = 0; all = []; } return false; } if (++n < 12) return false; do { const v = readDie(gl, view, at, () => paint(i * 3.7)); if (v !== null) all.push(v); } while (++i < TIMES && !slow); if (i < TIMES) return true; done = true; const d = all.length ? all.sort((a, b) => a - b)[all.length >> 1] : null; if (d === null) return true; const w = under(ground, d); to = w.a; tint = w.c.map(Math.round); return true; },
    step(dt, die, body) {
      const e = still ? 1 : 1 - Math.exp(-dt * 6); follow(me, { x: die.x, d: -die.z }, e); follow(foe, body, 1); da += (to - da) * e; if (Math.abs(to - da) < 0.01) da = to;
      const k = [me.x * 8, me.d * 8, foe.x * 8, foe.d * 8, da * 20].map(Math.round).join(); if (k === was) return; was = k;
      const q = { die: pet.toGround(me.d, me.x), pet: pet.toGround(foe.d, foe.x) }; if (tint) { q.dc = tint; q.da = Math.round(da * 100) / 100; } pet.glow(q);
    },
    get read() { return done; }, off() { done = true; to = 0; },   // 骰子没了，脚下调过的那一摊也收掉
    get tint() { return tint && da ? { c: tint, a: da } : null; },
    /* 骰子磕到地：每帧量它往下掉多快，正掉着忽然不掉了就是磕着了，荡一圈，多快多亮。照 stage.js:82，不用滚动那边报的力气，那个大一倍多。on：正在滚 */
    fall(dt, p, on) {
      const v = (py - p.y) / Math.max(dt, 0.008); if (on && !still && dn > 2.5 && v <= 0) pet.ripple(Object.assign({ v: Math.max(0.25, Math.min(1, dn / 24)) }, pet.toGround(-p.z, p.x))); dn = on && v > 0 ? v : 0; py = p.y;
    }
  };
}
module.exports = { createLamp, under, lum };
