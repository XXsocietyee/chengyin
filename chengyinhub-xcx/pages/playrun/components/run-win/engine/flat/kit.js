/* 放图时输赢那些光要用的小图：一套颜色烤一次，之后只贴，不再建渐变。画布由外面给（make），这里不碰 wx。
   样子照 ../shaders.js 里 AIR_FS、SIL 的式子逐点算，颜色从 skin.js 来。 */
'use strict';
const MASK = require('../mask.js'), { clamp, sm } = require('../timeline.js');
const AIR = 128, PET = 96, SPAN = 6, { exp, max, hypot } = Math, KIT = new Map();
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/* f(横, 竖) → [r, g, b, 不透明度]，都是 0～1，颜色已经乘过不透明度；横竖都是 -1～1 */
function bake(make, w, h, f) {
  const cv = make(w, h), g = cv.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const c = f((x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1), a = clamp(max(c[3], c[0], c[1], c[2]), 0, 1); if (a > .003) { d[i] = c[0] / a * 255; d[i + 1] = c[1] / a * 255; d[i + 2] = c[2] / a * 255; d[i + 3] = a * 255; } }
  g.putImageData(im, 0, 0); return cv;
}
/* 宠物的轮廓，一个动作一格。没有切图的用两个椭圆 */
function outline(make, who, i) {
  const s = MASK.PETS[who] && MASK.PETS[who][i], N = MASK.N; if (!s) return bake(make, PET, PET, (x, y) => { const u = x * .75, v = .75 - y * .75 - .1, r = Math.min(hypot(u / .5, (v - .36) / .4), hypot(u / .34, (v - .7) / .3)); return [0, 0, 0, 1 - sm(.86, 1.06, r)]; });
  const v = new Float32Array(N * N), of = c => (c > 96 ? c - 71 : c > 64 ? c - 65 : c > 47 ? c + 4 : c === 43 ? 62 : 63); let p = 0; for (let j = 0; j < s.length; j++) { const c = of(s.charCodeAt(j)); for (let m = c & 15; m >= 0; m--) v[p++] = (c >> 4) / 3; }
  const at = (x, y) => v[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
  return bake(make, PET, PET, (x, y) => { const u = (x + 1) / 2 * N - .5, w = (y + 1) / 2 * N - .5, a = Math.floor(u), b = Math.floor(w), p = u - a, q = w - b; return [0, 0, 0, sm(.42, .8, (at(a, b) * (1 - p) + at(a + 1, b) * p) * (1 - q) + (at(a, b + 1) * (1 - p) + at(a + 1, b + 1) * p) * q)]; });
}
/* skin 是 lightOf() 给的，颜色都换成 0～1 */
function kitOf(make, key, S, who) {
  let q = KIT.get(key); if (q) { q.use++; return q; } const pics = new Map();
  const pic = (id, f) => { if (!pics.has(id)) pics.set(id, f()); return pics.get(id); }, tone = gold => (gold ? S.gold : [S.a, S.f]);
  q = { use: 1, get size() { return pics.size; },
    /* 骰子周围的光晕：hollow 中间是空的，不盖数字；veil 放开那一下满屏的光 */
    air: (kind, gold) => pic(kind + !!gold, () => { const [A, F] = tone(gold), T = mix(A, F, .25); return bake(make, AIR, AIR, (x, y) => { const r = hypot(x, y), e = 1 - sm(.8, 1, r), n = r * SPAN; const v = kind === 'veil' ? exp(-r * 3.45) * e : (.62 * exp(-n * n * .9) + .3 * exp(-n * .85)) * e * (kind === 'hollow' ? .16 + .84 * sm(.55, 1.05, n) : 1); return (kind === 'veil' ? T : A).map(c => c * v).concat(0); }); }),
    puff: c => pic('puff' + c, () => bake(make, 24, 24, (x, y) => { const d = hypot(x, y), a = d < .35 ? 1 - .45 * d / .35 : .55 * (1 - clamp((d - .35) / .65, 0, 1)); return c.map(v => v * a).concat(a); })),
    pet: i => pic('pet' + i, () => outline(make, who, i)),
    /* 每帧要改的两小块：光图，和宠物身上那块 */
    pad: (id, w, h) => pic(id + w + 'x' + h, () => { const cv = make(w, h), g = cv.getContext('2d'); return { cv, g, w, h, im: g.createImageData(w, h) }; }),
    warm() { ['full', 'hollow', 'veil'].forEach(k => q.air(k)); MASK.CELLS.forEach((c, i) => q.pet(i)); return q; },
    drop() { if (--q.use) return; KIT.delete(key); pics.forEach(p => { const c = p.cv || p; c.width = c.height = 1; }); pics.clear(); } };
  KIT.set(key, q); return q;
}
module.exports = { kitOf, bake, mix, SPAN, KIT };
