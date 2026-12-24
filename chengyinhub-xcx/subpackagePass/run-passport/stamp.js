// 一枚橡皮印：外圈、日期、地名、路线名、爪印，墨有深有浅。从网页 seal.js 的 STAMP 搬来，只去掉了用不到的虚线圈和骰子。
// await draw(画布, { stop, date: '2026.12.23', route, ink, seed }, rest)：占满画布，透明底，只有墨。一枚要 16～37 毫秒，分画字、洇墨、白点三步，中间 rest() 让一帧
const TAU = Math.PI * 2, { SANS: HEI, fat } = require('./kit.js');
const rnd = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const tilt = seed => { const r = rnd((seed | 0) + 11); r(); return (6.2 + r() * 2.8) * Math.PI / 180; };
/* 一行很粗的字，正中在 (cx, cy)。parts：[字, 字号倍数, 字体]；放不下就整行等比缩小；描一圈边把笔画加粗 */
function line(x, parts, cx, cy, fs, max, bold, gap) {
  const run = f => { let w = 0; const g = []; for (const [s, k, font] of parts) for (const ch of s) { x.font = `${font === fat ? 900 : 600} ${f * k}px ${font}`; const m = x.measureText(ch).width; g.push([ch, k, font, w, m]); w += m + f * gap; } return [g, w - f * gap]; };
  let [g, w] = run(fs); if (w > max) { fs *= max / w; [g, w] = run(fs); }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.lineWidth = fs * bold || 1; const y = cy + fs * parts[0][1] * .355;
  for (const [ch, k, font, o] of g) { x.font = `${font === fat ? 900 : 600} ${fs * k}px ${font}`; x.fillText(ch, cx - w / 2 + o, y); if (bold) x.strokeText(ch, cx - w / 2 + o, y); }
  return w; }
function paw(x, cx, cy, r) { const e = (a, b, p, q, t) => { x.beginPath(); x.ellipse(cx + a * r, cy + b * r, p * r, q * r, t, 0, TAU); x.fill(); };
  e(-.70, -.10, .20, .29, -.42); e(-.27, -.56, .21, .32, -.12); e(.27, -.56, .21, .32, .12); e(.70, -.10, .20, .29, .42);
  x.beginPath(); x.moveTo(cx, cy - .12 * r); x.bezierCurveTo(cx + .34 * r, cy - .12 * r, cx + .66 * r, cy + .38 * r, cx + .56 * r, cy + .66 * r); x.bezierCurveTo(cx + .46 * r, cy + .90 * r, cx + .20 * r, cy + .70 * r, cx, cy + .70 * r); x.bezierCurveTo(cx - .20 * r, cy + .70 * r, cx - .46 * r, cy + .90 * r, cx - .56 * r, cy + .66 * r); x.bezierCurveTo(cx - .66 * r, cy + .38 * r, cx - .34 * r, cy - .12 * r, cx, cy - .12 * r); x.fill(); }
async function draw(cv, o, rest) {
  const x = cv.getContext('2d'), D = Math.min(cv.width, cv.height), R = D * .48, seed = o.seed | 0, r = rnd(seed * 7 + 3), a = tilt(seed), { ink } = o, F = () => fat;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, cv.width, cv.height); x.translate(cv.width / 2, cv.height / 2); x.fillStyle = x.strokeStyle = ink;
  /* 版 */
  const ring = (q, w) => { x.lineWidth = w * R; x.beginPath(); x.arc(0, 0, q * R, 0, TAU); x.stroke(); }; ring(.974, .052); ring(.88, .0178);
  x.save(); x.rotate(a); const bw = .785 * R, bh = .188 * R, c = .046 * R; x.beginPath(); x.moveTo(-bw + c, -bh); x.arcTo(bw, -bh, bw, bh, c); x.arcTo(bw, bh, -bw, bh, c); x.arcTo(-bw, bh, -bw, -bh, c); x.arcTo(-bw, -bh, bw, -bh, c); x.closePath(); x.fill();
  const day = o.date || o.name || o.stop || o.route || '', low = day === o.route ? '' : o.route, top = day === o.stop ? '' : o.stop; // 没有日期（老场次）：中间那一条写站名 name，不留空块
  const d = String(day).split(/[.\-\/]/), p = d.length > 2 ? [[String(+d[1]), 1, F('1')], ['月', .84, F('月')], [String(+d[2]), 1, F('1')], ['日', .84, F('日')]] : [[String(day), .85, HEI]];
  x.globalCompositeOperation = 'destination-out'; line(x, p, 0, 0, .345 * R, 1.3 * R, 0, .012); x.globalCompositeOperation = 'source-over';
  line(x, [[top || '', 1, F(top || '')]], 0, -.375 * R, .222 * R, 1.16 * R, 0, .02); line(x, [[low || '', 1, HEI]], 0, .325 * R, .160 * R, 1.2 * R, 0, .04); paw(x, 0, .55 * R, .072 * R); x.restore(); await rest();
  /* 墨：先让墨往纸里洇一点，边就不齐了；朝一个方向靠边的那段没压实，墨断断续续；里头也不完全匀 */
  { const W = cv.width, Q = cv.height, I = x.getImageData(0, 0, W, Q), d = I.data, q = Math.max(1, Math.round(R * .006)), n = W * Q, A = new Float32Array(n), B = new Float32Array(n), N = Float32Array.from({length: 4096}, r), nz = (u, v) => { const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (p, s) => N[(j + s & 63) * 64 + (i + p & 63)]; return (g(0, 0) * (1 - a) + g(1, 0) * a) * (1 - b) + (g(0, 1) * (1 - a) + g(1, 1) * a) * b; }; for (let i = 0; i < n; i++) A[i] = d[i * 4 + 3] / 255;
    for (const [S, D, st] of [[A, B, 1], [B, A, W]]) for (let i = 0; i < n; i++) { let v = 0; for (let k = -q; k <= q; k++) v += S[i + k * st] || 0; D[i] = v / (2 * q + 1); }
    const f = .35 + r() * .55, fx = Math.cos(f), fy = Math.sin(f), w = .62 / (2 * q + 1), sm = (a, b, v) => { v = (v - a) / (b - a); v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
    for (let j = 0, i = 0; j < Q; j++) for (let k = 0; k < W; k++, i++) { let v = A[i]; if (v < .02) { d[i * 4 + 3] = 0; continue; } const u = (k - W / 2) / R, g = (j - Q / 2) / R, e = nz(u * 46 + 90, g * 46 + 90), h_ = nz(u * 110 + 200, g * 110 + 200), big = nz(u * 7 + 40, g * 7 + 40); v = sm(.5 - w, .5 + w, v + (e - .5) * .13 + (h_ - .5) * .10); const dry = sm(.42, 1.02, u * fx + g * fy + (big - .5) * .5); v *= 1 - dry * (.34 + .62 * sm(.42, .72, h_ * .55 + e * .45)) - (big * .5 + e * .5) * .07; d[i * 4 + 3] = v * 255; }
    x.putImageData(I, 0, 0); } await rest(); x.globalCompositeOperation = 'destination-out';
  const spot = (px, py, q, k) => { x.globalAlpha = k; x.beginPath(); const n = 9, w = r() * TAU; for (let i = 0; i < n; i++) { const t = w + i / n * TAU, z = q * (.86 + r() * .28); x[i ? 'lineTo' : 'moveTo'](px + Math.cos(t) * z, py + Math.sin(t) * z); } x.closePath(); x.fill(); }; x.fillStyle = ink;
  const nest = Array.from({length: 9}, () => { const t = r() * TAU, q = Math.sqrt(r()) * R; return [Math.cos(t) * q, Math.sin(t) * q, (.12 + r() * .2) * R]; });
  for (let i = 0; i < 620; i++) { let px, py; if (i % 5 < 3) { const [u, v, s] = nest[i % 9], t = r() * TAU, q = (r() + r() - 1) * s; px = u + Math.cos(t) * q; py = v + Math.sin(t) * q; } else { const t = r() * TAU, q = Math.sqrt(r()) * R * 1.01; px = Math.cos(t) * q; py = Math.sin(t) * q; } const z = r() * (Math.abs(py) > .2 * R && Math.abs(py) < .52 * R ? .72 : 1); /* 小字那两行不放大白点，笔画不断 */ spot(px, py, R * (.0018 + Math.pow(z, 9) * .011 + z * .0014), .7 + r() * .3); }
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; return cv; }

module.exports = { draw };
