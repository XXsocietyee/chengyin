'use strict';
/* 纸本进场 · 时间、折角、镜头、灯：前后两半都读这一份，交接那一格才会一样。照 finale/in-paper 的 in-paper.js 搬。 */
const MS = 5200, TL = 4500, OPEN = 4240, HAND = 3000, HOLD = 3150, STAY = 2200 /* 故事页还没到，前半停在这儿 */, BREATH = 62 / .012 /* 阿蓬喘气一个来回 */, PW = 10, PL = 15, TH = .07, D2R = Math.PI / 180, DW = 4, DH = 6, VD = .866, KD = 7;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, u) => a + (b - a) * u, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const rng = seed => { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const track = K => t => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], p = K[i - 1] || a, n = K[i + 2] || b, h1 = b[0] - a[0], u = clamp((t - a[0]) / h1, 0, 1), u2 = u * u, u3 = u2 * u; return a.slice(1).map((v, j) => { const k = j + 1, m0 = i ? (b[k] - p[k]) / (b[0] - p[0]) * h1 : 0, m1 = K[i + 2] ? (n[k] - v) / (n[0] - a[0]) * h1 : 0; return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * m1; }); };
const T0 = 440, TS = 1400;
/* 卡开多少度：先抬 17 度停住；再慢慢翻，越过折线自己往下掉，啪地立住，回弹一下 */
const fold = t => t < T0 ? 17 * (1 - Math.pow(1 - clamp(t / 320, 0, 1), 3)) : t < TS ? 17 + 73 * Math.pow((t - T0) / (TS - T0), 2.7) : 90 - 5 * Math.sin(clamp((t - TS) / 150, 0, 2) * Math.PI) ** 2 * Math.exp(-(t - TS) / 170);
/* 云和树晚半拍：各是一根软弹簧，被这一翻甩一下，自己停。先算成一张表，正着倒着放都对 */
const SWAY = (() => { const run = (hz, z, k) => { const o = [0], w = hz * 6.2832, h1 = 1 / 240; let x = 0, v = 0; for (let i = 1; i <= 640; i++) { const t = i * 1000 / 240, d = 1000 / 240, a = t < T0 ? 0 : (fold(t + d) - 2 * fold(t) + fold(t - d)) * D2R / h1 / h1; v += (-w * w * x - 2 * z * w * v - clamp(a, -900, 60) * k) * h1; x += v * h1; o.push(x); } return t => { const u = clamp(t * .24, 0, 639), i = Math.floor(u); return mix(o[i], o[Math.min(640, i + 1)], u - i); }; }; return [run(2.3, .24, .55), run(1.45, .26, .22)]; })();
/* 镜头从头到尾一条线，前后两半都读它。2050 以后一直往里走，越来越慢，没有停也没有接缝：离终点的路按 (1-s)^n 收，n 照屏幕宽窄算，让门扇最里头那条边（x=±1，z=-1.72）在 HAND 那一刻正好擦出画面 */
const END = [0, 9.6 / KD, -2.0], walk = (W, H, F, tk) => { const sc = tk.w / PW, hy = tk.y + tk.h, d0 = F / sc, Y0 = 170, HZ = 200 + (H - 350) * .1, n = Math.log(10.4 / (2 * F / W - 1.74 - END[2])) / Math.log((TL - 2050) / (TL - HAND)), zz = t => END[2] + 10.4 * Math.pow(1 - (t - 2050) / (TL - 2050), n), k = (t, y, hz) => [t, 0, y, zz(t), 0, hz];
  return track([[0, 0, (hy - Y0) / sc, d0, 0, Y0], [T0, 0, (hy - Y0) / sc, d0 + .1, 0, Y0], [1000, 0, 13.6, 20.3, -3, 243], [1420, 0, 7.9, 17.8, -5, 335], [1720, 0, 4.7, 13.2, -2, 405], k(2050, 2.95, 455), k(2350, 2.45, 458), k(2650, 2.25, 436), k(HAND, 2.08, mix(HZ, 436, .66)), k(3350, 1.86, mix(HZ, 436, .38)), k(3750, 1.60, mix(HZ, 436, .13)), k(4100, 1.44, mix(HZ, 436, .03)), [TL, ...END, 0, HZ]]); };
/* 门里那盏灯多亮：交接前后一直是满的，走过灯下才慢慢让给那屏自己的光 */
const glow = z => 1.12 * sm(-2.1, .2, z), lampOf = (t, z) => Math.max(glow(z), .74 * (1 - sm(3650, TL - 40, t)));
/* 新页要等盖布撤掉才走得起来：从停着起步，0.3 秒里顺着提到原来的速度，不窜。s 是盖布撤掉以后的毫秒。网页不停，用不着 */
const after = s => HAND + (s < 300 ? s * s / 600 : s - 150);
/* 骰子没到：接着往里走，越走越慢。ms 是等了多久，最多 8 秒；给回多走的毫秒。等完以后 on() 把这一截匀到剩下的路上 */
const drift = ms => 720 * (1 - Math.pow(1 + .6 * .16 / 720 * clamp(ms, 0, 8000), -1 / .6));
const on = (t, extra) => extra ? Math.min(TL, t < HOLD ? t + extra * clamp(1 - (HOLD - t) / (HOLD - HAND), 0, 1) : t + extra * (TL - t) / (TL - HOLD)) : Math.min(TL, t);

module.exports = { STAY, BREATH, MS, TL, OPEN, HAND, HOLD, PW, PL, TH, D2R, DW, DH, VD, KD, T0, TS, clamp, mix, sm, rng, fold, SWAY, END, walk, glow, lampOf, after, drift, on };
