/* 骰子落得重：影子跟着高度走的那条线、砸地溅起来的颗粒、镜头往下沉多少、多响、震多重。
   只有数和一池颗粒，不画、不出声，不碰浏览器也不碰 wx。网页和小程序是同一份，一个字节不改。
   h 是离地几颗骰子高（body.lift），k 是这一下的力 0..1（第一下 1）。改手感只改这一个文件。 */
'use strict';
/* 影子。size 是底下那一圈放大几倍，ink 多浓，soft 边有多散，off 顺着光挪开几个半径，core 贴着地那一小圈死黑还剩多少 */
const shade = h => { h = Math.max(0, h); return { size: 1 + 0.4 * h, ink: 1 / (1 + 0.34 * h), soft: Math.min(1, 0.14 + 0.2 * h), off: 0.34 * h, core: Math.exp(-h * 7) }; };
const MAX = 24, POOL = 72;
const count = (i, k) => (k < 0.08 ? 0 : i ? Math.min(MAX - 1, Math.round(MAX * Math.pow(k, 1.35) * 0.95)) : Math.round(MAX * Math.min(1, Math.max(0.5, k))));
/* 响度按力的平方，音高越轻越高 */
const loud = k => k * k, pitch = k => 0.8 + 0.34 * (1 - Math.min(1, k));
/* 2 重，1 轻，0 不震 */
const buzz = (i, k) => (i === 0 && k > 0.3 ? 2 : i === 1 && k > 0.12 ? 1 : 0);
/* 镜头往下沉：40 毫秒到底，80 毫秒回来，一次，不晃 */
const SINK = { px: 3, ms: 120 }, sink = (ms, k) => { if (!(ms >= 0) || ms >= SINK.ms) return 0; const u = ms / SINK.ms, e = u < 1 / 3 ? Math.sin(u * 3 * Math.PI / 2) : (1 + Math.cos((u - 1 / 3) * 1.5 * Math.PI)) / 2; return SINK.px * Math.min(1, k) * e; };
/* 快停的时候灯收到骰子周围多少：贴着地、落过、慢下来了才收。v 是每秒走几个单位 */
const gather = (h, v, hits) => (hits ? Math.max(0, 1 - h * 8) * Math.max(0, 1 - v / 7) : 0);

/* 颗粒。kind：0 细砂 1 纸屑 2 锈渣 3 水点 4 浮尘。g 往下拽多狠，up/out 往上往外多快，s 多大，drag 空气拦它多少，wait 落地后躺多久才没 */
const MAT = {
  sand: { kind: 0, g: 15, up: [2, 6.4], out: [5, 12], s: [0.16, 0.42], drag: 0.5, wait: 0.26, tone: [1, 2.1], dust: 8 },
  scrap: { kind: 1, g: 46, up: [6, 12.5], out: [4, 11], s: [0.34, 0.86], drag: 3.4, wait: 0.24, tone: [0.8, 1.12], dust: 5 },
  rust: { kind: 2, g: 66, up: [4, 12], out: [3, 8.5], s: [0.18, 0.5], drag: 0.4, wait: 0.28, tone: [0.55, 1.3], dust: 4 },
  drop: { kind: 3, g: 60, up: [6, 17], out: [3, 9.5], s: [0.2, 0.5], drag: 0.2, wait: 0, tone: [0.8, 1.2], dust: 0 }
};
/* 每一颗记：x y z  vx vy vz  t 活了多久  end 到什么时候没（没定是 9）  s 大小 tone 明暗 kind  a 转角 w 转多快  down 落地没有 */
const F = 14, X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, T = 6, END = 7, S = 8, TONE = 9, KIND = 10, A = 11, W = 12, DOWN = 13, LIFE = 1.5;
function pool(seed) {
  const d = new Float32Array(POOL * F); let n = 0, s = (seed || 77) % 2147483647; const r = () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }, mid = q => q[0] + (q[1] - q[0]) * r();
  return {
    d, F, get n() { return n; },
    /* 骰子在 (x, z) 砸了一下，R 是它的半径。颗粒从它压着的那一圈边上挤出来；wet 是这儿有多湿（0～1），湿的那几颗换成水点。返回这一下几颗 */
    hit(name, i, k, x, z, R, wet) {
      const c = count(i, k), m0 = MAT[name], g = 0.45 + 0.55 * Math.sqrt(k); if (!m0) return 0; let made = 0; const a0 = r() * 6.283;
      for (let j = 0; j < c; j++) {
        if (n >= POOL) break; const m = wet && r() < wet ? MAT.drop : m0, dust = m.dust && j % Math.ceil(c / Math.max(1, m.dust * k)) === 0, a = a0 + (j + r() * 0.8) / c * 6.283, e = R * (0.5 + 0.22 * r()), o = mid(m.out) * g, q = n++ * F; made++;
        d[q + X] = x + Math.cos(a) * e; d[q + Y] = 0.04; d[q + Z] = z + Math.sin(a) * e; const f = dust ? 0.7 : 1; d[q + VX] = Math.cos(a) * o * f; d[q + VZ] = Math.sin(a) * o * f; d[q + VY] = dust ? 1 + r() * 1.4 : mid(m.up) * g;
        d[q + T] = 0; d[q + END] = dust ? 0.5 + r() * 0.25 : 9; d[q + S] = dust ? 1.2 + r() * 0.9 : m.s[0] + (m.s[1] - m.s[0]) * r() * r(); d[q + TONE] = mid(m.tone); d[q + KIND] = dust ? 4 : m.kind; d[q + A] = r() * 6.283; d[q + W] = (r() - 0.5) * 22; d[q + DOWN] = 0;
      }
      return made;
    },
    step(dt) {
      for (let i = n - 1; i >= 0; i--) {
        const q = i * F, kind = d[q + KIND], m = kind === 0 ? MAT.sand : kind === 1 ? MAT.scrap : kind === 2 ? MAT.rust : kind === 3 ? MAT.drop : null; d[q + T] += dt;
        if (d[q + T] >= d[q + END] || d[q + T] >= LIFE) { n--; if (i !== n) d.copyWithin(q, n * F, n * F + F); continue; }
        if (kind === 4) { const e = Math.exp(-dt * 3.4); d[q + VX] *= e; d[q + VZ] *= e; d[q + VY] *= e; d[q + X] += d[q + VX] * dt; d[q + Y] += d[q + VY] * dt; d[q + Z] += d[q + VZ] * dt; continue; }
        if (d[q + DOWN] === 1) continue;
        const e = Math.exp(-dt * m.drag); d[q + VX] *= e; d[q + VZ] *= e; d[q + VY] = d[q + VY] * e - m.g * dt; if (kind === 1) d[q + VY] = Math.max(-9, d[q + VY]); d[q + X] += d[q + VX] * dt; d[q + Y] += d[q + VY] * dt; d[q + Z] += d[q + VZ] * dt; d[q + A] += d[q + W] * dt;
        if (d[q + Y] <= 0) { d[q + Y] = 0; if (kind === 2 && !d[q + DOWN] && d[q + VY] < -5) { d[q + VY] *= -0.24; d[q + VX] *= 0.45; d[q + VZ] *= 0.45; d[q + DOWN] = 0.5; } else { d[q + DOWN] = 1; d[q + END] = Math.min(d[q + END], d[q + T] + m.wait + 0.05); } }
      }
      return n;
    },
    /* 还看得见多少：躺下以后慢慢没进地里 */
    alpha(i) { const q = i * F, t = d[q + T], kind = d[q + KIND]; if (kind === 4) { const u = t / d[q + END]; return Math.max(0, Math.min(1, u * 8) * (1 - u) * (1 - u)); } return Math.min(1, Math.max(0, (Math.min(d[q + END], LIFE) - t) / 0.2)); },
    /* 骰子停稳了：没散完的 0.2 秒里收完，停稳以后地上是干净的 */
    calm() { for (let i = 0; i < n; i++) d[i * F + END] = Math.min(d[i * F + END], d[i * F + T] + 0.2); },
    clear() { n = 0; }
  };
}
module.exports = { shade, count, loud, pitch, buzz, sink, SINK, gather, pool, MAT, MAX, POOL, LIFE };
