// M7-nav:导航弹层跟着人走 + 没有烘好的路线图时用站点坐标画。放在 playkit 分包,pages/play 只留调用。
//   now(…)    弹层此刻该画什么:有烘好的路线 → 人投到线上的进度;没有 → 站点和直线(sketch)
//   view(…)   站点和直线的取景(跟随 / 全段),与 flat-map.js popupView 同形状
//   radar(…)  没有烘图时的左上雷达
// 只用定位和站点坐标:没有街名,不写转向;米数是人到下一站的直线距离,没有定位就不写。
'use strict';
const flatMapOf = require('./flat-map.js');

const Z = 17; const PAD = 520;
const MOST = 0.97;   // 原型 mapPopup 的 sim 上限:人在站边上也不写「0 米」
const num = (v) => (v == null || v === '' ? NaN : Number(v));
function coord(n) {
  const lng = num(n && (n.lng != null ? n.lng : n.longitude)); const lat = num(n && (n.lat != null ? n.lat : n.latitude));
  return isFinite(lng) && isFinite(lat) && (lng || lat) ? { lng, lat } : null;
}
/** 最新一次真实定位;_loc 每次定位都换,fmPlayer 走满 5 米才换 */
function here(owner) { return coord(owner._loc) || coord((owner.data || {}).fmPlayer); }

/** 站点和直线:人(没有定位就是上一站)→ 下一站。下一站没有坐标返回 null */
function sketch(RF, owner, stopNum) {
  const pts = ((owner.data || {}).nodes || []).map((n, i) => { const q = coord(n); return q && Object.assign(RF.mercPx(Z, q.lng, q.lat), { num: i + 1, lat: q.lat }); }).filter(Boolean);
  const at = pts.findIndex((p) => p.num === stopNum); if (at < 0) return null;
  const to = pts[at]; const desk = typeof owner._deskStart === 'function' && owner._deskStart();   // 桌面完成不在现场,不拿家里的定位算
  const me = desk ? null : here(owner); let from = me ? RF.mercPx(Z, me.lng, me.lat) : pts[at - 1] || null;
  let d = from ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
  if (!me && d < 1) { from = null; d = 0; }   // 与上一站同一处
  const seen = from ? pts.concat(from) : pts; const xs = seen.map((p) => p.x); const ys = seen.map((p) => p.y);
  const x0 = Math.min(...xs) - PAD; const y0 = Math.min(...ys) - PAD;
  const put = (p) => ({ x: p.x - x0, y: p.y - y0, num: p.num });
  const B = put(to); const A = from ? put(from) : B;
  const L = { W: Math.max(...xs) - x0 + PAD, H: Math.max(...ys) - y0 + PAD, path: [A, B], cum: [0, d], total: d, x0, y0, z: Z, img: null, baked: false,
    line: true, all: pts.map(put), stopPts: from ? [Object.assign({ k: 0 }, A), Object.assign({ k: 1 }, B)] : [Object.assign({ k: 0 }, B)] };
  const m = me ? Math.round(d * 156543.03 * Math.cos(to.lat * Math.PI / 180) / Math.pow(2, Z)) : 0;
  return { layout: L, si: from ? 0 : -1, fix: !!me, p: 0, line: true, m, min: m > 0 ? Math.max(1, Math.round(m / 70)) : 0 };
}

/** 弹层此刻的内容,盖在页面给的 info 上;拿不到页面返回 null(照 info 原样画) */
function now(RF, FM, info, owner) {
  if (!owner || !owner.data) return null;
  if (!(info.layout && info.layout.baked)) return sketch(RF, owner, Number((info.stop || {}).num));
  const me = here(owner); if (!me) return { fix: false };
  return { fix: true, p: Math.min(MOST, FM.progressOnLine(info.layout, info.si, me.lat, me.lng) || 0) };
}

/** 下一站始终在图里:近处与原型同比例(s 1.05、人在下方),远了就缩 */
function lineView(L, far, max, below) {
  const A = L.path[0]; const B = L.path[1]; const s = Math.min(max, far / Math.max(1, L.total));
  if (!L.total) return { x: B.x, y: B.y, s, rot: 0 };
  const a = Math.atan2(B.y - A.y, B.x - A.x);
  return { x: A.x + Math.cos(a) * below / s, y: A.y + Math.sin(a) * below / s, s, rot: -(a + Math.PI / 2) };
}
function marks(v, o) {
  const A = v.layout.path[0]; const B = v.layout.path[1];
  return Object.assign({ leg: v.layout.total ? [0, v.layout.total] : null, next: v.si + 1, num: B.num, player: v.fix ? { x: A.x, y: A.y, ang: v.layout.total ? Math.atan2(B.y - A.y, B.x - A.x) : null } : null }, o);
}
function view(FM, v, follow, W, H, tag) {
  return { view: follow ? lineView(v.layout, 250, 1.05, 73) : FM.popupView(v.layout, v.si, 0, false, W, H).view, o: marks(v, { pulse: true, tag: follow ? null : tag }) };
}

/** 没有烘图也开雷达:先画好再翻面,不露原生地图的灰底。画不出返回 false(页面照旧出导航卡) */
function radar(RF, owner) {
  if (owner._playDisposed) return true;
  const FM = flatMapOf(RF); let L = owner._flyLayout; let r = null;
  if (L && L.baked) {
    const si = owner._flatLeg(); const v = now(RF, FM, { layout: L, si }, owner);
    r = FM.radarView(L, si, v.p); if (!v.fix) r.o.player = null;
  } else {
    const v = sketch(RF, owner, owner._flatNext() + 1); if (!v) return false;
    L = v.layout; r = { view: lineView(L, 34, 0.55, 0), o: marks(v) };
  }
  const url = FM.render(132, 132, 2, (ctx) => FM.draw(ctx, 132, 132, L, null, owner._flyKind(), r.view, r.o));
  if (!url) return false;
  owner.setData({ radarImg: url, radarNorth: +(r.view.rot * 180 / Math.PI).toFixed(1) });
  owner._setNav(true);
  return !!owner.data.navMap;
}

module.exports = { coord, here, now, sketch, view, radar };
