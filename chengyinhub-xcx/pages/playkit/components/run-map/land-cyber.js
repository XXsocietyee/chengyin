'use strict';
/* 照 land-cyber.js 的 bake。改动只有：颜色和画布由外面给，切成几条画；没有站名那一行，所以底下不压暗 */
const { clamp, rng, kit } = require('./land.js');
const {mx, css, noise, field, iso, segs, sheet, wash} = kit, W3 = [255, 255, 255], sm = (a, b, u) => { u = clamp((u - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const rr = (x, l, t, w, q, r) => { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + q, r); x.arcTo(l + w, t + q, l, t + q, r); x.arcTo(l, t + q, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); };
function bake(v) { const T = v;
    const C = v.tint; const {W, H} = v, N = noise(T.seed ^ 0x2b8d), f = field(v, 4, 36), S = 25, G = 1.6, deep = mx(C.bg, [0, 0, 0], .5), stone = mx(C.bg, mx(C.acc2, [120, 128, 140], .7), .2), at = (x, y) => f.F[clamp(Math.round(y / 4), 0, f.h - 1) * f.w + clamp(Math.round(x / 4), 0, f.w - 1)];
    /* 每一块砖的脾气：错缝铺；离路近的多半会亮，颜色大多是主色，夹几块副色 */
    const R = rng(T.seed + 21), B = []; for (let j = -1; j * S < H + S; j++) for (let i = -1; i * S < W + S * 2; i++) { const l = i * S - (j & 1 ? S / 2 : 0), t = j * S, cx = l + S / 2, cy = t + S / 2, d = at(cx, cy), a = R(), b = R(), c = R(), e = R(), q = 1; let on = d > .3 && a < sm(.26, .85, d) * 1.08 ? (.42 + b * .58) * sm(.2, .8, d) : 0; if (!on && d > .1 && a < .06) on = .3; B.push({l, t, cx, cy, on: on * q, a, b, c: c < .74 ? C.acc : c < .94 ? C.acc2 : mx(C.acc, W3, .6), e, d}); }
    const g = 2, w = Math.ceil(W / g) + 1, hh = Math.ceil(H / g) + 1, P = new Float32Array(w * hh); for (let i = 0; i < P.length; i++) { const X = i % w * g, Y = (i / w | 0) * g; P[i] = N.fbm(X / 64 + 3, Y / 46 + 9) + (N.n2(X / 11, Y / 11) - .5) * .05; } const pf = {w, h: hh, g}, WET = .545;
    const grain = (() => { const e = v.make(160, 160), x = e.getContext('2d'), m = x.createImageData(160, 160), r = rng(5); for (let i = 0; i < m.data.length; i += 4) { const k = r(); m.data[i] = m.data[i + 1] = m.data[i + 2] = k > .5 ? 255 : 0; m.data[i + 3] = Math.pow(Math.abs(k - .5) * 2, 3) * 34; } x.putImageData(m, 0, 0); return e; })();
    const one = lit => {
      const [e, x] = sheet(v); x.fillStyle = css(deep); x.fillRect(0, 0, W, H);
      for (const b of B) {
        const s = S - G, k = lit ? b.on : b.on * .07, l = b.l + G / 2, t = b.t + G / 2, c0 = mx(stone, b.e < .5 ? deep : mx(stone, W3, .16), .15 + b.b * .45), c1 = mx(c0, deep, .55), D = x.createLinearGradient(l, t, l + s * (.5 + b.a * .5), t + s);
        D.addColorStop(0, css(mx(c0, W3, .05))); D.addColorStop(.55, css(c0)); D.addColorStop(1, css(c1)); rr(x, l, t, s, s, 2.2); x.fillStyle = D; x.fill();
        if (k > .02) { /* 玻璃砖从里面亮：灯偏在一边，靠边暗下来 */
          const ox = b.cx + (b.a - .5) * 7, oy = b.cy + (b.e - .5) * 7, L = x.createRadialGradient(ox, oy, 0, b.cx, b.cy, s * .74), hot = mx(b.c, W3, .5 * k); L.addColorStop(0, css(hot, Math.min(1, k * 1.05))); L.addColorStop(.35, css(b.c, k * .82)); L.addColorStop(.8, css(mx(b.c, deep, .42), k * .7)); L.addColorStop(1, css(mx(b.c, deep, .7), k * .6)); x.fillStyle = L; x.fill();
          if (lit) { x.lineWidth = .7; for (let q = 1; q < 4; q++) { const y = t + s * q / 4 + (b.b - .5) * 1.5; x.strokeStyle = css(deep, .22 * k); x.beginPath(); x.moveTo(l + 2.5, y); x.lineTo(l + s - 2.5, y); x.stroke(); x.strokeStyle = css(W3, .2 * k); x.beginPath(); x.moveTo(l + 2.5, y + .8); x.lineTo(l + s - 2.5, y + .8); x.stroke(); } rr(x, l + 2.6, t + 2.6, s - 5.2, s - 5.2, 1.6); x.strokeStyle = css(mx(b.c, W3, .5), .3 * k); x.lineWidth = .8; x.stroke(); } }
        /* 倒角：左上受光，右下背光 */
        x.lineWidth = .9; x.strokeStyle = css(mx(C.ink, b.c, k), .1 + b.b * .08 + k * .3); x.beginPath(); x.moveTo(l + .6, t + s - 2); x.lineTo(l + .6, t + 1.8); x.lineTo(l + s - 2, t + .6); x.stroke(); x.strokeStyle = css([0, 0, 0], .5); x.beginPath(); x.moveTo(l + s - .5, t + 2); x.lineTo(l + s - .5, t + s - .5); x.lineTo(l + 2, t + s - .5); x.stroke();
        if (b.e > .965 && b.d > .06) { x.strokeStyle = css([0, 0, 0], .7); x.lineWidth = .8; x.beginPath(); x.moveTo(l + s * b.a, t); x.lineTo(l + s * .5, t + s * (.3 + b.b * .3)); x.lineTo(l + s * (1 - b.a), t + s); x.stroke(); }
      }
      x.fillStyle = x.createPattern(grain, 'repeat'); x.globalAlpha = .55; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
      /* 光从砖里漫出来，砖缝和旁边的砖都沾上 */
      x.globalCompositeOperation = 'lighter'; if (lit) for (const b of B) { if (b.on < .2) continue; const r0 = 30 + b.b * 16, L = x.createRadialGradient(b.cx, b.cy, 2, b.cx, b.cy, r0); L.addColorStop(0, css(b.c, .17 * b.on)); L.addColorStop(.5, css(b.c, .05 * b.on)); L.addColorStop(1, css(b.c, 0)); x.fillStyle = L; x.fillRect(b.cx - r0, b.cy - r0, r0 * 2, r0 * 2); } x.globalCompositeOperation = 'source-over';
      /* 积水：把砖压暗、磨掉缝，再把亮着的砖往下拖成倒影 */
      wash(x, v, pf, (i, X, Y) => { const k = sm(WET, WET + .022, P[i]); return k ? [...mx(deep, C.acc2, .07 + sm(.6, .72, N.n2(X / 50, Y / 17)) * .1), k * .74] : null; });
      const [me, mxx] = sheet(v); wash(mxx, v, pf, (i, X, Y) => { const k = sm(WET, WET + .022, P[i]) * (.62 + .38 * N.n2(X / 26, Y / 2.6)); return k ? [255, 255, 255, k] : null; }); const [re, rx] = sheet(v); for (const b of B) { const k = lit ? b.on : b.d > .12 && b.a < .2 ? .1 : 0; if (k < .06) continue; const y0 = b.cy - 8, y1 = b.cy + 78, L = rx.createLinearGradient(0, y0, 0, y1), c = mx(b.c, W3, .25); L.addColorStop(0, css(c, 0)); L.addColorStop(.16, css(c, .62 * k)); L.addColorStop(1, css(b.c, 0)); rx.fillStyle = L; for (let q = 0; q < 8; q++) { const z = 15 - q * 1.7; rx.globalAlpha = .15; rx.fillRect(b.cx - z, y0, z * 2, y1 - y0); } } rx.globalAlpha = 1; rx.setTransform(1, 0, 0, 1, 0, 0); rx.globalCompositeOperation = 'destination-in'; rx.drawImage(me, 0, 0); x.globalCompositeOperation = 'lighter'; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(re, 0, 0); x.restore(); x.globalCompositeOperation = 'source-over';
      const rim = iso(pf, P, WET + .008); x.lineCap = 'round'; x.lineWidth = .8; x.strokeStyle = css(mx(C.ink, C.acc2, .5), lit ? .3 : .17); segs(x, rim, (X, Y) => N.n2(X / 15, Y / 15) < .42);
      /* 雨点砸出来的小圈，只在水里 */
      const r = rng(T.seed + 77); for (let i = 0, c = 0; i < 900 && c < 34; i++) { const X = r() * W, Y = r() * H, q = 1.6 + r() * 5; if (P[Math.round(Y / g) * w + Math.round(X / g)] < WET + .04) continue; c++; x.strokeStyle = css(mx(C.ink, C.acc2, .4), .16 + r() * .2); x.lineWidth = .6; x.beginPath(); x.ellipse(X, Y, q, q * .8, 0, 0, 7); x.stroke(); if (q > 4) { x.beginPath(); x.ellipse(X, Y, q * .5, q * .4, 0, 0, 7); x.stroke(); } }
      return e;
    };
    return one;
}
module.exports = bake;
