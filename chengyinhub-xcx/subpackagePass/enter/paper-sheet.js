'use strict';
/* 纸本进场 · 纸：故事页那张纸、纤维贴图、从封面取颜色。照 finale/in-paper 的网页代码搬；费时的活切成小段，段与段之间 await rest()。 */
const { clamp, mix, rng } = require('./paper-time.js');
/* ds-ok 画布里的纸色，照原型 PAPER */
const PAPER = {
  /* base = the paper's own colour; cloud = how strong the formation (light/dark flocs) is; grain = per-pixel tooth;
     fib* = fibre count per phone screen, length range (px), alpha range, dark and light fibre colours */
  default: {name: '乌金笺', base: [28, 26, 24], light: false, cloud: .035, grain: 3, fibN: 240, fibL: [6, 26], fibA: [.05, .10], fibC: [86, 74, 58], fibW: [120, 108, 86], gold: 70},
  blue: {name: '牛皮纸', base: [210, 178, 134], light: true, cloud: .03, grain: 2.5, fibN: 3000, fibL: [2, 10], fibA: [.10, .20], fibC: [140, 104, 64], fibW: [236, 212, 176], speck: 90},
  red: {name: '红格信笺', base: [242, 234, 216], light: true, cloud: .025, grain: 1.6, fibN: 700, fibL: [8, 34], fibA: [.07, .14], fibC: [190, 174, 144], fibW: [255, 252, 244], ruled: true},
  yellow: {name: '旧纸', base: [228, 208, 166], light: true, cloud: .045, grain: 2, fibN: 900, fibL: [4, 18], fibA: [.08, .15], fibC: [170, 140, 96], fibW: [244, 232, 204], fox: true},
  white: {name: '宣纸', base: [244, 240, 230], light: true, cloud: .055, grain: 1.2, fibN: 800, fibL: [24, 96], fibA: [.06, .12], fibC: [180, 170, 150], fibW: [255, 255, 255], xuan: true},
};
/* 票上没有封面图时垫的那一色：晒旧的牛皮纸 */
const BARE = [138, 115, 80];
function noiseLayer(make, x, W, H, cell, alpha, r, dark) {
  const w = Math.max(2, Math.ceil(W / cell)), h2 = Math.max(2, Math.ceil(H / cell)); const n = make(w, h2), nx = n.getContext('2d'); const id = nx.createImageData(w, h2);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = dark ? 0 : 255; id.data[i + 3] = v; } nx.putImageData(id, 0, 0);
  x.save(); x.globalAlpha = alpha; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(n, 0, 0, W, H); x.restore();
}
/* one quiet sheet: flat colour, faint formation clouds, faint fibres, a fine tooth. `tile` = a small card tile (no edge
   foxing, which would repeat as stripes) */
async function paperTexture(make, rest, kind, W, H) {
  const P = PAPER[kind] || PAPER.white, r = rng(kind.length * 31 + 7), area = W * H / (390 * 844);
  const c = make(W, H), x = c.getContext('2d');
  x.fillStyle = `rgb(${P.base})`; x.fillRect(0, 0, W, H);
  /* formation: rice paper held to the light is cloudy (thicker and thinner flocs); everything else only faintly */
  [[150, 1], [52, .6], [18, .35]].forEach(([cell, a]) => { noiseLayer(make, x, W, H, cell, P.cloud * a, r, false); noiseLayer(make, x, W, H, cell, P.cloud * a * (P.light ? .8 : 1.2), r, true); });
  await rest();
  /* fibres: thin, low alpha; half a shade darker, half a shade lighter than the sheet (xuan: long bast fibres of 青檀 bark) */
  for (let i = 0; i < P.fibN * area; i++) {
    if (i % 700 === 699) await rest();
    const px = r() * W, py = r() * H, L = P.fibL[0] + Math.pow(r(), 1.6) * (P.fibL[1] - P.fibL[0]), a0 = r() * 6.28, bend = (r() - .5) * (P.xuan ? .5 : .7);
    const al = P.fibA[0] + r() * (P.fibA[1] - P.fibA[0]);
    x.strokeStyle = `rgba(${r() < .55 ? P.fibC : P.fibW},${al.toFixed(3)})`;
    x.lineWidth = P.xuan ? .5 + r() * .5 : .5 + r() * .6; x.beginPath(); x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(a0 + bend) * L * .5, py + Math.sin(a0 + bend) * L * .5, px + Math.cos(a0) * L, py + Math.sin(a0) * L); x.stroke();
  }
  /* kraft: a few tiny dark specks of bark */
  if (P.speck) for (let i = 0; i < P.speck * area; i++) { x.fillStyle = `rgba(78,52,26,${(.12 + r() * .2).toFixed(3)})`; const s = .4 + r() * .9; x.fillRect(r() * W, r() * H, s, s * (.5 + r())); }
  /* old paper: foxing and a darker, sun-browned margin at the left and right edges only — the writing area stays clean
     (top / bottom edges are not used: the sheet scrolls vertically) */
  if (P.fox) {
    [[0, 1], [W, -1]].forEach(([x0, s]) => { const g = x.createLinearGradient(x0, 0, x0 + s * 34, 0); g.addColorStop(0, 'rgba(150,104,48,.20)'); g.addColorStop(.45, 'rgba(160,114,56,.07)'); g.addColorStop(1, 'rgba(160,114,56,0)'); x.fillStyle = g; x.fillRect(Math.min(x0, x0 + s * 34), 0, 34, H); });
    for (let i = 0; i < 46 * area; i++) { const side = r() < .5, d = Math.pow(r(), 1.8) * 26, px = side ? d : W - d, py = r() * H, rad = 1.2 + Math.pow(r(), 3) * 10;
      const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(146,92,40,${(.10 + r() * .14).toFixed(3)})`); g.addColorStop(.55, 'rgba(156,104,48,.05)'); g.addColorStop(1, 'rgba(156,104,48,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
  }
  /* 乌金笺: sparse gold-leaf flecks, mostly tiny, a rare larger flake */
  if (P.gold) for (let i = 0; i < P.gold * area; i++) { const px = r() * W, py = r() * H, s = .5 + Math.pow(r(), 5) * 4.5; x.fillStyle = `rgba(${206 + r() * 30 | 0},${164 + r() * 30 | 0},${80 + r() * 30 | 0},${(.35 + r() * .45).toFixed(2)})`;
    x.beginPath(); const k = 3 + (r() * 3 | 0); for (let j = 0; j < k; j++) { const a = j / k * 6.28 + r(), rr = s * (.4 + r() * .8); x.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr); } x.fill(); }
  await rest();
  /* tooth: a gentle emboss of a smoothed height field plus a little per-pixel noise */
  const id = x.getImageData(0, 0, W, H), d = id.data, hgt = new Float32Array(W * H);
  for (let i = 0; i < hgt.length; i++) hgt[i] = r();
  await rest();
  for (let yy = 1; yy < H - 1; yy++) { for (let xx = 1; xx < W - 1; xx++) { const i = yy * W + xx; hgt[i] = (hgt[i] * 2 + hgt[i - 1] + hgt[i + 1] + hgt[i - W] + hgt[i + W]) / 6; } if (yy % 144 === 0) await rest(); }
  for (let yy = 1; yy < H - 1; yy++) { for (let xx = 1; xx < W - 1; xx++) { const i = yy * W + xx, sh = (hgt[i - W - 1] - hgt[i + W + 1]) * P.grain * 4 + (r() - .5) * P.grain, j = i * 4; d[j] += sh; d[j + 1] += sh; d[j + 2] += sh; } if (yy % 144 === 0) await rest(); }
  x.putImageData(id, 0, 0);
  if (P.ruled) drawRules(x, W, H);
  return c;
}
/* 红格信笺: the printed vermilion 朱丝栏 frame — a double rule down each side (it repeats seamlessly as the sheet scrolls);
   the writing rows themselves are ruled under each line of text in paperlook.css, so they always sit under the words */
function drawRules(x, W, H) { x.save(); x.strokeStyle = 'rgba(178,46,36,.50)';
  [[24, 1.3], [W - 24, 1.3]].forEach(([xx, lw]) => { x.lineWidth = lw; x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx, H); x.stroke(); });
  x.lineWidth = .6; x.strokeStyle = 'rgba(178,46,36,.38)'; [28, W - 28].forEach(xx => { x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx, H); x.stroke(); }); x.restore(); }
/* 贺卡上的纸纹 */
const fibre = async (make, rest) => { const c = make(512, 512), x = c.getContext('2d'), r = rng(41), N = 512, d = x.createImageData(N, N), lay = (n, a) => { const g = Array.from({length: n * n}, () => r()), at = (p, w) => g[(w % n) * n + p % n]; return (i, j) => { const u = i / N * n, v = j / N * n, a0 = Math.floor(u), b0 = Math.floor(v), s = u - a0, t = v - b0, S = s * s * (3 - 2 * s), q = t * t * (3 - 2 * t); return a * mix(mix(at(a0, b0), at(a0 + 1, b0), S), mix(at(a0, b0 + 1), at(a0 + 1, b0 + 1), S), q); }; }, A = [lay(8, .5), lay(32, .3), lay(128, .2)], B = [lay(16, .3), lay(64, .35), lay(170, .35)]; for (let j = 0; j < N; j++) { if (j % 48 === 47) await rest(); for (let i = 0; i < N; i++) { const k = (j * N + i) * 4; d.data[k] = A.reduce((s, f) => s + f(i, j), 0) * 255; d.data[k + 1] = 116 + r() * 24; d.data[k + 2] = B.reduce((s, f) => s + f(i, j), 0) * 255; d.data[k + 3] = 255; } } x.putImageData(d, 0, 0); for (let i = 0; i < 1500; i++) { if (i % 300 === 299) await rest(); const a = r() * 6.28, l = 5 + r() * 26, px = r() * N, py = r() * N; x.strokeStyle = `rgba(128,${r() < .5 ? 40 : 230},128,${.12 + r() * .25})`; x.lineWidth = .6 + r() * .6; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (px + ox < -40 || px + ox > N + 40 || py + oy < -40 || py + oy > N + 40) continue; x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + ox + Math.cos(a) * l * .5 + 3, py + oy + Math.sin(a) * l * .5, px + ox + Math.cos(a + .3) * l, py + oy + Math.sin(a + .3) * l); x.stroke(); } } return c; };
/* 从封面取颜色：最深的、最暖的、最多的一块。染成卡纸的颜色，明暗按层排，封面换成什么都排得开 */
function dye(make, im, Rr) {
  const c = make(24, 36), x = c.getContext('2d'); x.fillStyle = `rgb(${BARE})`; x.fillRect(0, 0, 24, 36); if (im) x.drawImage(im, 0, 0, 24, 36); const d = x.getImageData(0, 0, 24, 36).data, B = Array.from({length: 12}, () => [0, 0, 0, 0]);
  for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, M = Math.max(r, g, b), m = Math.min(r, g, b), s = M - m; if (s < .07) continue; const q = M === r ? ((g - b) / s + 6) % 6 : M === g ? (b - r) / s + 2 : (r - g) / s + 4, k = B[Math.floor(q * 2) % 12], w = s * s; k[0] += r * w; k[1] += g * w; k[2] += b * w; k[3] += w; }
  const o = B.map((k, i) => ({i, w: k[3], c: k.slice(0, 3).map(v => v / (k[3] || 1))})).filter(k => k.w > .02), hot = i => Math.min(Math.abs(i - 1), 12 - Math.abs(i - 1)), W = o.filter(k => hot(k.i) <= 2.5).sort((a, b) => b.w - a.w)[0], K = o.filter(k => hot(k.i) > 2.5).sort((a, b) => b.w - a.w)[0];
  const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11, set = (c, l, sat) => { const L = lum(c) || 1, a = c.map(v => v * l / L), M = Math.max(...a.map(v => Math.abs(v - l))) || 1, k = clamp(sat * l / M, .3, 2.2); return a.map(v => clamp(l + (v - l) * k, .008, .97)); };
  const w = W ? W.c : [.72, .28, .17], k = K ? K.c : [.16, .30, .42];
/* 封面的那道线：缩成 26 列，每列找上下明暗差最大的一行，靠近中间的优先，再拉开到 0–1 */
  const n = 26, m = 40, c2 = make(n, m), y2 = c2.getContext('2d'); y2.fillStyle = `rgb(${BARE})`; y2.fillRect(0, 0, n, m); y2.imageSmoothingQuality = 'high'; if (im) y2.drawImage(im, 0, 0, n, m); const e = y2.getImageData(0, 0, n, m).data, lm = (i, j) => e[(j * n + i) * 4] * .3 + e[(j * n + i) * 4 + 1] * .59 + e[(j * n + i) * 4 + 2] * .11; let line = Array.from({length: n}, (_, i) => { let b = 0, k = m / 2; for (let j = 5; j < m - 8; j++) { const g = Math.abs(lm(i, j - 1) + lm(i, j - 2) - lm(i, j + 1) - lm(i, j + 2)) * (1 - Math.abs(j / m - .45)); if (g > b) { b = g; k = j; } } return 1 - k / m; }); line = line.map((v, i) => (line[Math.max(0, i - 1)] + v * 2 + line[Math.min(n - 1, i + 1)]) / 4); { const a = Math.min(...line), b = Math.max(...line), d = Math.max(.08, b - a); line = line.map(v => clamp((v - a) / d, 0, 1)); }
  const kr = [.34, .25, .165], kt = (c, l, a) => c.map((v, i) => mix(v, kr[i] * l / .265, a)); return {line, snow: [.95, .905, .82], cream: [.86, .765, .60], warm: set(w, .33, 1.15), deep: kt(set(k, .19, .85), .19, .10), mid: kt(set(k, .40, .55), .40, .18), dusk: kt(set(k, .27, .72), .27, .14), sky: kt(set(k, .16, .95), .16, .12), r: Rr};
}

module.exports = { PAPER, paperTexture, fibre, dye };
