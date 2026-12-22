'use strict';
// r17-L10 #15 角色时刻的纯规则(playkit 分包,pages/play 用 require.async 按需加载,不占游玩页包体)。
// 反应只认服务端事实:节点坐标 / 完成状态(/nodes)、答错回包 answerWrong、站点回包 trustChanged。
// 与 pages/play/utils/walking-sync.js haversineM 同一公式(分包不能同步 require 游玩页包里的文件)
function haversine(lat1, lng1, lat2, lng2) {
  const R = Math.PI / 180, a = Number(lat1), b = Number(lat2);
  const s1 = Math.sin((b - a) * R / 2), s2 = Math.sin((Number(lng2) - Number(lng1)) * R / 2);
  const h = s1 * s1 + Math.cos(a * R) * Math.cos(b * R) * s2 * s2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const CAST_COLORS = ['#E8604C', '#3D8BFD', '#2FB57A', '#B98AF0', '#F2B33D', '#8E8E93']; // ds-ok 与 utils/cast-config.js / 后端 CastConfigSupport 六色白名单一致
const initialOf = (name) => Array.from(String(name || '').trim())[0] || '';
const NEAR_M = 150, DWELL_M = 50, DWELL_SEC = 90, OFF_M = 200;
const GAP_MS = 60000, OFF_COOLDOWN_MS = 300000, MSG_MS = 6000;
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const str = (v) => (v == null ? '' : String(v));
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

function lookClass(style) {
  const k = str(style).toLowerCase();
  return 'cm--' + (LOOKS.indexOf(k) >= 0 ? k : 'stardust');
}

/** 点到线段(a→b)的距离,米;小范围等距投影足够 */
function offRouteM(p, a, b) {
  const k = 111320, cos = Math.cos((num(p.lat) || 0) * Math.PI / 180);
  const x = (lng) => (lng - p.lng) * k * cos, y = (lat) => (lat - p.lat) * k;
  const ax = x(a.lng), ay = y(a.lat), bx = x(b.lng), by = y(b.lat);
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** 第几次答错 → 档位:1 次 wrong1,2 次 wrong2,再多不再插话(第 3 次起是揭示答案,规则不变) */
function wrongEvent(count) { return count === 1 ? 'wrong1' : (count === 2 ? 'wrong2' : ''); }

/**
 * 纯函数:这一读数该不该出一句反应。st = { seen:{}, dwellAt, offAt },就地更新。
 * t = 目标站 { id, lat, lng, done };from = 上一站或起点坐标。返回 'near' | 'dwell' | 'offroute' | ''。
 */
function reactionFor(st, fix, t, from, now) {
  if (!t || t.done || num(t.lat) === null || num(fix.lat) === null) return '';
  const d = haversine(fix.lat, fix.lng, t.lat, t.lng);
  const id = str(t.id);
  if (d <= DWELL_M) {
    if (!st.dwellAt || st.dwellNode !== id) { st.dwellAt = now; st.dwellNode = id; }
    if (now - st.dwellAt >= DWELL_SEC * 1000 && !st.seen['dwell:' + id]) { st.seen['dwell:' + id] = 1; return 'dwell'; }
    return '';
  }
  st.dwellAt = 0;
  if (d <= NEAR_M && !st.seen['near:' + id]) { st.seen['near:' + id] = 1; return 'near'; }
  if (from && num(from.lat) !== null && offRouteM(fix, from, t) > OFF_M && (st.offAt == null || now - st.offAt >= OFF_COOLDOWN_MS)) {
    st.offAt = now; return 'offroute';
  }
  return '';
}

/** 服务端回包 → 角色时刻视图;角色已被删 / 没有台词 → null */
function momentOf(cast, d, look) {
  const line = str(d && d.line).trim();
  if (!line) return null;
  const c = ((cast && cast.cast) || []).find((x) => x.id === str(d.castId)) || null;
  const name = c ? c.name : str(d.speaker).trim();
  return {
    show: true, kind: d.as === 'call' && d.audioUrl ? 'call' : 'msg', look: lookClass(look),
    castId: c ? c.id : '', name, initial: initialOf(name), avatar: c ? c.avatarUrl : '',
    color: c ? c.color : CAST_COLORS[5], text: line, audioUrl: str(d.audioUrl), ai: !!d.ai, answered: false,
  };
}

/** GPS 一跳:目标站(导航目标或第一个没做完的站)+ 上一站 / 起点 → { ev, nodeId } | null;st 就地记状态 */
function tick(st, nodes, tid, loc, now) {
  const t = nodes.find((x) => str(x.nodeId) === str(tid));
  if (!t) return null;
  if (!st.start) st.start = { lat: loc.latitude, lng: loc.longitude };
  const prev = nodes.filter((x) => x.done && x.lat && x.lng).pop() || st.start;
  const ev = reactionFor(st, { lat: loc.latitude, lng: loc.longitude }, { id: t.nodeId, lat: t.lat, lng: t.lng, done: t.done }, prev, now);
  return ev ? { ev, nodeId: t.nodeId } : null;
}

module.exports = { tick, lookClass, offRouteM, wrongEvent, reactionFor, momentOf, NEAR_M, DWELL_SEC, OFF_M, GAP_MS, MSG_MS };
