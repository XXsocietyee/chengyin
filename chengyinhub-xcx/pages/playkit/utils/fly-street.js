// 开场飞越底图兜底(r7,pages/play/components/route-fly 用 require.async 取,放在 playkit 分包里不占 pages/play 体积):烘好的图没有或加载失败时,按原型 vmap.js VMPAL 现画风格化街区,飞越不会是一块黑。
'use strict';
const PAL = {
  dark: { bg: '#0b1220', green: '#10231f', minor: '#1a2536', mid: '#24334a', major: '#2f4260', casing: '#060a13', bld: '#131b2b', bldTop: '#1b2538' }, /* ds-ok 原型 VMPAL.dark */
  light: { bg: '#eeeeec', green: '#d4e5cb', minor: '#ffffff', mid: '#ffffff', major: '#fff6d8', casing: '#d3d0c8', bld: '#e0ddd6', bldTop: '#e6e3dc' }, /* ds-ok 原型 VMPAL.light */
};
const ROAD = { major: 17.5, mid: 13, minor: 8.7 }; // 原型 vmStyle 线宽在 z17
function bake(L, kind, opt) {
  if (!L || !L.path || L.path.length < 2 || !L.W || !L.H) return '';
  const c = PAL[kind] || PAL.dark; const k = Math.min(1, 900 / Math.max(L.W, L.H));
  let cv = opt && opt.canvas;
  try { if (!cv) { if (typeof wx === 'undefined' || !wx.createOffscreenCanvas) return ''; cv = wx.createOffscreenCanvas({ type: '2d', width: Math.round(L.W * k), height: Math.round(L.H * k) }); } } catch (e) { return ''; }
  const x = cv.getContext('2d'); if (!x) return '';
  let s = Math.round(L.W * 7 + L.H * 13) >>> 0 || 1; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  x.setTransform(k, 0, 0, k, 0, 0); x.fillStyle = c.bg; x.fillRect(0, 0, L.W, L.H);
  const a = L.path[0]; const b = L.path[L.path.length - 1]; let th = Math.atan2(b.y - a.y, b.x - a.x); th -= Math.round(th / (Math.PI / 2)) * (Math.PI / 2);
  const cx = L.W / 2; const cy = L.H / 2; const sp = Math.hypot(L.W, L.H) / 2 + 40; const C = Math.cos(th); const S = Math.sin(th);
  const P = (u, v) => [cx + C * u - S * v, cy + S * u + C * v];
  const grid = (g) => { const o = []; for (let d = -sp; d <= sp; d += g * (0.8 + r() * 0.4)) o.push(d); return o; };
  const us = grid(120); const vs = grid(96);
  const quad = (u0, v0, u1, v1) => { x.beginPath(); [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)].forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.fill(); };
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
    const u0 = us[i] + 9; const v0 = vs[j] + 9; const du = us[i + 1] - 9 - u0; const dv = vs[j + 1] - 9 - v0;
    if (r() < 0.06) { x.fillStyle = c.green; quad(u0, v0, u0 + du, v0 + dv); continue; }
    const nu = 1 + Math.floor(r() * 3); const nv = 1 + Math.floor(r() * 2);
    for (let p = 0; p < nu; p++) for (let q = 0; q < nv; q++) {
      if (r() < 0.12) continue;
      const g = 3 + r() * 4; const h = 2 + r() * 5;
      const bu0 = u0 + p * du / nu + g; const bu1 = u0 + (p + 1) * du / nu - g; const bv0 = v0 + q * dv / nv + g; const bv1 = v0 + (q + 1) * dv / nv - g;
      x.fillStyle = c.bld; quad(bu0, bv0, bu1, bv1); x.fillStyle = c.bldTop; quad(bu0 + 1, bv0 - h, bu1 - 1, bv1 - h);
    }
  }
  const G = (i) => (i % 4 === 0 ? 'major' : i % 2 === 0 ? 'mid' : 'minor');
  const roads = us.map((u, i) => [G(i), [P(u, -sp), P(u, sp)]]).concat(vs.map((v, i) => [G(i + 1), [P(-sp, v), P(sp, v)]]), [['mid', L.path.map((p) => [p.x, p.y])]]);
  x.lineCap = 'round'; x.lineJoin = 'round';
  [1.32, 1].forEach((m) => roads.forEach(([g, pts]) => {
    x.strokeStyle = m > 1 ? c.casing : c[g]; x.lineWidth = ROAD[g] * m;
    x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke();
  }));
  let u = ''; try { u = cv.toDataURL('image/jpeg', 0.74) || ''; } catch (e) { u = ''; }
  if (!(opt && opt.canvas)) cv.width = cv.height = 0; return u;   // BUG-17:自己建的画布导完缩到 0
}
module.exports = { bake, PAL };
