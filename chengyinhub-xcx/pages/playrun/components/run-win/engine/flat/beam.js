/* 两颗之间那条光，没有 WebGL 时用二维画布画。一整条，宽窄和颜色照 ../shaders.js 的 STEP_FS：细线打底，走到的那截变宽变亮，差的那截变红，外面一层淡光。
   一层就是一个首尾收尖的长条，一笔填满，中间断不开；光晕、光头的白用几层套着叠。数组开演时开好，每帧只改数。 */
'use strict';
const { clamp, sm } = require('../timeline.js'), HALF = 10, GLOW = [.62, .07, .48, .13, .36, .18], HOT = [1.55, 1.9, 2.4, 2.94, 3.4, 4.16];   // 半宽几像素；光晕每层多宽、多实；光头往后几点还白着（走过去的、倒着流的）
const css = c => 'rgb(' + c.map(v => Math.round(clamp(v, 0, 1) * 255)).join() + ')', mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/* way 是 win.js 的 road()；need 要够到几；tone [亮处, 本色]；gold 金的那一套；miss、line 差的那截、细线的颜色；pale 地是浅的 */
function beamOf(way, need, S) {
  const { dots, N } = way, X = new Float32Array(N + 2), Y = new Float32Array(N + 2), steps = S.marksOn ? Math.max(N, need * 8) : N, L = new Float32Array(4 * steps + 16), P = [0, 0, 0, 0], ink = [S.tone, S.gold].map(([a, f]) => [css(S.pale ? f.map(v => v * .3) : mix(a, f, .18)), css(f)]), miss = css(S.miss), line = css(S.line), dim = S.pale ? .2 : 1;
  /* 走了 n 点的地方在屏幕上哪儿、朝哪边 */
  const at = n => { const q = n / need * N, i = clamp(Math.floor(q), 0, N - 1), u = q - i, dx = X[i + 1] - X[i], dy = Y[i + 1] - Y[i], ex = X[i + 2 > N + 1 ? N + 1 : i + 2] - X[i + 1], ey = Y[i + 2 > N + 1 ? N + 1 : i + 2] - Y[i + 1], a = dx + (ex - dx) * u, b = dy + (ey - dy) * u, l = Math.hypot(a, b) || 1; P[0] = X[i] + dx * u; P[1] = Y[i] + dy * u; P[2] = -b / l; P[3] = a / l; };
  const cap = n => sm(0, .5, n) * sm(0, .5, need - n);
  let m = 0, wide = 0, hi = null, lo = null;
  const add = n => { at(n); const bead = S.marksOn && wide >= .16 * HALF && wide <= .27 * HALF ? sm(.15, 1, -Math.cos(2 * Math.PI * n)) : 0;
    const z = (wide + bead * (.36 * HALF - wide)) * cap(n) * (hi === null ? 1 : sm(0, 1.1, hi - n)) * (lo === null ? 1 : sm(0, 1.1, n - lo)); L[m++] = P[0] + P[2] * z; L[m++] = P[1] + P[3] * z; L[m++] = P[0] - P[2] * z; L[m++] = P[1] - P[3] * z; };
  /* 从走了 a 点到走了 b 点的一条：w 半宽；h、l 走到、倒流到哪儿，不是 null 就在那一头慢慢收窄 */
  function strip(g, pen, a, b, w, c, al, h, l) {
    a = clamp(a, 0, need); b = clamp(b, 0, need); if (b - a < .01 || al < .004) return; m = 0; wide = w * HALF; hi = h; lo = l;
    add(a); for (let i = Math.floor(a / need * steps) + 1; i < b / need * steps; i++) add(i / steps * need); add(b);
    g.beginPath(); g.moveTo(L[0], L[1]); for (let i = 4; i < m; i += 4) g.lineTo(L[i], L[i + 1]); for (let i = m - 4; i >= 0; i -= 4) g.lineTo(L[i + 2], L[i + 3]); g.closePath(); g.fillStyle = c; g.globalAlpha = Math.min(1, al); g.fill(); pen.n++;
  }
  /* 亮着的一截：back 为真是从它那颗倒着流回来的 */
  function lit(g, pen, u, gold, a, b, back) {
    const [core, glow] = ink[gold ? 1 : 0], hi = back ? null : b, lo = back ? a : null, k = u.bright * dim * u.op, j = back ? 1 : 0;
    for (let i = 0; i < 6; i += 2) { strip(g, pen, a, b, GLOW[i], glow, GLOW[i + 1] * k * .3, hi, lo); strip(g, pen, back ? a : b - 3.4, back ? a + 3.4 : b, GLOW[i], glow, GLOW[i + 1] * k * .4, hi, lo); }
    strip(g, pen, a, b, .27, core, u.op, hi, lo); if (S.pale) return; if (u.bright < 1) strip(g, pen, a, b, .27, 'rgb(0,0,0)', .38 * (1 - u.bright) * u.op, hi, lo); /* ds-ok 压暗 */
    for (let i = j; i < 6; i += 2) strip(g, pen, back ? a : b - 1 - HOT[i], back ? a + HOT[i] : b, .27, 'rgb(255,255,255)', .14 * u.bright * u.op, hi, lo); /* ds-ok 光头的白 */
  }
  return (g, v, u, pen, gold) => {
    for (let i = 0; i <= N + 1; i++) { const d = dots[i], z = v.f / Math.max(1, -d[2] - (v.dz || 0)); X[i] = v.W / 2 + (d[0] - (v.dx || 0)) * z; Y[i] = v.hz + (9.6 - d[1]) * z; }
    const from = need - u.bk, red = u.tot < need ? u.ember : 0; strip(g, pen, 0, need, .075, line, .34 * u.op, null, null);
    if (red > 0) { strip(g, pen, u.tot, need, .5, miss, .12 * red * dim * u.op, null, null); strip(g, pen, u.tot, need, .34, miss, .16 * red * dim * u.op, null, null); strip(g, pen, u.tot, need, .075 + .095 * red, miss, red * u.op, null, null); }
    if (u.head > 0) lit(g, pen, u, gold, 0, u.head, false); if (u.bk > 0) lit(g, pen, u, gold, from, need, true);
  };
}
module.exports = { beamOf, HALF };
