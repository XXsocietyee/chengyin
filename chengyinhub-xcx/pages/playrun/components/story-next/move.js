// 走动：四条边和针各一根弹簧，数照网页 next.js（w 快慢，c 阻尼，late 晚多久）。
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
function cl(v) { 'worklet'; return v < 0 ? 0 : v > 1 ? 1 : v; }
/** 此刻的样子。两张图都是四块拼的，拉到一半会对不上，中间那一段换成整块的底色（mid）。z = { w, h, ds, pad, rad, two, thin }：卡多大、盘多大、圆角、是不是两行、是不是透的（透的两层不能叠着） */
function lay(l, t, r, b, z) {
  'worklet';
  const w = Math.max(36.8, r - l), h = Math.max(36.8, b - t), kh = cl((h - 46) / Math.max(1, z.h - 46)), kw = cl((w - 46) / Math.max(1, z.w - 46)), k = Math.min(1, kw * 1.15);
  const kd = Math.min(kh, cl(kw * 4)), s = 46 / z.ds + (1 - 46 / z.ds) * kd, a1 = cl((k - 0.42) / 0.4), a2 = cl((k - (z.two ? 0.62 : 0.8)) / 0.2);
  return { l, t, w, h, k, rad: 23 + (z.rad - 23) * k, full: cl((k - 0.7) / 0.25), mid: Math.min(cl(k / 0.14), 1 - (z.thin ? cl((k - 0.7) / 0.25) : cl((k - 0.95) / 0.05))), disc: z.thin ? 1 - cl(k / 0.14) : 1 - cl((k - 0.14) / 0.1), dx: z.pad * kd, dy: (h - z.ds * s) / 2, ds: s, a1, tx: (1 - a1) * -14, a2, ax: z.two ? 0 : Math.min(0, w - z.w), as: 0.9 + 0.1 * a2 };
}
/** 针走近的那一边转 */
function near(from, to) { let b = to; while (b - from > 180) b -= 360; while (b - from < -180) b += 360; return b; }

const css = {
  box: (v) => { 'worklet'; return { transform: 'translate(' + v.l.toFixed(2) + 'px,' + v.t.toFixed(2) + 'px)', width: v.w.toFixed(2) + 'px', height: v.h.toFixed(2) + 'px' }; },
  rad: (v) => { 'worklet'; return { borderRadius: v.rad.toFixed(2) + 'px' }; },
  full: (v) => { 'worklet'; return { opacity: v.full }; },
  disc: (v) => { 'worklet'; return { opacity: v.disc }; },
  mid: (v) => { 'worklet'; return { opacity: v.mid, borderRadius: v.rad.toFixed(2) + 'px' }; },
  words: (v) => { 'worklet'; return { opacity: v.a1, transform: 'translateX(' + v.tx.toFixed(1) + 'px)' }; },
  acts: (v) => { 'worklet'; return { opacity: v.a2, transform: 'translateX(' + v.ax.toFixed(1) + 'px) scale(' + v.as.toFixed(3) + ')' }; },
  dial: (v) => { 'worklet'; return { transform: 'translate(' + v.dx.toFixed(2) + 'px,' + v.dy.toFixed(2) + 'px) scale(' + v.ds.toFixed(4) + ')' }; },
};
const PARTS = [['.nc', 'box'], ['.nc__clip', 'rad'], ['.nc__glass', 'rad'], ['.nc__sh', 'rad'], ['.nc__art', 'full'], ['.nc__disc', 'disc'], ['.nc__mid', 'mid'], ['.nc__t', 'words'], ['.nc__a', 'acts'], ['.nc__dial', 'dial']];

/** Skyline：四条边、针、大小放共享变量，弹簧在渲染层走。
    节点拆了绑定就没了（红米上罗盘停在样式表的 0,0 不动，就是重建以后没重接）：收起再来要换一个新的 sky，图后到的那几层用 late 补接。
    头一次把数当初值带进去，接着 SOON 毫秒里来的先排着 */
const SOON = 200, LATE = ['.nc__glass', '.nc__art', '.nc__disc', '.nc__mid'];
function sky(c) {
  const W = wx.worklet, S = W.shared;
  const spring = (P, to, vel) => { const a = W.spring(to, Object.assign({ stiffness: P[0] * P[0], damping: 2 * P[1] * P[0], mass: 1, restDisplacementThreshold: 0.1, restSpeedThreshold: 2 }, vel ? { velocity: vel } : {})); return P[2] ? W.delay(P[2], a) : a; };
  let v = null, top = null, line = null;
  function tie(list) { const { l, t, r, b, z } = v; list.forEach(([sel, name]) => { const f = css[name], L = lay; getApp().globalData.bindTo(c, 'story-next', sel, () => { 'worklet'; return f(L(l.value, t.value, r.value, b.value, z.value)); }, { immediate: true }); }); }
  function born(o) {
    v = { l: S(o.to.l), t: S(o.to.t), r: S(o.to.r), b: S(o.to.b), a: S(o.turn || 0), z: S(o.z), on: S(o.roll ? 1 : 0), s0: S(o.s0 || 0) };
    const a = v.a; tie(PARTS);
    getApp().globalData.bindTo(c, 'story-next', '.nc__pin', () => { 'worklet'; return { transform: 'rotate(' + a.value.toFixed(2) + 'deg)' }; }, { immediate: true });
    line = []; setTimeout(() => { const q = line; line = null; q.forEach(run); }, SOON);
  }
  function run(o) {
    v.z.value = o.z; const g = o.to;
    if (o.roll !== undefined) {   // 离开正文：先把已经滑走的那一截还给自己，不跳
      if (v.on.value && !o.roll && top) { const d = v.s0.value - top.value; v.t.value += d; v.b.value += d; }
      if (o.roll) v.s0.value = o.s0; v.on.value = o.roll ? 1 : 0;
    }
    ['l', 't', 'r', 'b'].forEach((k) => { v[k].value = o.P ? spring(o.P[k], g[k]) : g[k]; });
    if (o.turn !== null) { const to = near(v.a.value, o.turn); v.a.value = o.P || o.swing ? spring(PIN, to, Math.abs(to - v.a.value) < 20 ? o.push : 0) : to; }
  }
  return {
    go(o) { if (!v) born(o); else if (line) line.push(o); else run(o); },
    /** 图到了，图那几层才挂上 */
    late() { if (v) tie(PARTS.filter(([sel]) => LATE.includes(sel))); },
    /** 落进正文以后跟着正文滑：外面那层照滚动位置挪 */
    follow(shared) { if (top || !shared || !v) return; top = shared; const { on, s0 } = v, at = shared; getApp().globalData.bindTo(c, 'story-next', '.nc-roll', () => { 'worklet'; return { transform: 'translateY(' + (on.value ? s0.value - at.value : 0) + 'px)' }; }, { immediate: true }); },
  };
}
module.exports = { OPEN, SHUT, FLY, PIN, D0, GAP, goal, lay, near, css, PARTS, sky };
