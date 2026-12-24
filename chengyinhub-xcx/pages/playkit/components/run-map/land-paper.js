'use strict';
/* 照 land-paper.js 的 bake。改动只有：颜色和画布由外面给，切成几条画；没有站名那一行，所以底下不压暗 */
const { clamp, rng, kit } = require('./land.js');
const {mx, css, noise, field, dist, iso, segs, sheet, wash} = kit;
function bake(v) { const T = v; const C = v.tint;
    const N = noise(T.seed ^ 0x51a7), g = 2, f = field(v, g, 40), {w, F} = f, {W, H} = v, n = F.length, thr = .3, A = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i % w * g, y = (i / w | 0) * g; const u = F[i] * (1 + (N.fbm(x / 38, y / 38) - .5) * 2.2); A[i] = Math.max(u, F[i] > .5 ? thr + (F[i] - .5) * .9 + .02 : 0); }
    const out = dist(f, i => A[i] > thr), inn = dist(f, i => A[i] <= thr), coast = iso(f, A, thr), rings = [3.6, 7.6, 12.2, 17.6, 24, 31.5, 40.5, 51.5].map(d => iso(f, out, d));
    const deep = C.lt ? C.ink : mx(C.ink, C.bg, .1), white = [255, 252, 242], sea = mx([74, 122, 120], C.ink, C.lt ? .1 : .15);
    const one = lit => {
      const [e, x] = sheet(v), r = rng(T.seed + 11), pa = lit ? mx(C.bg, C.lt ? white : C.ink, C.lt ? .34 : .07) : C.bg;
      x.fillStyle = css(pa); x.fillRect(0, 0, W, H);
      const land = lit ? mx(C.acc, [226, 158, 74], C.lt ? .62 : .35) : mx(C.acc2, C.bg, .25);
      wash(x, v, f, (i, X, Y) => {
        const m = N.fbm(X / 90 + 9, Y / 90 + 31), s = N.fbm(X / 22 + 50, Y / 22 + 7);
        if (A[i] > thr) { const d = inn[i]; return [...land, clamp((lit ? .2 : .07) + Math.exp(-d / 4.5) * (lit ? .34 : .2) + (m - .5) * .3 + (s - .5) * .16, .02, .8)]; }
        const d = out[i]; return [...sea, clamp((lit ? .5 : .3) * Math.exp(-d / 34) + (lit ? .15 : .1) + (m - .5) * .3 + (s - .5) * .1, .02, .7)];
      });
      /* 纸：云状的旧色、纤维、霉点 */
      const old = mx(C.bg, [70, 40, 12], C.lt ? .55 : .1); wash(x, v, f, (i, X, Y) => { const u = N.fbm(X / 130 + 70, Y / 130 + 3), ed = Math.pow(Math.max(Math.abs(X / W - .5), Math.abs(Y / H - .5)) * 2, 5); return [...old, clamp((u - .5) * .5 + ed * .26, 0, .42)]; });
      for (let i = 0; i < (C.lt ? 420 : 150); i++) { const X = r() * W, Y = r() * H, a = r() * 6.3, l = 4 + r() * 13; x.strokeStyle = r() < .5 ? css(deep, (.07 + r() * .07) * (C.lt ? 1 : .6)) : css(C.lt ? white : C.ink, (.1 + r() * .12) * (C.lt ? 1 : .45)); x.lineWidth = .4 + r() * .4; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * l * .5 + r() * 4 - 2, Y + Math.sin(a) * l * .5 + r() * 4 - 2, X + Math.cos(a) * l, Y + Math.sin(a) * l); x.stroke(); }
      for (let i = 0; i < 26; i++) { const X = r() * W, Y = r() * H, q = 1 + r() * r() * 5, G = x.createRadialGradient(X, Y, 0, X, Y, q); G.addColorStop(0, css(old, .3)); G.addColorStop(.7, css(old, .2)); G.addColorStop(1, css(old, 0)); x.fillStyle = G; x.fillRect(X - q, Y - q, q * 2, q * 2); }
      /* 刻线：一圈圈水纹，越往外越淡越断 */
      rings.forEach((s, k) => { x.strokeStyle = css(deep, (C.lt ? .62 : .42) * Math.pow(.8, k) * (lit ? 1.15 : .85)); x.lineWidth = .85 - k * .05; segs(x, s, (X, Y) => N.n2(X / 13 + k * 9, Y / 13) > .92 - k * .065); });
      x.strokeStyle = css(deep, C.lt ? .85 : .7); x.lineWidth = 1.25; segs(x, coast); x.lineWidth = 2.1; segs(x, coast, (X, Y) => N.n2(X / 17 + 5, Y / 17 + 5) < .55);
      /* 岸里一排短短的排线，只在背光的那边（右下） */
      x.lineWidth = .7; x.strokeStyle = css(deep, C.lt ? .5 : .4); x.beginPath(); for (let i = 0; i < coast.length; i += 8) { const X = coast[i], Y = coast[i + 1], q = clamp(Math.round(Y / g), 1, f.h - 2) * w + clamp(Math.round(X / g), 1, w - 2), gx = A[q + 1] - A[q - 1], gy = A[q + w] - A[q - w], l = Math.hypot(gx, gy) || 1; if ((gx + gy) / l > -.35) continue; const k = 3 + N.n2(X / 7, Y / 7) * 5; x.moveTo(X, Y); x.lineTo(X + gx / l * k, Y + gy / l * k); } x.stroke();
      /* 折痕：折过四折的一张纸，折线上墨掉了一点 */
      const fold = (a, b, ver) => { const G = ver ? x.createLinearGradient(a - 15, 0, a + 15, 0) : x.createLinearGradient(0, a - 15, 0, a + 15), dk = css(C.lt ? mx(C.bg, [40, 22, 6], .8) : [0, 0, 0], C.lt ? .17 : .4), z = css(old, 0); G.addColorStop(0, z); G.addColorStop(.47, dk); G.addColorStop(.5, css(white, C.lt ? .5 : .16)); G.addColorStop(.54, css(white, C.lt ? .24 : .07)); G.addColorStop(1, css(white, 0)); x.fillStyle = G; ver ? x.fillRect(a - 15, 0, 30, H) : x.fillRect(0, a - 15, W, 30); x.fillStyle = css(mx(pa, white, C.lt ? .5 : .12), .75); for (let q = 0; q < (ver ? H : W); q += 1.5) { const k = N.n2(q / 9 + b, b); if (k > .52) { const z2 = (k - .52) * 4.4; ver ? x.fillRect(a - z2 / 2 + N.n2(q / 5, b + 9) - .5, q, z2, 1.7) : x.fillRect(q, a - z2 / 2 + N.n2(q / 5, b + 9) - .5, 1.7, z2); } } };
      fold(H * .27, 3, 0); fold(H * .53, 8, 0); fold(H * .79, 14, 0); fold(W * .5, 21, 1);
      return e;
    };
    return one;
}
module.exports = bake;
