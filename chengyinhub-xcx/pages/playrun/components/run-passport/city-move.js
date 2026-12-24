// 城市那本自己的动作：连着翻好几张、掀开到停住。飞进来和星尘同一份。只有数，几点开始几点停只读 times.js。
// 从网页 book-bg.js 的 drop，book.js 的 fall、riffle、unfold，book-cyber.js 的 film 搬来（85bab4f3）。硬卡，翻的时候不弯
const { mix } = require('./kit.js');
const { FLAT, u01, lift, io, out3, drop, falling, ticket } = require('./stardust-move.js');
const T = require('./times.js');

// 连着翻几张。L 是每张 [几点起, 翻多久]，i0 是第一张的号：负的是前面各站的那几张，0 是照片和印。
// 给回：low 下页是第几张、at 停在第几张、leaves 半空的（从底下往上排）和刚落平的那张
function riffle(t, L, i0) {
  const Q = L.map(([a, d], n) => { const u = u01(t, a, a + d); return { i: i0 + n, u, t: FLAT * lift(u), k: 0 }; }), up = Q.filter((q) => q.u > 0 && q.u < 1 && q.t > .02), done = Q.filter((q) => q.u >= 1), next = Q.find((q) => q.u <= 0 || q.t <= .02);
  const top = done[done.length - 1], leaves = [...(top ? [{ ...top, rest: true }] : []), ...up.filter((q) => q.t >= 90), ...up.filter((q) => q.t < 90).reverse()];
  return { at: i0 + L.length, low: next ? next.i : i0 + L.length, leaves };
}
// 掀开、翻过前面几张、照片插进来。f(u) 是那条掀开的曲线，u 0～1；[su, cu]：掀到底是几、第一张照片是几；flip 前面那几张什么时候翻，一张都没有就直接是照片那一页
function unfold(t, f, [su, cu], flip = T.pass.flip) {
  const { cover, rest } = T.pass, end = Math.max(cover[1], ...flip.map(([a, d]) => a + d)), set = f(su);
  if (t < end) {
    const o = f(su * u01(t, ...cover)), c = f(cu), k = t < cover[1] ? 0 : u01(t, cover[1], rest[0]);
    return { ...o, ...riffle(t, flip, -flip.length), sweep: mix(o.sweep, c.sweep, k), shine: mix(o.shine, c.shine, k), flow: c.flow, show: [0, 0], pop: 0, blank: flip.length > 0 };
  }
  const v = t < rest[0] ? cu : mix(cu, 1, u01(t, ...rest)); return { ...f(v), ...(v < su && { q: set.q, v: set.v }) };
}
// 票从底下升上来：dy 还差多少像素、rz 歪几度；around 票夹那一页别的东西出来几成
function rising(t, sw, sh) { const { rise, side } = T.home, k = ticket(sw, sh), u = out3(u01(t, ...rise)); return { ...k, dy: (sh - k.y + 30) * (1 - u), rz: 3 * (1 - u), around: io(u01(t, ...side)) }; }
// 合上以后书退到那张票的背后：往哪挪、缩到多大。go 是退了几成
function away(t, { sw, sh }, F) {
  const { shut, go: G } = T.home, go = io(u01(t, ...G)), k = ticket(sw, sh), s = mix(1, k.w / sw, go), g = t - shut, j = g > 0 ? Math.exp(-g / 75) : 0;
  return { x: (k.x + k.w / 2 - sw / 2 - F.shut[0]) * go, y: (k.y + k.h * .40 - sh / 2 - F.shut[1] * s) * go + 8 * j * Math.cos(Math.max(0, g) / 26), k: s * (1 - .012 * j) };
}
// 连着掉帧降档用 kit.js 的 pacer。默认 0，什么都不省；事情一样不少，只是画得省：
// 1 合上时的水珠只留两层、空白页最底下那层线不画；2 每处取图从四次变一次，细线斜着看会闪一点；3 砖缝里不再有光，灯的倒影照样流
const THRIFT = { slow: 22, run: 8, most: 3 };

module.exports = { drop, falling, riffle, unfold, ticket, rising, away, THRIFT };
