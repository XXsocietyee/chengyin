/* 纸本掷骰的地：六张手撕纸一张压一张，远处一座折纸城。画法和网页 stage.js 的纸本那一段、town() 同一组数、同一套噪声，撕口落在同一个地方。
   网页每个像素每帧算；这里进场前画成两张图（地、城），之后每帧只贴图。费时间的分成小活，谁超时谁让出去：
     明暗、压在下面的影子 → 两个像素算一个再放大；撕口的毛边 → 只算边上那几行；折痕、纤维、楼和窗 → 直接描线填面。
   两张图四周都多画一圈，镜头往前压、往旁边挪时有得补；城和地离得远近不同，分开贴。 */
const { H, N, N1, step, rng } = require('./noise.js');
const { EYE, focal } = require('./lens.js');
const Y0 = [99, -3.2, -9.5, -19, -33, -52], SL = [0, .20, -.30, .16, -.12, .22], TOP = 5, ST = 2, UP = 84, SIDE = 60, LOW = 90, NEAR = 6, FAR = 66;
const rgba = (c, a) => 'rgba(' + c.map(n => Math.max(0, Math.min(255, Math.round(n)))).join() + ',' + a.toFixed(3) + ')';
/* 一格一格的噪声先铺成表，算明暗时只查表 */
function lattice(x0, y0, w, h) { const a = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) a[j * w + i] = H(x0 + i, y0 + j); return (x, y) => { let i = Math.floor(x), j = Math.floor(y), u = x - i, q = y - j; i -= x0; j -= y0; if (i < 0 || j < 0 || i > w - 2 || j > h - 2) return .5; u = u * u * (3 - 2 * u); q = q * q * (3 - 2 * q); const k = j * w + i, m = a[k] + (a[k + 1] - a[k]) * u, n = a[k + w] + (a[k + w + 1] - a[k + w]) * u; return m + (n - m) * q; }; }

function paper(v, T, sc, cv, strips) {
  const f = focal(v.h), K = EYE * f, W = v.w, hor = v.hor, light = T.light, P = T.sheet, pb = P.base, body = pb.map((n, i) => n + (T.back[i] - n) * (light ? .75 : .25)), gain = light ? 1.03 : 1.16;
  const MAX = sc > 2 ? 4096 : 1365;   // 只有新手机才超过 2 倍
  const low = Math.max(0, Math.min(LOW, Math.floor(MAX / sc - (v.h - hor)) - 1)), px = n => Math.round(n * sc) / sc, /* 对齐到整像素，贴的时候不用重新取样，又快又不糊 */ side = px(Math.min(SIDE, Math.floor((MAX / sc - W) / 2) - 1)), lean = px(side / 2), LW = Math.ceil(W + side * 2), LH = v.h - hor + low, up = px(Math.min(UP, hor)), drop = Math.ceil(K / 52);
  const ground = cv(LW * sc, LH * sc), town = cv((W + lean * 2) * sc, (up + drop) * sc), x = ground.x, z = town.x, tasks = [], once = q => tasks.push(() => { q(); return true; });
  const each = (n, q) => { let i = 0; tasks.push(end => { while (i < n) { q(i++); if (Date.now() >= end) break; } return i >= n; }); };
  x.setTransform(sc, 0, 0, sc, side * sc, -hor * sc); z.setTransform(sc, 0, 0, sc, lean * sc, (up - hor) * sc); x.imageSmoothingEnabled = z.imageSmoothingEnabled = true; x.lineCap = 'round';
  const at = (X, d) => [W / 2 + X * f / d, hor + K / d];

  /* 五道撕口：每一列离多远 */
  const E = Y0.map(() => new Float32Array(LW + 3)), last = Array(6).fill(0);
  each(LW + 3, j => { const sx = (j - 1 - side - W / 2) / f; for (let i = 1; i <= TOP; i++) { let d = last[i] || (9.7 - Y0[i]) / (1 + SL[i] * sx); for (let n = j ? 3 : 12; n--;) { const X = sx * d, pz = (X * X + d * d) / K, tn = (N1(X * .42 + i * 9, i) - .5) * 2.2 + (N1(X * 1.7, i * 3 + 1) - .5) * .7 + (N1(X * 7, i * 5) - .5) * .22 * (1 + pz); d = 9.7 - Y0[i] - SL[i] * X - tn * (.55 + pz * 1.6); } E[i][j] = last[i] = d; } });
  const edge = (i, px) => { const a = px + side + 1, j = Math.max(0, Math.min(LW + 1, Math.floor(a))), q = E[i]; return q[j] + (q[j + 1] - q[j]) * (a - j); };
  const path = i => { x.beginPath(); x.moveTo(-side - 1, hor - 1); for (let j = 0; j < LW + 3; j++) x.lineTo(j - 1 - side, i ? hor + K / E[i][j] : v.h + low + 1); x.lineTo(W + side + 1, hor - 1); x.closePath(); };

  /* 一张纸的面：底色、折出来的明暗、上面那几张压下来的影子 */
  const FW = Math.ceil(LW / ST), FH = Math.ceil(LH / ST), small = cv(FW, FH); let wr9 = null, wr3 = null; once(() => { wr9 = [0, 1, 2, 3, 4, 5].map(i => lattice(-12 + i * 5, -152 + i * 5, 26, 32)); wr3 = lattice(-5, -52, 11, 14); });
  function face(i) {
    let y = -1, y1 = 0, y0 = 0, im = null; const a = .5 + i * 1.13, ca = Math.cos(a), sa = Math.sin(a), t0 = .72 + .52 * H(i, 7), fold = {}, cell = (m, n) => { const k = m * 64 + n; return fold[k] === undefined ? (fold[k] = (H(m + i, n + i) - .5) * .17) : fold[k]; };
    tasks.push(end => {
      if (!im) { let a0 = 1e9, b0 = 0; for (let j = 0; j < LW + 3; j++) { a0 = Math.min(a0, i < TOP ? K / E[i + 1][j] : 0); b0 = Math.max(b0, i ? K / E[i][j] : LH); } y0 = Math.max(0, Math.floor(a0 / ST) - 5); y1 = Math.min(FH, Math.ceil(b0 / ST) + 3); y = y0; im = small.x.createImageData(FW, y1 - y0); }
      const D = im.data; for (; y < y1; y++) { if (Date.now() >= end) return false; const d = K / ((y + .5) * ST), pz = d * d / K; for (let c = 0; c < FW; c++) {
        const px = (c + .5) * ST - side, sx = (px - W / 2) / f, X = sx * d, j = Math.round(px + side) + 1, s = i ? (d - E[i][j]) * (1 + SL[i] * sx) : 9, m = 7 * pz + .05; if (s < -m) continue; if (i < TOP && d - E[i + 1][j] > m * 1.6) continue;
        let k = 1; for (let n = i + 1; n <= TOP && n < i + 3; n++) { const q = Math.max(0, (E[n][j] - d) * (1 + SL[n] * sx)), e = q / (20 * pz + .6); if (e > 5) break; k *= 1 - (.62 * Math.exp(-q / (6 * pz + .16)) + .20 * Math.exp(-e)) * (light ? .55 : .85); }
        const cy = 9.7 - d, u = (ca * X + sa * cy) / 11 + i * 3.7, w = (ca * cy - sa * X) / 15 + i * 3.7, gu = Math.floor(u), gw = Math.floor(w), fu = u - gu - .5, fw = w - gw - .5;
        const lu = (.5 - Math.abs(fu)) * 11 / (Math.abs(ca) * d / f + Math.abs(ca * sx - sa) * pz), lw = (.5 - Math.abs(fw)) * 15 / (Math.abs(sa) * d / f + Math.abs(sa * sx + ca) * pz);
        const soft = ((lu < 18 ? Math.exp(-lu * .27) : 0) * (fu > 0 ? 1 : -1) + (lw < 18 ? Math.exp(-lw * .27) : 0) * (fw > 0 ? 1 : -1)) * .5, tone = t0 + cell(gu, gw) + soft * .16;
        let r = 0; if (d < 24) { r = 1 - Math.abs(2 * wr9[i](X * .9 + i * 5, (-130 - d) * .9 + i * 5) - 1); r = r > .93 ? step(.93, 1, r) * (.4 + .6 * wr3(X * .3, (-130 - d) * .3)) : 0; }
        k *= 255 * (light ? 1.03 - .10 * step(-.4, .45, sx) : gain) * (i ? 1 + .18 * Math.exp(-Math.max(0, s) / (9 * pz + .4)) : 1); const o = ((y - y0) * FW + c) * 4;
        if (light) { const b = .80 + .26 * tone, q = r * .035; D[o] = (body[0] / 255 * b - q) * k; D[o + 1] = (body[1] / 255 * b - q) * k; D[o + 2] = (body[2] / 255 * b - q) * k; }
        else { const b = .62 + .62 * tone, q = r * .03; D[o] = ((body[0] / 255 * 1.55 + .030) * b + q) * k; D[o + 1] = ((body[1] / 255 * 1.55 + .022) * b + q * .86) * k; D[o + 2] = ((body[2] / 255 * 1.55 + .012) * b + q * .66) * k; }
        D[o + 3] = 255;
      } }
      small.x.clearRect(0, 0, FW, FH); small.x.putImageData(im, 0, y0); im = null; return true;
    });
    once(() => { x.save(); path(i); x.clip(); x.drawImage(small.c, -side, hor, FW * ST, FH * ST);
      /* 折痕：一侧亮一侧暗，各一道细线。地上的直线在屏幕上也是直线 */
      const lo = i ? 9.7 - Y0[i] - 9 : NEAR, hi = i < TOP ? 9.7 - Y0[i + 1] + 12 : 200, half = hi * .5, o = .45 / sc, seg = (n, s) => { const p = (n - i * 3.7) * (s ? 15 : 11), q = []; for (const d of [Math.max(NEAR, lo), hi]) { const cy = 9.7 - d, X = s ? (ca * cy - p) / sa : (p - sa * cy) / ca; q.push([X, d]); } return q; };
      const draw = (s, c, op, w) => { x.strokeStyle = c; x.globalCompositeOperation = op; x.lineWidth = .9 / sc; x.beginPath(); const big = Math.ceil((half + hi) / 11); for (let n = -big; n <= big; n++) { const m = n + Math.floor(i * 3.7), [a, b] = seg(m, s); if (!isFinite(a[0]) || Math.max(a[0], b[0]) < -half && Math.min(a[0], b[0]) < -half || Math.min(a[0], b[0]) > half) continue; const A = at(a[0], a[1]), B = at(b[0], b[1]), L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = (B[1] - A[1]) / L * o * w, ny = -(B[0] - A[0]) / L * o * w; x.moveTo(A[0] + nx, A[1] + ny); x.lineTo(B[0] + nx, B[1] + ny); } x.stroke(); };
      /* 往 q 小的那一侧挪的是亮的 */
      const way = s => (s ? (sa > 0 ? 1 : -1) : (ca > 0 ? -1 : 1)); [0, 1].forEach(s => { draw(s, light ? 'rgb(13,13,13)' : 'rgb(8,7,5)', 'lighter', way(s)); draw(s, light ? 'rgba(0,0,0,.055)' : 'rgba(0,0,0,.10)', 'source-over', -way(s)); }); x.restore(); });
    if (i) rim(i);
  }

  /* 撕口：露出来的纸芯，浅的、毛的。横着切成几段，每段只算边上那几行 */
  const CW = 96; let bit = null;
  function rim(i) {
    const n = Math.ceil(LW * sc / CW), c = pb.map((q, k) => (light ? Math.min(255, q * 1.10 + 13) : q * 1.2 + [92, 79, 60][k]) * gain * 1.08), al = light ? .85 : .72;
    each(n, g => { const x0 = g * CW, ys = new Float32Array(CW); let a = 1e9, b = 0; for (let j = 0; j < CW; j++) { const y = K / edge(i, (x0 + j + .5) / sc - side) * sc; ys[j] = y; a = Math.min(a, y); b = Math.max(b, y); } a = Math.max(0, Math.floor(a - 12 * sc)); b = Math.ceil(b + 1); const h = b - a; if (!bit || bit.c.height < h) { if (bit) bit.c.width = 1; bit = cv(CW, Math.max(128, h)); }
      const im = bit.x.createImageData(CW, h), D = im.data; for (let j = 0; j < CW; j++) { const d = edge(i, (x0 + j + .5) / sc - side), X = ((x0 + j + .5) / sc - side - W / 2) * d / f, pz = d * d / K, w = 2.6 + .07 / pz, one = N1(X * 26, i) * .4, r = [0, 1, 2, 3, 4, 5].map(q => N1(X * 9, i + q)); const y1 = Math.min(h - 1, Math.ceil(ys[j] - a)), y0 = Math.max(0, Math.floor(ys[j] - a - w * 1.6 * sc));
        for (let y = y0; y <= y1; y++) { const s = (ys[j] - a - y - .5) / sc, cover = Math.min(1, s * sc + .5); if (cover <= 0) continue; const e = Math.max(0, s) * .35, q = Math.min(4, Math.floor(e)); let u = Math.min(1, e - q); u = u * u * (3 - 2 * u); const fr = (r[q] + (r[q + 1] - r[q]) * u) * .6 + one, hi = w * (.45 + 1.1 * fr), lo = w * (.05 + .5 * fr), k = s <= lo ? 1 : s >= hi ? 0 : 1 - step(lo, hi, s); if (k < .01) continue; const o = (y * CW + j) * 4; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255 * al * k * cover; } }
      bit.x.clearRect(0, 0, CW, bit.c.height); bit.x.putImageData(im, 0, 0); x.drawImage(bit.c, 0, 0, CW, h, x0 / sc - side, hor + a / sc, CW / sc, h / sc); });
  }
  for (let i = 0; i <= TOP; i++) face(i);

  /* 故事那张纸上的东西：絮、纤维、斑、金箔、红格，铺在地上 */
  let tile = null; const TW = 410, TH = 864, U = TW / 62.2, V = TH / 62.2, r = rng(T.pal.length * 31 + 7), k = TW * TH / (390 * 844);
  once(() => { tile = cv(TW, TH); }); const pen = q => once(() => q(tile.x));
  if (light) {
    [[150, 1], [52, .6], [18, .35]].forEach(([c, a]) => pen(t => { const n = cv(48, 96); [0, 1].forEach(dk => { const im = n.x.createImageData(48, 96); for (let i = 0; i < im.data.length; i += 4) { for (let j = 0; j < 3; j++) im.data[i + j] = pb[j] * (dk ? .6 : 1.12); im.data[i + 3] = r() * 255; } n.x.putImageData(im, 0, 0); t.imageSmoothingEnabled = true; t.globalAlpha = P.cloud * a * (dk ? .8 : 1); t.drawImage(n.c, 0, 0, Math.ceil(TW / c), Math.ceil(TH / c), 0, 0, TW, TH); }); t.globalAlpha = 1; n.c.width = 1; }));
    for (let i = 0; i < 8; i++) pen(t => { t.strokeStyle = rgba(i < 4 ? P.dark : P.pale, P.a[0] + (i % 4 + .5) / 4 * (P.a[1] - P.a[0])); t.lineWidth = .8; t.beginPath(); for (let n = P.n * k * (i < 4 ? .55 : .45) / 4; n > 0; n--) { const L = P.len[0] + Math.pow(r(), 1.6) * (P.len[1] - P.len[0]), a = r() * TW, c = r() * TH, g = r() * 6.28, e = (r() - .5) * (P.thin ? .5 : .7); t.moveTo(a, c); t.quadraticCurveTo(a + Math.cos(g + e) * L * .5, c + Math.sin(g + e) * L * .5, a + Math.cos(g) * L, c + Math.sin(g) * L); } t.stroke(); });
    pen(t => { if (P.speck) { t.fillStyle = 'rgba(78,52,26,.22)'; for (let i = 0; i < P.speck * k; i++) t.fillRect(r() * TW, r() * TH, .4 + r() * .9, .4 + r() * .9); }
      if (P.fox) [[0, 1], [TW, -1]].forEach(([a, s]) => { const g = t.createLinearGradient(a, 0, a + s * 34, 0); g.addColorStop(0, 'rgba(150,104,48,.20)'); g.addColorStop(.45, 'rgba(160,114,56,.07)'); g.addColorStop(1, 'rgba(160,114,56,0)'); t.fillStyle = g; t.fillRect(Math.min(a, a + s * 34), 0, 34, TH); });
      if (T.ruled) [[24, 1.3, .5], [TW - 24, 1.3, .5], [28, .6, .38], [TW - 28, .6, .38]].forEach(([a, w, q]) => { t.fillStyle = 'rgba(178,46,36,' + q + ')'; t.fillRect(a - w / 2, 0, w, TH); }); });
  } else pen(t => { for (let i = 0; i < P.gold * k; i++) { const a = r() * TW, b = r() * TH, s = .5 + Math.pow(r(), 5) * 4.5; t.fillStyle = rgba([206 + r() * 30, 164 + r() * 30, 80 + r() * 30], .35 + r() * .45); t.beginPath(); for (let j = 0; j < 4; j++) { const g = j / 4 * 6.28 + r(), q = s * (.4 + r() * .8); t.lineTo(a + Math.cos(g) * q, b + Math.sin(g) * q); } t.fill(); } });
  once(() => { const m = cv(TW * 2, TH); m.x.drawImage(tile.c, 0, 0); m.x.translate(TW * 2, 0); m.x.scale(-1, 1); m.x.drawImage(tile.c, 0, 0); tile.c.width = 1; tile = m; });
  const big = { ...v, w: LW, h: v.h }; each(20, i => { const y0 = hor + LH * i / 20, y1 = hor + LH * (i + 1) / 20; x.save(); x.translate(-side, 0); strips(x, big, { levels: [tile], w: U * 2, h: V, flip: 1, thin: 1, x0: -U / 2 }, d => (d - 9.7) / V, y => (y >= y0 && y < y1 ? (light ? .75 : .25) : 0), sc, 0, v.h + low); x.restore(); });
  once(() => { tile.c.width = 1; tile = null; if (bit) bit.c.width = 1; bit = null; small.c.width = 1; });

  /* 长纤维：和网页那张纤维图同一颗种子、同一批，直接描在地上。一格 8.6×12，远了就淡掉 */
  let fib = null; const FX = 8.6, FY = 12, ink = light ? [P.dark, P.pale] : [[168, 146, 108], [120, 102, 74]], cells = [];
  once(() => { const q = rng(77); fib = Array.from({ length: 620 }, () => { const long = q() < .3, L = long ? 70 + q() * 150 : 14 + q() * 40, a = q() * 6.28, b = (q() - .5) * 1.5, X = q() * 1024, Y = q() * 1024, c = q() < .6 ? 0 : 1, al = .22 + q() * (light ? .4 : .34), w = long ? 1 + q() * 1.3 : .9 + q() * .9; return { p: [0, Math.cos(a + b) * L * .35, Math.cos(a - b) * L * .7, Math.cos(a) * L].map((n, i) => [(X + n) / 1024 * FX, (Y + [0, Math.sin(a + b) * L * .35, Math.sin(a - b) * L * .7, Math.sin(a) * L][i]) / 1024 * FY]), c, al, w, L }; }); });
  for (let n = 0; n < 6; n++) { const h = Math.ceil((9.7 + (n + 1) * FY) * (W / 2 + side) / f / FX) + 1; for (let m = -h; m < h; m++) cells.push([m, n]); } cells.unshift(...[-1, 0].map(m => [m, -1]));
  each(cells.length * 2, i => { const [m, n] = cells[i >> 1], d1 = 9.7 + (n + 1) * FY, wide = (W / 2 + side) / f, bin = {}; if ((m < 0 ? -(m + 1) : m) * FX > d1 * wide) return;
    for (let e = i & 1; e < fib.length; e += 2) { const q = fib[e], X = m * FX + q.p[0][0], dd = 9.7 + n * FY + q.p[0][1]; if (dd < NEAR + 1 || dd > 60 || Math.abs(X) > dd * wide + 1 || dd > 34 && q.L < 40) continue; const S = q.p.map(e => at(m * FX + e[0], Math.max(NEAR, 9.7 + n * FY + e[1]))); const kx = f / dd / 119, tilt = Math.abs(S[3][1] - S[0][1]) / (Math.hypot(S[3][0] - S[0][0], S[3][1] - S[0][1]) || 1), w = q.w * kx * (EYE / dd + (1 - EYE / dd) * tilt), thin = Math.min(1, w * sc), a = q.al * (light ? .75 : .62) * step(75, 16, dd) * thin; if (a < .02) continue; const wi = Math.max(1, Math.round(Math.max(w * sc, 1) * 2)), ai = Math.max(1, Math.round(a * 14)), id = q.c + '|' + wi + '|' + ai; (bin[id] = bin[id] || []).push(S); }
    for (const id in bin) { const [c, w, a] = id.split('|').map(Number); x.strokeStyle = rgba(ink[c].map(e => e * gain), a / 14); x.lineWidth = w / 2 / sc; x.beginPath(); for (const S of bin[id]) { x.moveTo(S[0][0], S[0][1]); x.bezierCurveTo(S[1][0], S[1][1], S[2][0], S[2][1], S[3][0], S[3][1]); } x.stroke(); } });
  /* 斜光：左边亮，往右下暗；最远那一条融进后面 */
  once(() => { const g = x.createLinearGradient(W / 2 - .4 * f, 0, W / 2 + .45 * f, 0), a = (light ? .10 : .34) / gain; for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, 'rgba(0,0,0,' + (a * step(0, 1, i / 8)).toFixed(3) + ')'); x.fillStyle = g; if (!light) x.fillRect(-side, hor, LW, LH); /* 亮纸的在明暗里就算了：先顶到纯白再压暗，会发灰 */ const m = x.createLinearGradient(0, hor, 0, hor + 34); for (let i = 0; i <= 6; i++) m.addColorStop(i / 6, 'rgba(0,0,0,' + (1 - step(0, 1, i / 6)).toFixed(3) + ')'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = m; x.fillRect(-side, hor, LW, 34); x.globalCompositeOperation = 'source-over'; });

  /* 折纸城：每座是一张纸从中间折一道立住，一面亮一面暗；上沿露出纸的厚薄，窗是剪出来的 */
  const walls = []; once(() => { const q = rng(41); [[96, 5, 15, 21], [74, 4.4, 9, 16], [55, 3.6, 5, 10.5]].forEach(([d, w, a, b], row) => { let X = -d * .42; while (X < d * .42) { const wl = w * (.6 + q() * .6), wr = w * (.6 + q() * .6), t = q(), mid = Math.abs(X + wl) / d, lo = row === 2 ? .45 + 1.7 * mid : .7 + .9 * mid, top = (a + (b - a) * q()) * Math.min(1.15, lo), g = t < .4 ? top * .80 : t < .7 ? top : top * .9, D = d - q() * 3, dz = 1.4 + q() * 2.2, id = q() * 99; walls.push([X, D, X + wl, D - dz, g, top, 1, id, 0, wl, row], [X + wl, D - dz, X + wl + wr, D, top, t < .7 ? g : top * .72, 0, id + 1, wl, wl + wr, row]); X += wl + wr + (q() < .3 ? w * .5 : -.4); } }); });
  const bg = T.back, fade = row => [.66, .40, .12][row] * (light ? .9 : 1), mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t), sight = (X, h, d) => [W / 2 + X * f / d, hor + (EYE - h) * f / d];
  const wall = i => { const o = walls[i]; if (!o) return; const [xa, da, xb, db, ha, hb, n, id0, wa, wb, row] = o, id = Math.floor(id0), A = sight(xa, 0, da), B = sight(xb, 0, db), C = sight(xb, hb, db), D = sight(xa, ha, da); if (B[0] < -lean || A[0] > W + lean) return; const base = pb.map((c, j) => (light ? c * (.74 + .23 * n) : (c * 1.7 + [7.6, 5.6, 3][j]) * (.62 + .83 * n)));
    const air = (c, h) => mix(mix(c, bg, fade(row)), bg, step(12, 24, h) * .5), hm = Math.max(ha, hb), g = z.createLinearGradient(0, (A[1] + B[1]) / 2, 0, Math.min(C[1], D[1])); for (let j = 0; j <= 6; j++) { const h = hm * j / 6; g.addColorStop(j / 6, rgba(air(base.map(c => c * ((light ? .86 : .6) + (1.06 - (light ? .86 : .6)) * step(0, 9, h))), h), 1)); }
    z.beginPath(); [A, B, C, D].forEach(p => z.lineTo(p[0], p[1])); z.closePath(); z.fillStyle = g; z.fill();
    const wide = wb - wa, on = (u, h) => { const t = (u - wa) / wide; return sight(xa + (xb - xa) * t, h, da + (db - da) * t); };
    /* 窗 */ const lit = [[], []]; for (let gx = Math.floor(wa / 1.25); gx * 1.25 < wb; gx++) for (let gy = 0; gy * 1.9 < hm; gy++) { const q = H(gx + id * 3.1, gy + id * 3.1); if (q < .74) continue; const u0 = Math.max(wa, (gx + .26) * 1.25), u1 = Math.min(wb, (gx + .74) * 1.25), h0 = Math.max(1.5, (gy + .2) * 1.9), hh = t => ha + (hb - ha) * (t - wa) / wide - 1.6, h1 = Math.min((gy + .8) * 1.9, hh(u0), hh(u1)); if (u1 - u0 < .08 || h1 - h0 < .1) continue; lit[H(gx + id * 7.7, gy + id * 7.7) > .62 ? 1 : 0].push([[u0, h0], [u1, h0], [u1, h1], [u0, h1]]); }
    lit.forEach((a, j) => { if (!a.length) return; z.fillStyle = rgba(mix(light ? pb.map(c => c * .52) : j ? mix(pb.map(c => c * .4), [219, 153, 71], .62) : pb.map(c => c * .4), bg, fade(row)), .8); z.beginPath(); a.forEach(q => { q.forEach(([u, h], m) => { const p = on(u, h); if (m) z.lineTo(p[0], p[1]); else z.moveTo(p[0], p[1]); }); z.closePath(); }); z.fill(); });
    /* 上沿 */ z.strokeStyle = rgba(air(pb.map((c, j) => (light ? Math.min(255, c * 1.08 + 15) : c * 1.3 + [76, 64, 46][j])), hm), .5 + .4 * n); z.lineWidth = .62; z.beginPath(); z.moveTo(D[0], D[1] + .3); z.lineTo(C[0], C[1] + .3); z.stroke(); };
  let w = 0; tasks.push(end => { while (w < walls.length) { wall(w++); if (Date.now() >= end) break; } return w >= walls.length; });

  /* 贴上去。eye：镜头往前压了 dz、往旁边挪了 dx。没动就各贴一次；动着按行贴，近的动得多远的动得少，挪过头了就停在边上 */
  /* 放光那段城暗多少（far 是输赢那一层压暗的程度 dim）。网页的城画在天的前面，只按自己那一份暗；这里天那一层盖在城上、过了地平线又慢慢让给地面，城脚就暗得不够。差的那一份照城的样子剪一张影子补上，城旁边露出来的地不跟着暗 */
  let veil = null, veiled = -1; const dusk = d => { if (d === veiled) return veil.c; if (!veil) veil = cv(town.c.width, town.c.height); veiled = d; const x = veil.x, H = town.c.height, g = x.createLinearGradient(0, up * sc, 0, H), own = 1 - Math.min(.85, d * 1.05), a = dn => 1 - own / (1 - d * (1 - step(0, 1, dn / 170))); for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, 'rgba(0,0,0,' + Math.max(0, a(drop * i / 10)).toFixed(3) + ')');
    x.globalCompositeOperation = 'copy'; x.fillStyle = g; x.fillRect(0, 0, veil.c.width, H); x.globalCompositeOperation = 'destination-in'; x.drawImage(town.c, 0, 0); return veil.c; };
  const put = (c, Y, eye, far) => { const city = (x, y, w, h) => { c.drawImage(town.c, x, y, w, h); if (far > .004) c.drawImage(dusk(far), x, y, w, h); }, dz = eye ? Math.max(eye.dz, K / (LH - 1) - K / (v.h - hor)) : 0, dx = eye ? eye.dx : 0, C = ground.c; if (!dz && !dx) { c.drawImage(C, -side, Y, C.width / sc, C.height / sc); city(-lean, Y - up, town.c.width / sc, town.c.height / sc); return; }
    const end = v.h - hor; let y = 1; while (y < end) { const h = Math.max(1.5, Math.min(4, y * .016)), a = K / y, b = K / (y + h), s0 = K / (a + dz), s1 = Math.min(LH, K / Math.max(1, b + dz)), z0 = (s1 - s0) / h || .01, m = Math.max(.2, 1 / (1 + dz / ((a + b) / 2))), w0 = Math.min(LW, W * m), l = Math.max(0, Math.min(LW - w0, side + W / 2 + dx * f / ((a + b) / 2 + dz) - w0 / 2)), t0 = Math.min(s0, LH - 1); if (z0 > 0) c.drawImage(C, l * sc, t0 * sc, w0 * sc, Math.max(.5, (s1 - t0) * sc), 0, Y + y, W, h + .5 / sc); y += h; }
    const k = FAR / Math.max(1, FAR - dz), tw = town.c.width / sc * k, th = town.c.height / sc * k, sh = Math.max(-(tw - W) / 2, Math.min((tw - W) / 2, -dx * f / FAR)); city((W - tw) / 2 + sh, Y - up * k, tw, th); };
  return { tasks, put, up, bytes: () => [ground, town, veil].filter(Boolean).reduce((n, q) => n + q.c.width * q.c.height * 4, 0), free() { [ground, town, small, tile, bit, veil].forEach(q => { if (q) q.c.width = q.c.height = 1; }); } };
}
module.exports = { paper };
