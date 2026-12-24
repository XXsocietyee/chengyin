// parity2 2026-12-07:平面路线图(原型 web/src/world/flatmap.js drawFlat / drawMarks / guidance),给左上小地图(雷达)与导航弹层用。
// 底图 = 开场飞越同一张烘好的原型矢量地图(utils/route-fly.js 布局,z17 像素);画在离屏 2d 画布上导出成图片,
// 页面只放 <image>(开发者工具里画布同层渲染会压在弹层上面)。只在位置 / 进度变了时重画。
'use strict';
// routes16-1219 perf 第二轮:从 pages/play/utils 挪到 playkit 分包(雷达 / 导航弹层都是异步画的,按需 require.async),
// 不占 pages/play 体积。分包不能同步 require pages/play 的文件,所以做成工厂:调用方把 utils/route-fly.js 递进来。
module.exports = function flatMap(RF) {

const MAPKIND = {
  light: { bg: '#F3F1EC', route: '#1D7BF5', routeC: '#0E5CC4', pin: '#FF3B30', me: '#1D7BF5', dim: 'rgba(29,123,245,.35)', dot: '#C9C6BF' }, /* ds-ok 原型 MAPKIND.light */
  dark: { bg: '#1C1F24', route: '#3B95FF', routeC: '#1C5FB8', pin: '#FF453A', me: '#3B95FF', dim: 'rgba(59,149,255,.35)', dot: '#4A4F57' }, /* ds-ok 原型 MAPKIND.dark */
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;

function toScreen(x, y, W, H, v) {
  const dx = (x - v.x) * v.s; const dy = (y - v.y) * v.s; const c = Math.cos(v.rot || 0); const s = Math.sin(v.rot || 0);
  return { x: W / 2 + dx * c - dy * s, y: H / 2 + dx * s + dy * c };
}
function clampView(L, W, H, v) {
  if (L.line || (v.rot || 0) !== 0) return v;   // 站点和直线没有底图,不用铺满
  const s = Math.max(v.s, W / L.W, H / L.H); const hw = W / 2 / s; const hh = H / 2 / s;
  return Object.assign({}, v, { s, x: clamp(v.x, hw, L.W - hw), y: clamp(v.y, hh, L.H - hh) });
}
function routeLine(ctx, L, d0, d1) {
  ctx.beginPath(); const a = RF.routePos(L, d0); ctx.moveTo(a.x, a.y);
  for (let i = 0; i < L.path.length; i++) { const d = L.cum[i]; if (d <= d0) continue; if (d >= d1) break; ctx.lineTo(L.path[i].x, L.path[i].y); }
  const b = RF.routePos(L, Math.min(d1, L.total)); ctx.lineTo(b.x, b.y);
}
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

/** 原型 drawFlat(只有真实底图这一支):view = {x, y, s, rot},o = {leg:[d0,d1], next, player:{x,y,ang}, tag} */
function draw(ctx, W, H, L, img, kind, view, o) {
  view = clampView(L, W, H, view);
  const M = MAPKIND[kind] || MAPKIND.dark; o = o || {}; const s = view.s;
  ctx.save(); ctx.fillStyle = M.bg; ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2); ctx.rotate(view.rot || 0); ctx.scale(s, s); ctx.translate(-view.x, -view.y);
  if (img) ctx.drawImage(img, 0, 0, L.W, L.H);
  const lw = L.line ? 8 / s : Math.max(7, 9 / Math.max(s, 0.5)) * 0.9;   // 站点和直线会缩得很小,线宽按屏幕算
  if (L.road && L.road.length > 1) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = M.dim; ctx.lineWidth = lw * 0.5; ctx.beginPath(); L.road.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); }
  if (o.leg) {
    const d0 = o.leg[0]; const d1 = o.leg[1]; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = M.routeC; ctx.lineWidth = lw + 3; routeLine(ctx, L, d0, d1); ctx.stroke();
    ctx.strokeStyle = M.route; ctx.lineWidth = lw; routeLine(ctx, L, d0, d1); ctx.stroke();
    if (ctx.setLineDash) { ctx.setLineDash([1, lw * 1.6]); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = lw * 0.35; routeLine(ctx, L, d0, d1); ctx.stroke(); ctx.setLineDash([]); } /* ds-ok 原型 flatmap.js 定值 */
  }
  ctx.restore();
  if (L.all) stops(ctx, W, H, L, M, view, o.num);
  if (W > 200 && !L.line) { ctx.save(); ctx.font = '500 8.5px -apple-system,sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = kind === 'dark' ? 'rgba(255,255,255,.45)' : 'rgba(0,0,0,.42)'; ctx.fillText('© OpenStreetMap 贡献者', W - 8, H - 8); ctx.restore(); } /* ds-ok 原型 flatmap.js 定值 */
  marks(ctx, W, H, L, M, kind, view, o);
}
/** 其余各站的小圆点(原型 drawMarks pinAt 的小号);只在没有路线图时画 */
function stops(ctx, W, H, L, M, view, skip) {
  L.all.forEach((s) => {
    if (s.num === skip) return; const p = toScreen(s.x, s.y, W, H, view); if (p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) return;
    ctx.save(); ctx.fillStyle = M.dot; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 10.5px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(s.num), p.x, p.y + 0.5); ctx.restore(); /* ds-ok 原型 flatmap.js 定值 */
  });
}
function marks(ctx, W, H, L, M, kind, view, o) {
  if (o.next != null && o.next < L.stopPts.length) {
    const k = o.next; const p = toScreen(L.stopPts[k].x, L.stopPts[k].y, W, H, view);
    if (p.x > -40 && p.x < W + 40 && p.y > -40 && p.y < H + 40) {
      ctx.save(); if (!o.pulse) { ctx.strokeStyle = M.pin; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, 6.29); ctx.stroke(); } // 弹层上这圈由叠在图上的 .mapv__pulse 一直脉冲(原型 pulse);雷达烘成静帧,留脉冲起点那一圈
      ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2; ctx.fillStyle = M.pin; ctx.beginPath(); ctx.arc(p.x, p.y - 16, 13, 0, 6.29); ctx.fill(); /* ds-ok 原型 flatmap.js 定值 */
      ctx.beginPath(); ctx.moveTo(p.x - 7, p.y - 9); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + 7, p.y - 9); ctx.fill(); ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#fff'; ctx.font = '700 12px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(o.num || k), p.x, p.y - 16); ctx.restore(); /* ds-ok 原型 flatmap.js 定值 */
      if (o.tag) {
        ctx.save(); ctx.font = '700 12.5px -apple-system,"PingFang SC",sans-serif'; const tw = ctx.measureText(o.tag).width + 20; const x = clamp(p.x - tw / 2, 6, W - tw - 6); const y = p.y - 62;
        ctx.fillStyle = kind === 'dark' ? '#2C2C2E' : '#fff'; ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 10; roundRect(ctx, x, y, tw, 26, 13); ctx.fill(); ctx.shadowColor = 'transparent'; /* ds-ok 原型 flatmap.js 定值 */
        ctx.fillStyle = kind === 'dark' ? '#fff' : '#111'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(o.tag, x + 10, y + 13); ctx.restore(); /* ds-ok 原型 flatmap.js 定值 */
      }
    }
  }
  if (o.player) {
    const p = toScreen(o.player.x, o.player.y, W, H, view); ctx.save();
    ctx.fillStyle = 'rgba(29,123,245,.14)'; ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, 6.29); ctx.fill(); /* ds-ok 原型 flatmap.js 定值 */
    if (o.player.ang != null) { const a = o.player.ang + (view.rot || 0); const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 46); g.addColorStop(0, 'rgba(29,123,245,.45)'); g.addColorStop(1, 'rgba(29,123,245,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, 46, a - 0.45, a + 0.45); ctx.closePath(); ctx.fill(); } /* ds-ok 原型 flatmap.js 定值 */
    ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 6; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, 6.29); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.fillStyle = M.me; ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, 6.29); ctx.fill(); ctx.restore(); /* ds-ok 原型 flatmap.js 定值 */
  }
}

/** 当前这一段:si = 下一站在 stopPts 里的序号 - 1;p = 这一段走了几成(0..1)。原型 playerPos / guidance */
function legState(L, si, p) {
  const a = RF.routeDist(L, si); const b = RF.routeDist(L, si + 1); const d = lerp(a, b, clamp(p || 0, 0, 0.96));
  // 原型按街道转向点(L.steps)给「x 米后左 / 右转」;烘图清单没有街名,按路线方向变化 > 35° 的第一个点算转向
  const cur = RF.routePos(L, d); const h0 = RF.heading(L, d);
  let turn = '到达'; let toTurn = Math.max(0, b - d);
  for (let q = d + 10; q < b - 2; q += 10) {
    let dh = RF.heading(L, q) - h0; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    if (Math.abs(dh) > 0.61) { turn = dh < 0 ? '左转' : '右转'; toTurn = q - d; break; }
  }
  toTurn = Math.max(0, toTurn);
  return { a, b, d, pos: cur, ang: h0, turn, toTurn: Math.round(toTurn), left: Math.max(0, b - d) };
}
/** 真实定位 → 这一段的进度(投到线上最近点);不在图上返回 null */
function progressFromGps(L, si, lat, lng) {
  if (!L || !L.x0 || !isFinite(lat) || !isFinite(lng)) return null;
  const q = RF.layoutPx(L, lng, lat); const x = q.x; const y = q.y;
  if (x < 0 || y < 0 || x > L.W || y > L.H) return null;
  const a = RF.routeDist(L, si); const b = RF.routeDist(L, si + 1); let best = a; let bd = 1e18;
  for (let i = 0; i < L.path.length; i++) { const d = L.cum[i]; if (d < a || d > b) continue; const e = (L.path[i].x - x) * (L.path[i].x - x) + (L.path[i].y - y) * (L.path[i].y - y); if (e < bd) { bd = e; best = d; } }
  return b > a ? (best - a) / (b - a) : 0;
}

/** 同上,但投到线段上而不是最近的折点:直路上折点隔得远,人走了进度也要跟着变(导航弹层实时用) */
function progressOnLine(L, si, lat, lng) {
  if (!L || !L.x0 || !isFinite(lat) || !isFinite(lng)) return null;
  const q = RF.layoutPx(L, lng, lat); if (q.x < 0 || q.y < 0 || q.x > L.W || q.y > L.H) return null;
  const a = RF.routeDist(L, si); const b = RF.routeDist(L, si + 1); let best = a; let bd = 1e18;
  for (let i = 1; i < L.path.length; i++) {
    const c = L.cum[i - 1]; const len = L.cum[i] - c; if (L.cum[i] <= a || c >= b || len <= 0) continue;
    const A = L.path[i - 1]; const B = L.path[i]; const t = clamp(((q.x - A.x) * (B.x - A.x) + (q.y - A.y) * (B.y - A.y)) / (len * len), 0, 1);
    const e = Math.pow(lerp(A.x, B.x, t) - q.x, 2) + Math.pow(lerp(A.y, B.y, t) - q.y, 2); if (e < bd) { bd = e; best = clamp(c + t * len, a, b); }
  }
  return b > a ? (best - a) / (b - a) : 0;
}

/** 左上雷达(原型 storyHud radar):132×132,s .55,朝行进方向转 */
function radarView(L, si, p) {
  const g = legState(L, si, p);
  return { view: { x: g.pos.x, y: g.pos.y, s: 0.55, rot: -(g.ang + Math.PI / 2) }, o: { leg: [g.d, g.b], next: si + 1, player: { x: g.pos.x, y: g.pos.y, ang: g.ang } }, g };
}
/** 导航弹层(原型 mapPopup):跟随 = 人前方 70 屏素、s 1.05;全段 = legView */
function popupView(L, si, p, follow, W, H, tag) {
  const g = legState(L, si, p);
  let view;
  if (follow) view = { x: g.pos.x + Math.cos(g.ang) * 70, y: g.pos.y + Math.sin(g.ang) * 70, s: 1.05, rot: -(g.ang + Math.PI / 2) };
  else {
    const A = L.stopPts[clamp(si, 0, L.stopPts.length - 1)]; const B = L.stopPts[clamp(si + 1, 0, L.stopPts.length - 1)];
    const bw = Math.abs(A.x - B.x) + 240; const bh = Math.abs(A.y - B.y) + 240;
    view = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, s: Math.min(1.6, W / bw, H / bh), rot: 0 };
  }
  return { view, o: { leg: [g.d, g.b], next: si + 1, pulse: true, player: { x: g.pos.x, y: g.pos.y, ang: g.ang }, tag: follow ? null : tag }, g };
}

/** 下一站在画好的图上的屏幕点(与 draw 同一个 clampView);图外返回 null。给图上叠的脉冲圈定位(原型 drawMarks big 的 pulse) */
function pinScreen(L, W, H, view, k) {
  if (!L || !L.stopPts || k == null || k >= L.stopPts.length) return null;
  const p = toScreen(L.stopPts[k].x, L.stopPts[k].y, W, H, clampView(L, W, H, view));
  return p.x > -40 && p.x < W + 40 && p.y > -40 && p.y < H + 40 ? { x: +p.x.toFixed(1), y: +p.y.toFixed(1) } : null;
}

/** 画成图片:返回 Promise<dataURL>;img 由调用方缓存(离屏画布 createImage) */
function render(W, H, dpr, fn) {
  const cv = wx.createOffscreenCanvas({ type: '2d', width: Math.round(W * dpr), height: Math.round(H * dpr) });
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); fn(ctx, cv);
  let u = ''; try { u = cv.toDataURL('image/png'); } catch (e) { u = ''; }
  cv.width = cv.height = 0; return u;   // BUG-17:导完就缩到 0,原生位图不等 GC(雷达 ≤ 3 s 一张)
}

return { draw, pinScreen, legState, progressFromGps, progressOnLine, radarView, popupView, render, MAPKIND };
};
