// 星尘的那片天：星云的形状、每颗星在哪、多大、多亮，只写在这里。网页 proto/run/site/star-sky.js 是同一份，一个字不差；App 照它搬。
// 不碰 wx，也不碰 DOM：要画布就叫 make(宽, 高)。只有默认配色用；没开掷骰的主题不走这里。
// 单位
//   位置   x 是屏宽的几成，y 是屏高的几成，左上角 0,0
//   大小   css 像素（小程序 px，App 的逻辑像素），屏幕多大都不跟着变
//   亮度   0 到 1；颜色 0 到 255
//   星云里的长度都拿屏宽当 1，竖着也是，云才不会被长屏拉长
(function (root) {
const SKY = {
  seed: 20261224,
  tone: [10, 11, 14],                                             // 最暗的地方
  cool: [104, 124, 152], pale: [204, 208, 214], warm: [206, 160, 116],   // 星云、银河里最亮的一线、一点点暖
  band: { x: 0.60, y: 0.60, turn: -0.92, wide: 0.24, bend: 0.36 },     // 银河：过 (x, y)，和横线夹几弧度，半宽，弯多少
  lane: { off: 0.015, wide: 0.055, deep: 0.86 },                    // 中间那条暗带：离中线多远，半宽，压掉几成
  heart: { x: 0.74, y: 0.40, wide: 0.46 },                         // 最亮的那一段
  read: { from: 0.17, to: 0.90, keep: 0.62 },                     // 有正文的那一段（屏高），星云和星只留几成
  grain: 5,                                                       // 噪点最多加几级，深色才没有色带
  small: { n: 104, r: [0.36, 0.52], a: [0.30, 0.68] },
  mid: { n: 30, r: [0.62, 0.86], a: [0.66, 0.92] },
  apart: 0.034,                                                   // 两颗星至少隔多远（屏宽的几成）
  warmOne: 0.14,                                                  // 几成的星偏暖
  star: [226, 234, 250], ember: [255, 222, 186],
  // 最亮的几颗，一颗一颗放：都在正文左右两边和顶栏的空处。[x, y, 半径, 光芒多长, 暖不暖]
  bright: [[0.645, 0.046, 1.25, 11, 0], [0.300, 0.152, 1.05, 8, 1], [0.968, 0.236, 1.2, 10, 0], [0.034, 0.332, 1.0, 7, 0], [0.974, 0.508, 1.0, 7, 1], [0.030, 0.704, 1.15, 9, 0], [0.610, 0.962, 1.0, 7, 0]],
};

/** 固定的随机数，同样的种子两边一样 */
function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;

/* ---------- 星云 ---------- */
const N = 128;
/** 一块四边接得上的云纹，N×N，0 到 1，越叠越细 */
function cloth() {
  const r = rng(SKY.seed), out = new Float32Array(N * N);
  let amp = 1, sum = 0;
  for (let n = 4; n <= 64; n *= 2) {
    const g = Array.from({ length: n * n }, r), row = new Float32Array(N * n), k = N / n;
    for (let j = 0; j < n; j += 1) for (let x = 0; x < N; x += 1) { const i = Math.floor(x / k), u = x / k - i, t = u * u * (3 - 2 * u), a = g[j * n + i]; row[j * N + x] = a + (g[j * n + (i + 1) % n] - a) * t; }
    for (let y = 0; y < N; y += 1) { const j = Math.floor(y / k), u = y / k - j, t = u * u * (3 - 2 * u), a = j * N, b = (j + 1) % n * N, at = y * N; for (let x = 0; x < N; x += 1) out[at + x] += (row[a + x] + (row[b + x] - row[a + x]) * t) * amp; }
    sum += amp; amp *= 0.55;
  }
  for (let i = 0; i < out.length; i += 1) out[i] = clamp((out[i] / sum - 0.5) * 1.75 + 0.5);
  return out;
}
const at = (f, x, y) => {
  const X = x * N + 4096, Y = y * N + 4096, i = X | 0, j = Y | 0, u = X - i, v = Y - j, a = i & 127, b = (i + 1) & 127, c = (j & 127) * N, d = ((j + 1) & 127) * N;
  return (f[c + a] * (1 - u) + f[c + b] * u) * (1 - v) + (f[d + a] * (1 - u) + f[d + b] * u) * v;
};
/** 屏高 y 那里，星云和星留几成 */
const keep = (y) => 1 - (1 - SKY.read.keep) * ease((y - SKY.read.from + 0.1) / 0.13) * (1 - ease((y - SKY.read.to) / 0.08));
/** 离银河中线多远，屏宽当 1；h 是屏高除以屏宽 */
function off(f, x, y, h) {
  const B = SKY.band, dx = x - B.x, dy = y * h - B.y;
  return dx * Math.sin(-B.turn) + dy * Math.cos(B.turn) + (at(f, x * 0.20 + 0.13, y * h * 0.20 + 0.61) - 0.5) * B.bend;
}
/**
 * 星云一行一行算：四边各多出 pad（css 像素），step 个 css 像素一格。
 * → { w, h, rows(从, 到), put(ctx) }，分几下算就叫几次 rows
 */
function nebula(W, H, pad, step) {
  const w = Math.ceil((W + pad * 2) / step), h = Math.ceil((H + pad * 2) / step), f = cloth(), d = new Uint8ClampedArray(w * h * 4), tall = H / W, { tone, cool, pale, warm, lane, band, heart } = SKY;
  return {
    w, h, d,
    rows(from, to) {
      for (let j = from; j < Math.min(h, to); j += 1) {
        const y = ((j + 0.5) * step - pad) / H, Y = y * tall, k = keep(y);
        for (let i = 0; i < w; i += 1) {
          const x = ((i + 0.5) * step - pad) / W, qx = at(f, x * 0.31 + 0.2, Y * 0.31), qy = at(f, x * 0.31 + 0.7, Y * 0.31 + 0.4);
          const n = at(f, x * 0.42 + qx * 0.42, Y * 0.42 + qy * 0.42), m = at(f, x * 1.05 + qy * 0.5, Y * 1.05 + qx * 0.5), s = off(f, x, y, tall), c = s / band.wide;
          const milk = Math.exp(-c * c), hx = (x - heart.x) / heart.wide, hy = (Y - heart.y) / heart.wide, near = Math.exp(-(hx * hx + hy * hy) * 0.8);
          const g = at(f, x * 2.3 + qx * 0.6, Y * 2.3 + qy * 0.6);                          // 最细的一层
          const l = (s - lane.off - (m - 0.5) * 0.18 - (g - 0.5) * 0.07) / (lane.wide * (0.5 + n)), dust = Math.exp(-l * l) * lane.deep * ease((m + n - 0.55) / 0.5) * milk;
          const veil = ease((n - 0.40) / 0.55) * (0.6 + 0.4 * m) * 0.17;                                       // 银河外面几缕很淡的
          const body = milk * (0.24 + 0.76 * n) * (0.42 + 0.40 * m + 0.36 * g) * (0.70 + 0.80 * near);
          const lit = (body + veil) * (1 - dust) * k, core = Math.pow(milk, 3) * ease((m * 0.6 + g * 0.4 - 0.34) / 0.45) * near * (1 - dust) * k, fire = milk * near * ease((n - 0.52) / 0.35) * (1 - dust * 0.6) * k;
          const o = (j * w + i) * 4;
          for (let q = 0; q < 3; q += 1) d[o + q] = tone[q] + cool[q] * lit * 0.74 + pale[q] * core * 0.27 + warm[q] * fire * 0.26;
          d[o + 3] = 255;
        }
      }
    },
  };
}
/** 算好的星云铺满 ctx 那张（cw×ch），再撒一层噪点 */
function lay(ctx, neb, cw, ch, make) {
  const c = make(neb.w, neb.h), x = c.getContext('2d'), id = x.createImageData(neb.w, neb.h);
  id.data.set(neb.d); x.putImageData(id, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c, 0, 0, cw, ch);
  c.width = c.height = 0;
  const G = 128, g = make(G, G), y = g.getContext('2d'), n = y.createImageData(G, G), r = rng(SKY.seed + 1);
  for (let i = 0; i < n.data.length; i += 4) { n.data[i] = n.data[i + 1] = n.data[i + 2] = 255; n.data[i + 3] = r() * SKY.grain; }
  y.putImageData(n, 0, 0);
  for (let v = 0; v < ch; v += G) for (let u = 0; u < cw; u += G) ctx.drawImage(g, u, v);
  g.width = g.height = 0;
}

/* ---------- 星 ---------- */
let table = null;
/** 整张星表：[{ x, y, r, a, warm, ray }]，ray 光芒多长，0 是没有。银河上密一些，离得太近的不要 */
function stars() {
  if (table) return table;
  const r = rng(SKY.seed + 2), f = cloth(), h = 2.2, out = SKY.bright.map(([x, y, rad, ray, warm]) => ({ x, y, r: rad, a: 1, warm: !!warm, ray }));
  for (const t of [SKY.mid, SKY.small]) {
    for (let n = 0, tries = 0; n < t.n && tries < 9000; tries += 1) {
      const x = r(), y = r(), pick = r(), u = r(), v = r(), warm = r() < SKY.warmOne, c = off(f, x, y, h) / (SKY.band.wide * 1.25), gap = t === SKY.mid ? SKY.apart * 2.4 : SKY.apart;
      if (pick > 0.26 + 0.74 * Math.exp(-c * c)) continue;
      if (out.some((s) => { const g = s.ray ? SKY.apart * 2 : gap; return Math.hypot(s.x - x, (s.y - y) * h) < g; })) continue;
      out.push({ x, y, r: t.r[0] + (t.r[1] - t.r[0]) * u * u, a: (t.a[0] + (t.a[1] - t.a[0]) * v) * (0.55 + 0.45 * keep(y) / 1), warm, ray: 0 }); n += 1;
    }
  }
  table = out;
  return out;
}
/** 光芒：四道细的，中间一小团 */
function ray(c, x, y, s, len, col, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, len * 0.62 * s);
  g.addColorStop(0, rgba(col, a * 0.34)); g.addColorStop(0.3, rgba(col, a * 0.10)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, len * 0.62 * s, 0, 6.2832); c.fill();
  const w = Math.max(0.5, 0.34 * s);
  [[len, 0], [0, len]].forEach(([dx, dy]) => {
    const X = dx * s, Y = dy * s, q = c.createLinearGradient(x - X, y - Y, x + X, y + Y);
    q.addColorStop(0, rgba(col, 0)); q.addColorStop(0.5, rgba(col, a * 0.8)); q.addColorStop(1, rgba(col, 0));
    c.fillStyle = q; c.beginPath(); c.moveTo(x - X, y - Y); c.lineTo(x + (dy ? w : 0), y + (dx ? w : 0)); c.lineTo(x + X, y + Y); c.lineTo(x - (dy ? w : 0), y - (dx ? w : 0)); c.closePath(); c.fill();
  });
}
/**
 * 把星画到 ctx：s 是一个 css 像素几颗屏幕像素；x0、y0 是这张图左上角在屏上的哪里（css 像素）。
 * 圆心对齐到屏幕像素，边才干净。only：'glint' 只画会一明一暗的那几颗的光芒
 */
function paint(c, W, H, s, { x0 = 0, y0 = 0, only = '' } = {}) {
  stars().forEach((t, i) => {
    if (only && (!t.ray || i % 2)) return;
    const x = Math.round((t.x * W - x0) * s) + 0.5, y = Math.round((t.y * H - y0) * s) + 0.5, far = (t.ray || t.r) * s + 2;
    if (x < -far || y < -far || x > c.canvas.width + far || y > c.canvas.height + far) return;
    const col = t.warm ? SKY.ember : SKY.star;
    if (t.ray) ray(c, x, y, s, only ? t.ray * 1.5 : t.ray, col, only ? 0.9 : 0.75);
    if (only) return;
    c.fillStyle = rgba(col, t.a); c.beginPath(); c.arc(x, y, Math.max(0.55, t.r * s), 0, 6.2832); c.fill();
  });
}

Object.assign(root, { SKY, rng, nebula, lay, stars, paint, keep });
})(typeof module !== 'undefined' ? module.exports : (window.StarSky = {}));
