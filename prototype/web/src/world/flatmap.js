/* ===== Realistic map (Tencent / Apple Maps look): irregular street grid, building footprints, parks, river, street names.
   In play it only shows you, the line to the next stop, and the next stop. ===== */
const MAPKINDS = ['light', 'dark'];
const MAPKIND = {
  light: {label: '浅', bg: '#F3F1EC', block: '#ECE9E2', bld: '#DFDBD2', bldS: '#CFCAC0', road: '#FFFFFF', casing: '#DAD6CD', major: '#FFF3C4', majorC: '#EBCB7A', park: '#CFE8C3', tree: '#B5D9A5', water: '#A9D3EE', label: '#5B5B60', halo: '#FFFFFF', route: '#1D7BF5', routeC: '#0E5CC4', dim: 'rgba(29,123,245,.35)', pin: '#FF3B30', me: '#1D7BF5'},
  dark: {label: '深', bg: '#1C1F24', block: '#22262C', bld: '#2C3138', bldS: '#1A1D22', road: '#3A3F47', casing: '#16181C', major: '#5A5340', majorC: '#2A2620', park: '#1F3328', tree: '#284234', water: '#14324A', label: '#A9AEB6', halo: '#1C1F24', route: '#3B95FF', routeC: '#1C5FB8', dim: 'rgba(59,149,255,.35)', pin: '#FF453A', me: '#3B95FF'},
};
function kindForLook() { return ph().classList.contains('light-sb') ? 'light' : 'dark'; }
const STREETS = {
  '上海': ['永嘉路', '陕西南路', '建国西路', '襄阳南路', '嘉善路', '复兴中路', '淮海中路', '岳阳路', '武夷路', '延安西路', '江苏路', '中山东一路', '北京东路', '四川中路', '南苏州路'],
  '天津': ['解放北路', '大同道', '营口道', '赤峰道', '哈尔滨道', '保定道', '承德道', '彰德道', '滨江道', '张自忠路'],
  '杭州': ['中山中路', '河坊街', '大井巷', '吴山路', '清河坊', '南宋御街', '高银街', '城隍牌楼巷', '延安路', '劳动路'],
};
const N = 11, SP = 140;
const LAYOUTS = {};
/* real maps: OSM streets + OSRM walking route + OSM tiles, baked by tools/build_maps.py */
const MAPS = /*__MAPS__*/{};
const MAPIMG = {};
/* distances shown anywhere come from the real walking route */
GAMES.forEach(g => { if (MAPS[g.id]) g.km = MAPS[g.id].km; });
function mapImg(id, kind) { const k = id + kind; if (!MAPIMG[k]) { const im = new Image(); im.src = MAPS[id].img[kind]; MAPIMG[k] = im; } return MAPIMG[k]; }
/* walking lines turn corners on a curve, not a kink */
function roundCorners(pts, R) { if (pts.length < 3) return pts; const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) { const a = pts[i - 1], b = pts[i], c = pts[i + 1]; const d1 = Math.hypot(b.x - a.x, b.y - a.y), d2 = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(R, d1 * .45, d2 * .45); if (r < 2) { out.push(b); continue; }
    const p1 = {x: b.x + (a.x - b.x) / d1 * r, y: b.y + (a.y - b.y) / d1 * r}, p2 = {x: b.x + (c.x - b.x) / d2 * r, y: b.y + (c.y - b.y) / d2 * r};
    for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; out.push({x: u * u * p1.x + 2 * u * t * b.x + t * t * p2.x, y: u * u * p1.y + 2 * u * t * b.y + t * t * p2.y}); } }
  out.push(pts[pts.length - 1]); return out; }
/* resample the walked line evenly and relax it a few times (Chaikin-style): corners become even curves */
function smoothPath(pts) { let p = pts; for (let it = 0; it < 2; it++) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1]; q.push({x: a.x * .75 + b.x * .25, y: a.y * .75 + b.y * .25}, {x: a.x * .25 + b.x * .75, y: a.y * .25 + b.y * .75}); } q.push(p[p.length - 1]); p = q; } return p; }
function realLayout(g) {
  const M = MAPS[g.id]; const path = smoothPath(roundCorners(M.path.map(([x, y]) => ({x, y})), 34));
  const cum = [0]; for (let k = 1; k < path.length; k++) cum.push(cum[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y));
  const near = (x, y) => { let bi = 0, bd = 1e18; path.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
  const n = (S && S.g === g) ? S.stops.length : M.stops.length - 1;
  const stopPts = [];
  for (let k = 0; k <= n; k++) { const src = M.stops[Math.round(k / Math.max(1, n) * (M.stops.length - 1))]; const i = near(src[0], src[1]); stopPts.push({x: path[i].x, y: path[i].y, k: i}); }
  for (let k = 1; k < stopPts.length; k++) if (stopPts[k].k <= stopPts[k - 1].k) { stopPts[k].k = Math.min(path.length - 1, stopPts[k - 1].k + 1); Object.assign(stopPts[k], path[stopPts[k].k]); }
  const steps = M.steps.filter(st => st.name).map(st => ({...st, d: cum[near(st.at[0], st.at[1])]})).sort((a, b) => a.d - b.d);
  return {real: true, W: M.w, H: M.h, path, cum, stopPts, steps, mpp: M.mpp, km: M.km, id: g.id};
}
function cityLayout(g) {
  if (LAYOUTS[g.id]) return LAYOUTS[g.id];
  if (MAPS[g.id]) return (LAYOUTS[g.id] = realLayout(g));
  const r = rng(+g.id * 7), n = (S && S.g === g) ? S.stops.length : 8;
  const J = []; for (let i = 0; i < N; i++) { J[i] = []; for (let j = 0; j < N; j++) J[i][j] = {x: i * SP + (r() - .5) * 46 + Math.sin(j * .7) * 18, y: j * SP + (r() - .5) * 46 + Math.sin(i * .5) * 14}; }
  const node = (i, j) => J[clamp(i, 0, N - 1)][clamp(j, 0, N - 1)];
  let i = 1, j = 8; const grid = [[i, j]];
  while (i < 8 || j > 1) { const right = i < 8 && (j <= 1 || r() < .5); right ? i++ : j--; grid.push([i, j]); }
  const path = grid.map(([a, b]) => node(a, b));
  const idx = [0]; for (let k = 1; k <= n; k++) idx.push(Math.round(k / n * (grid.length - 1)));
  const stopPts = idx.map(k => ({...path[k], k}));
  const major = {v: new Set([2, 6, 9]), h: new Set([1, 5, 8])};
  const names = STREETS[g.city] || STREETS['上海']; let ni = 0; const vName = {}, hName = {};
  for (let a = 0; a < N; a++) { vName[a] = names[ni++ % names.length]; hName[a] = names[ni++ % names.length]; }
  const parks = new Set(); for (let k = 0; k < 5; k++) parks.add(Math.floor(1 + r() * 8) + ',' + Math.floor(1 + r() * 8));
  const lots = [], blds = [];
  for (let a = 0; a < N - 1; a++) for (let b = 0; b < N - 1; b++) {
    if (parks.has(a + ',' + b)) continue;
    const q = [node(a, b), node(a + 1, b), node(a + 1, b + 1), node(a, b + 1)];
    const nu = 2 + Math.floor(r() * 3), nv = 2 + Math.floor(r() * 2);
    const bil = (u, v) => { const x0 = lerp(q[0].x, q[1].x, u), y0 = lerp(q[0].y, q[1].y, u), x1 = lerp(q[3].x, q[2].x, u), y1 = lerp(q[3].y, q[2].y, u); return {x: lerp(x0, x1, v), y: lerp(y0, y1, v)}; };
    const pad = .11;
    for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) {
      if (r() < .12) continue;
      const u0 = pad + (1 - 2 * pad) * u / nu + .012, u1 = pad + (1 - 2 * pad) * (u + 1) / nu - .012, v0 = pad + (1 - 2 * pad) * v / nv + .012, v1 = pad + (1 - 2 * pad) * (v + 1) / nv - .012;
      const poly = [bil(u0, v0), bil(u1, v0), bil(u1, v1), bil(u0, v1)];
      lots.push({poly, h: 2 + r() * 4});
      const xs = poly.map(p => p.x), ys = poly.map(p => p.y); blds.push({x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), d: Math.max(...ys) - Math.min(...ys), h: 14 + r() * 50});
    }
  }
  const river = [{x: -60, y: 1290}, {x: 420, y: 1060}, {x: 860, y: 760}, {x: 1460, y: 520}];
  const cum = [0]; let acc = 0; for (let k = 1; k < path.length; k++) { acc += Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y); cum.push(acc); }
  return (LAYOUTS[g.id] = {J, node, path, stopPts, major, vName, hName, parks, lots, blds, river, cum, inRiver: () => false});
}
function routeDist(L, k) { return L.cum[L.stopPts[clamp(k, 0, L.stopPts.length - 1)].k]; }
function routePos(L, dist) { let i = 1; while (i < L.cum.length - 1 && L.cum[i] < dist) i++; const a = L.path[i - 1], b = L.path[i]; const t = clamp((dist - L.cum[i - 1]) / Math.max(1, L.cum[i] - L.cum[i - 1]), 0, 1); return {x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), ang: Math.atan2(b.y - a.y, b.x - a.x)}; }
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function toScreen(x, y, W, H, v) { const dx = (x - v.x) * v.s, dy = (y - v.y) * v.s, c = Math.cos(v.rot || 0), s = Math.sin(v.rot || 0); return {x: W / 2 + dx * c - dy * s, y: H / 2 + dx * s + dy * c}; }
function overviewView(L, W, H) { const xs = L.path.map(p => p.x), ys = L.path.map(p => p.y); const pad = L.real ? 320 : 220; const bw = Math.max(...xs) - Math.min(...xs) + pad, bh = Math.max(...ys) - Math.min(...ys) + pad; return {x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, s: Math.min(W / bw, H / bh), rot: 0}; }
function legView(L, a, b, W, H, pad) { const A = L.stopPts[clamp(a, 0, L.stopPts.length - 1)], B = L.stopPts[clamp(b, 0, L.stopPts.length - 1)]; const bw = Math.abs(A.x - B.x) + (pad || 260), bh = Math.abs(A.y - B.y) + (pad || 260); return {x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, s: Math.min(1.6, W / bw, H / bh), rot: 0}; }

/* polyline of the route between two distances */
function routeLine(ctx, L, d0, d1) { ctx.beginPath(); let started = false;
  for (let i = 1; i < L.path.length; i++) { const s0 = L.cum[i - 1], s1 = L.cum[i]; if (s1 < d0 || s0 > d1) continue;
    const a = routePos(L, Math.max(s0, d0)), b = routePos(L, Math.min(s1, d1)); if (!started) { ctx.moveTo(a.x, a.y); started = true; } ctx.lineTo(b.x, b.y); } }

function clampView(L, W, H, v) { if (!L.real || (v.rot || 0) !== 0) return v; const s = Math.max(v.s, W / L.W, H / L.H); const hw = W / 2 / s, hh = H / 2 / s;
  return {...v, s, x: clamp(v.x, hw, L.W - hw), y: clamp(v.y, hh, L.H - hh)}; }
function drawFlat(ctx, W, H, L, kind, view, o) {
  view = clampView(L, W, H, view);
  const M = MAPKIND[kind] || MAPKIND.light; o = o || {}; const s = view.s;
  ctx.save(); ctx.fillStyle = M.bg; ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2); ctx.rotate(view.rot || 0); ctx.scale(s, s); ctx.translate(-view.x, -view.y);
  if (L.real) { const im = mapImg(L.id, kind === 'dark' ? 'dark' : 'light'); if (im.complete && im.naturalWidth) ctx.drawImage(im, 0, 0, L.W, L.H); }
  else drawProcedural(ctx, L, M, s);
  /* route: either the full route (opening) or only the current leg */
  const lw = Math.max(7, 9 / Math.max(s, .5)) * .9;
  if (o.full) { ctx.strokeStyle = M.dim; ctx.lineWidth = lw; ctx.lineCap = ctx.lineJoin = 'round'; routeLine(ctx, L, 0, 1e9); ctx.stroke(); }
  if (o.lit != null) { ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.shadowColor = o.glow || M.route; ctx.shadowBlur = 24; ctx.strokeStyle = o.glow || M.route; ctx.lineWidth = lw * 1.15; routeLine(ctx, L, 0, o.lit); ctx.stroke(); ctx.restore(); }
  if (o.leg) { const [d0, d1] = o.leg; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = M.routeC; ctx.lineWidth = lw + 3; routeLine(ctx, L, d0, d1); ctx.stroke(); ctx.strokeStyle = M.route; ctx.lineWidth = lw; routeLine(ctx, L, d0, d1); ctx.stroke();
    ctx.setLineDash([1, lw * 1.6]); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = lw * .35; routeLine(ctx, L, d0, d1); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
  if (!L.real) drawLabels(ctx, W, H, L, M, view, s);
  else if (W > 200) { ctx.save(); ctx.font = '500 8.5px -apple-system,sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = kind === 'dark' ? 'rgba(255,255,255,.45)' : 'rgba(0,0,0,.42)'; ctx.fillText('© OpenStreetMap 贡献者', W - 8, H - 8); ctx.restore(); }
  drawMarks(ctx, W, H, L, M, kind, view, o);
}
function drawProcedural(ctx, L, M, s) {
  const {node} = L;
  /* blocks + parks */
  for (let a = 0; a < N - 1; a++) for (let b = 0; b < N - 1; b++) { const q = [node(a, b), node(a + 1, b), node(a + 1, b + 1), node(a, b + 1)];
    ctx.fillStyle = L.parks.has(a + ',' + b) ? M.park : M.block; ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fill();
    if (L.parks.has(a + ',' + b)) { ctx.fillStyle = M.tree; const r = rng(a * 31 + b); for (let k = 0; k < 18; k++) { const u = .15 + r() * .7, v = .15 + r() * .7; const x = lerp(lerp(q[0].x, q[1].x, u), lerp(q[3].x, q[2].x, u), v), y = lerp(lerp(q[0].y, q[1].y, u), lerp(q[3].y, q[2].y, u), v); ctx.beginPath(); ctx.arc(x, y, 4 + r() * 4, 0, 6.29); ctx.fill(); } } }
  /* river */
  const R = L.river; ctx.strokeStyle = M.water; ctx.lineCap = 'round'; ctx.lineWidth = 120; ctx.beginPath(); ctx.moveTo(R[0].x, R[0].y); ctx.bezierCurveTo(R[1].x, R[1].y, R[2].x, R[2].y, R[3].x, R[3].y); ctx.stroke();
  /* buildings with a soft offset shadow (2D footprints like Apple / Tencent) */
  if (s > .22) { L.lots.forEach(l => { const p = l.poly; ctx.fillStyle = M.bldS; ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(q.x + 1.6, q.y + 2.2) : ctx.moveTo(q.x + 1.6, q.y + 2.2)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = M.bld; ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); ctx.fill(); }); }
  /* roads: casing then fill, minor then major */
  const roads = (maj, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round';
    for (let a = 0; a < N; a++) { if (L.major.v.has(a) !== maj) continue; ctx.beginPath(); for (let b = 0; b < N; b++) { const p = node(a, b); b ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } ctx.stroke(); }
    for (let b = 0; b < N; b++) { if (L.major.h.has(b) !== maj) continue; ctx.beginPath(); for (let a = 0; a < N; a++) { const p = node(a, b); a ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); } ctx.stroke(); } };
  roads(false, 17, M.casing); roads(false, 13, M.road); roads(true, 27, M.majorC); roads(true, 22, M.major);
}
function drawLabels(ctx, W, H, L, M, view, s) { const {node} = L;
  /* labels */
  /* labels: street names along major roads, upright, in screen space */
  if (s > .35) { ctx.save(); ctx.font = `600 ${Math.round(clamp(11 * s * 1.4, 10, 13))}px -apple-system,"PingFang SC",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lab = (t, p, q) => { const a = toScreen(p.x, p.y, W, H, view), b = toScreen(q.x, q.y, W, H, view); const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (mx < 20 || mx > W - 20 || my < 20 || my > H - 20) return; let ang = Math.atan2(b.y - a.y, b.x - a.x); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang); ctx.lineWidth = 3; ctx.strokeStyle = M.halo; ctx.strokeText(t, 0, 0); ctx.fillStyle = M.label; ctx.fillText(t, 0, 0); ctx.restore(); };
    L.major.v.forEach(a => { for (let b = 1; b < N - 1; b += 3) lab(L.vName[a], node(a, b), node(a, b + 1)); });
    L.major.h.forEach(b => { for (let a = 2; a < N - 1; a += 3) lab(L.hName[b], node(a, b), node(a + 1, b)); });
    ctx.restore(); }
}
function drawMarks(ctx, W, H, L, M, kind, view, o) {
  /* stops */
  const pinAt = (k, big, lit) => { const p = toScreen(L.stopPts[k].x, L.stopPts[k].y, W, H, view); if (p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) return;
    if (big) { ctx.save(); const pulse = (performance.now() / 1300) % 1; ctx.strokeStyle = M.pin; ctx.globalAlpha = 1 - pulse; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 10 + pulse * 22, 0, 6.29); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2; ctx.fillStyle = M.pin; ctx.beginPath(); ctx.arc(p.x, p.y - 16, 13, 0, 6.29); ctx.fill(); ctx.beginPath(); ctx.moveTo(p.x - 7, p.y - 9); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + 7, p.y - 9); ctx.fill(); ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#fff'; ctx.font = '700 12px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(k), p.x, p.y - 16); ctx.restore();
      if (o.tag) { ctx.save(); ctx.font = '700 12.5px -apple-system,"PingFang SC",sans-serif'; const tw = ctx.measureText(o.tag).width + 20, x = clamp(p.x - tw / 2, 6, W - tw - 6), y = p.y - 62; ctx.fillStyle = kind === 'dark' ? '#2C2C2E' : '#fff'; ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 10; roundRect(ctx, x, y, tw, 26, 13); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.fillStyle = kind === 'dark' ? '#fff' : '#111'; ctx.textBaseline = 'middle'; ctx.fillText(o.tag, x + 10, y + 13.5); ctx.restore(); }
      return; }
    ctx.save(); if (lit) { ctx.shadowColor = o.glow || M.route; ctx.shadowBlur = 18 + 10 * Math.sin(performance.now() / 300 + k); }
    ctx.fillStyle = lit ? (o.glow || M.route) : (kind === 'dark' ? '#4A4F57' : '#C9C6BF'); ctx.beginPath(); ctx.arc(p.x, p.y, lit ? 11 : 8, 0, 6.29); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#fff'; ctx.font = '700 10.5px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(k), p.x, p.y + .5); ctx.restore(); };
  if (o.all) for (let k = 1; k < L.stopPts.length; k++) pinAt(k, false, o.unlocked != null && k <= o.unlocked);
  if (o.next != null && o.next < L.stopPts.length) pinAt(o.next, true);
  /* you: blue dot, accuracy halo, heading cone */
  if (o.player) { const p = toScreen(o.player.x, o.player.y, W, H, view); ctx.save();
    ctx.fillStyle = 'rgba(29,123,245,.14)'; ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, 6.29); ctx.fill();
    if (o.player.ang != null) { const a = o.player.ang + (view.rot || 0); const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 46); g.addColorStop(0, 'rgba(29,123,245,.45)'); g.addColorStop(1, 'rgba(29,123,245,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, 46, a - .45, a + .45); ctx.closePath(); ctx.fill(); }
    ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 6; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, 6.29); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.fillStyle = M.me; ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, 6.29); ctx.fill(); ctx.restore(); }
  (o.ghosts || []).forEach(gh => { const p = toScreen(gh.x, gh.y, W, H, view); ctx.fillStyle = gh.c; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, 6.29); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; ctx.font = '800 10px -apple-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(gh.t, p.x, p.y); });
}

function flatCanvas(w, hgt, fn) {
  const dpr = Math.min(2, devicePixelRatio || 1); const c = h('canvas', {class: 'flat', width: w * dpr, height: hgt * dpr, style: {width: w + 'px', height: hgt + 'px'}});
  const ctx = c.getContext('2d'); let on = true;
  const loop = () => { if (!on) return; if (c.isConnected) { c._seen = true; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); fn(ctx, w, hgt); } else if (c._seen) return; requestAnimationFrame(loop); };
  requestAnimationFrame(loop); c._stop = () => { on = false; }; return c;
}
/* where you are: between the last finished stop and the next, moved along by reading progress */
function playerPos(L, p) { const a = routeDist(L, S.si), b = routeDist(L, S.si + 1); return routePos(L, lerp(a, b, clamp(p || 0, 0, .96))); }
/* turn-by-turn from where you are to the next stop */
function guidance(L, p) {
  const a = routeDist(L, S.si), b = routeDist(L, S.si + 1), d = lerp(a, b, clamp(p || 0, 0, .96));
  let i = 1; while (i < L.cum.length - 1 && L.cum[i] <= d) i++;
  const segEnd = Math.min(L.cum[i], b), toTurn = Math.max(0, segEnd - d), left = Math.max(0, b - d);
  const cur = routePos(L, d), nxt = routePos(L, Math.min(b, L.cum[i] + 1));
  let turn = '直行'; if (segEnd < b - 2) { const cross = Math.cos(cur.ang) * Math.sin(nxt.ang) - Math.sin(cur.ang) * Math.cos(nxt.ang); turn = cross < 0 ? '左转' : '右转'; } else turn = '到达';
  if (L.real) { const st = L.steps.find(q => q.d > d + 3 && q.d < b - 3); const k2 = L.mpp, left2 = Math.max(0, b - d);
    /* the turn side comes from the route's own geometry (the router's left/right labels were wrong on some corners) */
    let turn2 = '到达'; if (st) { const a1 = routePos(L, Math.max(0, st.d - 14)).ang, a2 = routePos(L, st.d + 14).ang, df = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1)); turn2 = Math.abs(df) < .35 ? '直行' : df > 0 ? '右转' : '左转'; }
    const prev = [...L.steps].reverse().find(q => q.d <= d + 3);
    return {turn: turn2, street: (st ? st.name : prev && prev.name) || '前方', toTurn: Math.round(((st ? st.d : b) - d) * k2), left: Math.round(left2 * k2), mins: Math.max(1, Math.round(left2 * k2 / 70)), ang: routePos(L, d).ang}; }
  let street;
  if (L.real) { const st = L.steps.find(q => q.d > d + 4) || L.steps[L.steps.length - 1]; const prev = [...L.steps].reverse().find(q => q.d <= d + 4); street = (st && st.d < b + 10 ? st.name : prev && prev.name) || '前方'; }
  else street = Math.abs(Math.cos(nxt.ang)) > .7 ? L.hName[Math.round(nxt.y / SP)] : L.vName[Math.round(nxt.x / SP)];
  const k = L.real ? L.mpp : .5; return {turn, street, toTurn: Math.round(toTurn * k), left: Math.round(left * k), mins: Math.max(1, Math.round(left * k / 70)), ang: cur.ang};
}
