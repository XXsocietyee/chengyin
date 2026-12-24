// 几本一样的动作：从镜头边上飞进来、连着翻几张、合上以后退到票的背后。只有数，几点开始几点停只读 times.js。
// 从网页 book.js（finale/book-flip 85bab4f3）的 fall、riffle、home、fit，book-bg.js 的 drop，core.js 的 hand 搬来
const { LIFT, RAD, clamp, mix, smooth, pose, fold, fit } = require('./kit.js');
const T = require('./times.js');

const FLAT = 180 - LIFT - .6; // 翻过去的纸落平是几度
const u01 = (t, a, b) => clamp((t - a) / (b - a)), out3 = (u) => 1 - (1 - u) ** 3, io = (u) => (u < .5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 3 / 2);
const lift = (u) => (u < .5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 2.6 / 2); // 慢慢揭起来，中间快，落平前收住
const jolt = (t, a, h) => (t > a ? Math.exp(-(t - a) / h) : 0);

// 从镜头边上飞进来：先很快地斜着过来，最后一小段贴着桌面落稳，碰到桌面顿一下。[x, y, 弧度, 高, 往前栽多少弧度]
function drop(t) {
  const { shade, land } = T.pass, u = u01(t, shade + 90, land), g = t - land, w = Math.min(1, u / .84), p = (1 - w) ** 1.7, s = u < .84 ? 0 : (u - .84) / .16, near = Math.min(1, w * 3), air = u < 1 ? 1 : 0;
  return [330 * p - 240 * p * (1 - p), -560 * p, .92 * p + .035 * (1 - s) * air + (g > 0 ? .006 * Math.exp(-g / 40) * Math.sin(g / 14) : 0),
    g > 0 ? (g < 90 ? 4.5 * Math.sin(g / 90 * Math.PI) : 0) : 700 * p + 74 * (1 - s * s) * near, .50 * p + .10 * (1 - s) * near * air];
}
const times = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
// 半空那一格的镜头：flat 是桌面自己的，不跟着书动
function falling(t, Z, F) {
  const q = drop(t), P0 = pose(0, 0, Z), [c, s, cp, sp] = [Math.cos(q[2]), Math.sin(q[2]), Math.cos(q[4]), Math.sin(q[4])], j = jolt(t, T.pass.land, 55);
  const R = times(times(P0.R, [[c, -s, 0], [s, c, 0], [0, 0, 1]]), [[1, 0, 0], [0, cp, sp], [0, -sp, cp]]);
  const cam = { R, M: new Float32Array([0, 1, 2].flatMap((k) => [R[0][k], R[1][k], R[2][k]])), s: F.s0, tr: R.map((_, i) => -(P0.R[i][0] * q[0] + P0.R[i][1] * q[1] + P0.R[i][2] * q[3])), c: F.shut };
  return { cam, flat: P0.M, fall: q.slice(0, 4), mv: { x: 0, y: 5 * j * Math.cos((t - T.pass.land) / 22), k: 1 - .007 * j } };
}
// 连着翻几张。list 是每张 [几点起, 翻多久]，i0 是第一张的号。第 i 张正面是跨页 i 的下页，背面是跨页 i+1 的上页；负的是前面那几页，0 是照片和印
function riffle(t, list, i0, H) {
  const all = list.map(([a, d], n) => {
    const u = clamp((t - a) / d), m = FLAT * lift(u), k = Math.min(1.15, 2 * Math.min(m, FLAT - m) * RAD), b = clamp(1.15 * Math.sin(Math.PI * 2 * u ** .9), -k, k);
    return { i: i0 + n, u, m, b, tw: (n % 2 ? .12 : -.10) * Math.sin(u * Math.PI) };
  });
  const top = all.filter((q) => q.u >= 1).pop(), up = all.filter((q) => q.u > 0 && q.u < 1 && q.m > .02), next = all.find((q) => q.u <= 0 || q.m <= .02);
  const order = [...(top ? [{ ...top, rest: true }] : []), ...up.filter((q) => q.m >= 90), ...up.filter((q) => q.m < 90).reverse()];
  let cast = [0, 1, 0], shade = [0, 1, 0]; // 半空那几张落在下页、上页的影子，只留最深的
  for (const q of up) {
    const k = q.b / H, t0 = q.m * RAD - q.b / 2, a = t0 + q.b, thin = Math.abs(k) < 1e-6, y = thin ? Math.cos(t0) * H : (Math.sin(a) - Math.sin(t0)) / k, z = thin ? Math.sin(t0) * H : (Math.cos(t0) - Math.cos(a)) / k;
    const s = y + .97 * z, f = Math.min(1, z / (H * .12)), v = -(y + .3 * z);
    if (s > 0 && .46 * f > cast[2]) cast = [s, H * .05 + z * .26, .46 * f];
    if (v > 0 && .5 * f > shade[2]) shade = [v, H * .04 + z * .3, .5 * f];
  }
  return { hand: true, low: next ? next.i : i0 + list.length, cast, shade, leaves: order.map((q) => ({ i: q.i, t: q.m - q.b / 2 / RAD, k: q.b / H, tw: q.tw, rest: !!q.rest })) };
}
// 底下有按钮，给它留这么高。kit.js 的 fit 没留，这里照网页的 fit(Z, 96) 再收一次
const FOOT = 96;
function seat(Z) {
  const F = fit(Z), { W, H, E, sh, head, small } = Z, P = pose(1, 0, Z), w = W / 2 + E, h = H + E, A = LIFT * RAD;
  const low = [[-w, h, -13], [w, h, -13], [w, 0, -13], [-w, 0, -13], fold(-w, h, 0, A), fold(w, h, 0, A)], photo = [fold(-W * .46, W * .67, 2, A), fold(W * .46, W * .67, 2, A)];
  const X = (s) => low.map((p) => P.go(p, s)[0]), end = (s) => Math.max(...low.map((p) => P.go(p, s)[1])), topAt = (s) => Math.min(...photo.map((p) => P.go(p, s)[1]));
  const s = Math.min(F.s, (sh - FOOT - head - (small ? 42 : 86)) / (end(1) - topAt(1))), x = X(s), top = topAt(s), y0 = head + (small ? 2 : 46) + 40, room = Math.max(0, sh - y0 - (end(s) - top) - 60) * .12;
  return { ...F, s, open: [-(Math.min(...x) + Math.max(...x)) / 2, y0 + room - top - sh / 2] };
}
// 票夹正中那张票在哪：照小程序现在那一页（subpackageMember/signup），750 分之一屏宽是一格
function ticket(sw, sh) { const u = sw / 750; return { x: 86.5 * u, y: Math.max(sh / 2 - 414 * u, 290 * u), w: 577 * u, h: 865 * u, r: 54 * u }; }
// 票从底下升上来，把合上的书收在背后；底跟着亮起来。还没来是 null
function rising(t, sw, sh) { const k = ticket(sw, sh), u = u01(t, ...T.home.rise); return u ? { x: sw / 2, y: k.y + k.h / 2 + (sh - k.y + 30) * (1 - out3(u)), w: k.w, h: k.h, r: 3 * RAD * (1 - out3(u)), wall: smooth(0, 1, u01(t, T.home.go[1], T.home.gone)) } : null; }
// 减弱动态的短版：直接摊开盖好、直接清点好、书淡掉票出来。毫秒照抄网页 core.js 的 plan
const SHORT = { pass: 500, press: 0, tally: 700, home: 500 };
// 封面越盖越快，碰到底弹起一点点，停住半拍，再退到票的背后。q 翻开几成、v 镜头、a 上片几度、go 退了几成
function closing(t, { sw, sh }, F) {
  const O = T.home, c = u01(t, 0, O.shut), q = 1 - c ** 2.3 * (1.45 - .45 * c), g = t - O.shut, j = jolt(t, O.shut, 75), go = io(u01(t, ...O.go)), k = ticket(sw, sh), s = mix(1, k.w / sw, go);
  return {
    q, v: 1 - io(u01(t, 0, O.shut + 40)), a: mix(180, LIFT, q) - (g > 0 ? 2.2 * Math.sin(u01(g, 0, 150) * Math.PI) : 0), go,
    mv: { x: (k.x + k.w / 2 - sw / 2 - F.shut[0]) * go, y: (k.y + k.h * .40 - sh / 2 - F.shut[1] * s) * go + 8 * j * Math.cos(Math.max(0, g) / 26), k: s * (1 - .012 * j) },
  };
}
// 清点的东西落到哪了：t 从 640 起，照各样自己排的先后。lift 离纸多高，on 看得见几成，还滚着的骰子换图
const lying = (list, t) => list.map((q) => { const u = u01(t, q.at, q.at + 270), v = u01(t, q.at, q.at + 620); return { ...q, t: q.roll && v < 1 ? q.roll[Math.min(q.roll.length - 1, Math.floor((1 - (1 - v) ** 2) * q.roll.length))] : q.t, lift: u >= 1 ? 0 : (1 - u * u) * 170, on: u01(u, 0, .16) }; });

module.exports = { FLAT, u01, out3, io, lift, drop, falling, riffle, seat, ticket, rising, SHORT, closing, lying, smooth };
