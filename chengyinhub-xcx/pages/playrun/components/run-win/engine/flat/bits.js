/* 碎的：掷出 20 的二十片光，和扬起来的尘、雪。位置照 ../shaders.js 的 FAN_FS、DUST_VS；一片一片合成几笔填，不一片一次。 */
'use strict';
const { H, reach } = require('./field.js'), { mix } = require('./kit.js');
const { exp, max, min, sin, cos, PI, sqrt } = Math, css = c => `rgb(${c.map(v => Math.round(min(1, max(0, v)) * 255)).join()})`;
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* 二十个面，一面一片，从骰子里推出去 */
function drawFan(g, k, W, die, u, cA, cF, pen) {
  const sets = [[], []], b = u.beams; for (let m = 0; m < 20; m++) {
    const h = H(m, 2), h2 = H(m, 7), h3 = H(m, 12), a = (m + .5 - u.spin) / 20 * 2 * PI, x = m * .618 + h * .2, ro = W * (.26 + .92 * (x - Math.floor(x))) * (1 - exp(-b * (2.6 + 2.2 * h2))), sz = 2 * (ro * .105 * (.75 + .5 * h3) + 1), r = a - (h2 - .5) * (1 + b * 1.4) + PI;
    sets[h3 > .5 ? 1 : 0].push([die.x + cos(a) * ro, die.y - sin(a) * ro, sz, r]);
  }
  const path = L => { g.beginPath(); L.forEach(([x, y, s, r]) => { for (let i = 0; i < 3; i++) g[i ? 'lineTo' : 'moveTo'](x + cos(r + i * 2 * PI / 3) * s, y - sin(r + i * 2 * PI / 3) * s); g.closePath(); }); }, z = a => { g.globalAlpha = min(1, a * u.glo); pen.n++; }, line = (w, a) => { g.lineWidth = w; z(a); g.stroke(); };
  g.save(); g.lineJoin = 'round'; if (k === 1) { path(sets[0].concat(sets[1])); g.strokeStyle = 'rgb(0,0,0)'; line(7, .16); } /* ds-ok 纸片的影子 */
  g.globalCompositeOperation = 'lighter'; sets.forEach((L, i) => {
    path(L); g.fillStyle = g.strokeStyle = css(mix(cA, cF, i ? .45 : .25)); if (k === 3) { line(8, .2); line(2.4, .95); return; }
    if (k === 0) { z(.08); g.fill(); g.setLineDash([2, 4]); line(3.4, .95); g.setLineDash([]); return; } z(k === 1 ? .4 : .42); g.fill(); });
  g.restore();
}
/* 尘（星尘）、雪（末世）。原来 900 和 620 粒，这里留一半，撒的位置一样 */
function dustOf(k) {
  if (k !== 0 && k !== 2) return null; const n = k ? 620 : 900, r = rng(20 + k), L = [];
  for (let i = 0; i < n; i++) { const a = r() * PI * 2, y = k ? 0 : r() * 2 - 1, c = sqrt(1 - y * y), q = [k ? Math.pow(r(), 1.5) : .25 + .75 * sqrt(r()), r(), r(), r()]; if (i % 2 === 0) L.push([cos(a) * c, y, sin(a) * c, ...q]); } return L;
}
function drawDust(g, k, L, view, A, t, amp, dice, cA, cF, pen) {
  const cz = -(view.dz || 0), cx = view.dx || 0, sets = [[], [], []];
  for (const [dx, dy, dz, a, b, c, d] of L) {
    let x, y, z, o, s;
    if (k === 2) { const r = 3 + a * 46, e = t - reach(r) - b * .05, v = (4 + 7 * c) * (1 - a * .35), q = r + (1.5 + 3 * d) * max(e, 0); if (e <= 0) continue; y = .1 + v * e - 6.5 * e * e; if (y < 0) continue; x = A[0] + dx * q; z = A[2] + dz * q; o = min(1, e / .05) * .95; s = .34 + .5 * d; }
    else { const e = 1 - exp(-t * (1.6 + 2.6 * b)), q = 2 + 34 * a * e; x = A[0] + dx * q + sin(t * .5 + d * 6) * .15 * t; y = A[1] + dy * q + cos(t * .4 + c * 6) * .15 * t; z = A[2] + dz * q; o = min(1, t / .04) * (.42 + .58 * exp(-t * 1.4)) * (.45 + .55 * sin(d * 9 + t * 5)); s = .16 + .42 * c * c; }
    const D = cz - z; if (D < 1) continue; const X = view.W / 2 + (x - cx) * view.f / D, Y = view.hz + (9.6 - y) * view.f / D; if (X < -6 || X > view.W + 6 || Y < -6 || Y > view.H + 6) continue; if (D < 4) o *= .25;
    if (dice.some(q => q && D > q.d && Math.hypot(X - q.x, Y - q.y) < q.r * .95)) continue; o *= amp; if (o < .06) continue; sets[o > .6 ? 2 : o > .3 ? 1 : 0].push(X, Y, min(13, max(1.5, s * view.f / D)) * (k === 2 ? .72 : .58));
  }
  g.save(); g.globalCompositeOperation = 'lighter'; sets.forEach((q, i) => { if (!q.length) return; g.beginPath(); for (let j = 0; j < q.length; j += 3) { const s = q[j + 2]; if (s < 3) g.rect(q[j] - s / 2, q[j + 1] - s / 2, s, s); else { g.moveTo(q[j] + s / 2, q[j + 1]); g.arc(q[j], q[j + 1], s / 2, 0, 7); } } g.fillStyle = css(k === 2 ? cF : mix(cA, cF, .3)); g.globalAlpha = [.18, .42, .8][i]; g.fill(); pen.n++; }); g.restore();
}
module.exports = { drawFan, dustOf, drawDust, rng };
