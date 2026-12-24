// 纸本那本用二维画布画的：虹彩的纸、波浪底线、扭索花、小图标、骰子压印、照片、封面、桌面的等高线、木柄邮戳的形状。
// 从网页 book.js、desk.js、seal.js（efa680f8）搬来。江、街和走过的路没搬：没有街道数据
const { HEX, SEAL, fat, die, paw, words, code, field, curve, clamp: cl, mix: mx, smooth: sm } = require('./kit.js');
const { tool: { FOOT, slab, lathe, wood, brass, ns } } = require('./print-gl.js');
const tone = require('../../skins/passport-paper.js');

const TAU = Math.PI * 2, ROSE = { x: .138, y: .46, r0: .078, R: .2875 }, PETALS = 26;
const ramp = (g, L) => { L.forEach((q) => g.addColorStop(...q)); return g; };
// 一片连着的淡虹彩
function tint(u, v) { let r = 0, g = 0, b = 0, w = 0; for (const t of tone.tint) { const a = (u - t[0]) * 1.25, d = v - t[1], k = Math.exp(-(a * a + d * d) * 12) + 1e-5; r += t[2] * k; g += t[3] * k; b += t[4] * k; w += k; } return [r / w, g / w, b / w]; }
function paper(make, W, H) {
  const nx = 48, ny = 60, F = new Float32Array((nx + 1) * (ny + 1) * 3); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j / ny * 2 - 1, q = tint(i / nx, v > 0 ? v : 1 + v); F.set(v > 0 ? q : tint(i / nx, .9 + v * .86).map((c) => c + (255 - c) * .12), (j * (nx + 1) + i) * 3); }
  const w = Math.round(W * 1.2), q = Math.round(H * 2.4), c = make(w, q), x = c.getContext('2d'), M = x.createImageData(w, q), d = M.data; let o = 0, z = 1;
  for (let j = 0; j < q; j++) { const fy = (j + .5) / q * ny, J = Math.min(ny - 1, fy | 0), b = fy - J; for (let i = 0; i < w; i++) { const fx = (i + .5) / w * nx, I = Math.min(nx - 1, fx | 0), g = fx - I, k = (J * (nx + 1) + I) * 3, l = k + (nx + 1) * 3; z = z * 16807 % 2147483647; const n = z / 2147483647 - .5; for (let t = 0; t < 3; t++) d[o++] = (F[k + t] * (1 - g) + F[k + 3 + t] * g) * (1 - b) + (F[l + t] * (1 - g) + F[l + 3 + t] * g) * b + n; d[o++] = 255; } }
  x.putImageData(M, 0, 0); return c;
}
// 底线：满页横着的细波浪，挨着的几条疏密会变，一根都不断
function waves(x, W, H, D, R) { const f = field(R), g = W * .008; x.beginPath(); for (let y = -H - W * .06; y < H + W * .06; y += g) { const P = []; for (let a = -4; a <= W + 5; a += W / 72) { const u = a / W, v = y / W; P.push([a, y + W * (f(u * 2.7 + 3, v * 6.5) * .046 + f(u * 6.5 + 11, v * 15 + 5) * .0155)]); } curve(x, P); } x.lineWidth = Math.max(.8 / D, .34); x.stroke(); }
const waveInk = (x, W, H) => ramp(x.createLinearGradient(0, H * .3, W, -H * .3), tone.wave);
// 扭索花：一支笔不抬，26 瓣画一圈，一圈压着一圈；一层套一层都是同一条式子换个系数；越往外越淡。ink 给了就只用这一种颜色
const swing = (t) => { const u = cl((t - .70) / .30), v = cl(1 - t / .34); return (2.5 - .5 * t) * Math.sqrt(Math.max(0, (1 - u * u) * (1 - v * v))); };
function rose(x, c, D, ink) {
  const n = PETALS, { r0, R } = c, M = 34, pt = (i, t, s) => { const r = mx(r0, R, t), q = (i + s * .5 * swing(t)) / n * TAU; return [c.x + Math.cos(q) * r, c.y + Math.sin(q) * r]; };
  const pen = (a, b, col) => { x.strokeStyle = ink || ramp(x.createRadialGradient(c.x, c.y, r0, c.x, c.y, R), [[0, col(a)], [.5, col((a * .8).toFixed(3))], [1, col(b)]]); x.lineWidth = Math.max(.8 / D, .32); x.beginPath(); };
  for (const [m, col] of tone.rose) { pen(.56 * (.62 + .38 * m), .26, col); for (let i = 0; i < n; i++) for (let k = 0; k <= M * 2; k++) { const u = k / M, away = u <= 1, t = (1 - Math.cos((away ? u : 2 - u) * Math.PI)) / 2; x[i || k ? 'lineTo' : 'moveTo'](...pt(i, t, (away ? -1 : 1) * mx(1, m, sm(0, .3, t)))); } x.lineJoin = 'round'; x.stroke(); }
  pen(.26, .10, tone.veil); for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) { const t = .36 + j * .066; for (let k = -6; k <= 6; k++) x[k > -6 ? 'lineTo' : 'moveTo'](...pt(i, Math.min(.99, t + .034 * (1 - k * k / 36)), k / 6)); } x.stroke();
}
const flower = (W, H) => ({ x: ROSE.x * W, y: ROSE.y * H, r0: ROSE.r0 * W, R: ROSE.R * W });
// 下页那朵，到机读码那一行前淡掉
function bloom(x, W, H, D) { rose(x, flower(W, H), D); x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = ramp(x.createLinearGradient(0, H * .66, 0, H * .82), tone.fade); x.fillRect(0, H * .66, W, H); x.restore(); }
// 小图标：爪印和骰子，横竖对齐。busy：字、印、骰子底下不放
function marks(x, W, H, busy) {
  const hue = (u) => { const L = tone.hue; let i = 1; while (i < L.length - 1 && L[i][0] < u) i++; const a = L[i - 1], b = L[i], k = cl((u - a[0]) / (b[0] - a[0])); return [1, 2, 3].map((n) => mx(a[n], b[n], k)); }, z = W * .0165;
  for (let j = -6; j < 6; j++) for (let i = 0; i < 7; i++) { const a = W * (.05 + i * .15), y = (j + .5) * W * .1, q = Math.abs(y); if (q > H - z * 1.6 || (busy && busy(a, y))) continue; const v = 1 - q / H; x.fillStyle = tone.icon(hue(cl(a / W * .86 + .16 * (y < 0 ? 1 - v : v) * (a / W)))); ((i + j) & 1 ? paw : die)(x, a, y, z); }
}
const busy = (W, H) => (a, y) => y > 0 && ((a < W * .45 && y > H * .1 && y < H * .76) || y > H * .83 || (a > W * .85 && y > H * .6) || Math.hypot(a - SEAL.x * W, y - SEAL.y * H) < SEAL.r * W + W * .012);
// 还没盖印的时候那一圈细虚线，和盖下去的外圈正好重合
function ghost(x, W, H) { const R = SEAL.r * W, r = R * .974, s = TAU / 60 / .974, X = SEAL.x * W, Y = SEAL.y * H; x.save(); x.strokeStyle = tone.ink; x.lineWidth = R * .0125; x.lineCap = 'butt'; x.globalAlpha = .62; x.beginPath(); for (let a = 0; a < TAU; a += s) { x.moveTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); x.arc(X, Y, r, a, Math.min(TAU, a + s * .6)); } x.stroke(); x.restore(); }
// 骰子：像钢印压在纸里；中间那面是爪印，旁边三面是三次掷出的点数
function pressed(x, W, H, dice, D) {
  if (!dice.length) return;
  const z = W * .056, T = tone.die, P = HEX.map((p) => [p[0] * z, p[1] * z]), Q = [[0, -.6], [.52, .3], [-.52, .3]].map((p) => [p[0] * z, p[1] * z]), F = [[Q[0], Q[1], P[1]], [Q[1], Q[2], P[3]], [Q[2], Q[0], P[5]], [Q[0], P[0], P[1]], [Q[0], P[0], P[5]], [Q[1], P[1], P[2]], [Q[1], P[2], P[3]], [Q[2], P[3], P[4]], [Q[2], P[4], P[5]], Q], mid = (f) => [0, 1].map((i) => (f[0][i] + f[1][i] + f[2][i]) / 3), poly = (f) => { f.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); };
  x.save(); x.translate(W * .926, H * .762); x.rotate(-.12); x.lineJoin = 'round'; x.beginPath(); poly(P); x.fillStyle = T.bed; x.fill();
  F.forEach((f) => { const [a, b] = mid(f), l = (-a * .6 - b * .8) / z; x.beginPath(); poly(f); x.fillStyle = l > 0 ? T.lit((.5 * l).toFixed(3)) : T.dark((-.20 * l).toFixed(3)); x.fill(); });
  const ridge = (go) => { for (const [o, c] of T.ridge) { x.save(); x.translate(o * .8, o); x.strokeStyle = x.fillStyle = c; go(); x.restore(); } };
  ridge(() => { x.lineWidth = Math.max(1 / D, .55); x.beginPath(); F.forEach(poly); x.stroke(); });
  ridge(() => { x.font = `900 ${z * .37}px ${fat}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; dice.slice(0, 3).forEach((d, i) => { const [a, b] = mid(F[[2, 0, 1][i]]); x.fillText(d.n, a, b + z * .12); }); paw(x, 0, 0, z * .15); }); x.restore();
}
function letters(x, W, H, trip, D) { pressed(x, W, H, trip.dice, D); words(x, W, H, trip, tone.ink); code(x, W, H, trip, tone.ink); }
// 封面：近黑的紫，发亮的扭索花，正中一个小徽记，两边是年份的两半
async function cover(make, W, H, E, k, D, year, R, beat) {
  const w = W + E * 2, h = H + E, T = tone.cover, c = make(w * k, h * k), x = c.getContext('2d'); x.scale(c.width / w, c.height / h); x.fillStyle = ramp(x.createLinearGradient(0, 0, w, h), T.base); x.fillRect(0, 0, w, h);
  x.save(); x.translate(E, h / 2); x.strokeStyle = T.wave; waves(x, W, H, D, R); x.restore(); x.getImageData(0, 0, 1, 1); await beat(); x.globalAlpha = .62; rose(x, { x: w / 2, y: h / 2, r0: W * .1, R: W * .285 }, D, ramp(x.createLinearGradient(w * .12, 0, w * .88, h), T.rose)); x.globalAlpha = 1; x.getImageData(0, 0, 1, 1); await beat();
  x.strokeStyle = x.fillStyle = T.text; x.lineWidth = 1.1; x.lineJoin = 'round'; const z = W * .058; x.beginPath(); HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](w / 2 + p[0] * z, h / 2 + p[1] * z)); x.closePath(); x.stroke(); paw(x, w / 2, h / 2, z * .46);
  x.font = `900 ${W * .085}px ${fat}`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(year.slice(0, 2), W * .105 + E, h / 2 + W * .004); x.fillText(year.slice(2), W * .895 + E, h / 2 + W * .004); return c;
}
// 桌面上很淡、很宽的等高线。没有走过的站的位置，就从正中一圈圈荡开
function contours(make, w, h, k, seed) {
  const e = 5, n = Math.ceil(w / e) + 1, m = Math.ceil(h / e) + 1, F = new Float32Array(n * m), z = seed % 97, r = 2;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = i * e, y = j * e; F[j * n + i] = Math.hypot(x - w / 2, y - h / 2) + Math.sin(x * .017 + z) * 16 + Math.sin(y * .013 + x * .006 + z * 2) * 20; }
  const o = new Float32Array(F.length); for (let p = 0; p < 3; p++) for (const [a, b, sa, sb] of [[m, n, n, 1], [n, m, 1, n]]) { for (let j = 0; j < a; j++) { let v = 0; const at = (i) => F[j * sa + cl(i, 0, b - 1) * sb]; for (let i = -r; i <= r; i++) v += at(i); for (let i = 0; i < b; i++) { o[j * sa + i * sb] = v / (2 * r + 1); v += at(i + r + 1) - at(i - r); } } F.set(o); }
  const c = make(w * k, h * k), x = c.getContext('2d'), S = Float32Array.from(F).sort(), N = 11, top = S[S.length - 1]; x.scale(k, k); x.beginPath();
  for (let l = 1; l < N; l++) { const u = l / N, v = (S[Math.floor(u * (S.length - 1))] + S[0] + (top - S[0]) * u * .8) / 2 + 1e-4; for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) { const a = F[j * n + i] - v, b = F[j * n + i + 1] - v, f = F[(j + 1) * n + i + 1] - v, g = F[(j + 1) * n + i] - v, P = []; if (a * b < 0) P.push(i + a / (a - b), j); if (b * f < 0) P.push(i + 1, j + b / (b - f)); if (f * g < 0) P.push(i + g / (g - f), j + 1); if (g * a < 0) P.push(i, j + a / (a - g)); for (let q = 0; q + 3 < P.length; q += 4) { x.moveTo(P[q] * e, P[q + 1] * e); x.lineTo(P[q + 2] * e, P[q + 3] * e); } } }
  x.lineWidth = 2; x.lineCap = 'round'; x.strokeStyle = tone.contour; x.stroke(); return c;
}
// 邮票的外形：四边一圈齿孔
function perforated(x, W, H) { x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'destination-out'; const nx = 11, ny = Math.round(nx * H / W), R = W / nx * .29, hole = (a, b) => { x.beginPath(); x.arc(a, b, R, 0, 7); x.fill(); }; for (let a = 0; a <= nx; a++) { hole(a * W / nx, 0); hole(a * W / nx, H); } for (let a = 0; a <= ny; a++) { hole(0, a * H / ny); hole(W, a * H / ny); } }

/* ---------- 木柄邮戳：核桃木柄，黄铜箍，木座包铜边，座前一颗铜钉指着正面。圆的、八角的、方的，跟着路线名定 ---------- */
const kind = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 4; };
function stamper(trip) {
  const T = tone.tool, s = ['round', 'oct', 'rect', 'round'][kind(trip.route)], foot = (g = 0) => (s === 'oct' ? FOOT.oct(72 + g) : s === 'rect' ? FOOT.rect(66 + g, 57 + g, 6) : FOOT.round(70 + g)), f = foot(), pad = slab(foot(-1.5), 0, 5, 1), wd = wood(...T.base, .8), hd = wood(...T.grip, .8), rim = slab(foot(1), 4, 9, 1.4), t1 = slab(foot(-1), 6, 15, 3.6), t2 = slab(foot(-12), 8, 22, 6.5), top = (x, y, z) => Math.min(t1(x, y, z), t2(x, y, z));
  const col = lathe([[0, 19, 1], [27, 19, 1], [27, 22], [24, 24, 1], [21, 25], [19.5, 28], [20, 31, 1], [0, 31, 1]]), pin = (x, y, z) => Math.hypot(x, y - (s === 'rect' ? 36 : 48), (z - (s === 'rect' ? 21.5 : 20.8)) * 1.6) - 3.4, neck = lathe([[0, 28, 1], [14, 28, 1], [13.5, 31], [10.5, 38], [10.2, 45], [13, 54, 1], [0, 54, 1]]), knob = lathe([[0, 54, 1], [13.6, 54, 1], [19.5, 61.5], [25, 70], [27.4, 80], [25.6, 90], [19.5, 98], [10, 102.4], [0, 103.6]]);
  return [
    { z: 0, box: [-82, -86, 82, 84], d: (x, y, z) => Math.min(pad(x, y, z), rim(x, y, z), top(x, y, z), col(x, y, z), pin(x, y, z)), mat(p) { const v = [pad, rim, top, col, pin].map((q) => q(...p)), i = v.indexOf(Math.min(...v)); if (i === 0) return { c: T.pad.map((q) => q * .55), s: .5, p: 20 }; if (i === 2) { const c = wd([p[2] * 1.2 + p[0] * .12, p[1] * .9 + 40, p[0] * 1.3]), w = ns(p[0] * .3, p[1] * .3) > .9 ? .8 : 1, ed = 1 + .5 * sm(-5.5, -1.2, f(p[0], p[1])) * sm(.62, .8, ns(p[0] * .12 + 5, p[1] * .12)); return { c: c.map((q) => q * w * ed), s: .8, p: 50 }; } return { c: brass(T.brass, p), m: .92, s: .3, p: 60 }; } },
    { z: 40, neck: 1, box: [-26, -56, 26, 12], d: neck, mat: (p) => ({ c: hd(p), s: 1, p: 70 }) },
    { z: 80, box: [-32, -76, 32, 12], d: knob, mat: (p) => ({ c: hd(p), s: 1.15, p: 90 }) },
  ];
}

module.exports = { paper, waves, waveInk, rose, flower, bloom, marks, busy, ghost, letters, cover, contours, perforated, stamper };
