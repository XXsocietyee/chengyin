/* 地图的底和线，四套主题各画各的。【map】写了公用工具和纸本；另外三套各改自己那一段 LAND.of.<主题>
   LAND.bake(T, view) → Promise<{base, lit}>：两张同样大的 canvas（view.W×view.H×view.dpr）。base 还没走过，lit 走过以后亮起来的样子；map.js 沿着路一点点把 lit 刷上去
   LAND.line(x, look, pts, n, t)：在 x 上把 pts 的前 n 个点画成走过的路，纯函数；LAND.dash(x, look, pts)：还没走的路
   LAND.node(look, on, i)：一个站点的记号，36×36 的 canvas（像素 ×3），on 是走到以后；LAND.glow(x, look, pts, a, b)：收尾时沿路扫过去的那道亮，a～b 是点的下标
   view = {W, H, dpr, pts:[{x,y}…] 每 2 像素一个点, stops:[{x,y,at 在 pts 里的下标}…]}。每套只要写 bake，其余没写就用 LAND.of.plain 的 */
const LAND = (() => {
  /* ---------- 公用工具 ---------- */
  const rgb = v => { const m = /^#?([0-9a-f]{6})$/i.exec(v.trim()); if (m) { const n = parseInt(m[1], 16); return [n >> 16, n >> 8 & 255, n & 255]; } return (v.match(/[\d.]+/g) || [128, 128, 128]).slice(0, 3).map(Number); };
  const mx = (a, b, u) => a.map((c, i) => c + (b[i] - c) * u), css = (c, a = 1) => `rgba(${c.map(q => Math.round(q)).join(',')},${a})`;
  /* 这套主题这个配色的颜色，都从 CSS 变量来 */
  const col = () => { const s = getComputedStyle(ph()), g = n => rgb(s.getPropertyValue(n) || '#888888'), bg = g('--bg'); return {bg, ink: g('--ink'), acc: g('--acc'), acc2: g('--acc2'), card: g('--card'), mute: g('--mute'), lt: (bg[0] * .3 + bg[1] * .59 + bg[2] * .11) > 110}; };
  /* 平滑噪声 0～1；fbm 叠四层 */
  const noise = seed => { const p = new Float32Array(4096), r = rng(seed); for (let i = 0; i < 4096; i++) p[i] = r(); const n2 = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (i, j) => p[((X + i & 63) << 6) + (Y + j & 63)]; return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b; }; return {n2, fbm: (x, y) => n2(x, y) * .5 + n2(x * 2.03 + 17, y * 2.03 + 5) * .27 + n2(x * 4.1 + 3, y * 4.1 + 41) * .15 + n2(x * 8.3 + 29, y * 8.3 + 11) * .08}; };
  /* 路线自己的场：正在路上是 1，离得越远越小。网格一格 g 像素 */
  const field = (v, g, sig) => { const w = Math.ceil(v.W / g) + 1, hh = Math.ceil(v.H / g) + 1, F = new Float32Array(w * hh), st = 6, q = v.pts.filter((_, i) => i % st === 0 || i === v.pts.length - 1), k = st * 2 / (sig * 2.5066), c = 1 / (2 * sig * sig), R = 9 / c; for (let j = 0, i = 0; j < hh; j++) for (let x = 0; x < w; x++, i++) { let s = 0; for (const p of q) { const dx = p.x - x * g, dy = p.y - j * g, d = dx * dx + dy * dy; if (d < R) s += Math.exp(-d * c); } F[i] = s * k; } return {F, w, h: hh, g}; };
  /* 到「里面」有多远（像素），里面是 0 */
  const dist = (f, inside) => { const {w, h: hh, g} = f, D = new Float32Array(w * hh), r2 = Math.SQRT2; for (let i = 0; i < D.length; i++) D[i] = inside(i) ? 0 : 1e6; const at = (i, j, n) => { if (D[j] + n < D[i]) D[i] = D[j] + n; }; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x) at(i, i - 1, 1); if (y) { at(i, i - w, 1); if (x) at(i, i - w - 1, r2); if (x < w - 1) at(i, i - w + 1, r2); } } for (let y = hh - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) at(i, i + 1, 1); if (y < hh - 1) { at(i, i + w, 1); if (x < w - 1) at(i, i + w + 1, r2); if (x) at(i, i + w - 1, r2); } } let A = D, B = new Float32Array(D.length); for (let n = 0; n < 3; n++) { for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = y * w + x, l = x ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = y ? i - w : i, d = y < hh - 1 ? i + w : i; B[i] = (A[i] * 2 + A[l] + A[r] + A[u] + A[d]) / 6; } [A, B] = [B, A]; } for (let i = 0; i < A.length; i++) A[i] *= g; return A; };
  /* 等值线：返回一小段一小段 [x1,y1,x2,y2,…] */
  const iso = (f, A, L) => { const {w, h: hh, g} = f, o = []; for (let y = 0; y < hh - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x, a = A[i] - L, b = A[i + 1] - L, c = A[i + w + 1] - L, d = A[i + w] - L, p = []; if (a > 0 !== b > 0) p.push(x + a / (a - b), y); if (b > 0 !== c > 0) p.push(x + 1, y + b / (b - c)); if (c > 0 !== d > 0) p.push(x + d / (d - c), y + 1); if (d > 0 !== a > 0) p.push(x, y + a / (a - d)); if (p.length >= 4) o.push(p[0] * g, p[1] * g, p[2] * g, p[3] * g); if (p.length === 8) o.push(p[4] * g, p[5] * g, p[6] * g, p[7] * g); } return o; };
  const segs = (x, s, skip) => { x.beginPath(); for (let i = 0; i < s.length; i += 4) { if (skip && skip(s[i], s[i + 1])) continue; x.moveTo(s[i], s[i + 1]); x.lineTo(s[i + 2], s[i + 3]); } x.stroke(); };
  const sheet = v => { const e = h('canvas', {width: Math.round(v.W * v.dpr), height: Math.round(v.H * v.dpr)}), x = e.getContext('2d'); x.scale(v.dpr, v.dpr); x.lineCap = x.lineJoin = 'round'; return [e, x]; };
  /* 按格子算颜色 [r,g,b,a 0～1]，放大铺满 */
  const wash = (x, v, f, fn) => { const e = h('canvas', {width: f.w, height: f.h}), y = e.getContext('2d'), m = y.createImageData(f.w, f.h), d = m.data; for (let j = 0, i = 0; j < f.h; j++) for (let q = 0; q < f.w; q++, i++) { const c = fn(i, q * f.g, j * f.g); if (!c) continue; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = c[3] * 255; } y.putImageData(m, 0, 0); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(e, -f.g / 2, -f.g / 2, f.w * f.g, f.h * f.g); };
  const nrm = (p, i) => { const a = p[Math.max(0, i - 2)], b = p[Math.min(p.length - 1, i + 2)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  const kit = {rgb, mx, css, col, noise, field, dist, iso, segs, sheet, wash, nrm};

  /* ---------- 没写的主题先用这个 ---------- */
  const plain = {
    async bake(T, v) { const C = col(), m = u => { const [e, x] = sheet(v), f = field(v, 4, 60), A = mx(C.bg, C.ink, u); x.fillStyle = css(C.bg); x.fillRect(0, 0, v.W, v.H); wash(x, v, f, i => [...A, clamp(f.F[i], 0, 1) * .8]); return e; }; return {base: m(.1), lit: m(.26)}; },
    line(x, p, n) { const C = col(); x.strokeStyle = css(C.acc); x.lineWidth = 4; x.lineCap = x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i < n; i++) i ? x.lineTo(p[i].x, p[i].y) : x.moveTo(p[i].x, p[i].y); x.stroke(); },
    dash(x, p) { const C = col(); x.strokeStyle = css(C.ink, .35); x.lineWidth = 1.6; x.lineCap = 'round'; x.setLineDash([1, 7]); x.beginPath(); p.forEach((q, i) => i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y)); x.stroke(); x.setLineDash([]); },
    node(on) { const C = col(), e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'); x.scale(3, 3); x.beginPath(); x.arc(18, 18, 6, 0, 7); x.fillStyle = css(on ? C.acc : C.bg); x.fill(); x.lineWidth = 2; x.strokeStyle = css(C.ink); x.stroke(); return e; },
    glow(x, p, a, b) { const C = col(), c = mx(C.acc, [255, 255, 255], .7), N = 8; x.lineCap = 'round'; for (let k = 0; k < N; k++) { const i = Math.round(a + (b - a) * k / N), j = Math.round(a + (b - a) * (k + 1) / N); x.strokeStyle = css(c, (k + 1) / N); x.lineWidth = 1.5 + 2.5 * k / N; x.beginPath(); for (let q = Math.max(0, i); q <= j && q < p.length; q++) q === Math.max(0, i) ? x.moveTo(p[q].x, p[q].y) : x.lineTo(p[q].x, p[q].y); x.stroke(); } }
  };

  /* ---------- 纸本：旧海图。水纹线、水彩、折痕，走过的路是朱墨笔 ---------- */
  const paper = {
    async bake(T, v) {
      const C = col(), N = noise(T.seed ^ 0x51a7), g = 2, f = field(v, g, 40), {w, F} = f, {W, H} = v, n = F.length, thr = .3, A = new Float32Array(n);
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
        for (let i = 0; i < 420; i++) { const X = r() * W, Y = r() * H, a = r() * 6.3, l = 4 + r() * 13; x.strokeStyle = r() < .5 ? css(deep, .07 + r() * .07) : css(C.lt ? white : C.ink, .1 + r() * .12); x.lineWidth = .4 + r() * .4; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * l * .5 + r() * 4 - 2, Y + Math.sin(a) * l * .5 + r() * 4 - 2, X + Math.cos(a) * l, Y + Math.sin(a) * l); x.stroke(); }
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
      return {base: one(false), lit: one(true)};
    },
    /* 朱墨笔：粗细跟着手走，站上顿一下，笔尖收细 */
    line(x, p, n, t, C) {
      n = Math.min(p.length, Math.floor(n)); if (n < 2) return; const L = [], R = [];
      for (let i = 0; i < n; i++) { const [a, b] = nrm(p, i), k = 2.35 + Math.sin(i * .043 + 1) * .55 + Math.sin(i * .117 + 2.2) * .35 + Math.sin(i * .61) * .12, tip = Math.min(1, .35 + (n - 1 - i) / 9) * Math.min(1, .5 + i / 6), q = k * tip, s = Math.sin(i * .29) * .25; L.push(p[i].x + a * (q + s), p[i].y + b * (q + s)); R.push(p[i].x - a * (q - s), p[i].y - b * (q - s)); }
      x.beginPath(); for (let i = 0; i < L.length; i += 2) i ? x.lineTo(L[i], L[i + 1]) : x.moveTo(L[i], L[i + 1]); for (let i = R.length - 2; i >= 0; i -= 2) x.lineTo(R[i], R[i + 1]); x.closePath(); x.fillStyle = css(C.acc, .93); x.fill(); x.lineJoin = 'round'; x.lineWidth = .8; x.strokeStyle = css(mx(C.acc, [30, 0, 0], .45), .55); x.stroke();
      /* 笔肚里飞白 */
      x.strokeStyle = css(mx(C.acc, C.lt ? [255, 236, 206] : [255, 255, 255], .55), .5); x.lineWidth = .7; x.beginPath(); for (let i = 3; i < n - 5; i++) { if (Math.sin(i * .071 + 4) < .45) continue; const [a, b] = nrm(p, i), s = .9 + Math.sin(i * .2) * .5; x.moveTo(p[i].x + a * s, p[i].y + b * s); x.lineTo(p[i + 1].x + a * s, p[i + 1].y + b * s); } x.stroke();
    },
    dash(x, p, C) { x.strokeStyle = css(C.ink, C.lt ? .62 : .5); x.lineCap = 'round'; for (let i = 4; i < p.length - 5; i += 6) { const k = Math.sin(i * 1.7); x.lineWidth = 1.35 + k * .3; x.beginPath(); x.moveTo(p[i].x + k * .3, p[i].y); x.lineTo(p[i + 2].x, p[i + 2].y + k * .3); x.stroke(); } },
    /* 站点：手画的墨圈；走到以后盖上一点朱砂 */
    node(on, i, C) { const e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'), r = rng(i * 71 + 5), blob = (R, j) => { x.beginPath(); const a0 = r() * 6; for (let k = 0; k <= 26; k++) { const a = k / 26 * Math.PI * 2, q = R * (1 + Math.sin(a * 2 + a0) * j + Math.sin(a * 5 + a0 * 2) * j * .5); k ? x.lineTo(18 + Math.cos(a) * q, 18 + Math.sin(a) * q) : x.moveTo(18 + Math.cos(a) * q, 18 + Math.sin(a) * q); } x.closePath(); }; x.scale(3, 3); x.lineJoin = 'round'; blob(6.4, .05); x.fillStyle = css(C.lt ? mx(C.bg, [255, 252, 242], .6) : C.card); x.fill(); x.strokeStyle = css(C.ink, .92); x.lineWidth = 1.7; x.stroke(); x.lineWidth = .8; blob(6.9, .07); x.stroke(); if (on) { blob(3.7, .09); x.fillStyle = css(C.acc); x.fill(); } return e; },
    glow(x, p, a, b, C) { const N = 10; x.lineCap = 'round'; for (let k = 0; k < N; k++) { const i = Math.max(0, Math.round(a + (b - a) * k / N)), j = Math.min(p.length - 1, Math.round(a + (b - a) * (k + 1) / N)); if (j <= i) continue; x.strokeStyle = css(mx(C.acc, [255, 214, 140], .4 + .5 * k / N), (k + 1) / N); x.lineWidth = 2 + 3.4 * k / N; x.beginPath(); x.moveTo(p[i].x, p[i].y); for (let q = i + 1; q <= j; q++) x.lineTo(p[q].x, p[q].y); x.stroke(); } }
  };

  /* ---------- 星尘 / 末世 / 城市：各写各的 {bake, line, dash, node, glow}，参数同纸本 ---------- */
  const stardust = {};
  const survival = {};
  const cyber = {};

  const of = {plain, paper, stardust, survival, cyber}, pick = (look, k) => (of[look] && of[look][k]) || plain[k]; let C = null;
  return {kit, of, bake: (T, v) => { C = col(); return pick(T.look, 'bake')(T, v); }, line: (x, look, p, n, t) => pick(look, 'line')(x, p, n, t, C), dash: (x, look, p) => pick(look, 'dash')(x, p, C), node: (look, on, i) => pick(look, 'node')(on, i, C), glow: (x, look, p, a, b) => pick(look, 'glow')(x, p, a, b, C)};
})();
