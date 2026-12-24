// 走动：四条边和针各一根弹簧，数照网页 next.js（w 快慢，c 阻尼，late 晚多久）。Skyline 走 pose 的样式过渡。
// 算式在 lay 里，move.wxs 是同一份（普通页面用），tests/playrun/compass 逐点对。
const OPEN = { b: [23, 0.8, 0], t: [22, 0.92, 35], r: [20, 0.88, 50], l: [22, 1, 0] };
const SHUT = { r: [32, 1, 0], b: [31, 1, 15], t: [33, 1, 30], l: [32, 1, 0] };
const FLY = { t: [15, 0.88, 0], b: [15.5, 0.84, 20], r: [18, 0.9, 0], l: [16, 1, 0] };
const PIN = [10.5, 0.34];
const D0 = 46, GAP = 6;

/** 四条边该在哪。g = { mode, x, y（罗盘左上角）, w, h, seat } */
function goal(g) {
  if (g.mode === 'open') return { l: g.x, r: g.x + g.w, t: g.y + D0 + GAP, b: g.y + D0 + GAP + g.h };
  if (g.mode === 'end' && g.seat) return { l: g.seat.x, r: g.seat.x + g.w, t: g.seat.y, b: g.seat.y + g.h };
  return { l: g.x, r: g.x + D0, t: g.y, b: g.y + D0 };
}
function cl(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
/** 此刻的样子。两张图都是四块拼的，拉到一半会对不上，中间那一段换成整块的底色（mid）。z = { w, h, ds, pad, rad, two, thin }：卡多大、盘多大、圆角、是不是两行、是不是透的（透的两层不能叠着） */
function lay(l, t, r, b, z) {
  const w = Math.max(36.8, r - l), h = Math.max(36.8, b - t), kh = cl((h - 46) / Math.max(1, z.h - 46)), kw = cl((w - 46) / Math.max(1, z.w - 46)), k = Math.min(1, kw * 1.15);
  const kd = Math.min(kh, cl(kw * 4)), s = 46 / z.ds + (1 - 46 / z.ds) * kd, a1 = cl((k - 0.42) / 0.4), a2 = cl((k - (z.two ? 0.62 : 0.8)) / 0.2);
  return { l, t, w, h, k, rad: 23 + (z.rad - 23) * k, full: cl((k - 0.7) / 0.25), mid: Math.min(cl(k / 0.14), 1 - (z.thin ? cl((k - 0.7) / 0.25) : cl((k - 0.95) / 0.05))), disc: z.thin ? 1 - cl(k / 0.14) : 1 - cl((k - 0.14) / 0.1), dx: z.pad * kd, dy: (h - z.ds * s) / 2, ds: s, a1, tx: (1 - a1) * -14, a2, ax: z.two ? 0 : Math.min(0, w - z.w), as: 0.9 + 0.1 * a2 };
}
/** 针走近的那一边转 */
function near(from, to) { let b = to; while (b - from > 180) b -= 360; while (b - from < -180) b += 360; return b; }

const px = (n) => n.toFixed(2) + 'px';
const css = {
  box: (v) => `transform:translate(${px(v.l)},${px(v.t)});width:${px(v.w)};height:${px(v.h)};`,
  rad: (v) => `border-radius:${px(v.rad)};`,
  full: (v) => `opacity:${v.full};`,
  disc: (v) => `opacity:${v.disc};`,
  mid: (v, on) => `opacity:${on ? 1 : 0};border-radius:${px(v.rad)};`,
  words: (v) => `opacity:${v.a1};transform:translateX(${v.tx.toFixed(1)}px);`,
  acts: (v) => `opacity:${v.a2};transform:translateX(${v.ax.toFixed(1)}px) scale(${v.as.toFixed(3)});`,
  dial: (v) => `transform:translate(${px(v.dx)},${px(v.dy)}) scale(${v.ds.toFixed(4)});`,
};
/** Skyline 用样式过渡走，不用共享变量：手机上那几条绑定只有位置动过一次，宽高和盘面一直没动，卡长不成（12-24 真机）。
    过渡认宽高，终点又写在节点上，动画没走到也停在对的样子。每一样 [多久, 晚多久]，照上面的弹簧停稳要的时间 */
const TIMES = {
  open: { t: [300, 35], w: [320, 50], h: [300, 0], rad: [300, 50], disc: [40, 90], mid: [40, 60], full: [90, 230], words: [110, 180], acts: [90, 240], dial: [300, 0] },
  dial: { t: [200, 30], w: [190, 0], h: [190, 15], rad: [190, 0], disc: [40, 110], mid: [0, 0], full: [50, 0], words: [60, 0], acts: [50, 0], dial: [190, 0] },
  end: { t: [420, 0], w: [360, 0], h: [400, 20], rad: [360, 0], disc: [40, 70], mid: [40, 40], full: [100, 240], words: [120, 190], acts: [100, 260], dial: [380, 0] },
};
const EASE = ' var(--cy-ease-story-focus) ', one = (p, [ms, late]) => `${p} ${ms}ms${EASE}${late}ms`, via = (list) => `transition:${list.map((x) => one(x[0], x[1])).join(',')};`;
/** 停在 to 的样子，写成每一层的行内样式。how 是往哪种走（open、dial、end），空的就直接到位；mid 要不要垫着中间那层底色 */
function pose(to, z, how, mid) {
  const v = lay(to.l, to.t, to.r, to.b, z), T = how && TIMES[how], st = {};
  Object.keys(css).forEach((k) => {
    const go = !T ? 'transition:none;' : k === 'box' ? via([['transform', T.t], ['width', T.w], ['height', T.h]]) : k === 'rad' ? via([['border-radius', T.rad]]) : k === 'mid' ? via([['opacity', T.mid], ['border-radius', T.rad]]) : k === 'words' || k === 'acts' ? via([['opacity', T[k]], ['transform', T[k]]]) : via([[k === 'dial' ? 'transform' : 'opacity', T[k]]]);
    st[k] = css[k](v, mid) + go + (!T && /^opacity:0;/.test(css[k](v, mid)) ? 'visibility:hidden;' : '');   // 停稳了看不见的那层直接藏掉：手机上被打断的渐变会自己走完，罗盘就成了方的
  });
  return st;
}
/** 针：过一点再回来。swing 假就直接指过去 */
const pin = (deg, swing) => `transform:rotate(${deg.toFixed(2)}deg);transition:${swing ? 'transform .55s var(--cy-ease-dial-here)' : 'none'};`;
module.exports = { OPEN, SHUT, FLY, PIN, D0, GAP, goal, lay, near, css, pose, pin };
