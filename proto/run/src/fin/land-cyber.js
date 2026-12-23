/* 地图的底和线：城市。【map】下过雨的夜里一片玻璃地砖，从上往下看：没走过的砖是黑的、湿的，路线附近的砖走过以后一块块从里面亮起来，积水里拖着倒影；路是嵌在地上的灯管，按 45 度折 */
{
  const {mx, css, col, noise, field, iso, segs, sheet, wash} = LAND.kit, W3 = [255, 255, 255], sm = (a, b, u) => { u = clamp((u - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  let C = null;
  const trace = (x, p, a, b) => { x.beginPath(); x.moveTo(p[a].x, p[a].y); for (let i = a + 1; i <= b; i++) x.lineTo(p[i].x, p[i].y); }, rr = (x, l, t, w, q, r) => { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + q, r); x.arcTo(l + w, t + q, l, t + q, r); x.arcTo(l, t + q, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); };
  LAND.of.cyber = {
    async bake(T, v) {
      C = col(); const {W, H} = v, N = noise(T.seed ^ 0x2b8d), f = field(v, 4, 36), S = 25, G = 1.6, deep = mx(C.bg, [0, 0, 0], .5), stone = mx(C.bg, mx(C.acc2, [120, 128, 140], .7), .2), at = (x, y) => f.F[clamp(Math.round(y / 4), 0, f.h - 1) * f.w + clamp(Math.round(x / 4), 0, f.w - 1)];
      /* 每一块砖的脾气：错缝铺；离路近的多半会亮，颜色大多是主色，夹几块副色 */
      const R = rng(T.seed + 21), B = []; for (let j = -1; j * S < H + S; j++) for (let i = -1; i * S < W + S * 2; i++) { const l = i * S - (j & 1 ? S / 2 : 0), t = j * S, cx = l + S / 2, cy = t + S / 2, d = at(cx, cy), a = R(), b = R(), c = R(), e = R(), q = 1 - sm(H - 225, H - 165, cy); let on = d > .3 && a < sm(.26, .85, d) * 1.08 ? (.42 + b * .58) * sm(.2, .8, d) : 0; if (!on && d > .1 && a < .06) on = .3; B.push({l, t, cx, cy, on: on * q, a, b, c: c < .74 ? C.acc : c < .94 ? C.acc2 : mx(C.acc, W3, .6), e, d}); }
      const g = 2, w = Math.ceil(W / g) + 1, hh = Math.ceil(H / g) + 1, P = new Float32Array(w * hh); for (let i = 0; i < P.length; i++) { const X = i % w * g, Y = (i / w | 0) * g; P[i] = N.fbm(X / 64 + 3, Y / 46 + 9) + (N.n2(X / 11, Y / 11) - .5) * .05; } const pf = {w, h: hh, g}, WET = .545;
      const grain = (() => { const e = h('canvas', {width: 160, height: 160}), x = e.getContext('2d'), m = x.createImageData(160, 160), r = rng(5); for (let i = 0; i < m.data.length; i += 4) { const k = r(); m.data[i] = m.data[i + 1] = m.data[i + 2] = k > .5 ? 255 : 0; m.data[i + 3] = Math.pow(Math.abs(k - .5) * 2, 3) * 34; } x.putImageData(m, 0, 0); return e; })();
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
        wash(x, v, pf, (i, X, Y) => { const k = sm(WET, WET + .022, P[i]) * (1 - sm(H - 230, H - 160, Y)); return k ? [...mx(deep, C.acc2, .07 + sm(.6, .72, N.n2(X / 50, Y / 17)) * .1), k * .74] : null; });
        const [me, mxx] = sheet(v); wash(mxx, v, pf, (i, X, Y) => { const k = sm(WET, WET + .022, P[i]) * (.62 + .38 * N.n2(X / 26, Y / 2.6)); return k ? [255, 255, 255, k] : null; }); const [re, rx] = sheet(v); for (const b of B) { const k = lit ? b.on : b.d > .12 && b.a < .2 ? .1 : 0; if (k < .06) continue; const y0 = b.cy - 8, y1 = b.cy + 78, L = rx.createLinearGradient(0, y0, 0, y1), c = mx(b.c, W3, .25); L.addColorStop(0, css(c, 0)); L.addColorStop(.16, css(c, .62 * k)); L.addColorStop(1, css(b.c, 0)); rx.fillStyle = L; for (let q = 0; q < 8; q++) { const z = 15 - q * 1.7; rx.globalAlpha = .15; rx.fillRect(b.cx - z, y0, z * 2, y1 - y0); } } rx.globalAlpha = 1; rx.setTransform(1, 0, 0, 1, 0, 0); rx.globalCompositeOperation = 'destination-in'; rx.drawImage(me, 0, 0); x.globalCompositeOperation = 'lighter'; x.drawImage(re, 0, 0, W, H); x.globalCompositeOperation = 'source-over';
        const rim = iso(pf, P, WET + .008); x.lineCap = 'round'; x.lineWidth = .8; x.strokeStyle = css(mx(C.ink, C.acc2, .5), lit ? .3 : .17); segs(x, rim, (X, Y) => Y > H - 190 || N.n2(X / 15, Y / 15) < .42);
        /* 雨点砸出来的小圈，只在水里 */
        const r = rng(T.seed + 77); for (let i = 0, c = 0; i < 900 && c < 34; i++) { const X = r() * W, Y = r() * (H - 200), q = 1.6 + r() * 5; if (P[Math.round(Y / g) * w + Math.round(X / g)] < WET + .04) continue; c++; x.strokeStyle = css(mx(C.ink, C.acc2, .4), .16 + r() * .2); x.lineWidth = .6; x.beginPath(); x.ellipse(X, Y, q, q * .8, 0, 0, 7); x.stroke(); if (q > 4) { x.beginPath(); x.ellipse(X, Y, q * .5, q * .4, 0, 0, 7); x.stroke(); } }
        /* 上下压回底色，字和状态栏才清楚 */
        const Z = x.createLinearGradient(0, 0, 0, H); Z.addColorStop(0, css(C.bg, .82)); Z.addColorStop(.16, css(C.bg, .2)); Z.addColorStop(.26, css(C.bg, 0)); Z.addColorStop(.7, css(C.bg, 0)); Z.addColorStop(.84, css(C.bg, .8)); Z.addColorStop(1, css(C.bg)); x.fillStyle = Z; x.fillRect(0, 0, W, H);
        return e;
      };
      return {base: one(false), lit: one(true)};
    },
    /* 嵌在地里的灯管：槽、光晕、管子、管芯、一道高光 */
    line(x, look, p, n) {
      n = Math.min(p.length, Math.floor(n)); if (n < 2) return; x.lineCap = x.lineJoin = 'round'; const go = (w, c) => { x.lineWidth = w; x.strokeStyle = c; x.stroke(); }; trace(x, p, 0, n - 1);
      go(22, css(C.acc, .07)); go(15, css(C.acc, .12)); go(9.6, css(mx(C.bg, [0, 0, 0], .6), .92)); go(6.8, css(mx(C.acc, [0, 0, 0], .28))); go(5, css(C.acc)); go(2.6, css(mx(C.acc, W3, .62))); x.save(); x.translate(-1.1, -1.3); go(.8, css(W3, .75)); x.restore();
      const q = p[n - 1], L = x.createRadialGradient(q.x, q.y, 0, q.x, q.y, 24); L.addColorStop(0, css(mx(C.acc, W3, .5), .55)); L.addColorStop(.4, css(C.acc, .18)); L.addColorStop(1, css(C.acc, 0)); x.fillStyle = L; x.fillRect(q.x - 24, q.y - 24, 48, 48);
    },
    /* 还没通电：空的管槽，隔一段一颗反光钉 */
    dash(x, look, p) { x.lineCap = x.lineJoin = 'round'; trace(x, p, 0, p.length - 1); x.lineWidth = 8; x.strokeStyle = css([0, 0, 0], .42); x.stroke(); x.lineWidth = 5.4; x.strokeStyle = css(mx(C.bg, C.ink, .2), .85); x.stroke(); x.lineWidth = 3.6; x.strokeStyle = css(mx(C.bg, [0, 0, 0], .35)); x.stroke(); for (let i = 7; i < p.length - 6; i += 7) { x.fillStyle = css(C.ink, .6); x.beginPath(); x.arc(p[i].x, p[i].y, .95, 0, 7); x.fill(); } },
    /* 线路图上的站：没到是熄着的圈，到了是白瓷面、里面透着光 */
    node(on, i) {
      const e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'), arc = (r, c) => { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = c; x.fill(); }; x.scale(3, 3); x.translate(18, 18); if (on) { const L = x.createRadialGradient(0, 0, 4, 0, 0, 18); L.addColorStop(0, css(C.acc, .75)); L.addColorStop(.5, css(C.acc, .22)); L.addColorStop(1, css(C.acc, 0)); x.fillStyle = L; x.fillRect(-18, -18, 36, 36); }
      arc(10.2, css(mx(C.bg, [0, 0, 0], .6))); const D = x.createLinearGradient(-7, -8, 7, 8); D.addColorStop(0, css(on ? W3 : mx(C.bg, C.ink, .52))); D.addColorStop(1, css(on ? mx(C.acc, W3, .72) : mx(C.bg, C.ink, .26))); arc(8.7, D); arc(5.2, css(on ? mx(C.acc, [0, 0, 0], .12) : mx(C.bg, [0, 0, 0], .4))); if (on) { const L = x.createRadialGradient(-1, -1.4, 0, 0, 0, 5); L.addColorStop(0, css(mx(C.acc, W3, .75))); L.addColorStop(1, css(C.acc)); arc(4.3, L); } x.strokeStyle = css(W3, on ? .95 : .3); x.lineWidth = .8; x.beginPath(); x.arc(0, 0, 8, 3.5, 4.9); x.stroke(); return e;
    },
    glow(x, p, a, b) { const M = 10; x.lineCap = 'butt'; for (let k = 0; k < M; k++) { const i = Math.max(0, Math.round(a + (b - a) * k / M)), j = Math.min(p.length - 1, Math.round(a + (b - a) * (k + 1) / M)), u = (k + 1) / M; if (j <= i) continue; trace(x, p, i, j); x.lineWidth = 18 * u; x.strokeStyle = css(mx(C.acc, W3, .3), .2 * u); x.stroke(); x.lineWidth = 5; x.strokeStyle = css(W3, .95 * u); x.stroke(); } }
  };
}
