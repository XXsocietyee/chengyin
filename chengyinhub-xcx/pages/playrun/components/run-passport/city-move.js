// 城市那本自己的三样动作：从镜头边上飞进来、连着翻好几张、掀开到停住。只有数，几点开始几点停只读 times.js。
// 从网页 book-bg.js 的 drop，book.js 的 fall、riffle、unfold，book-cyber.js 的 film 搬来（85bab4f3）。硬卡，翻的时候不弯
const { EYE, LIFT, RAD, clamp, mix, smooth, pose } = require('./kit.js');
const { FLAT, u01, lift, io, out3 } = require('./stardust-move.js');
const T = require('./times.js');

// 影子一直在它要落的地方，越来越小、越来越实；书越落越快，碰到桌面顿一下。[x, y, 转几弧度, 离桌多高, 仰几弧度]
function drop(t) {
  const { shade, land } = T.pass, u = u01(t, shade + 90, land), g = t - land, b = g > 0 && g < 90 ? 4.5 * Math.sin(g / 90 * Math.PI) : 0;
  const w = Math.min(1, u / .84), p = (1 - w) ** 1.7, s = u < .84 ? 0 : (u - .84) / .16, near = Math.min(1, w * 3), z = 700 * p + 74 * (1 - s * s) * near, air = u < 1 ? 1 : 0;
  return [330 * p - 240 * p * (1 - p), -560 * p, .92 * p + .035 * (1 - s) * air + (g > 0 ? .006 * Math.exp(-g / 40) * Math.sin(g / 14) : 0), g > 0 ? b : z, .50 * p + .10 * (1 - s) * near * air];
}
// 半空那一格的镜头：flat 是桌面自己的，不跟着书动
function falling(t, Z, F) {
  const q = drop(t), P0 = pose(0, 0, Z), c = Math.cos(q[2]), s = Math.sin(q[2]), k = Math.cos(q[4]), n = Math.sin(q[4]);
  const R = P0.R.map((r) => { const x = r[0] * c + r[1] * s, y = -r[0] * s + r[1] * c; return [x, y * k - r[2] * n, y * n + r[2] * k]; });
  const g = t - T.pass.land, j = g > 0 ? Math.exp(-g / 55) : 0;
  const cam = { R, M: new Float32Array([0, 1, 2].flatMap((i) => [R[0][i], R[1][i], R[2][i]])), s: F.s0, tr: R.map((_, i) => -(P0.R[i][0] * q[0] + P0.R[i][1] * q[1] + P0.R[i][2] * q[3])), c: F.shut };
  return { cam, flat: P0.M, fall: q.slice(0, 4), mv: { x: 0, y: 5 * j * Math.cos(g / 22), k: 1 - .007 * j } };
}
// 连着翻几张。L 是每张 [几点起, 翻多久]，i0 是第一张的号：负的是前面盖了章的空白页，0 是照片和印。
// 给回：low 下页是第几张、at 停在第几张、leaves 半空的（从底下往上排）和刚落平的那张
function riffle(t, L, i0) {
  const Q = L.map(([a, d], n) => { const u = u01(t, a, a + d); return { i: i0 + n, u, t: FLAT * lift(u), k: 0 }; }), up = Q.filter((q) => q.u > 0 && q.u < 1 && q.t > .02), done = Q.filter((q) => q.u >= 1), next = Q.find((q) => q.u <= 0 || q.t <= .02);
  const top = done[done.length - 1], leaves = [...(top ? [{ ...top, rest: true }] : []), ...up.filter((q) => q.t >= 90), ...up.filter((q) => q.t < 90).reverse()];
  return { fan: true, at: i0 + L.length, low: next ? next.i : i0 + L.length, leaves };
}
// 掀开、翻过前面几张、照片插进来。f(u) 是那条掀开的曲线，u 0～1；[su, cu]：掀到底是几、第一张照片是几
function unfold(t, f, [su, cu]) {
  const { cover, flip, rest } = T.pass, [a, d] = flip[flip.length - 1], end = a + d, set = f(su);
  if (t < end) {
    const o = f(su * u01(t, ...cover)), c = f(cu), k = t < cover[1] ? 0 : u01(t, cover[1], rest[0]);
    return { ...o, ...riffle(t, flip, -flip.length), sweep: mix(o.sweep, c.sweep, k), shine: mix(o.shine, c.shine, k), show: [0, 0], pop: 0, blank: true };
  }
  const v = t < rest[0] ? cu : mix(cu, 1, u01(t, ...rest)); return { ...f(v), ...(v < su && { q: set.q, v: set.v }) };
}
// 回来的票夹是小程序现在这一页：居中那张 577 × 865、圆角 54、顶在 max(半屏 - 414, 290)，都是 750 宽里的数，同 subpackageMember/signup 的 .deck
function ticket(sw, sh) { const r = sw / 750; return { x: 86.5 * r, y: Math.max(sh / 2 - 414 * r, 290 * r), w: 577 * r, h: 865 * r, r: 54 * r }; }
// 票从底下升上来：dy 还差多少像素、rz 歪几度；around 票夹那一页别的东西出来几成
function rising(t, sw, sh) { const { rise, side } = T.home, k = ticket(sw, sh), u = out3(u01(t, ...rise)); return { ...k, dy: (sh - k.y + 30) * (1 - u), rz: 3 * (1 - u), around: io(u01(t, ...side)) }; }
// 合上以后书退到那张票的背后：往哪挪、缩到多大。go 是退了几成
function away(t, { sw, sh }, F) {
  const { shut, go: G } = T.home, go = io(u01(t, ...G)), k = ticket(sw, sh), s = mix(1, k.w / sw, go), g = t - shut, j = g > 0 ? Math.exp(-g / 75) : 0;
  return { x: (k.x + k.w / 2 - sw / 2 - F.shut[0]) * go, y: (k.y + k.h * .40 - sh / 2 - F.shut[1] * s) * go + 8 * j * Math.cos(Math.max(0, g) / 26), k: s * (1 - .012 * j) };
}
// 连着掉帧才降一档。took(这一帧隔了多久) 回现在是第几档；默认 0，什么都不省。事情一样不少，只是画得省：
// 1 合上时的水珠只留两层、空白页最底下那层线不画；2 每处取图从四次变一次，细线斜着看会闪一点；3 砖缝里不再有光，灯的倒影照样流
const SLOW = 22, RUN = 8, MOST = 3;
function thrift() { let n = 0, level = 0; return { get level() { return level; }, set level(v) { level = clamp(v, 0, MOST); n = 0; }, took(ms) { n = ms > SLOW && ms < 200 ? n + 1 : 0; if (n >= RUN && level < MOST) { level += 1; n = 0; } return level; } }; }

module.exports = { drop, falling, riffle, unfold, ticket, rising, away, thrift, SLOW, RUN, MOST };
