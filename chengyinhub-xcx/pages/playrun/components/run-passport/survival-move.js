// 末世那本怎么动：飞进来、掀开、连着翻几张。只有数，不画、不碰 wx。时刻全从 times.js 读
// 从网页 book-bg.js 的 drop、book.js 的 riffle、unfold（85bab4f3）搬来
const { RAD, LIFT, clamp: cl, mix: mx, pose, fold } = require('./kit.js');
const { slope, seg, TOP } = require('./print-gl.js');
const T = require('./times.js');

const { pass: P } = T, FLIP = P.flip, END = FLIP[FLIP.length - 1][0] + FLIP[FLIP.length - 1][1];
// 背景的钟从护照出现那一刻走起，四段接着数
const BEGIN = { pass: 0, press: P.ms, tally: P.ms + T.press.ms, home: P.ms + T.press.ms + T.tally.ms };

// 从镜头边上落下来：先有影子，再看见书，越落越快，碰到桌面顿一下。[x, y, 平着转几弧度, 离桌多高, 往前栽几弧度]
function drop(t) {
  const u = cl((t - P.shade - 90) / (P.land - P.shade - 90)), g = t - P.land, w = Math.min(1, u / .84), p = Math.pow(1 - w, 1.7), s = u < .84 ? 0 : (u - .84) / .16, near = (1 - s) * Math.min(1, w * 3);
  if (g > 0) return [0, 0, .006 * Math.exp(-g / 40) * Math.sin(g / 14), g < 90 ? 4.5 * Math.sin(g / 90 * Math.PI) : 0, 0];
  return [330 * p - 240 * p * (1 - p), -560 * p, .92 * p + .035 * (1 - s) * (u < 1 ? 1 : 0), 700 * p + 74 * (1 - s * s) * Math.min(1, w * 3), .50 * p + (u < 1 ? .10 * near : 0)];
}
const mul = (A, B) => A.map((r) => B[0].map((_, j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
// 书在半空：镜头给的位移只给书，桌面一直躺平
function air(t, Z, F) {
  const q = drop(t), P0 = pose(0, 0, Z), [c, s, cp, sp] = [Math.cos(q[2]), Math.sin(q[2]), Math.cos(q[4]), Math.sin(q[4])], R = mul(mul(P0.R, [[c, -s, 0], [s, c, 0], [0, 0, 1]]), [[1, 0, 0], [0, cp, sp], [0, -sp, cp]]), g = t - P.land, j = g > 0 ? Math.exp(-g / 55) : 0;
  return { fall: q.slice(0, 4), cam: { R, M: new Float32Array([0, 1, 2].flatMap((k) => [R[0][k], R[1][k], R[2][k]])), desk: P0.M, s: F.s0, tr: P0.R.map((r) => -(r[0] * q[0] + r[1] * q[1] + r[2] * q[3])), c: F.shut }, mv: { x: 0, y: 5 * j * Math.cos(g / 22), k: 1 - .007 * j } };
}

/* 连着翻几张。L 是每张 [几点起, 翻多久]，i0 是第一张的号；第 i 张正面是跨页 i 的下页，背面是跨页 i+1 的上页。号是负的都是前面盖着章的页，0 是照片和印。
   翻完的只留最上面一张；空中的先画翻过半的，再从后往前画没过半的 */
function riffle(t, L, i0, H) {
  const Q = L.map(([a, d], n) => { const u = cl((t - a) / d), m = TOP * slope(u), k = Math.min(1.15, 2 * Math.min(m, TOP - m) * RAD); return { i: i0 + n, u, m, b: cl(1.15 * Math.sin(Math.PI * 2 * Math.pow(u, .9)), -k, k), tw: (n % 2 ? .12 : -.10) * Math.sin(u * Math.PI) }; });
  const top = Q.filter((q) => q.u >= 1).pop(), mv = Q.filter((q) => q.u > 0 && q.u < 1 && q.m > .02), next = Q.find((q) => q.u <= 0 || q.m <= .02), low = next ? next.i : i0 + L.length;
  let cast = [0, 1, 0], shade = [0, 1, 0];
  mv.forEach((q) => {
    const k = q.b / H, t0 = q.m * RAD - q.b / 2, a = t0 + q.b, flat = Math.abs(k) < 1e-6, y = flat ? Math.cos(t0) * H : (Math.sin(a) - Math.sin(t0)) / k, z = flat ? Math.sin(t0) * H : (Math.cos(t0) - Math.cos(a)) / k, s = y + .97 * z, f = Math.min(1, z / (H * .12)), v = -(y + .3 * z);
    if (s > 0 && .46 * f > cast[2]) cast = [s, H * .05 + z * .26, .46 * f];
    if (v > 0 && .5 * f > shade[2]) shade = [v, H * .04 + z * .3, .5 * f];
  });
  const A = [...(top ? [{ ...top, rest: true }] : []), ...mv.filter((q) => q.m >= 90), ...mv.filter((q) => q.m < 90).reverse()];
  return { low, cast, shade, leaves: A.map((q) => ({ i: q.i, t: q.m - q.b / 2 / RAD, k: q.b / H, tw: q.tw, rest: !!q.rest })) };
}

/* 掀开、翻页、照片落上去。f 是这一本掀开的曲线（u 0～1），su 掀到底是几，cu 第一张照片是几；掀到底以后书就不再动。
   blank：第一张还没翻到头，上页露着的是空白页 */
function unfold(t, f, su, cu, H) {
  if (t < END) { const g = riffle(t, FLIP, -FLIP.length, H); return { ...f(su * seg(t, ...P.cover)), ...g, t: -1e9, blank: !g.leaves.length || !g.leaves[0].rest }; }
  const v = t < P.rest[0] ? cu : mx(cu, 1, seg(t, ...P.rest)), o = f(v), k = f(su);
  return v < su ? { ...o, q: k.q, v: k.v, bend: k.bend, curl: k.curl } : o;
}

// 票夹正中那张票：照 subpackageMember/signup 现在画的（deck 和 wc 那几条样式）。屏宽 750rpx，票 577×865
const card = (sw, sh) => { const r = sw / 750; return { x: 86.5 * r, y: Math.max(sh / 2 - 414 * r, 290 * r), w: 577 * r, h: 865 * r, r: 54 * r }; };
// 票升上来：给页面摆票用。y 比停稳时低多少像素，rz 歪几度，side 票夹那一页别的东西（背景、标题、按钮、两边的票）出来几分
function rise(t, sw, sh) { const O = T.home, k = card(sw, sh), u = 1 - Math.pow(1 - seg(t, ...O.rise), 3), e = seg(t, ...O.side); return { card: k, y: (sh - k.y + 30) * (1 - u), rz: 3 * (1 - u), side: e < .5 ? 4 * e * e * e : 1 - Math.pow(2 - 2 * e, 3) / 2 }; }

// 摊开时给底下的按钮留出 FOOT 那么高（kit.js 的 fit 没留，矮屏会压到按钮）。标题跟着照片上沿走，那一行不挂水珠
const FOOT = 96;
function seat({ W, H, E, sw, sh, head, small }, F) {
  const P1 = pose(1, 0), A = LIFT * RAD, w = W / 2 + E, h = H + E, box = (pts, s) => { const q = pts.map((p) => P1.go(p, s)), n = (k, f) => f(...q.map((v) => v[k])); return [n(0, Math.min), n(0, Math.max), n(1, Math.min), n(1, Math.max)]; };
  const all = [[-w, h, -13], [w, h, -13], [w, 0, -13], [-w, 0, -13], fold(-w, h, 0, A), fold(w, h, 0, A)], pic = [-1, 1].map((k) => fold(k * W * .46, W * .67, 2, A)), s = Math.min(F.s, (sh - FOOT - head - (small ? 42 : 86)) / (box(all, 1)[3] - box(pic, 1)[2])), b = box(all, s), top = box(pic, s)[2], y0 = head + (small ? 2 : 46) + 40, room = Math.max(0, sh - y0 - (b[3] - top) - 60) * .12;
  Object.assign(F, { s, open: [-(b[0] + b[1]) / 2, y0 + room - top - sh / 2] });
  return y0 + room - 33;
}

module.exports = { BEGIN, END, drop, air, riffle, unfold, rise, card, seat, FOOT };
