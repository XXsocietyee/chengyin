'use strict';
// r17-L17 Round-2:在 pages/playkit 分包(游玩页进场即预下载),pages/play/utils/flow-walk.js 用 require.async 取,不占游玩包体积。
// c1-IMPROVE-4:「还剩约 N 分钟 · N 公里」—— 只用本页已有的站点坐标与主题合计,不新开定位。
// 距离 = 从最后一个已完成站(没有就从第一站)起,沿剩下各站顺序的直线距离累加(街道会更长,所以写「约」);
// 时间 = 主题全程时长 × 剩余站数占比(全程时长含解谜,步行估不出解谜时间)。读不到就返回空串。
const R = 6371000;
function hav(a, b) {
  const rad = (d) => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const xy = (n) => n && Number.isFinite(Number(n.lat)) && Number.isFinite(Number(n.lng)) && Number(n.lat) !== 0
  ? { lat: Number(n.lat), lng: Number(n.lng) } : null;

function remainingText(nodes, totalTimeSec) {
  const list = Array.isArray(nodes) ? nodes : [];
  if (!list.length) return '';
  const left = list.filter((n) => n && !n.done);
  if (!left.length) return '';
  let lastDone = -1;
  list.forEach((n, i) => { if (n && n.done) lastDone = i; });
  const path = (lastDone >= 0 ? [list[lastDone]] : []).concat(left).map(xy).filter(Boolean);
  let m = 0;
  for (let i = 1; i < path.length; i++) m += hav(path[i - 1], path[i]);
  const parts = [];
  const total = Number(totalTimeSec) || 0;
  if (total > 0) {
    const mins = Math.max(1, Math.round(total / 60 * left.length / list.length));
    parts.push('还剩约 ' + mins + ' 分钟');
  }
  if (m >= 50) parts.push((parts.length ? '' : '还剩约 ') + (m >= 1000 ? (Math.round(m / 100) / 10) + ' 公里' : Math.round(m / 10) * 10 + ' 米'));
  return parts.join(' · ');
}

module.exports = { remainingText };
