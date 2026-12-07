/* ===== Flat personalized map (the mini-program's map): one layout, four base styles, many views ===== */
const MAPKIND = {
  black: {label: '黑', bg: '#0e0f12', ground: '#121318', road: '#2a2c33', park: '#18241d', water: '#0c1823', bld: '#1b1d23', edge: 'rgba(255,255,255,.045)', route: '#f5f5f2', done: '#6d7280', pin: '#f5f5f2', pinInk: '#000'},
  white: {label: '白', bg: '#ecebe7', ground: '#f2f1ed', road: '#ffffff', park: '#dde8d4', water: '#cddfe8', bld: '#e4e1da', edge: 'rgba(0,0,0,.07)', route: '#111111', done: '#9a9ea8', pin: '#111', pinInk: '#fff'},
  paper: {label: '纸本', bg: '#e4d6b8', ground: '#eadfc5', road: '#f8f1e0', park: '#d0d6b0', water: '#bccdd3', bld: '#f2e6cb', edge: 'rgba(42,31,21,.42)', route: '#a8301f', done: '#7d6a55', pin: '#a8301f', pinInk: '#fff'},
  '2077': {label: '2077', bg: '#05050b', ground: '#08080f', road: '#171331', park: '#0a181a', water: '#071328', bld: '#0f0f26', edge: 'rgba(25,240,255,.55)', route: '#ffe14d', done: '#19f0ff', pin: '#ffe14d', pinInk: '#000'},
};
const MAPKINDS = ['black', 'white', 'paper', '2077'];
function kindForLook(key) { return key && key.startsWith('paper') ? 'paper' : key === 'cyber' ? '2077' : 'black'; }
const CELLW = 140, ROADW = 28;
const LAYOUTS = {};
function cityLayout(g) {
  if (LAYOUTS[g.id]) return LAYOUTS[g.id];
  const r = rng(+g.id * 7), n = Object.keys(g.nodes).length ? (S && S.g === g ? S.stops.length : 8) : 8;
  const inter = (i, j) => ({x: i * CELLW + ROADW / 2, y: j * CELLW + ROADW / 2});
  let i = 1, j = 8; const grid = [[i, j]];
  while (i < 8 || j > 1) { const right = i < 8 && (j <= 1 || r() < .5); right ? i++ : j--; grid.push([i, j]); }
  const path = grid.map(([a, b]) => inter(a, b));
  const idx = [0]; for (let k = 1; k <= n; k++) idx.push(Math.round(k / n * (grid.length - 1)));
  const stopPts = idx.map(k => ({...path[k], k}));
  const river = r() < .7;
  const parks = new Set(); for (let k = 0; k < 6; k++) parks.add(Math.floor(r() * 10) + ',' + Math.floor(r() * 10));
  const inRiver = (x, y) => river && Math.abs(y - (1400 - x * .55 - 80)) < 70;
  const blds = [];
  for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) {
    if (parks.has(a + ',' + b)) continue;
    const bx = a * CELLW + ROADW, by = b * CELLW + ROADW, bw = CELLW - ROADW, split = r() < .5 ? 2 : 1;
    for (let u = 0; u < split; u++) for (let v = 0; v < split; v++) { const w = bw / split - 8, x0 = bx + u * (bw / split) + 4, y0 = by + v * (bw / split) + 4; if (inRiver(x0 + w / 2, y0 + w / 2)) continue; blds.push({x: x0, y: y0, w, d: w, h: 14 + r() * 60}); }
  }
  const cum = [0]; let acc = 0; for (let k = 1; k < path.length; k++) { acc += Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y); cum.push(acc); }
  return (LAYOUTS[g.id] = {path, stopPts, river, parks, blds, cum, inRiver});
}
function routeDist(L, k) { return L.cum[L.stopPts[k].k]; }
function routePos(L, dist) { let i = 1; while (i < L.cum.length - 1 && L.cum[i] < dist) i++; const a = L.path[i - 1], b = L.path[i]; const t = clamp((dist - L.cum[i - 1]) / Math.max(1, L.cum[i] - L.cum[i - 1]), 0, 1); return {x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), ang: Math.atan2(b.y - a.y, b.x - a.x)}; }

/* draw the flat map into a 2D context; view = {x, y, s, rot(rad)} */
function drawFlat(ctx, W, H, L, kind, view, o) {
  const M = MAPKIND[kind] || MAPKIND.black; o = o || {};
  ctx.save(); ctx.fillStyle = M.bg; ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2); ctx.rotate(view.rot || 0); ctx.scale(view.s, view.s); ctx.translate(-view.x, -view.y);
  ctx.fillStyle = M.ground; ctx.fillRect(0, 0, 1400, 1400);
  ctx.fillStyle = M.park; L.parks.forEach(p => { const [a, b] = p.split(',').map(Number); ctx.fillRect(a * CELLW + ROADW, b * CELLW + ROADW, CELLW - ROADW, CELLW - ROADW); });
  ctx.fillStyle = M.road; for (let i = 0; i <= 10; i++) { ctx.fillRect(i * CELLW, 0, ROADW, 1400); ctx.fillRect(0, i * CELLW, 1400, ROADW); }
  if (L.river) { ctx.fillStyle = M.water; ctx.beginPath(); ctx.moveTo(0, 1250); ctx.lineTo(1400, 480); ctx.lineTo(1400, 620); ctx.lineTo(0, 1390); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = M.bld; ctx.strokeStyle = M.edge; ctx.lineWidth = 1 / view.s * (kind === 'paper' ? 1.1 : .8);
  L.blds.forEach(b => { ctx.fillRect(b.x, b.y, b.w, b.d); ctx.strokeRect(b.x, b.y, b.w, b.d); });
  /* route: full dashed, walked part solid, progress to the player */
  const line = (to, color, w, dash) => { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w / view.s; ctx.lineCap = ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash.map(d => d / view.s)); ctx.beginPath(); let acc = 0; ctx.moveTo(L.path[0].x, L.path[0].y);
    for (let i = 1; i < L.path.length; i++) { const seg = L.cum[i] - L.cum[i - 1]; if (acc + seg >= to) { const t = (to - acc) / seg; ctx.lineTo(lerp(L.path[i - 1].x, L.path[i].x, t), lerp(L.path[i - 1].y, L.path[i].y, t)); break; } ctx.lineTo(L.path[i].x, L.path[i].y); acc += seg; } ctx.stroke(); ctx.restore(); };
  line(1e9, M.done, 3, [2, 8]);
  if (o.walked != null) line(o.walked, M.route, 5);
  /* stops */
  L.stopPts.forEach((s, k) => { if (!k) return; const done = o.done != null && k <= o.done, nx = k === o.next;
    ctx.save(); ctx.translate(s.x + 30, s.y + 30); ctx.rotate(-(view.rot || 0)); const R = (nx ? 13 : 9) / view.s;
    if (nx) { const pulse = (performance.now() / 1200) % 1; ctx.strokeStyle = M.route; ctx.globalAlpha = 1 - pulse; ctx.lineWidth = 2 / view.s; ctx.beginPath(); ctx.arc(0, 0, R * (1 + pulse * 1.4), 0, 6.28); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.fillStyle = done ? M.done : nx ? M.pin : M.bg; ctx.strokeStyle = nx ? M.pin : M.done; ctx.lineWidth = 2 / view.s; ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.28); ctx.fill(); ctx.stroke();
    ctx.fillStyle = done || nx ? M.pinInk : M.done; ctx.font = `700 ${(nx ? 12 : 9) / view.s}px -apple-system,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(done ? '✓' : String(k), 0, .5 / view.s); ctx.restore(); });
  if (o.player) { const p = o.player; ctx.save(); ctx.translate(p.x, p.y); ctx.fillStyle = 'rgba(59,130,246,.22)'; ctx.beginPath(); ctx.arc(0, 0, 20 / view.s, 0, 6.28); ctx.fill(); ctx.fillStyle = '#3b82f6'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3 / view.s; ctx.beginPath(); ctx.arc(0, 0, 8 / view.s, 0, 6.28); ctx.fill(); ctx.stroke();
    if (p.ang != null) { ctx.rotate(p.ang); ctx.fillStyle = 'rgba(59,130,246,.35)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 34 / view.s, -.5, .5); ctx.closePath(); ctx.fill(); } ctx.restore(); }
  (o.ghosts || []).forEach(gh => { ctx.save(); ctx.translate(gh.x, gh.y); ctx.rotate(-(view.rot || 0)); ctx.fillStyle = gh.c; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / view.s; ctx.beginPath(); ctx.arc(0, 0, 11 / view.s, 0, 6.28); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#111'; ctx.font = `800 ${10 / view.s}px -apple-system,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(gh.t, 0, 0); ctx.restore(); });
  ctx.restore();
  /* the next-stop tag stays upright, drawn in screen space */
  if (o.next != null && o.tag) { const s = L.stopPts[o.next]; const sp = toScreen(s.x + 30, s.y + 30, W, H, view); if (sp.x > -40 && sp.x < W + 40 && sp.y > -10 && sp.y < H + 40) {
    ctx.save(); ctx.font = '700 12px -apple-system,"PingFang SC",sans-serif'; const tw = ctx.measureText(o.tag).width + 22; const x = clamp(sp.x - tw / 2, 6, W - tw - 6), y = sp.y - 46;
    ctx.fillStyle = M.pin; roundRect(ctx, x, y, tw, 26, 13); ctx.fill(); ctx.fillStyle = M.pinInk; ctx.textBaseline = 'middle'; ctx.fillText(o.tag, x + 11, y + 13.5); ctx.restore(); } }
}
function toScreen(x, y, W, H, v) { const dx = (x - v.x) * v.s, dy = (y - v.y) * v.s, c = Math.cos(v.rot || 0), s = Math.sin(v.rot || 0); return {x: W / 2 + dx * c - dy * s, y: H / 2 + dx * s + dy * c}; }
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function overviewView(L, W, H) { const xs = L.path.map(p => p.x), ys = L.path.map(p => p.y); const bw = Math.max(...xs) - Math.min(...xs) + 220, bh = Math.max(...ys) - Math.min(...ys) + 220; return {x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, s: Math.min(W / bw, H / bh), rot: 0}; }

/* a canvas that keeps drawing a flat map with a live view */
function flatCanvas(w, hgt, fn) {
  const dpr = Math.min(2, devicePixelRatio || 1); const c = h('canvas', {class: 'flat', width: w * dpr, height: hgt * dpr, style: {width: w + 'px', height: hgt + 'px'}});
  const ctx = c.getContext('2d'); let on = true;
  const loop = () => { if (!on) return; if (c.isConnected) { c._seen = true; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); fn(ctx, w, hgt); } else if (c._seen) return; requestAnimationFrame(loop); };
  requestAnimationFrame(loop); c._stop = () => { on = false; }; return c;
}
/* where the player is: between the last finished stop and the next, moved along by reading progress */
function playerPos(L, p) { const a = routeDist(L, Math.min(S.si, L.stopPts.length - 1)), b = routeDist(L, Math.min(S.si + 1, L.stopPts.length - 1)); return routePos(L, lerp(a, b, clamp(p || 0, 0, .96))); }
