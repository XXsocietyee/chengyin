// 末世那本用二维画布画的：两色没对准的底纹、骰子压印、字、印、旧照片、胶带、回形针、漏版的封面、铁章的形状。
// 从网页 book-survival.js（ca7b768c）搬来。江、街、红铅笔的路线没搬：没有街道数据
const { HEX, RAD, SEAL, fat, die, paw, words, code, random, mix: mx, smooth: sm } = require('./kit.js');
const { tool: { FOOT, slab, lathe, brass, ns, fb }, print: { fill } } = require('./print-gl.js');
const tone = require('../../skins/passport-survival.js');

const TAU = Math.PI * 2;
const ROSE = { x: .205, y: .46, r: .25 };          // 底纹正中那颗骰子
const facets = (z) => { const P = HEX.map((p) => [p[0] * z, p[1] * z]), Q = [[0, -.6], [.52, .3], [-.52, .3]].map((p) => [p[0] * z, p[1] * z]); return [Q, [Q[0], Q[1], P[1]], [Q[1], Q[2], P[3]], [Q[2], Q[0], P[5]], [Q[0], P[0], P[1]], [Q[0], P[0], P[5]], [Q[1], P[1], P[2]], [Q[1], P[2], P[3]], [Q[2], P[3], P[4]], [Q[2], P[4], P[5]]]; };
const poly = (x, f) => { f.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.closePath(); };
// 在一块形状里排线：方向 r、间距 g、粗 w
function hatch(x, f, r, g, w) { const co = Math.cos(r), si = Math.sin(r), V = f.map((p) => -p[0] * si + p[1] * co), U = f.map((p) => p[0] * co + p[1] * si), n = f.length; x.lineWidth = w; x.beginPath(); for (let v = Math.ceil(Math.min(...V) / g) * g; v < Math.max(...V); v += g) { const C = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((V[i] - v) * (V[j] - v) < 0) { const t = (v - V[i]) / (V[j] - V[i]); C.push(U[i] + (U[j] - U[i]) * t); } } C.sort((a, b) => a - b); for (let i = 0; i + 1 < C.length; i += 2) { x.moveTo(C[i] * co - v * si, C[i] * si + v * co); x.lineTo(C[i + 1] * co - v * si, C[i + 1] * si + v * co); } } x.stroke(); }

// 底纹：两块版各印一次，第二块歪了。线的粗细就是深浅
function plates(x, W, H) {
  const cx = ROSE.x * W, cy = ROSE.y * H, z = W * ROSE.r, n = 20, far = W * 1.5;
  const rays = (c, k) => { const g = x.createRadialGradient(0, 0, z, 0, 0, W * 1.15); g.addColorStop(0, c(k)); g.addColorStop(1, c(k * .45)); return g; };
  x.save(); x.translate(cx, cy); x.rotate(-.035); x.lineCap = 'butt';
  /* 第一块版：橘红。光和骰子暗的几面 */ x.strokeStyle = rays(tone.orange, .34);
  for (let i = 0; i < n; i++) { const a = (i + .02) / n * TAU, b = (i + .48) / n * TAU, r = z * 1.10; hatch(x, [[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a) * far, Math.sin(a) * far], [Math.cos(b) * far, Math.sin(b) * far], [Math.cos(b) * r, Math.sin(b) * r]], .26, W * .0074, W * .0024); }
  const F = facets(z), T = [0, .16, .30, .10, .10, .06, .26, .40, .34, .16];
  x.strokeStyle = tone.orange(.40); F.forEach((f, i) => { if (T[i]) hatch(x, f, .26 + i * 1.13, W * .0082, W * .0082 * T[i]); });
  /* 第二块版：青绿，往右下偏了一点。轮廓、棱和光的边 */ x.translate(W * .0062, W * .0042); x.rotate(.006); x.lineJoin = 'round';
  x.strokeStyle = tone.green(.50); x.lineWidth = W * .0013; x.beginPath(); F.forEach((f) => poly(x, f)); x.stroke(); x.lineWidth = W * .0021; x.beginPath(); poly(x, HEX.map((p) => [p[0] * z * 1.035, p[1] * z * 1.035])); x.stroke();
  x.strokeStyle = tone.green(.30); F.forEach((f, i) => hatch(x, f, .26 + i * 1.13 + Math.PI / 2, W * .0105, W * .0014 * (.5 + T[i] * 2)));
  x.strokeStyle = rays(tone.green, .42); x.lineWidth = W * .0015; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (Math.floor(i / 2) + (i & 1 ? .48 : .02)) / n * TAU, r = z * 1.10; x.moveTo(Math.cos(a) * r, Math.sin(a) * r); x.lineTo(Math.cos(a) * far, Math.sin(a) * far); } x.stroke(); x.restore();
}
// 小图标：爪印和骰子，两个颜色各印一次，也没对准。再把大字、印、机读码底下的线擦淡
function marks(x, W, H) {
  const z = W * .0165;
  for (let j = -6; j < 6; j++) for (let i = 0; i < 7; i++) { const a = W * (.05 + i * .15), y = (j + .5) * W * .1; if (Math.abs(y) > H - z * 1.6 || (y > 0 && (a < W * .5 || y > H * .83 || (a > W * .85 && y > H * .6) || Math.hypot(a - SEAL.x * W, y - SEAL.y * H) < SEAL.r * W * 1.06))) continue; const f = (i + j) & 1 ? paw : die; x.fillStyle = tone.orange(.22); f(x, a, y, z); x.fillStyle = tone.green(.17); f(x, a + W * .0075, y + W * .005, z); }
  x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = tone.solid; x.globalAlpha = .34; x.fillRect(W * .035, H * .24, W * .40, H * .40); x.globalAlpha = .5; x.beginPath(); x.arc(SEAL.x * W, SEAL.y * H, SEAL.r * W * .97, 0, 7); x.fill(); x.fillRect(W * .035, H * .872, W * .93, H * .046); x.restore();
}
// 骰子压印：没有墨，铁钳子夹出来的
function pinch(x, W, H, dice, D) {
  if (!dice.length) return;
  const z = W * .056, F = facets(z), mid = (f) => [0, 1].map((i) => (f[0][i] + f[1][i] + f[2][i]) / 3), n = `900 ${z * .39}px ${fat}`;
  x.save(); x.translate(W * .922, H * .735); x.rotate(-.12); x.lineJoin = 'round'; x.beginPath(); poly(x, HEX.map((p) => [p[0] * z * 1.12, p[1] * z * 1.12])); x.fillStyle = tone.die.bed; x.fill();
  F.forEach((f) => { const [a, b] = mid(f), l = (-a * .6 - b * .8) / z; x.beginPath(); poly(x, f); x.fillStyle = l > 0 ? tone.die.lit((.55 * l).toFixed(3)) : tone.die.dark((-.34 * l).toFixed(3)); x.fill(); });
  const ridge = (go) => { for (const [o, c] of tone.die.ridge) { x.save(); x.translate(o * .8, o); x.strokeStyle = x.fillStyle = c; go(); x.restore(); } };
  ridge(() => { x.lineWidth = Math.max(1 / D, .6); x.beginPath(); F.forEach((f) => poly(x, f)); x.stroke(); });
  ridge(() => { x.font = n; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; dice.slice(0, 3).forEach((d, i) => { const [a, b] = mid([F[3], F[1], F[2]][i]); x.fillText(d.n, a, b + z * .12); }); paw(x, 0, 0, z * .15); });
  x.restore();
}
function letters(x, W, H, trip, D) { pinch(x, W, H, trip.dice, D); words(x, W, H, trip, tone.ink); code(x, W, H, trip, tone.ink); x.globalAlpha = .5; code(x, W, H, trip, tone.ink); x.globalAlpha = 1; }

/* ---------- 贴上去的：照片旧了，胶带黄了，回形针锈了 ---------- */
function photo(make, W, k, im, w, h) {
  const b = W * .025, c = make(w * k, h * k), x = c.getContext('2d'); x.scale(c.width / w, c.height / h); x.fillStyle = tone.print.white; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; fill(x, im, b, b, w - b * 2, h - b * 2); x.lineWidth = .5; x.strokeStyle = tone.print.line; x.strokeRect(b, b, w - b * 2, h - b * 2); return c;
}
function old(c, W, k, R) {
  const x = c.getContext('2d'), w = c.width / k, h = c.height / k, T = tone.old; x.save(); x.setTransform(k, 0, 0, k, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = T.wash; x.fillRect(0, 0, w, h); let g = x.createLinearGradient(0, 0, w * .4, h); T.fade.forEach((q, i) => g.addColorStop(i, q)); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'source-over'; x.lineCap = x.lineJoin = 'round';
  /* 药膜的细裂：从折过的那一角往里爬，越走越细，会分岔 */
  const crack = (a, b, r, l, z) => { let t = 0; const st = W * .0042; while (t < l) { const n = 1 - t / l; r += (R() - .5) * .85; const u = a + Math.cos(r) * st, v = b + Math.sin(r) * st; x.lineWidth = (.18 + .34 * n) * z; x.strokeStyle = T.crack((.20 + .42 * n).toFixed(2)); x.beginPath(); x.moveTo(a, b); x.lineTo(u, v); x.stroke(); if (z > .6 && R() < .10) crack(u, v, r + (R() < .5 ? -.8 : .8), l * .28 * n, z * .6); a = u; b = v; t += st; r += (-.86 - r) * .12; } };
  const q = W * .06; for (let i = 0; i < 4; i++) { const u = (i + .5) / 4; crack(w - q * (1 - u), h - q * 1.15 * u, -.86 - .5 + u, W * (.05 + R() * .07), 1); }
  /* 折过的一角 */ x.strokeStyle = T.fold[0]; x.lineWidth = .9; x.beginPath(); x.moveTo(w - q, h); x.lineTo(w, h - q * 1.15); x.stroke(); x.strokeStyle = T.fold[1]; x.lineWidth = .6; x.beginPath(); x.moveTo(w - q + 1, h); x.lineTo(w, h - q * 1.15 + 1.1); x.stroke(); g = x.createLinearGradient(w, h, w - q * .5, h - q * .55); T.corner.forEach((p, i) => g.addColorStop(i, p)); x.fillStyle = g; x.beginPath(); x.moveTo(w - q, h); x.lineTo(w, h - q * 1.15); x.lineTo(w, h); x.fill(); x.restore(); return c;
}
function tape(make, k, w, h, R) {
  const T = tone.tape, p = 3, c = make((w + p * 2) * k, (h + p * 2) * k), x = c.getContext('2d'); x.scale(k, k); x.translate(p, p); const L = [], Q = [], n = 9; for (let i = 0; i <= n; i++) { L.push([(i & 1) * 1.7 + R() * .7, h * i / n]); Q.push([w - (i & 1) * 1.7 - R() * .7, h * (1 - i / n)]); }
  const shape = () => { x.beginPath(); for (let i = 0; i <= 2 * n + 1; i++) x[i ? 'lineTo' : 'moveTo'](...(i <= n ? L[n - i] : Q[2 * n + 1 - i])); x.closePath(); };
  x.save(); x.shadowColor = T.shadow; x.shadowBlur = 2.2 * k; x.shadowOffsetX = .8 * k; x.shadowOffsetY = 1.2 * k; shape(); x.fillStyle = T.body; x.fill(); x.restore(); shape(); x.save(); x.clip();
  const g = x.createLinearGradient(0, 0, 0, h); T.shine.forEach((q) => g.addColorStop(...q)); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { const a = R() * w, d = R() * 14 - 7; x.strokeStyle = T.crease[i & 1]; x.lineWidth = .3 + R() * .5; x.beginPath(); x.moveTo(a, -1); x.quadraticCurveTo(a + d, h * .5, a + d * .4, h + 1); x.stroke(); }
  for (let i = 0; i < 26; i++) { x.fillStyle = T.dirt((.12 + R() * .3).toFixed(2)); x.beginPath(); x.arc(R() * w, (R() < .5 ? R() * .12 : 1 - R() * .12) * h, .25 + R() * .6, 0, 7); x.fill(); } x.restore(); return { c, w: w + p * 2, h: h + p * 2 };
}
function clip(make, W, k) {
  const T = tone.clip, w = W * .052, h = W * .150, c = make(w * k, h * k), x = c.getContext('2d'); x.scale(k, k); x.lineCap = x.lineJoin = 'round'; const m = w / 2, a = w * .30, b = w * .19, t = h * .10, e = h * .94;
  const wire = () => { x.beginPath(); x.moveTo(m - a, h * .34); x.lineTo(m - a, e - a); x.arc(m, e - a, a, Math.PI, 0, true); x.lineTo(m + a, t + a); x.arc(m + a - (a + b) / 2, t + (a + b) / 2, (a + b) / 2, 0, Math.PI, true); x.lineTo(m - b, h * .74 - b * .9); x.arc(m - b + b * .9, h * .74 - b * .9, b * .9, Math.PI, 0, true); x.lineTo(m + b * .8, h * .30); x.stroke(); };
  const s = W * .0088; x.save(); x.translate(1.3, 1.9); x.strokeStyle = T.shadow; x.lineWidth = s * 1.25; wire(); x.restore(); for (const [o, u, col] of T.wire) { x.save(); x.translate(o, o); x.strokeStyle = col; x.lineWidth = s * u; wire(); x.restore(); }
  x.globalCompositeOperation = 'source-atop'; const R = random(41); for (let i = 0; i < 40; i++) { x.fillStyle = T.rust((.2 + R() * .45).toFixed(2)); x.beginPath(); x.arc(R() * w, R() * h * .55, .4 + R() * 1.6, 0, 7); x.fill(); } return { c, w, h };
}
// 漏版的字：笔画里留着连版的筋
function stencil(make, W, H, E, k, year) {
  const w = W + E * 2, h = H + E, m = make(w * k, h * k), x = m.getContext('2d'); x.scale(m.width / w, m.height / h); x.fillStyle = x.strokeStyle = tone.stencil; x.translate(w / 2, h / 2);
  const z = W * .150, b = W * .06; x.lineJoin = 'miter'; x.lineWidth = W * .017; x.beginPath(); poly(x, HEX.map((p) => [p[0] * z, p[1] * z])); x.stroke(); paw(x, 0, W * .004, z * .56); x.font = `900 ${W * .165}px ${fat}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(year.slice(0, 2), -W * .305, b); x.fillText(year.slice(2), W * .305, b);
  x.globalCompositeOperation = 'destination-out'; for (const a of [-1, 1]) [-.052, .052].forEach((q) => x.fillRect(a * W * .305 + q * W - W * .0045, -W * .2, W * .009, W * .4)); for (let i = 0; i < 3; i++) { x.save(); x.rotate(i * Math.PI / 3); x.fillRect(-W * .0055, -z * 1.2, W * .011, z * .36); x.fillRect(-W * .0055, z * .84, W * .011, z * .36); x.restore(); } return m;
}

/* ---------- 清点的东西 ---------- */
// 站牌的外形：切掉四角，上面一个孔
function plaque(x, W, H) { const q = W * .12; x.beginPath(); [[q, 0], [W - q, 0], [W, q], [W, H - q], [W - q, H], [q, H], [0, H - q], [0, q]].forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(W / 2, H * .055, W * .035, 0, 7); x.fill(); }
// 第二页的字和骰子：离纸色多远就再推远两成，纸不动
function deep(c, isDie) {
  const x = c.getContext('2d'), M = x.getImageData(0, 0, c.width, c.height), d = M.data; let P = [0, 0, 0]; if (!isDie) { const mid = (c.height >> 1) * c.width * 4, q = []; for (let i = 0; i < c.width; i++) { const o = mid + i * 4; if (d[o + 3] > 250) q.push(o); } q.sort((a, b) => d[a] - d[b]); const o = q[q.length * .7 | 0]; if (o == null) return; P = [d[o], d[o + 1], d[o + 2]]; }
  for (let i = 0; i < d.length; i += 4) { if (isDie) { d[i + 3] = Math.min(255, d[i + 3] * 1.35); for (let j = 0; j < 3; j++) d[i + j] *= .7; } else if (d[i + 3] > 200) { const k = .2 * sm(24, 60, P[1] - d[i + 1]); if (k) for (let j = 0; j < 3; j++) d[i + j] = Math.max(0, d[i + j] - (P[j] - d[i + j]) * k); } } x.putImageData(M, 0, 0);
}
// 站牌、照片用胶带和回形针固定在纸上，跟着东西后脚按下去
function pinned(list, { Z: { W }, k, seed, make }) {
  const R = random(seed + 77), out = [];
  list.forEach((q, i) => {
    const flat = !q.pad; /* 印在纸上的点数，不用贴 */ if (!flat) { const x = q.c.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = tone.dirty; x.fillRect(0, 0, q.c.width, q.c.height); x.restore(); }
    if (!q.up && (flat || q.w > q.h * 2)) deep(q.c, flat); out.push(q); if (flat) return;
    const cx = q.x + q.w / 2, cy = q.y + q.h / 2, r = q.rot * RAD, wide = q.w > W * .2, add = (o, dx, dy, rot, t) => out.push({ of: q.id, id: q.id + '-pin', up: q.up, w: o.w, h: o.h, x: cx + dx * Math.cos(r) - dy * Math.sin(r) - o.w / 2, y: cy + dx * Math.sin(r) + dy * Math.cos(r) - o.h / 2, rot: q.rot + rot, at: q.at + t, pad: 0, c: o.c });
    if ((q.up && wide) || (!q.up && i % 3 === 1)) add(clip(make, W * (wide ? .82 : .62), k), q.w * (wide ? .24 : -.16), -q.h * .5 + W * (wide ? .036 : .03), 3, 120);
    else { const w = Math.min(q.w * .52, W * .13), c = tape(make, k, w, W * .034, R); add(c, (R() - .5) * q.w * .12, -q.h * .5 + W * .006, (R() - .5) * 9, 110); }
  });
  return out;
}

/* ---------- 铁章：刷过漆又磕掉的铁座，四颗螺栓，一根螺杆，胶皮握柄上缠了一圈颜色 ---------- */
function stamper() {
  const T = tone.tool, f = FOOT.round(70), pt = T.paint.map((v, i) => mx(v * .72, T.paintDeep[i], .5)), pad = slab(FOOT.round(68.5), 0, 5, 1), low = slab(FOOT.round(71), 4, 13, 1.3), bs = [1, 3, 5, 7].map((k) => [Math.cos(k * Math.PI / 4) * 57, Math.sin(k * Math.PI / 4) * 57]);
  const bolt = (x, y, z) => { let m = 1e9; for (const [a, b] of bs) { const X = Math.abs(x - a), Y = Math.abs(y - b), v = Math.max(Math.max(X * .866 + Y * .5, Y) - 5, Math.abs(z - 14) - 3); if (v < m) m = v; } return m; }, col = lathe([[0, 12, 1], [31, 12, 1], [31, 16, 1], [20, 16, 1], [19, 22, 1], [0, 22, 1]]), nut = (x, y, z) => { const a = Math.abs(x), b = Math.abs(y); return Math.max(Math.max(a * .866 + b * .5, b) - 15, Math.abs(z - 23) - 4.5); }, neck = lathe([[0, 26, 1], [7.5, 26, 1], [7.5, 60, 1], [0, 60, 1]]), knob = lathe([[0, 54, 1], [17, 54, 1], [24, 56], [26, 60], [25, 74], [26.5, 88], [26, 95], [21, 100], [12, 102], [0, 102.5]]);
  const KNOB = 30;
  return [
    { z: 0, box: [-84, -86, 84, 84], d: (x, y, z) => Math.min(pad(x, y, z), low(x, y, z), bolt(x, y, z), col(x, y, z), nut(x, y, z)), mat(p) {
      const v = [pad, low, bolt, col, nut].map((q) => q(...p)), i = v.indexOf(Math.min(...v)); if (!i) return { c: T.pad.map((q) => q * .5), s: .4, p: 20 };
      const st = brass(T.steel, p, 26), ru = fb(p[0] * .09 + 3, p[1] * .09 + p[2] * .1), rust = T.rust.map((q) => q * (.7 + .6 * ns(p[0] * .9, p[1] * .9)));
      if (i === 1) { const e = -f(p[0], p[1]), w = fb(p[0] * .1, p[1] * .1 + 20) + (ns(p[0] * .7, p[1] * .7) - .5) * .16, l = mx(.44, .74, sm(0, 9, e)), bare = sm(.0, .05, w - l + (p[2] < 11 ? .12 : 0)), nr = 1 - sm(.03, .1, Math.abs(w - l)), scr = Math.abs(ns(p[0] * .05 + p[1] * .02, p[1] * .7 - p[0] * .55) - .5) < .012 ? 1 : 0, b = Math.max(bare, scr * .7), du = .8 + .4 * fb(p[0] * .05 + 30, p[1] * .05), c = pt.map((q, j) => mx(mx(q * du, rust[j], nr * .75), mx(st[j], rust[j], .35 * sm(.5, .7, ru)), b)); return { c, m: b * .8, s: .28, p: 26, n: [(ns(p[0] * .5, p[1] * .5) - .5) * .14, (ns(p[0] * .5 + 9, p[1] * .5) - .5) * .14] }; }
      return { c: st.map((q, j) => mx(q, rust[j], sm(.48, .72, ru) * .75)), m: .75, s: .25, p: 40 }; } },
    { z: 40, neck: 1, box: [-20, -56, 20, 8], d: neck, mat: (p) => ({ c: brass(T.rod, p, 20), m: .85, s: .3, p: 50, n: [0, Math.sin(p[2] * 2.6) * .3, Math.sin(p[2] * 2.6 + .6) * .5] }) },
    { z: 80, box: [-34, -78, 34, 14], d: knob, mat(p, n) {
      const a = Math.atan2(p[1], p[0]), side = 1 - sm(.55, .8, n[2]), r = Math.hypot(p[0], p[1]), d = fb(p[0] * .12, p[1] * .12 + p[2] * .1); if (p[2] > 64 && p[2] < 80 && side > .2) { const w = fb(a * 5, p[2] * .3); return { c: T.band.map((q) => q * (.6 + .5 * w) * (Math.abs(((p[2] + a * 1.2) % 5.4) - 2.7) < .35 ? .6 : 1)), s: .3, p: 18 }; }
      const rib = Math.sin(a * 22), du = sm(.5, .75, d) * 34; if (n[2] > .8 && r < 13) return { c: [34 + du, 34 + du, 35 + du], s: .4, p: 14, n: [0, 0, r > 10.5 && r < 12.5 ? -.3 : 0] }; return { c: [KNOB + du, KNOB + du * .95, 32 + du * .86], s: .55, p: 16, n: [-Math.sin(a) * rib * .42 * side, Math.cos(a) * rib * .42 * side] }; } },
  ];
}

module.exports = { plates, marks, letters, photo, old, tape, clip, stencil, pinned, plaque, stamper };
