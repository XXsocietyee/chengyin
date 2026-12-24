// 城市那本要刻上去的东西。画布里只存「哪里刻了多少」，颜色在 city-gl.js 里按灯算：
//   lines 面上：红 = 偏青的网，绿 = 偏黄的网，蓝 = 磨白的字    deep 深一层：红 = 小图标
//   glow 发光：绿 = 荧光墨的印                                halo 小图：绿 = 印的光晕，蓝 = 1
//   front 封面    pics 两张照片
// 从网页 book-cyber.js（85e9c348）搬来。真实街道、江和路线那几层没搬：现在没有哪条路线带街道数据。
const { SEAL, SHOT, HEX, RAD, SANS, fat, mix, random, field, curve, die, paw, code } = require('./kit.js');
const { draw: stamp } = require('./stamp.js');
const { paintStop, paintLine, trace, setName } = require('./city-stop.js');
const { mask, shade } = require('../../skins/passport.js');

const TAU = Math.PI * 2, LEFT = .045;                // 字离左边多远
const D20 = { x: .138, y: .46, R: .30 };             // 骰子网的圆心和半径
const hair = (D, w) => Math.max(.7 / D, w);
const hexagon = (x, r) => { x.beginPath(); HEX.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] * r, p[1] * r)); x.closePath(); };

// 底：两组斜线，一组偏青一组偏黄，间距慢慢变，叠出来的疏密是它们自己干涉的
async function mesh(x, W, H, D, R, rest) {
  const f = field(R), T = H * 2;
  x.lineWidth = hair(D, .3); x.globalAlpha = .62;
  for (const [k, col] of [[1, mask.red], [-1, mask.green]]) {
    x.strokeStyle = col; x.beginPath(); let n = 0;
    for (let a = -T * .7 - W * .1; a < W + T * .7 + W * .1; a += W * .0128) {
      n += 1; if (n % 40 === 0) { x.stroke(); await rest(); x.beginPath(); }
      const P = [];
      for (let i = 0; i <= 36; i += 1) {
        const y = -H - 6 + (T + 12) * i / 36, u = a / W, v = y / W;
        P.push([a + y * .56 * k + W * (f(u * 1.6 + k * 5 + 9, v * 1.6 + 3) * .062 + f(u * 4 + 20, v * 4 + k * 3) * .010), y]);
      }
      curve(x, P);
    }
    x.stroke(); await rest();
  }
  x.globalAlpha = 1;
}

const inner = (z) => [[0, -.6], [.52, .3], [-.52, .3]].map((p) => [p[0] * z, p[1] * z]);
// 二十面体看得见的面，正中那面空着给字。每个面里三角形一层套一层，每层往前转一点，全是直线。
// 线朝哪个方向，斜着看就偏哪种颜色：横的青，竖的黄
async function facets(x, X, Y, z, D, { n: N = 26, t = .075, r = 0 }, rest) {
  const P = HEX.map((p) => [p[0] * z, p[1] * z]), Q = inner(z);
  const F = [[Q[0], Q[1], P[1]], [Q[1], Q[2], P[3]], [Q[2], Q[0], P[5]], [Q[0], P[1], P[0]], [Q[0], P[0], P[5]], [Q[1], P[2], P[1]], [Q[1], P[3], P[2]], [Q[2], P[4], P[3]], [Q[2], P[5], P[4]]];
  x.save(); x.translate(X, Y); x.rotate(r); x.lineCap = 'round';
  for (const [n, f] of F.entries()) {
    if (n % 3 === 2) await rest();
    let T = f; const d = n % 2 ? t : 1 - t;
    for (let i = 0; i < N; i += 1) {
      x.globalAlpha = i ? .80 - .4 * i / N : 1;
      x.lineWidth = i ? hair(D, .34) : Math.max(1.3 / D, .62);
      for (let k = 0; k < 3; k += 1) {
        const a = T[k], b = T[(k + 1) % 3], c = Math.cos(Math.atan2(b[1] - a[1], b[0] - a[0]) + n * .35) ** 2;
        x.strokeStyle = mask.mix(60 + 195 * c, 60 + 195 * (1 - c));
        x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke();
      }
      T = T.map((a, k) => { const b = T[(k + 1) % 3]; return [mix(a[0], b[0], d), mix(a[1], b[1], d)]; });
      if (Math.hypot(T[0][0] - T[1][0], T[0][1] - T[1][1]) < 1.6) break;
    }
  }
  x.restore();
}
// 右下角压进塑料里的骰子：只有棱，朝灯的亮，背灯的只剩一根细线；三次的点数刻在三个面上
function gem(x, W, H, dice, D) {
  if (!dice.length) return;
  const z = W * .056, P = HEX.map((p) => [p[0] * z, p[1] * z]), Q = inner(z);
  x.save(); x.translate(W * .926, H * .762); x.rotate(-.12); x.lineCap = 'round'; x.strokeStyle = x.fillStyle = mask.blue;
  const ln = (a, b, o, w) => { x.globalAlpha = o; x.lineWidth = Math.max(1 / D, w); x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); };
  P.forEach((a, i) => { const b = P[(i + 1) % 6], l = (-(a[0] + b[0]) * .46 - (a[1] + b[1]) * .8) / z / 1.6; ln(a, b, l > 0 ? .45 + .55 * l : .26, l > 0 ? .7 + .8 * l : .5); });
  [[Q[0], P[1], .3], [Q[0], P[5], .5], [Q[0], P[0], .55], [Q[1], P[1], .2], [Q[1], P[2], .2], [Q[1], P[3], .2], [Q[2], P[3], .22], [Q[2], P[4], .3], [Q[2], P[5], .42], [Q[0], Q[1], .34], [Q[1], Q[2], .28], [Q[2], Q[0], .6]].forEach(([a, b, o]) => ln(a, b, o, .55));
  x.globalAlpha = .86; x.font = `900 ${z * .36}px ${fat}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  [[Q[2], Q[0], P[5]], [Q[0], Q[1], P[1]], [Q[1], Q[2], P[3]]].forEach((f, i) => { if (dice[i]) x.fillText(dice[i].n, (f[0][0] + f[1][0] + f[2][0]) / 3, (f[0][1] + f[1][1] + f[2][1]) / 3 + z * .12); });
  paw(x, 0, 0, z * .15); x.restore();
}
// 小图标：爪印和骰子隔着排，字、印、骰子底下不放
function marks(x, W, H, from) {
  const z = W * .0165;
  x.fillStyle = mask.red; x.globalAlpha = .31;
  for (let j = from; j < 6; j += 1) {
    for (let i = 0; i < 7; i += 1) {
      const a = W * (.05 + i * .15), y = (j + .5) * W * .1;
      const busy = y > 0 && ((a < W * .45 && y > H * .1 && y < H * .76) || y > H * .83 || (a > W * .85 && y > H * .6) || Math.hypot(a - SEAL.x * W, y - SEAL.y * H) < SEAL.r * W + W * .012);
      if (Math.abs(y) <= H - z * 1.6 && !busy) ((i + j) & 1 ? paw : die)(x, a, y, z);
    }
  }
  x.globalAlpha = 1;
}
// 合着的那一面：磨砂硬塑料，正中一颗骰子，两边是年份
async function cover(x, W, H, E, D, year, rest) {
  const w = W + E * 2, h = H + E;
  await facets(x, w / 2, h / 2, W * .245, D, { n: 30, t: .062 }, rest);
  x.fillStyle = mask.blue; paw(x, w / 2, h / 2 + W * .006, W * .036);
  x.font = `900 ${W * .085}px ${fat}`; x.textBaseline = 'middle'; x.textAlign = 'center';
  x.fillText(year.slice(0, 2), W * .105 + E, h / 2 + W * .004); x.fillText(year.slice(2), W * .895 + E, h / 2 + W * .004);
}
// 晕开：横着竖着各抹一遍
function soften(F, n, m, r) {
  let G = F;
  for (const [st, len] of [[1, n], [n, m]]) G = G.map((_, o) => { const at = st === 1 ? o % n : Math.floor(o / n); let v = 0; for (let k = -r; k <= r; k += 1) if (at + k >= 0 && at + k < len) v += G[o + k * st]; return v / (2 * r + 1); });
  return G;
}
// 小图就够：绿是印的光晕；有那条线的话，红是线的光晕，蓝是走到这儿是几成（255 是还没到，永远不亮）
function halo(c, seal, box, W, H, path, make) {
  const x = c.getContext('2d'), { width: n, height: m } = c, s = n / W, part = (d, i) => Float32Array.from({ length: n * m }, (_, o) => d[o * 4 + i]);
  x.drawImage(seal, box.x * s, (box.y + H) * s, box.d * s, box.d * s);
  const I = x.getImageData(0, 0, n, m), F = soften(part(I.data, 3), n, m, 3); let R = null, B = null;
  if (path) {
    const q = make(n, m), y = q.getContext('2d'), L = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])), all = L.reduce((a, b) => a + b, 0) || 1; let gone = 0;
    y.setTransform(s, 0, 0, s, 0, H * s); y.lineCap = 'round'; y.fillStyle = mask.none; y.fillRect(0, -H, W, H * 2); y.strokeStyle = mask.red; y.lineWidth = W * .022; trace(y, path); y.stroke(); R = soften(part(y.getImageData(0, 0, n, m).data, 0), n, m, 4);
    y.lineCap = 'butt'; y.lineWidth = W * .11;
    path.slice(1).forEach((p, i) => { const a = path[i], k = Math.max(1, Math.round(L[i] / 4)); for (let j = 0; j < k; j += 1) { const at = (u) => [mix(a[0], p[0], u), mix(a[1], p[1], u)], u = (gone + L[i] * (j + .5) / k) / all; y.strokeStyle = mask.mix(1 + 253 * u, 0); y.beginPath(); y.moveTo(...at((j - .3) / k)); y.lineTo(...at((j + 1.3) / k)); y.stroke(); } gone += L[i]; });
    B = part(y.getImageData(0, 0, n, m).data, 0); q.width = q.height = 1;
  }
  for (let i = 0; i < F.length; i += 1) I.data.set([R ? R[i] : 0, F[i], B && B[i] ? B[i] : 255, 255], i * 4);
  x.putImageData(I, 0, 0);
}
// 第几站、两个大地名、走了多远。小的那两行比纸本的大一号，磨砂卡上才看得清
function words(x, W, H, T, ink) {
  const at = W * LEFT, max = W * (SEAL.x - SEAL.r - .03) - at, N = [T.from, T.to].filter(Boolean), small = W * .034; x.fillStyle = ink; x.textBaseline = 'middle'; x.textAlign = 'left';
  const row = (t, y, f, font) => { x.font = `${font === fat ? 900 : 600} ${f}px ${font}`; x.fillText(t, at, y); };
  if (T.done) row(`第 ${T.done} 站 / 共 ${T.total} 站`, H * .125, small, SANS);
  const set = N.map((t) => setName(t, max, H * (N.length > 1 ? .235 : .4), W * .074, 2)), all = set.reduce((v, q) => v + q.L.length * q.f * 1.14, 0), gap = N.length > 1 ? H * .045 : 0; let y = H * .43 - (all + gap) / 2;
  set.forEach((q) => { q.L.forEach((t) => { row(t, y + q.f * .57, q.f, fat); y += q.f * 1.14; }); y += gap; });
  if (T.km) row(`走了 ${T.km} 公里`, H * .755, small, SANS);
}
// 一张照片放正中、大一点；两张照原来的摆
const ONE = [{ x: .49, y: -.375, w: .70, q: .50, r: -2 }];
const spots = (n) => (n === 1 ? ONE : SHOT.slice(0, n));

// make(w, h) 给一张空画布；k 贴图比页面像素密几倍；D 屏幕倍数，线最细画到一个屏幕像素；rest() 让出一帧；lap(名字) 记毫秒
// blank 是只有网的空白页，这一页就从它画起
async function paint({ trip, photos, line, seed, blank, Z, D, k, make, rest, lap }) {
  const { W, H, E } = Z;
  const sheet = (k_ = k) => {
    const c = make(W * k_, H * 2 * k_), x = c.getContext('2d');
    x.fillStyle = mask.none; x.fillRect(0, 0, c.width, c.height);
    x.setTransform(k_, 0, 0, k_, 0, H * k_); x.globalCompositeOperation = 'lighter'; x.lineJoin = x.lineCap = 'round';
    return [c, x];
  };
  const [lines, x] = sheet();
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.drawImage(blank, 0, 0); x.restore();
  x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = shade(.86); x.translate(D20.x * W, D20.y * H); x.rotate(-.12); hexagon(x, D20.R * W); x.fill(); x.restore();
  await facets(x, D20.x * W, D20.y * H, D20.R * W, D, { r: -.12 }, rest);
  { // 机读码那一行底下的网淡下去
    const g = x.createLinearGradient(0, H * .74, 0, H * .85); g.addColorStop(0, shade(0)); g.addColorStop(1, shade(.8));
    x.globalCompositeOperation = 'source-over'; x.fillStyle = g; x.fillRect(0, H * .74, W, H * .3); x.globalCompositeOperation = 'lighter';
  }
  lap('骰子网'); await rest();
  gem(x, W, H, trip.dice, D);
  for (let i = 0; i < 2; i += 1) words(x, W, H, trip, mask.blue);  // 细字压两遍才够亮
  for (let i = 0; i < 4; i += 1) code(x, W, H, trip, mask.blue);
  lap('字'); await rest();

  const [deep, y] = sheet(k / 2); // 只有很淡的小图标，半张就够
  marks(y, W, H, photos.length ? -6 : 0); await rest();
  const [glow, z] = sheet(), d = SEAL.r * 2 * W / .96, seal = make(d * k, d * k), box = { x: SEAL.x * W - d / 2, y: SEAL.y * H - d / 2, d };
  const end_ = (trip.stops || []).slice(-1)[0] || {}; // 地名在左边写大了，章里那一行是到最后一站的时间
  await stamp(seal, { stop: end_.time || '', date: trip.date, route: trip.route, ink: mask.green, seed }, rest); await rest();
  z.drawImage(seal, box.x, box.y, d, d);
  // 一张照片都没有：上页印走过的那条线，光从头流到尾；线头落在最后一站的图上
  const L = photos.length ? null : paintLine(x, { x: W * .035, y: -H * .93, w: W * .93, h: H * .88 }, line, { W, date: trip.date, route: trip.route, text: mask.blue, ink: { to: z, color: mask.red, under: mask.blue, glow: false } });
  if (L) paintLine(x, { x: W * .035, y: -H * .93, w: W * .93, h: H * .88 }, line, { W, date: trip.date, route: trip.route, text: mask.blue, ink: { to: z, color: mask.red, under: null, glow: false } });
  const soft = make(W / 3, H * 2 / 3); halo(soft, seal, box, W, H, L && L.path, make);
  lap('印'); await rest();

  const front = make((W + E * 2) * k, (H + E) * k), q = front.getContext('2d');
  q.fillStyle = mask.none; q.fillRect(0, 0, front.width, front.height); q.scale(k, k); q.globalCompositeOperation = 'lighter'; q.lineJoin = 'round';
  await cover(q, W, H, E, D, trip.date.slice(0, 4), rest);
  lap('封面'); await rest();

  const spot = spots(photos.length), end = L && L.pic && { x: (L.pic.x + L.pic.w / 2) / W, y: (L.pic.y + L.pic.h / 2) / W, w: L.pic.w / W, q: L.pic.h / W, r: 0 };
  const pics = (end ? [line.image] : photos).map((im, i) => {
    const s = end || spot[i], w = s.w * W, h = s.q * W, c = make(w * k, h * k), v = Math.max(c.width / im.width, c.height / im.height);
    c.getContext('2d').drawImage(im, (c.width - im.width * v) / 2, (c.height - im.height * v) / 2, im.width * v, im.height * v);
    return { c, x: s.x * W, y: s.y * W, w, h, r: s.r * RAD };
  });
  lap('照片');
  return { lines, deep, glow, halo: soft, front, pics, spare: [seal] };
}

// 只有网的空白页
async function empty({ seed, Z, D, k, make, rest }) {
  const { W, H } = Z, c = make(Math.round(W * k), Math.round(H * 2 * k)), x = c.getContext('2d');
  x.fillStyle = mask.none; x.fillRect(0, 0, c.width, c.height); x.setTransform(k, 0, 0, k, 0, H * k); x.globalCompositeOperation = 'lighter'; x.lineJoin = x.lineCap = 'round'; await mesh(x, W, H, D, random(seed + 7), rest); return c;
}
/* 前面的一张纸：上半是它的背面（下一个跨页的上页），下半是它的正面（这一个跨页的下页）。只画盖在网上的那层，网是公用的那张空白页。
   i 从 -1 起：-1 是封面里子，只有一面，画布也只有上半。画布由外面收 */
const seat = (seed, i, up) => (seed % 9973) + i * 37 + (up ? 17 : 0) + 101;
async function sheet(i, { pages, trip, lamps, seed, Z, k, make, rest }) {
  const { W, H } = Z, inner = i < 0, c = make(Math.round(W * k), Math.round(H * (inner ? 1 : 2) * k)), x = c.getContext('2d');
  const before = (at, up) => { const n = (f) => f.stops.length, q = pages.slice(0, at).reduce((v, p) => v + (p.up.wide ? 1 : n(p.up) + n(p.down)), 0); return q + (up || pages[at].up.wide ? 0 : n(pages[at].up)); };
  const one = async (at, up, y) => { const p = pages[at]; if (!p) return; x.save(); x.setTransform(k, 0, 0, k, 0, y * k); await paintStop(x, Z, { ...(up ? p.up : p.down), up }, { seed: seat(seed, at, up), no: before(at, up), date: trip.date, route: trip.route, make, rest, k, lamps }); x.restore(); };
  try { await one(i + 1, true, 0); if (!inner) await one(i, false, H); } catch (e) { c.width = c.height = 1; throw e; } return c;
}

module.exports = { paint, empty, sheet, spots };
