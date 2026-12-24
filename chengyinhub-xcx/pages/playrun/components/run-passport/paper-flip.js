// 连着翻几张：某一刻每一张在几度、弯多少、影子落在哪。从网页 book.js 的 riffle、unfold、fall（85bab4f3）搬来，只有数，不画。
// 跨页的号：0 是照片和印，1 往后是清点，负的都是前面各站的那几页。第 i 张正面是跨页 i 的下页，背面是跨页 i+1 的上页
const { mix: mx } = require('./kit.js');
const { pass: PASS } = require('./times.js');
const { seg } = require('./print-gl.js');
const { falling, riffle } = require('./stardust-move.js');

const N = PASS.flip.length, LAST = PASS.flip[N - 1], END = LAST[0] + LAST[1];
// 前面有几张纸就翻几张：头一张和末一张的时刻不动，中间的挑开；多过六张只翻最后六张
const flips = (n) => { const m = Math.min(n, N); return Array.from({ length: m }, (_, j) => PASS.flip[m > 1 ? Math.round(j * (N - 1) / (m - 1)) : N - 1]); };
// 掀开、翻过前面那几页、照片落上去。at 是掀开那条自己的曲线（0～1）；su 掀到底是几，cu 第一张照片是几
const SU = 1140 / 2350, CU = 955 / 2350, AFTER = 100 / 2350, OUT = [[1, 0], [1, 0], [1, 0]];
function unfold(t, at, H, list = PASS.flip) {
  if (t < END) {
    const o = at(SU * seg(t, ...PASS.cover)), g = riffle(t, list, -list.length, H), c = at(CU), k = seg(t, PASS.cover[1], PASS.rest[0]);
    if (t >= PASS.cover[1]) ['sweep', 'shine', 'rain'].forEach((n) => { o[n] = mx(o[n], c[n], k); });
    return { ...o, ...g, drop: OUT, got: g.low ? null : 0 };
  }
  /* 网页那边光带停在 1，还差一点没走出书，一按「盖章」就跳亮一下；这里拿 rest 到这一段结束的空档让它走完 */
  const v = t < PASS.rest[0] ? CU : mx(CU, 1, seg(t, ...PASS.rest)) + AFTER * seg(t, PASS.rest[1], PASS.ms), o = at(v), s = v < SU ? at(SU) : o;
  return { ...o, q: s.q, v: s.v };
}

// 半空那本：镜头不动，书自己挪、自己转。desk 是桌面用的，一直躺平
const flight = (t, Z, F) => { const { cam, flat, ...q } = falling(t, Z, F); return { ...q, cam: { ...cam, desk: flat } }; };

module.exports = { flips, riffle, unfold, flight, N, END };
