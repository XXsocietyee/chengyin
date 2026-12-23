/* 地图的底和线：末世。【land-a】一张晕渲过的荒地地形图：高低是自己长的，路线走在谷里，等高线跟着高低走。
   没走过的地方盖着这个配色的天气（clear 尘、snow 雪、storm／rain 水汽、sand 沙、fog 雾），走过以后化开一道，露出地面和车辙；路是荧光喷漆 */
{
  const {mx, css, col, noise, field, iso, segs, sheet, nrm} = LAND.kit;
  const sm = (a, b, u) => { u = clamp((u - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  /* 每种天气：g 地面三档（暗、中、亮），v 盖着的东西三档，k 盖多厚，都掺着这个配色的底色和字色；dry 裂纹，wet 水洼，ice 边上留的雪沿 */
  const WX = {
    clear: {g: [[58, 38, 18], [146, 104, 58], [222, 178, 112]], v: [[126, 100, 66], [176, 146, 102], [214, 186, 140]], k: .62, dry: 1, st: [.12, 46, 6], line: [52, 30, 10]},
    snow: {g: [[30, 32, 26], [84, 80, 64], [140, 132, 108]], v: [[92, 112, 120], [164, 180, 182], [220, 230, 228]], k: .95, ice: 1, st: [-.5, 34, 7], line: [20, 24, 20]},
    storm: {g: [[14, 17, 21], [88, 85, 78], [164, 158, 146]], v: [[17, 21, 26], [36, 43, 50], [62, 72, 81]], k: .84, wet: 1, st: [1.3, 70, 9], line: [190, 204, 214]},
    rain: {g: [[30, 24, 22], [108, 90, 80], [184, 160, 144]], v: [[34, 34, 36], [70, 70, 72], [108, 108, 110]], k: .8, wet: .7, hue: .75, st: [1.3, 70, 9], line: [226, 196, 188]},
    sand: {g: [[40, 14, 10], [120, 54, 34], [196, 106, 68]], v: [[92, 42, 28], [140, 70, 46], [184, 104, 70]], k: .72, dry: .55, st: [.18, 90, 5], line: [34, 10, 6]},
    fog: {g: [[96, 100, 98], [158, 160, 152], [206, 206, 196]], v: [[196, 206, 214], [217, 225, 231], [236, 241, 245]], k: .86, st: [.1, 90, 26], line: [52, 62, 70]}
  };
  let C = null, V = null, O = null;
  LAND.of.survival = {
    async bake(T, v) {
      C = col(); V = v; O = null; const {W, H, pts} = v, wx = MORPH.wx(), P = WX[wx] || WX.storm, N = noise(T.seed ^ 0x77e1), f = field(v, 4, 40), g = 1, w = Math.ceil(W) + 1, hh = Math.ceil(H) + 1, n = w * hh;
      const F = (x, y) => { x = clamp(x / 4, 0, f.w - 1.01); y = clamp(y / 4, 0, f.h - 1.01); const X = x | 0, Y = y | 0, u = x - X, q = y - Y, i = Y * f.w + X; return (f.F[i] * (1 - u) + f.F[i + 1] * u) * (1 - q) + (f.F[i + f.w] * (1 - u) + f.F[i + f.w + 1] * u) * q; };
      /* 高低：大山包 + 冲沟，路线那里压低成谷 */
      const E = new Float32Array(n), Z = new Float32Array(n), M = new Float32Array(n), R = new Float32Array(n);
      for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < w; x++, i++) { const a = N.n2(x / 62 + 3, y / 62 + 8) - .5, b = N.n2(x / 62 + 23, y / 62 + 38) - .5, X = x + a * 60, Y = y + b * 60, big = N.n2(X / 118 + 5, Y / 118 + 9) * .62 + N.n2(X / 52 + 15, Y / 52 + 2) * .26, rd = 1 - Math.abs(2 * N.n2(X / 44 + 9, Y / 44 + 33) - 1), q = F(x, y); R[i] = q; Z[i] = big * 150 + (1 - Math.min(1, q)) * 34; E[i] = Z[i] - rd * rd * 13 * big * 1.5 + (N.fbm(X / 17, Y / 17) - .5) * 15 + (N.n2(x / 3.1, y / 3.1) - .5) * 1.5; M[i] = sm(.44, .54, q * 1.06 + (N.fbm(x / 30 + 50, y / 30 + 4) - .5) * .95 + (N.n2(x / 5 + 9, y / 5) - .5) * .12); }
      /* 干裂的地：最近两颗种子差不多远的地方是缝 */
      const cr = new Float32Array(P.dry ? n : 0); if (P.dry) { const c = 15, cw = Math.ceil(W / c) + 3, r = rng(T.seed + 3), sx = [], sy = []; for (let j = 0; j < cw * (Math.ceil(H / c) + 3); j++) { sx.push(r()); sy.push(r()); } for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < w; x++, i++) { if (R[i] < .12) continue; const X = (x + (N.n2(x / 6, y / 6) - .5) * 5) / c + 1, Y = (y + (N.n2(x / 6 + 30, y / 6) - .5) * 5) / c + 1, a = X | 0, b = Y | 0; let d1 = 9, d2 = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = (b + q) * cw + a + p; if (k < 0 || k >= sx.length) continue; const d = Math.hypot(a + p + sx[k] - X, b + q + sy[k] - Y); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } cr[i] = (1 - sm(.02, .1, d2 - d1)) * sm(.34, .62, N.n2(x / 40 + 7, y / 40 + 7)); } }
      const lu = c => c[0] * .3 + c[1] * .59 + c[2] * .11, own = (c, k) => mx(mx(c, C.acc2.map(q => clamp(q * lu(c) / lu(C.acc2), 0, 255)), P.hue || 0), C.bg, k), Gd = P.g.map((c, i) => own(c, .1)), Vl = P.v.map((c, i) => own(c, .12)), ramp = (A, s) => s < .5 ? mx(A[0], A[1], s * 2) : mx(A[1], A[2], s * 2 - 1), sky = mx(C.acc2, [210, 226, 238], .5), [sa, sl, sw] = P.st, ca = Math.cos(sa), sn = Math.sin(sa);
      const shade = (A, i, x, y, k) => { const a = A[i + (x < w - 1 ? 1 : 0)] - A[i - (x ? 1 : 0)], b = A[i + (y < hh - 1 ? w : 0)] - A[i - (y ? w : 0)]; return .5 - (-a * .62 - b * .78) * k; };
      const one = lit => {
        const [e, x] = sheet(v), t = h('canvas', {width: w, height: hh}), tx = t.getContext('2d'), m = tx.createImageData(w, hh), D = m.data;
        for (let Y = 0, i = 0; Y < hh; Y++) for (let X = 0; X < w; X++, i++) {
          const op = lit ? M[i] : 0; let c = null;
          const along = (X * ca + Y * sn) / sl, acr = (Y * ca - X * sn) / sw, dr = N.n2(along + 9, acr + N.n2(X / 40, Y / 40) * 2.2), fb = N.fbm(X / 66 + 20, Y / 66 + 60);
          /* 地面 */
          const s = clamp(shade(E, i, X, Y, .2) * .9 + (Z[i] - 80) / 420 + (P.ice ? 0 : .1), 0, 1); let G = ramp(Gd, s); const grit = N.n2(X / 1.7 + 11, Y / 1.7); G = mx(G, Gd[grit > .5 ? 2 : 0], Math.abs(grit - .5) * .42);
          if (P.dry && cr[i]) G = mx(G, Gd[0], cr[i] * .62 * P.dry);
          if (P.wet) { const pd = sm(.6, .66, N.fbm(X / 21 + 80, Y / 21 + 13) + (R[i] - .5) * .06) * sm(.3, .6, R[i]); if (pd) { const rf = N.n2(X / 9, Y / 30); G = mx(G, mx(Gd[0], sky, .25 + rf * .55), pd * .85 * P.wet); } }
          /* 盖着的：顺着风的纹路，起伏变钝 */
          const s2 = clamp(shade(Z, i, X, Y, .27) + (dr - .5) * (P.ice ? .34 : .42) + (fb - .5) * .5, 0, 1), Vc = ramp(Vl, s2), th = clamp(P.k + (fb - .5) * (P.ice ? .1 : .5), 0, 1);
          c = mx(G, Vc, th * (1 - op * (P.ice ? 1 : .94)));
          /* 化开的边：雪有厚度，迎光一道亮、背光一道影 */
          if (lit) { const dm = (M[i + (X < w - 1 ? 1 : 0)] - M[i - (X ? 1 : 0)]) * .62 + (M[i + (Y < hh - 1 ? w : 0)] - M[i - (Y ? w : 0)]) * .78, k = P.ice ? 1.5 : .5; if (dm > 0) c = mx(c, Gd[0], clamp(dm * k * 1.6, 0, .75)); else c = mx(c, Vl[2], clamp(-dm * k, 0, .6)); }
          /* 顶上和底下压回底色，字才清楚 */
          const ed = Math.max(1 - sm(-30, 150, Y), sm(H - 230, H - 130, Y)) * (C.lt ? .8 : .72); c = mx(c, C.bg, ed);
          D[i * 4] = c[0]; D[i * 4 + 1] = c[1]; D[i * 4 + 2] = c[2]; D[i * 4 + 3] = 255;
        }
        tx.putImageData(m, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, w, hh);
        return [e, x];
      };
      /* 等高线：每五条粗一条，远了、盖住了就断 */
      const g2 = 2, lw = Math.ceil(W / g2) + 1, lh = Math.ceil(H / g2) + 1, A = new Float32Array(lw * lh); for (let y = 0, i = 0; y < lh; y++) for (let x = 0; x < lw; x++, i++) { const j = Math.min(hh - 1, y * g2) * w + Math.min(w - 1, x * g2); A[i] = Z[j] + (N.fbm(x / 9 + 4, y / 9 + 4) - .5) * 3.6; }
      const lf = {w: lw, h: lh, g: g2}, lv = []; for (let L = 12; L < 190; L += 6.5) lv.push(iso(lf, A, L));
      const at = (B, X, Y) => B[clamp(Math.round(Y), 0, hh - 1) * w + clamp(Math.round(X), 0, w - 1)], lc = mx(P.line, C.ink, C.lt || P.wet ? .15 : 0);
      const contour = (x, lit) => lv.forEach((s, k) => { const th = k % 5 === 2; x.strokeStyle = css(lc, th ? .62 : .4); x.lineWidth = th ? 1.15 : .65; if (lit) segs(x, s, (X, Y) => at(M, X, Y) < .5); x.strokeStyle = css(lc, (th ? .4 : .22) * (P.ice ? .8 : 1)); segs(x, s, (X, Y) => lit && at(M, X, Y) >= .5 || Y > H - 170 || at(R, X, Y) * 1.5 + N.fbm(X / 30 + k, Y / 30) < .5); });
      /* 石头：小块，左上亮右下影 */
      const rocks = (x, lit) => { const r = rng(T.seed + 41); for (let i = 0; i < 520; i++) { const X = r() * W, Y = r() * (H - 180), z = .7 + r() * r() * r() * 4, a = r() * 6; if (at(M, X, Y) < .6 ? r() < .8 || z < 1.4 : 0) continue; const on = lit && at(M, X, Y) > .5; if (!on && P.k > .8 && z < 2.4) continue; const al = on ? 1 : .5; x.fillStyle = css(Gd[0], .75 * al); x.beginPath(); x.ellipse(X + z * .5, Y + z * .55, z * 1.15, z * .7, .5, 0, 7); x.fill(); x.fillStyle = css(mx(Gd[1], Gd[2], .3 + r() * .5), al); x.beginPath(); for (let q = 0; q < 6; q++) { const b = a + q * 1.047, l = z * (.65 + r() * .45); q ? x.lineTo(X + Math.cos(b) * l, Y + Math.sin(b) * l * .8) : x.moveTo(X + Math.cos(b) * l, Y + Math.sin(b) * l * .8); } x.fill(); } };
      /* 车辙：两道，压出胎纹，时深时浅 */
      const ruts = x => { for (const sd of [-1, 1]) for (let i = 2; i < pts.length - 2; i++) { const [a, b] = nrm(pts, i), q = sd * (11.5 + (N.n2(i / 30, 3) - .5) * 3) + (N.n2(i / 45, 7) - .5) * 3.4, X = pts[i].x + a * q, Y = pts[i].y + b * q, dp = sm(.2, .6, N.n2(i / 14 + sd * 9, 1)) * .75 + .25; x.lineCap = 'butt'; x.strokeStyle = css(Gd[0], .42 * dp); x.lineWidth = 2.6; x.beginPath(); x.moveTo(X - a * 2.6, Y - b * 2.6); x.lineTo(X + a * 2.6, Y + b * 2.6); x.stroke(); if (i % 3 === 0 && N.n2(i / 2.3, sd * 5 + 20) > .3) { x.strokeStyle = css(Gd[0], .7 * dp); x.lineWidth = 1.5; x.beginPath(); x.moveTo(X - a * 2.7 + b, Y - b * 2.7 - a); x.lineTo(X + a * 2.7 - b, Y + b * 2.7 + a); x.stroke(); } x.strokeStyle = css(Gd[2], .55 * dp * sm(.45, .75, N.n2(i / 9, sd * 7 + 40))); x.lineWidth = .9; x.beginPath(); x.moveTo(X + a * 3.6 - b, Y + b * 3.6 + a); x.lineTo(X + a * 3.6 + b, Y + b * 3.6 - a); x.stroke(); } };
      /* 天上落下来的：雨丝、雪粒、沙线 */
      const fall = (x, lit) => { const r = rng(T.seed + 63), k = lit ? .5 : 1; x.lineCap = 'round'; if (P.wet) for (let i = 0; i < 240; i++) { const X = r() * W, Y = r() * (H - 170), l = 7 + r() * 20; x.strokeStyle = css(sky, (.06 + r() * .16) * k); x.lineWidth = .5 + r() * .4; x.beginPath(); x.moveTo(X, Y); x.lineTo(X - l * .26, Y + l); x.stroke(); } if (P.ice) for (let i = 0; i < 420; i++) { x.fillStyle = css([255, 255, 255], (.25 + r() * .6) * k); const z = .35 + r() * r() * 1.1; x.beginPath(); x.arc(r() * W, r() * (H - 170), z, 0, 7); x.fill(); } if (wx === 'sand') for (let i = 0; i < 260; i++) { const X = r() * W, Y = r() * (H - 180), l = 8 + r() * 34; x.strokeStyle = css(Vl[2], (.08 + r() * .2) * k); x.lineWidth = .5 + r() * .5; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + l * .5, Y + l * .04, X + l, Y + l * .2); x.stroke(); } };
      const out = [false, true].map(lit => { const [e, x] = one(lit); contour(x, lit); if (lit) ruts(x); rocks(x, lit); fall(x, lit); return e; });
      return {base: out[0], lit: out[1]};
    },
    /* 荧光喷漆：一个点一个点喷，只补新的点，往回拨就擦了重来。第 i 个点喷什么只跟 i 有关 */
    line(x, look, p, n) {
      n = Math.min(p.length, Math.floor(n)); if (!O || O.p !== p) { const [e, y] = sheet(V); O = {p, e, y, n: 0}; } if (n < O.n) { O.y.clearRect(0, 0, V.W, V.H); O.n = 0; }
      const y = O.y, hot = mx(C.acc, [255, 255, 255], C.lt ? .1 : .28); /* 手喷的：手快的地方稀、露出地面，手慢的地方厚，厚的地方往下淌 */
      for (let i = O.n; i < n; i++) { const r = rng(i * 131 + 17), k = clamp(.55 + Math.sin(i * .043 + 1) * .3 + Math.sin(i * .131 + 2) * .28 + Math.sin(i * .37) * .12, 0, 1), [a, b] = nrm(p, i), o = Math.sin(i * .047) * 1.3 + Math.sin(i * .16) * .5, X = p[i].x + a * o, Y = p[i].y + b * o, wd = 2.3 + k * 2.6;
        y.fillStyle = css(C.acc, .03 + k * .05); y.beginPath(); y.arc(X, Y, wd + 3.4, 0, 7); y.fill(); y.fillStyle = css(C.acc, .05 + k * .24); y.beginPath(); y.arc(X, Y, wd * .8, 0, 7); y.fill();
        for (let j = 0, m = 5 + k * 9; j < m; j++) { const s = (r() + r() - 1) * wd * 1.45, z = .3 + r() * r() * .95, q = r() * 2.4 - 1.2; y.fillStyle = css(r() < .3 ? hot : C.acc, .45 + r() * .5); y.beginPath(); y.arc(X + a * s - b * q, Y + b * s + a * q, z, 0, 7); y.fill(); }
        for (let j = 0; j < 3; j++) { const u = (r() < .5 ? -1 : 1) * (wd + r() * r() * 13); y.fillStyle = css(C.acc, .2 + r() * .5); y.beginPath(); y.arc(X + a * u, Y + b * u, .2 + r() * r() * .8, 0, 7); y.fill(); }
        if (k > .8 && r() < .055) { const l = 7 + r() * 13, z = .7 + r() * .4, q = X + (r() - .5) * wd; y.strokeStyle = css(C.acc, .85); y.lineCap = 'round'; y.lineWidth = z; y.beginPath(); y.moveTo(q, Y); y.lineTo(q, Y + wd + l); y.stroke(); y.fillStyle = css(C.acc, .95); y.beginPath(); y.arc(q, Y + wd + l, z * .85, 0, 7); y.fill(); } }
      O.n = n; if (n > 1) x.drawImage(O.e, 0, 0, V.W, V.H);
    },
    dash(x, look, p) { for (let i = 5; i < p.length - 6; i += 9) { const k = Math.sin(i * 1.7), a = p[i], b = p[Math.min(p.length - 1, i + 3)]; x.lineCap = 'butt'; x.strokeStyle = css(C.lt ? [255, 255, 255] : [0, 0, 0], .35); x.lineWidth = 3.4; x.beginPath(); x.moveTo(a.x + .6, a.y + .8); x.lineTo(b.x + .6, b.y + .8); x.stroke(); x.strokeStyle = css(C.ink, .72 + k * .1); x.lineWidth = 1.9 + k * .35; x.beginPath(); x.moveTo(a.x + k * .4, a.y); x.lineTo(b.x, b.y + k * .4); x.stroke(); } },
    /* 站点：喷漆的圈；到了以后中间喷实，边上溅着点 */
    node(on, i) {
      const e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'), r = rng(i * 97 + 3); x.scale(3, 3); x.translate(18, 18); const sh = x.createRadialGradient(0, 0, 3, 0, 0, 13), dk = C.lt ? [255, 255, 255] : [0, 0, 0]; sh.addColorStop(0, css(dk, .62)); sh.addColorStop(.6, css(dk, .4)); sh.addColorStop(1, css(dk, 0)); x.fillStyle = sh; x.fillRect(-18, -18, 36, 36);
      const spray = (c, m, R, w, a) => { for (let k = 0; k < m; k++) { const t = r() * 6.2832, q = R + (r() + r() - 1) * w, z = .3 + r() * .55; x.fillStyle = css(c, a * (.5 + r() * .5)); x.beginPath(); x.arc(Math.cos(t) * q, Math.sin(t) * q, z, 0, 7); x.fill(); } };
      if (on) { x.fillStyle = css(C.acc, .9); x.beginPath(); x.arc(0, 0, 4.4, 0, 7); x.fill(); spray(C.acc, 170, 3.6, 2.6, 1); spray(C.acc, 34, 8, 5, .7); } x.strokeStyle = css(on ? mx(C.acc, C.ink, .8) : C.ink, .8); x.lineWidth = 1.3; x.beginPath(); x.arc(0, 0, 7.6, i, i + 5.7); x.stroke(); spray(C.ink, on ? 60 : 130, 7.6, 1.5, .9); return e;
    },
    glow(x, p, a, b) { const M = 10, c = mx(C.acc, [255, 255, 255], .65); x.lineCap = 'butt'; for (let k = 0; k < M; k++) { const i = Math.max(0, Math.round(a + (b - a) * k / M)), j = Math.min(p.length - 1, Math.round(a + (b - a) * (k + 1) / M)), u = (k + 1) / M; if (j <= i) continue; x.beginPath(); x.moveTo(p[i].x, p[i].y); for (let q = i + 1; q <= j; q++) x.lineTo(p[q].x, p[q].y); x.strokeStyle = css(C.acc, u * .28); x.lineWidth = 12 * u; x.stroke(); x.strokeStyle = css(c, u * .8); x.lineWidth = 1 + 3 * u; x.stroke(); } }
  };
}
