// 星尘那本前面的每一面：一站一颗星。图不是贴上去的，是一圈圈绕着星心的银线刻进纸里，边上是带刻度的星弧。
// 也画「走过的那条线」。只存三块版（红 = 银墨，绿 = 烫银，蓝 = 云母），颜色在 stardust-fs.js 里按灯算。只有画布，不碰显卡、不碰 wx
const { SANS, RAD, fat, clamp, smooth, random } = require('./kit.js');
const { sphere, star, hair } = require('./stardust-paint.js');
const { lines } = require('./stardust-bag.js');
const { draw: ink } = require('./stamp.js');
const TONE = require('../../skins/passport-stardust.js');

const TAU = Math.PI * 2, { silver: R_, foil: G_, mica: B_ } = TONE;
const LEAST = .0235;                 // 这本书最小的字：页宽的倍数
const free = (c) => { c.width = 1; c.height = 1; };

/* ---------- 刻图 ---------- */
// 这张图最暗和最亮在哪：灰蒙蒙的照片也刻得开
function levels(make, im, sx, sy, sw, sh) {
  const c = make(48, 48), x = c.getContext('2d'), n = new Uint16Array(256); x.drawImage(im, sx, sy, sw, sh, 0, 0, 48, 48);
  const d = x.getImageData(0, 0, 48, 48).data; let k = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; n[Math.round((d[i] * .30 + d[i + 1] * .56 + d[i + 2] * .14) * a)] += 1; k += 1; }
  free(c); const at = (u) => { let s = 0, i = 0; while (i < 255 && (s += n[i]) < k * u) i += 1; return i / 255; }, lo = at(.02), hi = at(.98), mid = at(.5);
  const m = clamp((mid - lo) / Math.max(.12, hi - lo), .08, .92); return { lo, k: 1 / Math.max(.12, hi - lo), g: clamp(Math.log(.44) / Math.log(m), .55, 1.7) };
}
// 图刻进 path 围住的那一块。box 图铺满的框，o 星心：刻线一圈圈绕着它走；粗的地方亮，细的地方暗。一条一条算，每条让一帧
async function engrave(x, im, path, [bx, by, bw, bh], o, { k, make, rest }) {
  const a = Math.round(bw * k), b = Math.round(bh * k), c = make(a, b), q = c.getContext('2d'), z = Math.max(bw / im.width, bh / im.height), sw = bw / z, sh = bh / z, sx = (im.width - sw) / 2, sy = (im.height - sh) * .42;
  try {
    const { lo, k: gain, g } = levels(make, im, sx, sy, sw, sh), tone = Float32Array.from({ length: 256 }, (_, i) => clamp((i / 255 - lo) * gain) ** g), pitch = 1.75 * k, [ox, oy] = [(o[0] - bx) * k, (o[1] - by) * k];
    q.imageSmoothingQuality = 'high'; q.drawImage(im, sx, sy, sw, sh, 0, 0, a, b); await rest();
    const step = Math.max(40, Math.ceil(9e4 / a));
    for (let y0 = 0; y0 < b; y0 += step) {
      const M = q.getImageData(0, y0, a, Math.min(step, b - y0)), d = M.data;
      for (let j = 0, i = 0; j < M.height; j += 1) for (let u = 0; u < a; u += 1, i += 4) {
        const l = tone[(d[i] * 77 + d[i + 1] * 143 + d[i + 2] * 36) * d[i + 3] / 65280 | 0], X = u - ox, Y = j + y0 - oy, f = Math.sqrt(X * X + Y * Y) / pitch, p = Math.abs(f - Math.floor(f) - .5) * 2;
        const cut = clamp((l * 1.12 - p) * 2.2 + .5), v = l * (.50 + .50 * cut);
        d[i] = 238 * v; d[i + 1] = l > .8 ? 150 * (l - .8) * 5 * cut : 0; d[i + 2] = 58 * (1 - v) * Math.sqrt(l); d[i + 3] = 255;
      }
      q.putImageData(M, 0, y0); await rest();
    }
    x.save(); x.beginPath(); path(); x.clip(); x.globalCompositeOperation = 'source-over'; x.drawImage(c, bx, by, bw, bh); x.restore();
  } finally { free(c); }
}
// 一张图都没有：同一块地方刻一座浑天仪和一片星，星照种子排，每站不一样
function sky(x, path, [bx, by, bw, bh], o, D, seed) {
  const r = random(seed + 17), R = Math.min(bw, bh) * .40, [X, Y] = o;
  x.save(); x.beginPath(); path(); x.clip(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.fillRect(bx, by, bw, bh); x.globalCompositeOperation = 'lighter';
  x.fillStyle = B_(.16); x.fillRect(bx, by, bw, bh); x.strokeStyle = R_(.26); x.lineWidth = hair(D, .35); x.beginPath(); for (let i = 1; i < 26; i += 1) { const q = R * (1.12 + i * .13); x.moveTo(X + q, Y); x.arc(X, Y, q, 0, TAU); } x.stroke();
  sphere(x, X, Y, R, D, R_, 1); const S = Array.from({ length: 7 }, (_, i) => { const a = (i / 7 + r() * .08) * TAU, q = R * (.34 + r() * .5); return [X + Math.cos(a) * q, Y + Math.sin(a) * q]; });
  x.strokeStyle = G_(.75); x.lineWidth = hair(D, .55); x.beginPath(); S.slice(0, 6).forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.stroke();
  x.fillStyle = G_(); S.forEach((p, i) => star(x, p[0], p[1], i ? 1 : 1.7, i ? 3.2 : 7)); x.fillStyle = R_(.8);
  for (let i = 0; i < 46; i += 1) { x.beginPath(); x.arc(bx + r() * bw, by + r() * bh, .3 + r() ** 5 * .9, 0, TAU); x.fill(); } x.restore();
}
const picture = (x, im, path, box, o, a) => (im && im.width ? engrave(x, im, path, box, o, a) : sky(x, path, box, a.home || o, a.D, a.seed));

// 星弧：图的边。两道细线，外面一圈刻度，走到 mark 那里亮着一颗星
function limb(x, [cx, cy], R, a0, a1, D, mark) {
  x.lineCap = 'butt'; x.strokeStyle = R_(.95); x.lineWidth = hair(D, .8); x.beginPath(); x.arc(cx, cy, R, a0, a1); x.stroke();
  x.strokeStyle = R_(.55); x.lineWidth = hair(D, .4); x.beginPath(); x.arc(cx, cy, R + 2.4, a0, a1); x.stroke(); x.beginPath(); const s = Math.max(1, Math.round(2.1 / R / RAD * 4) / 4) * RAD;
  for (let i = Math.ceil(a0 / s); i * s <= a1; i += 1) { const a = i * s, q = R + (i % 10 ? i % 5 ? 4.6 : 6 : 8.4); x.moveTo(cx + Math.cos(a) * (R + 2.4), cy + Math.sin(a) * (R + 2.4)); x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.stroke();
  if (mark != null) { x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.beginPath(); x.arc(cx + Math.cos(mark) * R, cy + Math.sin(mark) * R, 3.4, 0, TAU); x.fill(); x.restore(); x.fillStyle = G_(); star(x, cx + Math.cos(mark) * R, cy + Math.sin(mark) * R, 1.5, 7); }
}

/* ---------- 字和章 ---------- */
// 站名：能一行就一行，放不下断成两三行，字只在 lo 到 hi 之间。回 {L 行, f 字号}
function fitName(x, s, w, hi, lo, most) {
  const wide = (t) => { x.font = `900 100px ${fat}`; return x.measureText(t).width / 100; }; let best = null;
  for (let n = 1; n <= most; n += 1) { const L = n === 1 ? [s] : lines(s, Math.ceil([...s].length / n)), f = Math.min(hi, w / Math.max(...L.map(wide))); if (!best || f > best.f * 1.16) best = { L, f }; }
  return best.f < lo ? { ...best, f: Math.max(best.f, lo * .8) } : best;
}
// 从 y 往下写，回写到哪了。al：left 或 center
function write(x, { L, f }, X, y, al) {
  x.textAlign = al; x.textBaseline = 'middle'; x.font = `900 ${f}px ${fat}`; L.forEach((t, i) => { for (const o of [1, .8]) { x.fillStyle = TONE.bright(o); x.fillText(t, X, y + f * (.58 + i * 1.2)); } }); return y + f * (1.2 * L.length - .04);
}
const small = (x, t, X, y, f, al, o = .95) => { x.font = `600 ${f}px ${SANS}`; x.textAlign = al; x.textBaseline = 'middle'; for (const q of [o, o * .6]) { x.fillStyle = R_(q); x.fillText(t, X, y); } };
// 那一站的章，跟终点那枚是一家的银墨。站名太长、缩到章里看不清的，那一行换成年份：站名就在旁边
async function mark(x, s, X, Y, d, W, { seed, date, route, k, make, rest }) {
  const R = d * .48, c = make(Math.round(d * k), Math.round(d * k)), ok = (t, f, most) => t && f * Math.min(1, most / ([...t].length * f * 1.03)) * R >= W * LEAST * .98, r = random(seed + 5);
  try {
    await ink(c, { stop: ok(s.name, .222, 1.16) ? s.name : date.slice(0, 4), date, route: ok(route, .16, 1.2) ? route : '', ink: TONE.visa, seed }, rest);
    x.save(); x.translate(X, Y); x.rotate((r() - .5) * .34); x.globalAlpha = .92; x.drawImage(c, -d / 2, -d / 2, d, d); x.restore();
  } finally { free(c); } await rest();
}

/* ---------- 一面 ---------- */
/* x 已经摆好：左上角是 0，一个单位是一个页面像素，底下的轨道已经印着。面 = {stops, wide}；up 这一面在上页还是下页；k 密几倍、D 屏幕倍数 */
async function paintStop(x, { W, H }, face, o) {
  const { up = true, seed = 7, D = 2 } = o, S = face.stops.filter(Boolean); if (!S.length) return;
  const at = (i) => ({ ...o, D, seed: seed + i * 13 });
  if (face.wide) { await (up ? whole(x, W, H, S[0], at(0)) : words(x, W, H, S[0], at(0))); return; }
  if (S.length === 1) { await single(x, W, H, S[0], !up, at(0)); return; }
  await corner(x, W, H, S[0], false, at(0)); await corner(x, W, H, S[1], true, at(1));
}
// 一面一站：图占大半边，边是一段很大的弧；另一边是站名、几点到的、章。flip 左右换过来
async function single(x, W, H, s, flip, o) {
  const m = (v) => (flip ? W - v : v), R = W * .92, c = [m(-W * .355), H * .5], bw = W * .57, path = () => x.arc(c[0], c[1], R, 0, TAU);
  const e = Math.asin(H * .5 / R) + .02, dir = flip ? Math.PI : 0, box = [flip ? W - bw : 0, 0, bw, H];
  await picture(x, s.image, path, box, c, { ...o, home: [m(W * .27), H * .5] }); limb(x, c, R, dir - e, dir + e, o.D, dir + (flip ? 1 : -1) * e * .62);
  const X = m(W * .785), w = W * .335, d = W * .315, n = fitName(x, s.name || '', w, W * .06, W * .044, 2), nh = n.f * 1.2 * n.L.length, th = s.time ? W * .05 : 0, gap = (H - nh - th - d) / 3;
  const y = write(x, n, X, gap * 1.1, 'center'); if (s.time) small(x, s.time, X, y + W * .03, W * .030, 'center');
  await mark(x, s, X, H - gap * .85 - d / 2, d, W, o);
}
// 一面两站：各占一个对角，一颗从左上角露出来，一颗从右下角
async function corner(x, W, H, s, flip, o) {
  const m = (v) => (flip ? W - v : v), v = (y) => (flip ? H - y : y), R = W * .445, c = [m(W * .055), v(-W * .13)], bw = W * .485, bh = W * .318;
  await picture(x, s.image, () => x.arc(c[0], c[1], R, 0, TAU), [flip ? W - bw : 0, flip ? H - bh : 0, bw, bh], c, { ...o, home: [m(W * .20), v(W * .125)] });
  const a0 = Math.asin(W * .13 / R) - .02, t = flip ? Math.PI : 0, z = Math.acos(-W * .055 / R) + .02; limb(x, c, R, t + a0, t + z, o.D, t + a0 + (z - a0) * .56);
  // 字和章在图的旁边：第一站图在左、字在右，第二站倒过来。章靠外边
  const d = W * .25, sx = m(W * .835), sy = v(W * .035 + d / 2), tx = W * (flip ? .312 : .515), w = W * .178, n = fitName(x, s.name || '', w, W * .052, W * .038, 3), th = s.time ? W * .046 : 0, h = n.f * 1.2 * n.L.length + th;
  const y = write(x, n, tx, sy - h / 2, 'left'); if (s.time) small(x, s.time, tx, y + W * .028, W * .027, 'left');
  await mark(x, s, sx, sy, d, W, o);
}
// 第一站占一整跨页的上面：图铺满，里头压一道银框和刻度
async function whole(x, W, H, s, o) {
  const c = [W * .5, H + W * .55], b = W * .028, all = () => x.rect(0, 0, W, H);
  await picture(x, s.image, all, [0, 0, W, H], c, { ...o, home: [W * .5, H * .5] });
  x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.beginPath(); x.rect(0, 0, W, b); x.rect(0, H - b, W, b); x.rect(0, b, b, H - b * 2); x.rect(W - b, b, b, H - b * 2); x.fill(); x.restore();
  x.strokeStyle = R_(.9); x.lineWidth = hair(o.D, .7); x.strokeRect(b, b, W - b * 2, H - b * 2); x.strokeStyle = R_(.5); x.lineWidth = hair(o.D, .4); x.beginPath(); const n = 90, g = (W - b * 2) / n;
  for (let i = 0; i <= n; i += 1) { const l = i % 10 ? i % 5 ? 2.2 : 3.4 : 5.4; x.moveTo(b + i * g, b - 1.6); x.lineTo(b + i * g, b - 1.6 - l); x.moveTo(b + i * g, H - b + 1.6); x.lineTo(b + i * g, H - b + 1.6 + l); } x.stroke();
}
// 第一站占一整跨页的下面：大字、几点到的、一枚大章，站名底下升起一道星球的边
async function words(x, W, H, s, o) {
  const d = W * .43, X = W * .055, R = W * .52, n = fitName(x, s.name || '', W * .44, W * .088, W * .05, 2), th = s.time ? W * .062 : 0, y0 = H * .40 - (n.f * 1.2 * n.L.length + th) / 2;
  x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); limb(x, [W * .20, H * .74 + R], R, -Math.PI * .92, -Math.PI * .08, o.D, -Math.PI * .5 + .34); sphere(x, W * .20, H * .74 + R, R * .985, o.D, R_, .42); x.restore();
  const y = write(x, n, X, y0, 'left'); if (s.time) small(x, s.time, X, y + W * .036, W * .034, 'left');
  x.save(); x.globalCompositeOperation = 'source-over'; x.globalAlpha = .8; x.fillStyle = TONE.none; x.beginPath(); x.arc(W * .755, H * .5, d * .47, 0, TAU); x.fill(); x.restore(); await mark(x, s, W * .755, H * .5, d, W, o);
}

/* ---------- 走过的那条线 ---------- */
// 站连成一条星线，来回折着走，线头落在最后一站那颗星上。框 {x, y, w, h}；不按真方位
async function paintLine(x, { x: bx, y: by, w, h }, line, o) {
  const { seed = 7, W = w, D = 2 } = o, names = line.names.filter(Boolean), last = names[names.length - 1] || '', way = names.slice(0, -1), n = way.length, r = random(seed + 23), f0 = W * .031;
  const wide = n ? w * .36 : w * .5, R = Math.min(wide * .5, h * .5 - W * .062), n2 = fitName(x, last, wide * 1.02, W * .05, W * .03, 2), nh = n2.f * 1.2 * n2.L.length, Rr = Math.min(R, (h - nh - W * .05) / 2), c = [n ? bx + w - wide / 2 : bx + w / 2, by + W * .02 + Rr];
  if (n) {
    const cols = n > 8 ? 3 : n > 3 ? 2 : 1, rows = Math.min(4, Math.ceil(n / cols)), area = w - wide - W * .045, cw = area / cols, rh = h / rows, every = Math.ceil(n / (cols * rows)), P = [];
    // 最后一行往右走，正好走到最后一站
    way.forEach((name, i) => { const u = i / every, q = Math.min(rows - 1, Math.floor(u / cols)), j = u - q * cols, right = (rows - 1 - q) % 2 === 0, t = right ? j : cols - 1 - j; P.push({ name: i % every ? '' : name, p: [bx + (t + .5) * cw + (r() - .5) * cw * .12, by + (q + .36) * rh + (r() - .5) * rh * .16] }); });
    const all = [...P.map((q) => q.p), c]; x.lineCap = x.lineJoin = 'round';
    for (const [lw, col] of [[.9, G_(.9)], [2.6, B_(.35)]]) { x.strokeStyle = col; x.lineWidth = hair(D, lw); x.beginPath(); all.forEach((p, i) => { if (!i) return; const a = all[i - 1], l = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, g = 5 / l, e = (i === all.length - 1 ? Rr + 7 : 5) / l; if (g + e >= 1) return; x.moveTo(a[0] + (p[0] - a[0]) * g, a[1] + (p[1] - a[1]) * g); x.lineTo(p[0] - (p[0] - a[0]) * e, p[1] - (p[1] - a[1]) * e); }); x.stroke(); }
    x.fillStyle = G_(); P.forEach((q, i) => star(x, q.p[0], q.p[1], i ? 1.3 : 1.9, i ? 4.4 : 7)); await rest_(o);
    P.forEach((q) => { if (!q.name) return; const t = fitName(x, q.name, cw * .92, f0, W * LEAST, 2), y = q.p[1] + W * .018; x.save(); x.globalCompositeOperation = 'source-over'; x.globalAlpha = .7; x.fillStyle = TONE.none; const b = Math.min(cw * .92, t.f * 1.04 * Math.max(...t.L.map((s) => [...s].length))); x.fillRect(q.p[0] - b / 2 - 2, y, b + 4, t.f * 1.2 * t.L.length); x.restore(); write(x, t, q.p[0], y, 'center'); });
  }
  const path = () => x.arc(c[0], c[1], Rr, 0, TAU); await picture(x, line.image, path, [c[0] - Rr, c[1] - Rr, Rr * 2, Rr * 2], c, { ...o, D, home: c }); limb(x, c, Rr, 0, TAU, D, n ? Math.PI : -Math.PI / 2);
  write(x, n2, c[0], c[1] + Rr + W * .032, 'center');
}
const rest_ = (o) => (o.rest ? o.rest() : null);

module.exports = { paintStop, paintLine, engrave, fitName, write, small, limb, LEAST, smooth };
