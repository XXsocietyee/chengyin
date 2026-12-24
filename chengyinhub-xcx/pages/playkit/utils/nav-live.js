// M7-nav:导航弹层跟着人走 + 没有烘好的路线图时用站点坐标画。放在 playkit 分包,pages/play 只留调用。
//   now(…)    弹层此刻该画什么:有烘好的路线 → 人投到线上的进度;没有 → 站点和直线(sketch)
//   view(…)   站点和直线的取景(跟随 / 全段),与 flat-map.js popupView 同形状
//   corner(…) 前面那个拐角,米数按它算;street(…) 转弯处的街名(原型 guidance 的 street);路线清单没有 steps 就是空
// 只用定位和站点坐标:没有街名,不写转向;米数是人到下一站的直线距离,没有定位就不写。
'use strict';

const Z = 17; const PAD = 520;
const MOST = 0.97;   // 原型 mapPopup 的 sim 上限:人在站边上也不写「0 米」
const num = (v) => (v == null || v === '' ? NaN : Number(v));
function coord(n) {
  const lng = num(n && (n.lng != null ? n.lng : n.longitude)); const lat = num(n && (n.lat != null ? n.lat : n.latitude));
  return isFinite(lng) && isFinite(lat) && (lng || lat) ? { lng, lat } : null;
}
/** 最新一次真实定位;_loc 每次定位都换,fmPlayer 走满 5 米才换 */
function here(owner) { return coord(owner._loc) || coord((owner.data || {}).fmPlayer); }

/** 站与站怎么连:页面算好的路线(分支路线只连走得到的那条)。页面没给就按站点次序 */
function road(RF, owner, pts, put) {
  const line = (owner.data || {}).fmPolyline; if (!Array.isArray(line)) return pts.map(put);
  return ((line[0] || {}).points || []).map((p) => coord(p)).filter(Boolean).map((q) => put(RF.mercPx(Z, q.lng, q.lat)));
}

/** 站点和直线:人(没有定位就是上一个走完的站)→ 下一站。下一站没有坐标返回 null */
function sketch(RF, owner, stopNum) {
  const pts = ((owner.data || {}).nodes || []).map((n, i) => { const q = coord(n); return q && Object.assign(RF.mercPx(Z, q.lng, q.lat), { num: i + 1, lat: q.lat, same: n.sameSpot, done: n.done }); }).filter(Boolean);
  const at = pts.findIndex((p) => p.num === stopNum); if (at < 0) return null;
  const to = pts[at]; const desk = typeof owner._deskStart === 'function' && owner._deskStart();   // 桌面完成不在现场,不拿家里的定位算
  const me = desk ? null : here(owner); let from = me ? RF.mercPx(Z, me.lng, me.lat) : pts.slice(0, at).reverse().find((p) => p.done) || pts[at - 1] || null;
  let d = from ? Math.hypot(to.x - from.x, to.y - from.y) : 0;
  if (!me && d < 1) { from = null; d = 0; }   // 与上一站同一处
  const seen = from ? pts.concat(from) : pts; const xs = seen.map((p) => p.x); const ys = seen.map((p) => p.y);
  const x0 = Math.min(...xs) - PAD; const y0 = Math.min(...ys) - PAD;
  const put = (p) => ({ x: p.x - x0, y: p.y - y0, num: p.num });
  const B = put(to); const A = from ? put(from) : B;
  const L = { W: Math.max(...xs) - x0 + PAD, H: Math.max(...ys) - y0 + PAD, path: [A, B], cum: [0, d], total: d, x0, y0, z: Z, img: null, baked: false,
    line: true, all: pts.filter((p) => !p.same).map(put), road: road(RF, owner, pts, put), stopPts: from ? [Object.assign({ k: 0 }, A), Object.assign({ k: 1 }, B)] : [Object.assign({ k: 0 }, B)] };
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

/** 前面那个拐角在这条线的哪里。legState 按前方 70 屏素的走向判转弯,每 10 屏素一跳、还会早报;往后一段里取第一个弯(弯是一串折点时取最急的那点),米数才跟着人连续变。
 *  拐角过了下一站(原型写到达)就没有,返回 null */
function corner(RF, L, g) {
  let at = null; let most = 0.35; const q = g.d + g.toTurn;
  for (let i = 1; i < L.path.length - 1; i++) {
    const d = L.cum[i]; if (d < q - 10 || d <= g.d) continue; if (d > q + 75 || d >= g.b - 3 || (at != null && d > at + 20)) break;
    const da = RF.routePos(L, d + 14).ang - RF.routePos(L, d - 14).ang; const turn = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
    if (turn > most + 0.01) { most = turn; at = d; }
  }
  return at;
}

/** 拐角进哪条路:清单 steps = [{ name, at:[x, y] }](与 path 同一套像素),取离拐角 40 屏素以内最近的。对不上返回 '',不拿别处的路名凑 */
function street(L, at) {
  let name = ''; let bd = 40; if (at == null) return name;
  (Array.isArray(L.steps) ? L.steps : []).forEach((s) => {
    if (!s || !s.name || !Array.isArray(s.at)) return;
    let d = 0; let near = 1e18; L.path.forEach((p, i) => { const e = Math.hypot(p.x - s.at[0], p.y - s.at[1]); if (e < near) { near = e; d = L.cum[i]; } });
    if (Math.abs(d - at) < bd) { bd = Math.abs(d - at); name = String(s.name); }
  });
  return name;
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

module.exports = { coord, here, now, sketch, view, corner, street };
