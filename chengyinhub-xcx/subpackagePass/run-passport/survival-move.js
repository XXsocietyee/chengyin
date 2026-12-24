// 末世那本怎么动：飞进来、掀开、连着翻几张。只有数，不画、不碰 wx。时刻全从 times.js 读
// 从网页 book-bg.js 的 drop、book.js 的 riffle、unfold（85bab4f3）搬来
const { mix: mx } = require('./kit.js');
const { seg } = require('./print-gl.js');
const { drop, falling, riffle, ticket } = require('./stardust-move.js');
const T = require('./times.js');

const { pass: P } = T, FLIP = P.flip, END = FLIP[FLIP.length - 1][0] + FLIP[FLIP.length - 1][1];

// 飞进来、连着翻几张和星尘同一份。书在半空：镜头给的位移只给书，桌面一直躺平
const air = (t, Z, F) => { const { cam, flat, ...q } = falling(t, Z, F); return { ...q, cam: { ...cam, desk: flat } }; };

/* 掀开、翻页、照片落上去。f 是这一本掀开的曲线（u 0～1），su 掀到底是几，cu 第一张照片是几；掀到底以后书就不再动。
   n 前面有几张就翻几张，不够就晚点起，停下的时刻不变。blank：第一张还没翻到头 */
function unfold(t, f, su, cu, H, n = FLIP.length) {
  if (n && t < END) { const g = riffle(t, FLIP.slice(-n), -n, H); return { ...f(su * seg(t, ...P.cover)), ...g, t: -1e9, blank: !g.leaves.length || !g.leaves[0].rest }; }
  if (!n && t < P.rest[0]) return { ...f(su * seg(t, ...P.cover)), t: -1e9 };
  const v = t < P.rest[0] ? cu : mx(cu, 1, seg(t, ...P.rest)), o = f(v), k = f(su);
  return v < su ? { ...o, q: k.q, v: k.v, bend: k.bend, curl: k.curl } : o;
}

// 票升上来：给页面摆票用。y 比停稳时低多少像素，rz 歪几度，side 票夹那一页别的东西（背景、标题、按钮、两边的票）出来几分
function rise(t, sw, sh) { const O = T.home, k = ticket(sw, sh), u = 1 - Math.pow(1 - seg(t, ...O.rise), 3), e = seg(t, ...O.side); return { card: k, y: (sh - k.y + 30) * (1 - u), rz: 3 * (1 - u), side: e < .5 ? 4 * e * e * e : 1 - Math.pow(2 - 2 * e, 3) / 2 }; }

module.exports = { END, drop, air, riffle, unfold, rise, card: ticket };
