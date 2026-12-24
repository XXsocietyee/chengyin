// 星尘那本要印上去的东西。摊平的画布不是颜色，是三块版：红 = 银墨，绿 = 烫银，蓝 = 云母，纸和墨都在 stardust-fs.js 里按灯算。
// 从网页 book-stardust.js（finale/book-flip 85bab4f3）搬来。真实街道、江和路线没搬：现在没有哪条路线带街道数据。
const { SEAL, SHOT, HEX, RAD, SANS, fat, clamp, mix, random, die, paw, code, words } = require('./kit.js');
const { softBox, cone } = require('./soft.js');
const { draw: ink } = require('./stamp.js');
const TONE = require('../../skins/passport-stardust.js');

const TAU = Math.PI * 2;
const { silver: R_, foil: G_, mica: B_ } = TONE;
const hair = (D, w) => Math.max(.8 / D, w);
const ramp = (g, stops) => { stops.forEach((p) => g.addColorStop(...p)); return g; };
// 圆角矩形自己画弧
function round(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
const poly = (x, P) => { P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); };
const hexagon = (x, z, a = 0, b = 0) => poly(x, HEX.map((p) => [a + p[0] * z, b + p[1] * z]));
const canvas = (make, w, h, D) => { const c = make(Math.round(w * D), Math.round(h * D)), x = c.getContext('2d'); x.scale(c.width / w, c.height / h); return [c, x]; };

/* ---------- 底纹 ---------- */
// 满页两组轨道，各绕各的一颗星；一圈一圈往外，扁的方向慢慢转，两组一交就成了细网
// 四遍，每遍之间让一帧
async function orbits(x, W, H, D, rest) {
  const go = (k, col) => {
    x.lineWidth = hair(D, .3);
    for (const [cx, cy, a0, turn, e, o] of [[.20, .28, -.42, .34, .60, .25], [.86, -.52, .52, -.30, .66, .165]]) {
      for (let i = 5; i < 96; i += 1) {
        const a = W * i * .0178, t = a0 + turn * i / 96, b = a * Math.sqrt(1 - e * e), c = a * e * .42, w = .62 + .38 * Math.sin(i * .37 + cx * 9);
        x.strokeStyle = col((o * k * w).toFixed(3)); x.beginPath(); x.ellipse(cx * W + Math.cos(t) * c, cy * W + Math.sin(t) * c, a, b, t, 0, TAU); x.stroke();
      }
    }
  };
  for (const [y, k] of [[-H, .4], [0, .72]]) { x.save(); x.beginPath(); x.rect(0, y, W, H); x.clip(); go(k, R_); await rest(); go(2.2, B_); x.restore(); await rest(); }
}
// 三组倾角不同的轨道套在一个球上，像浑天仪。交叉的地方自己变密
function sphere(x, cx, cy, R, D, col, o) {
  x.lineWidth = hair(D, .32);
  for (const [t, n, k] of [[-24 * RAD, 13, .62], [38 * RAD, 13, .50], [92 * RAD, 9, .36]]) {
    x.strokeStyle = col(k * o); x.beginPath();
    for (let i = 0; i < n; i += 1) { const b = R * Math.sin((i + .5) / n * TAU / 4); x.moveTo(cx + Math.cos(t) * R, cy + Math.sin(t) * R); x.ellipse(cx, cy, R, Math.max(.5, b), t, 0, TAU); }
    x.stroke();
  }
  x.lineWidth = hair(D, .5); x.strokeStyle = col(.7 * o); x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.stroke();
  x.lineWidth = hair(D, .4); x.beginPath();
  for (let i = 0; i < 180; i += 1) { const a = i / 180 * TAU, q = R * (i % 15 ? i % 5 ? 1.018 : 1.03 : 1.05); x.moveTo(cx + Math.cos(a) * R * 1.006, cy + Math.sin(a) * R * 1.006); x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
  x.stroke();
}
// 一颗星：四道收尖的光，中间一个实心点
function star(x, a, b, r, ray) { x.beginPath(); for (let i = 0; i < 8; i += 1) { const t = i * TAU / 8 - TAU / 4, q = i % 2 ? r * .55 : ray; x[i ? 'lineTo' : 'moveTo'](a + Math.cos(t) * q, b + Math.sin(t) * q); } x.closePath(); x.fill(); x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); }

/* ---------- 印、骰子 ---------- */
const tilt = (seed) => { const r = random((seed | 0) + 11); r(); return (6.2 + r() * 2.8) * RAD; };
// 烫银的印：形状和字跟别的几本一样，但箔是压上去的，没有墨点，边是整齐的
function seal(make, T, W, k, seed) {
  const R = SEAL.r * W * k, n = Math.ceil(R * 2.1), c = make(n, n), x = c.getContext('2d'), d = T.date.split('.');
  x.translate(n / 2, n / 2); x.scale(R / .974, R / .974); x.fillStyle = x.strokeStyle = G_();
  for (const [q, w] of [[.974, .052], [.88, .0178]]) { x.lineWidth = w; x.beginPath(); x.arc(0, 0, q, 0, TAU); x.stroke(); }
  const row = (s, y, f, max, font, gap) => {
    if (!s) return;
    const m = () => { x.font = font(f * 100); return [...s].reduce((a, ch) => a + x.measureText(ch).width / 100 + f * gap, -f * gap); };
    let w = m(); if (w > max) { f *= max / w; w = m(); }
    x.save(); x.scale(.01, .01); x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    let a = -w / 2; for (const ch of s) { x.fillText(ch, a * 100, (y + f * .355) * 100); a += x.measureText(ch).width / 100 + f * gap; }
    x.restore();
  };
  const big = (f) => `900 ${f}px ${fat}`;
  x.rotate(tilt(seed)); round(x, -.785, -.188, 1.57, .376, .046); x.fill();
  x.globalCompositeOperation = 'destination-out'; row(d.length > 2 ? `${+d[1]}月${+d[2]}日` : T.date, 0, .335, 1.3, big, .012); x.globalCompositeOperation = 'source-over';
  row(T.to || T.from, -.375, .222, 1.16, big, .02); row(T.route, .325, .16, 1.2, (f) => `600 ${f}px ${SANS}`, .04); paw(x, 0, .56, .062);
  return c;
}
// 骰子的压印：棱是银线，朝灯的面用云母托一点
function gem(x, W, H, dice, D) {
  if (!dice.length) return;
  const z = W * .056, P = HEX.map((p) => [p[0] * z, p[1] * z]), Q = [[0, -.6], [.52, .3], [-.52, .3]].map((p) => [p[0] * z, p[1] * z]);
  const F = [[Q[0], Q[1], P[1]], [Q[1], Q[2], P[3]], [Q[2], Q[0], P[5]], [Q[0], P[0], P[1]], [Q[0], P[0], P[5]], [Q[1], P[1], P[2]], [Q[1], P[2], P[3]], [Q[2], P[3], P[4]], [Q[2], P[4], P[5]], Q];
  const mid = (f) => [0, 1].map((i) => (f[0][i] + f[1][i] + f[2][i]) / 3);
  x.save(); x.translate(W * .926, H * .762); x.rotate(-.12); x.lineJoin = 'round';
  x.save(); x.globalCompositeOperation = 'source-over'; x.beginPath(); poly(x, P); x.fillStyle = TONE.none; x.globalAlpha = .8; x.fill(); x.restore();
  F.forEach((f) => { const [a, b] = mid(f), l = clamp((-a * .6 - b * .8) / z * .9 + .5); x.beginPath(); poly(x, f); x.fillStyle = B_((.12 + .5 * l).toFixed(3)); x.fill(); x.fillStyle = R_((.05 + .17 * l).toFixed(3)); x.fill(); });
  x.lineWidth = hair(D, .55); x.strokeStyle = R_(.72); x.beginPath(); F.forEach((f) => poly(x, f)); x.stroke();
  x.fillStyle = R_(.9); x.font = `900 ${z * .38}px ${fat}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  [F[2], F[0], F[1]].forEach((f, i) => { const [a, b] = mid(f); if (dice[i]) x.fillText(String(dice[i].n), a, b + z * .13); });
  paw(x, 0, 0, z * .15); x.restore();
}

/* ---------- 银板、钉子 ---------- */
function brushed(x, w, h, stops, step, light, dark, r) {
  x.fillStyle = ramp(x.createLinearGradient(0, 0, w, h), stops); x.fillRect(0, 0, w, h); x.lineWidth = .3;
  for (let i = 0; i < h / step; i += 1) { x.strokeStyle = r() < .5 ? TONE.white(light) : TONE.scratch(dark); const y = r() * h; x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
}
const bevel = (x, w, h, r, k) => { x.strokeStyle = TONE.white(k); x.lineWidth = .9; round(x, .4, .4, w - .8, h - .8, r); x.stroke(); x.strokeStyle = TONE.low(.35); x.beginPath(); x.moveTo(w - .4, 3); x.lineTo(w - .4, h - .4); x.lineTo(3, h - .4); x.stroke(); };
// 一颗磨过的圆头：X、Y 是正中，m 是半径，k 一个单位几个像素
function stud(make, x, X, Y, m, k, [color, blur, dx, dy], line) {
  x.save(); x.shadowColor = color; x.shadowBlur = blur * k; x.shadowOffsetX = dx * k; x.shadowOffsetY = dy * k; x.fillStyle = TONE.pin; x.beginPath(); x.arc(X, Y, m, 0, TAU); x.fill(); x.restore();
  for (const [q, L] of [[m, TONE.ring], [m * .8, TONE.dome]]) { const c = cone(make, q * k, -2.2, L), n = c.width / k; x.drawImage(c, X - n / 2, Y - n / 2, n, n); c.width = c.height = 1; }
  x.lineWidth = .35; x.strokeStyle = TONE.low(line); return () => { x.fillStyle = TONE.hole(.72); x.beginPath(); x.arc(X, Y, m * .26, 0, TAU); x.fill(); };
}
// 照片印在一片拉丝的银板上。w、h 页面像素，W 页宽，k 密几倍；magnet：顶上一颗磁扣把它吸在页上
function plate(make, im, w, h, W, k, seed, magnet) {
  if (!im) return null;
  const b = W * .021, [c, x] = canvas(make, w, h, k), r = random(seed), iw = w - b * 2, ih = h - b * 2, z = Math.max(iw / im.width, ih / im.height), sw = iw / z, sh = ih / z;
  round(x, 0, 0, w, h, W * .008); x.clip(); brushed(x, w, h, TONE.plate, .55, .16, .10, r); bevel(x, w, h, W * .008, .85);
  x.imageSmoothingQuality = 'high'; x.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, b, b, iw, ih);
  x.lineWidth = .6; x.strokeStyle = TONE.frame(.55); x.strokeRect(b - .2, b - .2, iw + .4, ih + .4);
  x.strokeStyle = TONE.white(.5); x.beginPath(); x.moveTo(b - .7, b + ih + .8); x.lineTo(b + iw + .8, b + ih + .8); x.lineTo(b + iw + .8, b - .7); x.stroke();
  if (!magnet) return c;
  const X = w / 2, Y = b * 1.02, m = W * .0205, hole = stud(make, x, X, Y, m, k, [TONE.drop(.75), 3.4, 1.3, 2], .4);
  for (const q of [.8, .3]) { x.beginPath(); x.arc(X, Y, m * q, 0, TAU); x.stroke(); }
  hole(); return c;
}
// 清点那两页的钉子，和照片顶上那颗磁扣是一家的
function pin(make, z, D) {
  const n = Math.ceil(z * 2.2 * D), c = make(n, n), x = c.getContext('2d'), r = z * .5;
  x.translate(n / 2, n / 2); x.scale(D, D);
  const hole = stud(make, x, 0, 0, r, D, [TONE.pinDrop(.8), 2.6, 1.4, 2.2], .45);
  x.beginPath(); x.arc(0, 0, r * .8, 0, TAU); x.stroke(); hole(); return c;
}

/* ---------- 封皮：细皮上烫一张银箔星图 ---------- */
function front(make, W, H, E, k, seed, year) {
  const w = W + E * 2, h = H + E, [c, x] = canvas(make, w, h, k), r = random(seed + 31), X = w / 2, Y = h / 2, R = H * .40;
  x.fillStyle = TONE.none; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round';
  x.strokeStyle = G_(.85); x.lineWidth = .55; for (const q of [1, .965]) { x.beginPath(); x.arc(X, Y, R * q, 0, TAU); x.stroke(); }
  x.lineWidth = .5; x.beginPath(); for (let i = 0; i < 180; i += 1) { const a = i / 180 * TAU, q = i % 15 ? .978 : .945; x.moveTo(X + Math.cos(a) * R * .997, Y + Math.sin(a) * R * .997); x.lineTo(X + Math.cos(a) * R * q, Y + Math.sin(a) * R * q); } x.stroke();
  x.save(); x.beginPath(); x.arc(X, Y, R * .965, 0, TAU); x.clip(); x.lineWidth = .4; x.strokeStyle = G_(.42); x.beginPath();
  for (const q of [.3, .52, .74]) { x.moveTo(X + R * q, Y); x.arc(X, Y, R * q, 0, TAU); }
  for (let i = 0; i < 12; i += 1) { const a = i / 12 * TAU; x.moveTo(X + Math.cos(a) * R * .3, Y + Math.sin(a) * R * .3); x.lineTo(X + Math.cos(a) * R, Y + Math.sin(a) * R); }
  x.stroke(); x.strokeStyle = G_(.8); x.lineWidth = .55; x.beginPath(); x.ellipse(X + R * .17, Y - R * .1, R * .80, R * .74, -.5, 0, TAU); x.stroke();
  for (let i = 0; i < 210; i += 1) { const a = r() * TAU, q = Math.sqrt(mix(.1, .9, r())) * R, z = r(); x.fillStyle = G_(.55 + z * .45); x.beginPath(); x.arc(X + Math.cos(a) * q, Y + Math.sin(a) * q, .22 + z ** 9 * .75, 0, TAU); x.fill(); }
  // 星座是走出来的：每个扇区一串，沿着角度往外连
  for (let i = 0; i < 7; i += 1) {
    let a = i / 7 * TAU + r() * .4, q = .38 + r() * .1; const L = [], n = 4 + Math.floor(r() * 3);
    for (let j = 0; j < n; j += 1) { L.push([X + Math.cos(a) * q * R, Y + Math.sin(a) * q * R]); a += (r() - .32) * .42 / q * .6; q = Math.min(.88, q + .06 + r() * .1); }
    x.strokeStyle = G_(.75); x.lineWidth = .5; x.beginPath();
    L.forEach((p, j) => { if (!j) return; const o = L[j - 1], u = 2.6 / (Math.hypot(p[0] - o[0], p[1] - o[1]) || 1); if (u > .4) return; x.moveTo(mix(o[0], p[0], u), mix(o[1], p[1], u)); x.lineTo(mix(p[0], o[0], u), mix(p[1], o[1], u)); });
    x.stroke(); x.fillStyle = G_(); L.forEach((p, j) => star(x, p[0], p[1], j === 1 ? 1.15 : .8, j === 1 ? 4.2 : 2.4));
  }
  x.restore();
  const z = W * .062; x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = TONE.none; x.beginPath(); x.arc(X, Y, z * 1.34, 0, TAU); x.fill(); x.restore();
  x.strokeStyle = x.fillStyle = G_(); x.lineWidth = .5; x.beginPath(); x.arc(X, Y, z * 1.34, 0, TAU); x.stroke(); x.lineWidth = 1.15; x.beginPath(); hexagon(x, z, X, Y); x.stroke(); paw(x, X, Y, z * .46);
  x.font = `900 ${W * .085}px ${fat}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(year.slice(0, 2), W * .105 + E, Y + W * .004); x.fillText(year.slice(2), W * .895 + E, Y + W * .004);
  return c;
}
// 清点那两页的底：同一种轨道，一张大星盘跨过中缝；东西就钉在它上面
async function ledger(x, W, H, D, rest) {
  x.save(); x.beginPath(); x.rect(0, -H, W, H * 2); x.clip(); await orbits(x, W, H, D, rest); const R = W * .47, X = W / 2;
  for (const [q, w, o] of [[1, .55, .55], [.975, .35, .4], [.72, .4, .34], [.44, .4, .3]]) { x.lineWidth = hair(D, w); x.strokeStyle = R_(o); x.beginPath(); x.arc(X, 0, R * q, 0, TAU); x.stroke(); }
  x.lineWidth = hair(D, .4); x.strokeStyle = R_(.5); x.beginPath();
  for (let i = 0; i < 240; i += 1) { const a = i / 240 * TAU, q = R * (i % 20 ? i % 5 ? .988 : .976 : .955); x.moveTo(X + Math.cos(a) * R, Math.sin(a) * R); x.lineTo(X + Math.cos(a) * q, Math.sin(a) * q); }
  x.stroke(); x.restore();
}

/* ---------- 前面那几张：走过的每一站盖着一枚 ---------- */
// 纸还是清点那张空白页，只多了章；翻得快，用六成的分辨率。names 不算最后一站，它盖在终点那页。画好一张给出去一张
async function visas({ clean, names, n, trip, seed, Z: { W, H }, make, rest, lap, put }) {
  const r = random(seed + 63);
  for (let i = 0; i < n; i += 1) {
    const c = make(Math.round(clean.width * .62), Math.round(clean.height * .62)), x = c.getContext('2d'), k = c.width / W; x.drawImage(clean, 0, 0, c.width, c.height);
    const two = [[names.length ? names[i % names.length] : '', i % 2, i % 3 ? 1 : 0]];
    if (names.length > n && i < names.length - n) two.push([names[n + i], 1 - i % 2, i % 2]);
    for (const [stop, up, a] of two) if (stop) {
      const z = SEAL.r * 2 * W * (.92 + .2 * r()) * k, s = make(Math.round(z), Math.round(z)); await ink(s, { stop, date: trip.date, route: trip.route, ink: TONE.visa, seed: seed + i * 7 + up }, rest);
      x.save(); x.translate((up ? .70 - .36 * a + (r() - .5) * .08 : .30 + .38 * a + (r() - .5) * .08) * W * k, H * ((up ? .5 : 1.5) + (r() - .5) * .16) * k); x.rotate((r() - .5) * .62); x.globalAlpha = .62 + .3 * r(); x.globalCompositeOperation = 'lighter';
      x.drawImage(s, -s.width / 2, -s.height / 2); x.restore(); s.width = s.height = 1; lap('前面几页的章'); await rest();
    }
    await put(c); lap('前面几页上显卡'); await rest();
  }
}

/* ---------- 摊平的两页 ---------- */
// make(w, h) 给一张空画布；k 贴图比页面像素密几倍；D 屏幕倍数，线最细画到一个屏幕像素；rest() 让出一帧；lap(名字) 记毫秒
async function paint({ trip, photos, sticker, seed, Z, D, k, make, rest, lap }) {
  const { W, H, E } = Z;
  const sheet = () => { const c = make(Math.round(W * k), Math.round(H * 2 * k)), x = c.getContext('2d'); x.fillStyle = TONE.none; x.fillRect(0, 0, c.width, c.height); x.setTransform(k, 0, 0, k, 0, H * k); x.globalCompositeOperation = 'lighter'; return [c, x]; };
  const [page, x] = sheet(), spare = [];
  x.save(); x.beginPath(); x.rect(0, -H, W, H * 2); x.clip(); await orbits(x, W, H, D, rest); x.restore(); lap('轨道'); await rest();

  { // 站名下面升起一道星球的边，网只在没有字的地方；到机读码那一行前淡掉
    const q = make(Math.round(W * k), Math.round(H * k)), y = q.getContext('2d'), R = W * .40; spare.push(q); y.scale(k, k);
    sphere(y, W * .17, W * .388 + R, R, D, R_, .42); y.globalCompositeOperation = 'destination-in';
    y.fillStyle = ramp(y.createLinearGradient(0, H * .70, 0, H * .84), [[0, TONE.none], [1, TONE.cut(0)]]); y.fillRect(0, 0, W, H);
    if (trip.km) { // 「走了几公里」那一行后面让开
      const { c, pad } = softBox(make, W * .215 * k, W * .04 * k, 2 * k, [0, 0, 0, 1]); spare.push(c);
      y.globalCompositeOperation = 'destination-out'; y.drawImage(c, W * .025 - pad / k, H * .70 - W * .02 - pad / k, c.width / k, c.height / k);
    }
    x.drawImage(q, 0, 0, W, H);
  }
  // 云母印的小图标：平时看不见，光过去才显
  const z = W * .0165;
  for (let j = -6; j < 6; j += 1) for (let i = 0; i < 7; i += 1) {
    const a = W * (.05 + i * .15), y = (j + .5) * W * .1;
    if (Math.abs(y) > H - z * 1.6 || (y > 0 && ((a < W * .45 && y < H * .76) || y > H * .83 || (a > W * .85 && y > H * .6) || Math.hypot(a - SEAL.x * W, y - SEAL.y * H) < SEAL.r * W + W * .012))) continue;
    x.fillStyle = B_(.2); ((i + j) & 1 ? paw : die)(x, a, y, z);
  }
  lap('浑天仪'); await rest();

  // 印是最后一拍才盖的：盖好的那一块另存一张小图，摊平的页上不画
  const s = seal(make, trip, W, k, seed), n = Math.ceil(SEAL.r * W * 1.06 * k) * 2, px = Math.round(SEAL.x * W * k) - n / 2, py = Math.round((H + SEAL.y * H) * k) - n / 2;
  const foil = make(n, n), f = foil.getContext('2d'); spare.push(s);
  f.drawImage(page, -px, -py); f.setTransform(k, 0, 0, k, -px, H * k - py);
  f.globalAlpha = .66; f.fillStyle = TONE.none; f.beginPath(); f.arc(SEAL.x * W, SEAL.y * H, SEAL.r * W * .9, 0, TAU); f.fill(); f.globalAlpha = 1; // 箔底下的线压掉一点，印才清楚
  f.globalCompositeOperation = 'lighter'; f.drawImage(s, SEAL.x * W - s.width / k / 2, SEAL.y * H - s.width / k / 2, s.width / k, s.width / k); lap('印');

  gem(x, W, H, trip.dice, D);
  await rest(); for (const o of [1, .75]) words(x, W, H, trip, R_(o)); // 细字在深纸上显瘦，再压一遍银
  x.save(); x.beginPath(); x.rect(0, H * .1, W * .45, H * .7); x.clip(); for (const o of [1, .8]) words(x, W, H, trip, TONE.bright(o)); x.restore();
  code(x, W, H, trip, R_()); code(x, W, H, trip, R_(.5)); lap('字'); await rest();

  const [clean, y] = sheet(); await ledger(y, W, H, D, rest); lap('清点的底'); await rest();
  const cover = front(make, W, H, E, k, seed, trip.date.slice(0, 4)); lap('封面'); await rest();
  const cards = []; for (const [i, im] of photos.entries()) { const q = SHOT[i], w = q.w * W, h = q.q * W; cards.push({ id: `photo-${i}`, print: true, c: plate(make, im, w, h, W, k, seed + i, true), x: q.x * W, y: q.y * W, w, h, r: q.r * RAD }); await rest(); }
  if (sticker) { const w = 97, h = w * sticker.height / sticker.width, [c, q] = canvas(make, w, h, Math.min(k, 1000 / h)); q.drawImage(sticker, 0, 0, w, h); cards.push({ id: 'sticker', c, x: Math.min(.85 * W, W - w * .5), y: Math.min(-.19 * W, -w * .64), w, h, r: -6 * RAD }); }
  lap('照片'); await rest();
  return { page, clean, foil, cover, cards, spare, rect: [px / page.width, py / page.height, page.width / n, page.height / n] };
}

module.exports = { paint, visas, plate, pin, hexagon, round, brushed, bevel, canvas, ramp };
