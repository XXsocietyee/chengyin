// 连着翻几张：某一刻每一张在几度、弯多少、影子落在哪。从网页 book.js 的 riffle、unfold、fall（85bab4f3）搬来，只有数，不画。
// 跨页的号：0 是照片和印，1 往后是清点，负的都是前面盖过章的那几页。第 i 张正面是跨页 i 的下页，背面是跨页 i+1 的上页
const { RAD, clamp: cl, mix: mx, pose } = require('./kit.js');
const { pass: PASS } = require('./times.js');
const { slope, seg, TOP } = require('./print-gl.js');
const { drop } = require('./paper-bg.js');

const N = PASS.flip.length, LAST = PASS.flip[N - 1], END = LAST[0] + LAST[1];
// L 是每张 [几点起, 翻多久]，i0 是第一张的号，H 页高
function riffle(t, L, i0, H) {
  const Q = L.map(([a, d], n) => { const u = cl((t - a) / d), m = TOP * slope(u), k = Math.min(1.15, 2 * Math.min(m, TOP - m) * RAD); return { i: i0 + n, u, m, b: cl(1.15 * Math.sin(Math.PI * 2 * Math.pow(u, .9)), -k, k), tw: (n % 2 ? .12 : -.10) * Math.sin(u * Math.PI) }; });
  const top = Q.filter((q) => q.u >= 1).pop(), air = Q.filter((q) => q.u > 0 && q.u < 1 && q.m > .02), next = Q.find((q) => q.u <= 0 || q.m <= .02);
  /* 过了半的从下往上叠，没过半的反过来 */
  const all = [...(top ? [{ ...top, rest: 1 }] : []), ...air.filter((q) => q.m >= 90), ...air.filter((q) => q.m < 90).reverse()];
  let cast = [0, 1, 0], shade = [0, 1, 0];
  air.forEach((q) => {
    const k = q.b / H, a = q.m * RAD - q.b / 2, e = a + q.b, flat = Math.abs(k) < 1e-6, y = flat ? Math.cos(a) * H : (Math.sin(e) - Math.sin(a)) / k, z = flat ? Math.sin(a) * H : (Math.cos(a) - Math.cos(e)) / k, s = y + .97 * z, v = -(y + .3 * z), f = Math.min(1, z / (H * .12));
    if (s > 0 && .46 * f > cast[2]) cast = [s, H * .05 + z * .26, .46 * f];
    if (v > 0 && .5 * f > shade[2]) shade = [v, H * .04 + z * .3, .5 * f];
  });
  return { low: next ? next.i : i0 + L.length, cast, shade, leaves: all.map((q) => ({ i: q.i, t: q.m - q.b / 2 / RAD, k: q.b / H, tw: q.tw, rest: !!q.rest })) };
}

// 掀开、翻过六页、照片落上去。at 是掀开那条自己的曲线（0～1）；su 掀到底是几，cu 第一张照片是几。blank：上半页还是空白页
const SU = 1140 / 2350, CU = 955 / 2350, AFTER = 100 / 2350, OUT = [[1, 0], [1, 0], [1, 0]];
function unfold(t, at, H) {
  if (t < END) {
    const o = at(SU * seg(t, ...PASS.cover)), g = riffle(t, PASS.flip, -N, H), c = at(CU), k = seg(t, PASS.cover[1], PASS.rest[0]);
    if (t >= PASS.cover[1]) ['sweep', 'shine', 'rain'].forEach((n) => { o[n] = mx(o[n], c[n], k); });
    return { ...o, ...g, drop: OUT, got: g.low ? null : 0, blank: !g.leaves.length || !g.leaves[0].rest };
  }
  /* 网页那边光带停在 1，还差一点没走出书，一按「盖章」就跳亮一下；这里拿 rest 到这一段结束的空档让它走完 */
  const v = t < PASS.rest[0] ? CU : mx(CU, 1, seg(t, ...PASS.rest)) + AFTER * seg(t, PASS.rest[1], PASS.ms), o = at(v), s = v < SU ? at(SU) : o;
  return { ...o, q: s.q, v: s.v };
}

// 半空那本：镜头不动，书自己挪、自己转。desk 是桌面用的，一直躺平
const by = (A, B) => A.map((r) => B[0].map((_, j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
function flight(t, Z, F) {
  const q = drop(t), P = pose(0, 0, Z), c = Math.cos(q[2]), s = Math.sin(q[2]), d = Math.cos(q[4]), e = Math.sin(q[4]), g = t - PASS.land, j = g > 0 ? Math.exp(-g / 55) : 0;
  const R = by(by(P.R, [[c, -s, 0], [s, c, 0], [0, 0, 1]]), [[1, 0, 0], [0, d, e], [0, -e, d]]);
  return { fall: q.slice(0, 4), cam: { R, M: new Float32Array([0, 1, 2].flatMap((k) => [R[0][k], R[1][k], R[2][k]])), desk: P.M, s: F.s0, tr: P.R.map((r) => -(r[0] * q[0] + r[1] * q[1] + r[2] * q[3])), c: F.shut }, mv: { x: 0, y: 5 * j * Math.cos(g / 22), k: 1 - .007 * j } };
}

module.exports = { riffle, unfold, flight, N, END };
