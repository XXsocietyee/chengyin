/* 护照。BOOK2.show(T, {back})：一整屏；BOOK2.prep(T)：上一屏先把图备好。【pass】任务书是 proto/run/PASSPORT.md，尺寸都从那里来。
   整屏一张画布，按屏幕原像素直接画，画一次就存住，静止时不重画。线全是路径，不经过贴图，放大也不糊。
   单位是 CSS 像素：页宽 W，页高 H，中缝在 y = 0，上页为负，页的左边是 x = 0。
   T.map 有真实街道的路线（现在只有示范线）才画地图；没有就不画，也不留空位 */
const BOOK2 = (() => {
  const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mx = (a, b, u) => a + (b - a) * u, sm = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const cv = (w, q) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(q); return c; }, img = u => new Promise(r => { if (!u) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; }), beat = () => new Promise(r => setTimeout(r)), css = (v, a = 1) => `rgba(${v.map(q => Math.round(cl(q) * 255)).join(',')},${a})`;
  const SANS = '"PingFang SC","Noto Sans SC","Heiti SC","Microsoft YaHei",sans-serif';
  const RATIO = 1.63, ROSE = {x: .20, y: .46, r0: .08, R: .25, n: 26}, SEAL = {x: .683, y: .455, r: .225}, LEFT = .045;

  /* 机读字：自己画的单线字，4 × 6 的格子 */
  const OCR = {0: 'M1 0H3Q4 0 4 1V5Q4 6 3 6H1Q0 6 0 5V1Q0 0 1 0Z', 1: 'M.6 1.2L2.2 0V6M.4 6H4', 2: 'M0 1Q0 0 1 0H3Q4 0 4 1V2Q4 3 3 3.2L1 3.8Q0 4.2 0 5V6H4', 3: 'M0 0H4L1.8 2.4Q4 2.4 4 4.2Q4 6 2 6H1Q0 6 0 5', 4: 'M3 6V0L0 4.2H4', 5: 'M4 0H.5V2.6H2.6Q4 2.6 4 4.3Q4 6 2.6 6H1Q0 6 0 5', 6: 'M3.4 0Q0 1.2 0 4.2Q0 6 2 6Q4 6 4 4.3Q4 2.7 2.2 2.7Q.6 2.7 .1 3.9', 7: 'M0 0H4V1L1.6 6', 8: 'M2 0Q3.6 0 3.6 1.4Q3.6 2.8 2 2.8Q.4 2.8 .4 1.4Q.4 0 2 0ZM2 2.8Q4 2.8 4 4.4Q4 6 2 6Q0 6 0 4.4Q0 2.8 2 2.8Z', 9: 'M.6 6Q4 4.8 4 1.8Q4 0 2 0Q0 0 0 1.7Q0 3.3 1.8 3.3Q3.4 3.3 3.9 2.1', '<': 'M3.6 .8L.6 3L3.6 5.2', A: 'M0 6V2.4L2 0L4 2.4V6M0 4H4', C: 'M4 1Q4 0 3 0H1Q0 0 0 1V5Q0 6 1 6H3Q4 6 4 5', D: 'M0 0H2.4Q4 0 4 1.8V4.2Q4 6 2.4 6H0Z', E: 'M4 0H0V6H4M0 3H3', H: 'M0 0V6M4 0V6M0 3H4', I: 'M.6 0H3.4M2 0V6M.6 6H3.4', K: 'M0 0V6M4 0L.2 3.4M1.4 2.6L4 6', M: 'M0 6V0L2 2.8L4 0V6', N: 'M0 6V0L4 6V0', P: 'M0 6V0H2.8Q4 0 4 1.7Q4 3.4 2.8 3.4H0', S: 'M4 .9Q4 0 3 0H1Q0 0 0 1.4Q0 2.6 1 2.8L3 3.2Q4 3.4 4 4.6Q4 6 3 6H1Q0 6 0 5.1', T: 'M0 0H4M2 0V6', X: 'M0 0L4 6M4 0L0 6'};

  /* ---------- 1 纸：一片连着的淡虹彩。九个取色点按远近揉在一起；中缝两边由暗到亮 ---------- */
  const TINT = [[.04, .94, 0xd4cbf4], [.03, .5, 0xd4cdf6], [.05, .08, 0xdbe3f4], [.46, .45, 0xcde2f3], [.5, .92, 0xcadbf1], [.7, .42, 0xd4f0ec], [.95, .5, 0xe5f1e5], [.94, .93, 0xd9f0e7], [.96, .06, 0xf0e7df]].map(([x, y, c]) => [x, y, c >> 16, c >> 8 & 255, c & 255]);
  function tint(u, v) { let r = 0, g = 0, b = 0, w = 0; for (const t of TINT) { const a = (u - t[0]) * 1.25, d = v - t[1], k = Math.exp(-(a * a + d * d) * 9) + 1e-4; r += t[2] * k; g += t[3] * k; b += t[4] * k; w += k; } return [r / w, g / w, b / w]; }
  const GUT = [0xc4 / 255, 0xc3 / 255, 0xd6 / 255];
  function paper(W, H, D) { const nx = 48, ny = 60, F = new Float32Array((nx + 1) * (ny + 1) * 3); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j / ny * 2 - 1, q = tint(i / nx, v > 0 ? v : 1 + v), p = v > 0 ? q : tint(i / nx, 1 + v * .8), k = (j * (nx + 1) + i) * 3; F[k] = p[0]; F[k + 1] = p[1]; F[k + 2] = p[2]; }
    const s = Math.min(1, 1.5 / D) * D, w = Math.round(W * s), q = Math.round(H * 2 * s), c = cv(w, q), x = c.getContext('2d'), M = x.createImageData(w, q), d = M.data; let o = 0, z = 1;
    for (let j = 0; j < q; j++) { const y = (j + .5) / q * 2 - 1, e = Math.abs(y) * H / W, a = cl(1 - e / .06), dark = y < 0 ? a * a * (.55 + .45 * a) : a * a * a * .82, fy = (j + .5) / q * ny, J = Math.min(ny - 1, fy | 0), b = fy - J; for (let i = 0; i < w; i++) { const fx = (i + .5) / w * nx, I = Math.min(nx - 1, fx | 0), g = fx - I, k = (J * (nx + 1) + I) * 3, l = k + (nx + 1) * 3; z = z * 16807 % 2147483647; const n = z / 2147483647 - .5; for (let t = 0; t < 3; t++) { const v = (F[k + t] * (1 - g) + F[k + 3 + t] * g) * (1 - b) + (F[l + t] * (1 - g) + F[l + 3 + t] * g) * b; d[o++] = v + (GUT[t] * 255 - v) * dark + n; } d[o++] = 255; } }
    x.putImageData(M, 0, 0); return c; }

  /* ---------- 2 底线：满页横着的细波浪，像等高线，挨着的几条疏密会变，一根都不断 ---------- */
  const field = R => { const n = 32, N = Float32Array.from({length: n * n}, R), at = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j), g = (a, b) => N[((b % n + n) % n) * n + (a % n + n) % n]; return mx(mx(g(i, j), g(i + 1, j), u), mx(g(i, j + 1), g(i + 1, j + 1), u), v) - .5; }; return at; };
  function smooth(x, P) { x.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length - 1; i++) x.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); const l = P[P.length - 1]; x.lineTo(l[0], l[1]); }
  function waves(x, W, H, D, R) { const f = field(R), g = W * .008; x.beginPath(); for (let y = -H - W * .06; y < H + W * .06; y += g) { const P = []; for (let a = -4; a <= W + 5; a += W / 72) { const u = a / W, v = y / W; P.push([a, y + W * (f(u * 4.2 + 3, v * 7) * .034 + f(u * 9 + 11, v * 13 + 5) * .009)]); } smooth(x, P); } x.lineWidth = Math.max(.8 / D, .34); x.stroke(); }

  /* ---------- 3 扭索花：一支笔不抬，转一圈出 26 瓣 ----------
     r = 中 + 幅·cos t，角 = t / 26 + 摆·sin t，t 走 26 圈正好接上。里面的网是同一条式子换幅和摆，一层套一层 */
  function loop(x, c, amp, sway, lean, off) { const {n, r0, R} = c, mid = (r0 + R) / 2, a0 = (R - r0) / 2, N = n * 44; for (let i = 0; i <= N; i++) { const t = i / N * n * TAU, r = mid + off + a0 * amp * Math.cos(t), q = (t + Math.PI * .5) / n + (sway * Math.sin(t) * (1 + .42 * Math.cos(t)) + lean * Math.cos(t)) / r; x[i ? 'lineTo' : 'moveTo'](c.x + Math.cos(q) * r, c.y + Math.sin(q) * r); } x.closePath(); }
  function rose(x, c, W, D) { const go = (col, w, F) => { x.strokeStyle = col; x.lineWidth = Math.max(.8 / D, w); x.beginPath(); F.forEach(f => loop(x, c, ...f)); x.stroke(); }, s = W * .041, d = W * .085;
    go('rgba(176,120,206,.34)', .3, [.86, .7, .53, .36, .2].map(k => [k, s * k, 0, d * (1 - k) * .35]));
    go('rgba(110,116,222,.30)', .3, [[.98, s * .62, s * .5, 0], [.98, s * .62, -s * .5, 0], [.98, s * .3, s * .9, 0], [.98, s * .3, -s * .9, 0]]);
    go('rgba(86,84,206,.52)', .42, [[1, s, 0, 0], [.955, s * .93, 0, 0]]); }

  /* ---------- 4 小图标：只有爪印和骰子，横竖对齐；颜色跟着那一处的虹彩走，第一眼看不见 ---------- */
  const DIE = (() => { const P = Array.from({length: 6}, (_, i) => [Math.cos(i / 6 * TAU - TAU / 4), Math.sin(i / 6 * TAU - TAU / 4)]), Q = [[0, -.56], [.5, .3], [-.5, .3]]; return [[...P, P[0]], [...Q, Q[0]], ...[[0, 0], [1, 0], [5, 0], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2]].map(([a, b]) => [P[a], Q[b]])]; })();
  function paw(x, a, b, z) { const e = (p, q, u, v, r) => { x.moveTo(a + p * z + u * z * Math.cos(r), b + q * z + u * z * Math.sin(r)); x.ellipse(a + p * z, b + q * z, u * z, v * z, r, 0, TAU); }; x.beginPath(); e(-.72, -.14, .2, .29, -.42); e(-.27, -.58, .21, .31, -.1); e(.27, -.58, .21, .31, .1); e(.72, -.14, .2, .29, .42); e(0, .36, .52, .42, 0); x.fill(); }
  function marks(x, W, H, D, skip) { const hue = u => u < .4 ? mix3([150, 120, 226], [84, 176, 214], sm(0, .4, u)) : u < .72 ? mix3([84, 176, 214], [96, 186, 140], sm(.4, .72, u)) : mix3([96, 186, 140], [206, 170, 84], sm(.72, 1, u)), mix3 = (a, b, u) => a.map((v, i) => mx(v, b[i], u)), z = W * .0165;
    for (let j = -6, y; y = (j + .5) * W * .1, j < 6; j++) for (let i = 0; i < 7; i++) { const a = W * (.05 + i * .15), q = Math.abs(y); if (q > H - z * 1.6 || skip(a, y)) continue; const v = 1 - q / H, c = hue(cl(a / W + (y < 0 ? .1 * v : .12 * (v - .5)))).map(Math.round).join(','); if ((i + j) & 1) { x.fillStyle = `rgba(${c},.36)`; paw(x, a, y, z); } else { x.strokeStyle = `rgba(${c},.55)`; x.lineWidth = Math.max(1 / D, .5); x.lineJoin = 'round'; x.beginPath(); DIE.forEach(L => L.forEach((p, k) => x[k ? 'lineTo' : 'moveTo'](a + p[0] * z, y + p[1] * z))); x.stroke(); } } }

  /* ---------- 5 字：一种深墨 ---------- */
  const two = v => String(v).padStart(2, '0'), short = v => String(v).replace(/[（(].*$/, ''), names = T => { const s = T.stops; return [(s[0] || {}).name || T.name, (s[s.length - 1] || {}).name || T.city || ''].map(short); };
  function words(x, W, H, T, ink) { const at = W * LEFT, max = W * (SEAL.x - SEAL.r - .022) - at, N = names(T), done = T.stops.filter(s => s.done).length || T.stops.length; x.fillStyle = x.strokeStyle = ink; x.lineJoin = 'round'; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    /* 量着排：字高按「国」这样的方块字算，行的正中落在给定的高度上 */
    const row = (s, y, size, fat, gap) => { let f = size; const wd = () => { x.font = `800 ${f}px ${SANS}`; return [...s].reduce((w, ch) => w + x.measureText(ch).width + f * gap, -f * gap); }; let w = wd(); if (w > max) { f *= max / w; w = wd(); } const m = x.measureText('国'), b = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; let a = at - x.measureText(s[0]).actualBoundingBoxLeft * -1 * 0; x.lineWidth = f * fat; for (const ch of s) { x.fillText(ch, a, b); if (fat) x.strokeText(ch, a, b); a += x.measureText(ch).width + f * gap; } };
    row(`第 ${done} 站 / 共 ${T.stops.length} 站`, H * .16, W * .0235, .02, 0); N.forEach((s, i) => row(s, H * (i ? .54 : .34), W * .072, .055, -.035)); row(T.km ? `走了 ${T.km} 公里` : `走了 ${T.mins} 分钟`, H * .70, W * .0235, .02, 0); }
  function code(x, W, H, T, ink) { const D = T.dice || [], s = (`P<CHEIN<<${T.date.replace(/\D/g, '')}<<${two(T.stops.length)}ST<<${String(Math.round((T.km || 0) * 1000)).padStart(4, '0')}M<<${D.map(d => 'D' + two(d.v)).join('')}` + '<'.repeat(44)).slice(0, 40), q = W * .022, k = q / 6, a0 = W * LEFT, st = (W * (1 - LEFT * 2) - 4 * k) / (s.length - 1), P = new Path2D(); [...s].forEach((ch, i) => { if (OCR[ch]) P.addPath(new Path2D(OCR[ch]), new DOMMatrix([k, 0, 0, k, a0 + i * st, H * .895 - q / 2])); }); x.save(); x.globalAlpha = .6; x.strokeStyle = ink; x.lineWidth = W * .0024; x.lineCap = x.lineJoin = 'round'; x.stroke(P); x.restore(); }

  /* ---------- 7 照片：米白边，影子又大又软，偏右下 ---------- */
  function print(x, W, D, im, s) { const w = s.w * W, q = s.q * W, b = W * .025; x.save(); x.translate(s.x * W, s.y * W); x.rotate(s.r * Math.PI / 180); x.fillStyle = '#f0ebe5';
    [[.052, .085, .30], [.012, .02, .22]].forEach(([o, r, a]) => { x.shadowColor = `rgba(30,22,64,${a})`; x.shadowOffsetX = W * o * .6 * D; x.shadowOffsetY = W * o * D; x.shadowBlur = W * r * D; x.fillRect(-w / 2, -q / 2, w, q); }); x.shadowColor = 'transparent';
    const iw = w - b * 2, iq = q - b * 2, k = Math.max(iw / im.width, iq / im.height), sw = iw / k, sh = iq / k; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, -iw / 2, -iq / 2, iw, iq);
    x.lineWidth = .5; x.strokeStyle = 'rgba(40,30,50,.16)'; x.strokeRect(-iw / 2, -iq / 2, iw, iq); let g = x.createLinearGradient(-w / 2, -q / 2, w / 2, q / 2); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(.4, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(40,30,70,.07)'); x.fillStyle = g; x.fillRect(-w / 2, -q / 2, w, q); x.restore(); }
  /* 选两张最有东西的：颜色多、反差大；玩家自己拍的先用 */
  async function pick(T) { if (T.photos === null) return []; const U = [...new Set([...(T.photos || []), ...T.stops.map(s => s.pic)].filter(u => typeof u === 'string' && u))], A = (await Promise.all(U.slice(0, 12).map(img))).map((im, i) => { if (!im) return null; const c = cv(24, 24), x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(im, 0, 0, 24, 24); const d = x.getImageData(0, 0, 24, 24).data; let s = 0, l = 0, l2 = 0, hot = 0; for (let j = 0; j < d.length; j += 4) { const M = Math.max(d[j], d[j + 1], d[j + 2]), m = Math.min(d[j], d[j + 1], d[j + 2]); s += M - m; if (m > 232) hot++; l += M; l2 += M * M; } const n = d.length / 4; return {im, i, v: s / n + Math.sqrt(Math.max(0, l2 / n - (l / n) ** 2)) * .8 - hot / n * 130 + (i < (T.photos || []).length ? 999 : 0)}; }).filter(Boolean); return A.sort((a, b) => b.v - a.v).slice(0, 2).sort((a, b) => b.i - a.i).map(a => a.im); }
  const SHOT = [{x: .262, y: -.375, w: .455, q: .60, r: -3}, {x: .735, y: -.365, w: .455, q: .60, r: 4}];

  /* ---------- 摆在哪 ---------- */
  const size = () => { const sw = ph().offsetWidth, sh = ph().offsetHeight, D = Math.min(3, Math.max(BOOK2.dpr || 0, devicePixelRatio || 1)), small = sh < 700, head = small ? 128 : 176, W = Math.min(sw * .92, (sh - head - 40) / (2 / RATIO + .1)), H = W / RATIO; return {sw, sh, D, W, H, x: (sw - W) / 2, mid: head + W * .07 + H + Math.max(0, (sh - head - W * .07 - H * 2) * .38), small}; };
  /* 墨跟着背景走：同一个色相，压到很深。白纸上至少 8 倍对比 */
  const inkOf = t => { const h = t.h, f = (s, l) => { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map(n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))); }; return f(.78, h > 40 && h < 200 ? .2 : .33); };
  const box = (x, a, b, w, q, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + q, r); x.arcTo(a + w, b + q, a, b + q, r); x.arcTo(a, b + q, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };

  async function paint(T, Z) { const {sw, sh, D, W, H} = Z, ms = {}; let t0 = performance.now(); const lap = n => { const t = performance.now(); ms[n] = Math.round(t - t0); t0 = t; };
    const [tone, desk, ps] = await Promise.all([DESK.tone(T), DESK.paint(T, sw, sh, D), BOOK2.bare ? [] : pick(T)]); lap('取图和背景');
    const c = cv(sw * D, sh * D), x = c.getContext('2d'), ink = css(inkOf(tone)), E = W * .013; x.drawImage(desk, 0, 0, c.width, c.height); x.setTransform(D, 0, 0, D, Z.x * D, Z.mid * D);
    /* 护照的影子：往右下，又大又软；贴着边再来一层紧的 */
    x.fillStyle = '#170622'; [[.045, .07, .13, .42], [.008, .014, .03, .34]].forEach(([a, b, r, k]) => { x.shadowColor = `rgba(8,3,26,${k})`; x.shadowOffsetX = W * a * D; x.shadowOffsetY = W * b * D; x.shadowBlur = W * r * D; box(x, -E, -H - E, W + E * 2, H * 2 + E * 2, W * .04); x.fill(); }); x.shadowColor = 'transparent';
    x.save(); box(x, 0, -H, W, H * 2, W * .03); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(paper(W, H, D), 0, -H, W, H * 2); lap('纸'); await beat(); t0 = performance.now();
    x.globalCompositeOperation = 'multiply'; x.strokeStyle = 'rgba(120,124,176,.30)'; waves(x, W, H, D, rng(T.seed + 7)); lap('底线');
    rose(x, {n: ROSE.n, x: ROSE.x * W, y: ROSE.y * H, r0: ROSE.r0 * W, R: ROSE.R * W}, W, D); lap('扭索'); await beat(); t0 = performance.now();
    const inBox = (a, y) => y > 0 && (a < W * .45 && y > H * .1 && y < H * .76 || y > H * .83); marks(x, W, H, D, inBox); lap('图标');
    /* 6 印 */ const s = cv(SEAL.r * 2 * W / .96 * D, SEAL.r * 2 * W / .96 * D), z = s.width / D; STAMP.draw(s, {stop: names(T)[1], date: T.date, route: T.name, ink, seed: T.seed, mark: 'paw', ghost: !!BOOK2.ghost}); x.drawImage(s, SEAL.x * W - z / 2, SEAL.y * H - z / 2, z, z); lap('印');
    x.globalCompositeOperation = 'source-over'; words(x, W, H, T, ink); code(x, W, H, T, ink); x.restore();
    x.fillStyle = 'rgba(60,50,96,.30)'; x.fillRect(0, -.35, W, .7); lap('字');
    ps.forEach((im, i) => print(x, W, D, im, SHOT[i])); lap('照片');
    return {c, tone, ink, ms}; }

  /* 上一屏先备好。同一趟只做一次，留最近两趟 */
  const baked = new Map();
  function prep(T) { const Z = size(), key = [T.id, T.look, T.pal, T.cover, T.date, names(T), T.stops.length, T.km, (T.photos || []).length, Z.sw, Z.sh, Z.D, BOOK2.bare, BOOK2.ghost].join('|'); if (!baked.has(key)) { if (baked.size > 1) baked.delete(baked.keys().next().value); const p = paint(T, Z); baked.set(key, p); p.catch(() => baked.delete(key)); } return baked.get(key); }

  let cur = null; const kill = () => { if (!cur) return; cur.dead = 1; removeEventListener('keydown', cur.key, true); cur = null; };
  async function open(T, o = {}) { kill(); clearLayers(); setLook(S.fam, S.pal); ph().classList.remove('light-sb'); const s = screen('bk-scr'), me = cur = {s, T}, Z = size(); DESK.tone(T).then(t => { s.style.background = css(t.rgb); }); s._cleanup = () => { if (cur === me) kill(); };
    me.leave = () => { if (me.out) return; me.out = 1; o.back && o.back(); }; me.key = e => { if (e.key === 'Escape' && o.back) { e.preventDefault(); me.leave(); } }; addEventListener('keydown', me.key, true); let x0 = null; s.addEventListener('pointerdown', e => { if (o.back && e.clientX - s.getBoundingClientRect().left < 22) x0 = e.clientX; }); s.addEventListener('pointermove', e => { if (x0 != null && e.clientX - x0 > 56) { x0 = null; me.leave(); } }); ['pointerup', 'pointercancel'].forEach(n => s.addEventListener(n, () => { x0 = null; }));
    const B = await prep(T); if (me.dead) return; me.bake = B.ms; const c = B.c, d = T.date.split('.'), hd = document.createElement('h1'); c.className = 'bk-gl'; hd.className = 'bk-n'; hd.innerHTML = '<b></b><b></b>'; hd.children[0].textContent = short(T.city || T.name); hd.children[1].textContent = `${+d[1]}月${+d[2]}日`; hd.style.top = Z.mid - Z.H - Z.W * (B.shots === 0 ? .1 : .125) - 34 + 'px'; s.append(c, hd); me.ready = 1; return me; }
  const show = (T, o) => open(T, o).catch(e => console.error('book', e.stack || e));
  return {show, prep, kill, dpr: 0, bare: 0, ghost: 0, SEAL, get cur() { return cur; }};
})();
