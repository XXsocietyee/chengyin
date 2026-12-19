// 烘图清单的坐标核对(routes16-1219 code-perf P0-2;pages/play/utils/play-fly.js 用 require.async 取,放在 playkit 分包里不占 pages/play 体积)。
// 站点 / 定位是 GCJ-02,烘图清单按 OSM(WGS-84)烘:直接投上去差 300–600 m,站钉、章间、雷达全落错站。
//   offset(L, coords):这条路线 GCJ − WGS 的经纬度差(取站点中心算一次;几公里内变化在米级),写到布局 L.dll,route-fly.js layoutPx 减掉它。
//   fits(L, n, coords):清单还对得上这些站吗 —— 站数 = 站点数或多一个起点、各站离最近烘图站中位距离 ≤ 60 屏素、落到的烘图站不重复(换过站的旧清单常把几站吸到同一个点)。
'use strict';

/** GCJ-02 → WGS-84(常用的 6378245 / ee 反算) */
function gcjToWgs(lng, lat) {
  if (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271) return [lng, lat];
  const A = 6378245.0; const EE = 0.00669342162296594323; const P = Math.PI;
  const x = lng - 105; const y = lat - 35;
  const w = (20 * Math.sin(6 * x * P) + 20 * Math.sin(2 * x * P)) * 2 / 3;
  let dLat = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x)) + w + (20 * Math.sin(y * P) + 40 * Math.sin(y / 3 * P)) * 2 / 3 + (160 * Math.sin(y / 12 * P) + 320 * Math.sin(y * P / 30)) * 2 / 3;
  let dLng = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x)) + w + (20 * Math.sin(x * P) + 40 * Math.sin(x / 3 * P)) * 2 / 3 + (150 * Math.sin(x / 12 * P) + 300 * Math.sin(x / 30 * P)) * 2 / 3;
  const rad = lat / 180 * P; let m = Math.sin(rad); m = 1 - EE * m * m; const sq = Math.sqrt(m);
  dLat = (dLat * 180) / ((A * (1 - EE)) / (m * sq) * P); dLng = (dLng * 180) / (A / sq * Math.cos(rad) * P);
  return [lng - dLng, lat - dLat];
}

/** 这条路线的 [dLng, dLat](GCJ − WGS);没有坐标返回 null */
function offset(coords) {
  const cs = (coords || []).filter((c) => c && isFinite(c[0]) && isFinite(c[1]));
  if (!cs.length) return null;
  const lng = cs.reduce((s, c) => s + c[0], 0) / cs.length; const lat = cs.reduce((s, c) => s + c[1], 0) / cs.length;
  const w = gcjToWgs(lng, lat);
  return [lng - w[0], lat - w[1]];
}

function px(L, lng, lat) {
  const d = L.dll || [0, 0]; const n = 256 * Math.pow(2, L.z || 17); const s = Math.sin((lat - d[1]) * Math.PI / 180);
  return { x: (lng - d[0] + 180) / 360 * n - L.x0, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - L.y0 };
}

/** 清单(已带 L.dll)还对得上这些站吗 */
function fits(L, nodeCount, coords) {
  if (!L || !L.stopPts) return false;
  const k = L.stopPts.length;
  if (nodeCount && k !== nodeCount && k !== nodeCount + 1) return false;
  const hit = new Set();
  const ds = (coords || []).map((c) => {
    const q = px(L, c[0], c[1]); let bd = Infinity; let bi = -1;
    L.stopPts.forEach((p, i) => { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; bi = i; } });
    hit.add(bi);
    return bd;
  }).filter(isFinite).sort((a, b) => a - b);
  return !ds.length || (ds[ds.length >> 1] <= 60 && hit.size >= ds.length - 1);
}

module.exports = { gcjToWgs, offset, fits };
