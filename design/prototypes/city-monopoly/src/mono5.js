
/* ================= v14 · camera: tilt + bearing + perspective, fly-to with pull-back, follow cam, 3D buildings, pins grow into cards ================= */
const EZ = { bouncy: "cubic-bezier(.2,1.25,.3,1)", bouncyMs: 620, snappy: "cubic-bezier(.2,.9,.25,1)", snappyMs: 420 };
const CAMX = { p: 0, b: 0, cy: .5, tp: 0, tb: 0, tcy: .5, vp: 0, vb: 0, vcy: 0, fly: null, orbit: 0, follow: false, cardId: null, routeKey: "", homeZ: 1, flatOnly: false };
const camD = () => CH * 1.35 / cam.z;
const isFlat = () => CAMX.p < .002 && Math.abs(CAMX.b) < .002 && Math.abs(CAMX.cy - .5) < .002;
function proj(wx, wy, h = 0) { const c = Math.cos(CAMX.b), s = Math.sin(CAMX.b), dx = wx - cam.x, dy = wy - cam.y, rx = dx * c + dy * s, ry = -dx * s + dy * c, sp = Math.sin(CAMX.p), cp = Math.cos(CAMX.p), D = camD(), d = D - ry * sp - h * cp, f = D / Math.max(d, D * .08);
  return [CW / 2 + rx * cam.z * f, CH * CAMX.cy + (ry * cp - h * sp) * cam.z * f, f, d / D]; }
w2s = (x, y) => { const r = proj(x, y); return [r[0], r[1]]; };
s2w = (sx, sy) => { const ux = (sx - CW / 2) / cam.z, uy = (sy - CH * CAMX.cy) / cam.z, sp = Math.sin(CAMX.p), cp = Math.cos(CAMX.p), D = camD(), den = D * cp + uy * sp, ry = den > 1e-6 ? uy * D / den : -4000, f = D / (D - ry * sp), rx = ux / f, c = Math.cos(CAMX.b), s = Math.sin(CAMX.b);
  return { x: cam.x + rx * c - ry * s, y: cam.y + rx * s + ry * c }; };

/* ---------- projected base map (used whenever the camera is tilted or turned) */
const hexMix = (h, k) => { const n = parseInt(h.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255, f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(r)},${f(g)},${f(b)})`; };
BLDS.forEach(B => { const w = B.x1 - B.x0, h = B.y1 - B.y0, area = w * h; B.h = Math.min(34, 6 + (Math.abs(Math.round(B.x0 * 13 + B.y0 * 7)) % 17) + Math.sqrt(area) * .12); let A = 0; for (let i = 0; i + 3 < B.f.length; i += 2) A += B.f[i] * B.f[i + 3] - B.f[i + 2] * B.f[i + 1]; B.o = A >= 0 ? 1 : -1; });
const _drawBase13 = drawBase;
/* art direction: one warm "paper city" palette for the flat map and the 3D city */
Object.assign(THEMES.light, { land: "#F5F1EA", park: "#D4E9C2", water: "#A9D3EE", bld: "#ECE5DA", bldLine: "#DDD3C4", halo: "rgba(250,247,241,.96)" }); setTheme("light");
Object.assign(THEMES.light, { wall: "#E2D6C4", roof: "#F6F1E8", roofL: "#E6DCCD", shadow: "rgba(122,96,58,.13)", haze: "246,239,228", name: "#202124" });
let WALLC = [], ROOFC = "", ROOFL = ""; function artFromTheme() { WALLC = Array.from({ length: 24 }, (_, i) => hexMix(TH.wall, .74 + i * .012)); ROOFC = TH.roof; ROOFL = TH.roofL; } artFromTheme();
const GRID = 150, BG = new Map(); BLDS.forEach(B => { for (let gx = Math.floor(B.x0 / GRID); gx <= Math.floor(B.x1 / GRID); gx++) for (let gy = Math.floor(B.y0 / GRID); gy <= Math.floor(B.y1 / GRID); gy++) { const k = gx + "," + gy; if (!BG.has(k)) BG.set(k, []); BG.get(k).push(B); } });
const SEGS = []; ROADS.forEach(r => { for (let i = 0; i + 3 < r.f.length; i += 2) SEGS.push({ c: r.c, ax: r.f[i], ay: r.f[i + 1], bx: r.f[i + 2], by: r.f[i + 3], x0: Math.min(r.f[i], r.f[i + 2]), x1: Math.max(r.f[i], r.f[i + 2]), y0: Math.min(r.f[i + 1], r.f[i + 3]), y1: Math.max(r.f[i + 1], r.f[i + 3]) }); });
const PERF = { calls: 0 };
drawBase = function (extra) { if (isFlat()) { PERF.calls = -1; return _drawBase13(extra); } const g = ctx, z = cam.z; let calls = 0; g.setTransform(DPR, 0, 0, DPR, 0, 0); g.fillStyle = TH.land; g.fillRect(0, 0, CW, CH);
  const cs = [s2w(0, 0), s2w(CW, 0), s2w(0, CH), s2w(CW, CH)], X0 = Math.min(...cs.map(c => c.x)) - 60, X1 = Math.max(...cs.map(c => c.x)) + 60, Y0 = Math.min(...cs.map(c => c.y)) - 60, Y1 = Math.max(...cs.map(c => c.y)) + 60, vis = (a, b, c, d) => !(c < X0 || a > X1 || d < Y0 || b > Y1);
  const P = (f, close, h = 0, ox = 0, oy = 0, cont) => { if (!cont) g.beginPath(); for (let i = 0; i < f.length; i += 2) { const q = proj(f[i] + ox, f[i + 1] + oy, h); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } if (close) g.closePath(); };
  for (const [k, f] of MAP.green) { P(f, true); g.fillStyle = k === "w" ? TH.water : TH.park; g.fill(); calls++; }
  /* roads: one path per class × pass × width bucket instead of one stroke per segment */
  g.lineJoin = g.lineCap = "round"; const buckets = new Map();
  for (const S of SEGS) { if (!vis(S.x0, S.y0, S.x1, S.y1)) continue; const a = proj(S.ax, S.ay), b = proj(S.bx, S.by), k = (a[2] + b[2]) / 2; if (k < .2) continue; const kb = Math.round(k * 8) / 8, key = S.c * 100 + kb * 8; let L = buckets.get(key); if (!L) buckets.set(key, L = { c: S.c, k: kb, pts: [] }); L.pts.push(a[0], a[1], b[0], b[1]); }
  const order = [...buckets.values()].sort((x, y) => y.c - x.c);
  for (const pass of [0, 1]) for (const L of order) { if (L.c === 6 && !pass) continue; g.beginPath(); for (let i = 0; i < L.pts.length; i += 4) { g.moveTo(L.pts[i], L.pts[i + 1]); g.lineTo(L.pts[i + 2], L.pts[i + 3]); }
    if (L.c === 6) { g.setLineDash([2.5 * L.k, 2.5 * L.k]); g.strokeStyle = RF[6]; g.lineWidth = 1.4 * L.k; g.stroke(); g.setLineDash([]); } else { g.strokeStyle = pass ? RF[L.c] : RC[L.c]; g.lineWidth = RW[L.c] * z * L.k + (pass ? 0 : 2.2 * L.k); g.stroke(); } calls++; }
  if (extra) drawInkP();
  /* buildings from the grid; one batched soft ground shadow, then walls + roofs far → near */
  const tall = Math.min(1, CAMX.p / .55), list = [], seen = new Set();
  for (let gx = Math.floor(X0 / GRID); gx <= Math.floor(X1 / GRID); gx++) for (let gy = Math.floor(Y0 / GRID); gy <= Math.floor(Y1 / GRID); gy++) { const cell = BG.get(gx + "," + gy); if (!cell) continue;
    for (const B of cell) { if (seen.has(B)) continue; seen.add(B); if (!vis(B.x0, B.y0, B.x1, B.y1)) continue; const q = proj((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2); if (q[2] < .3) continue; list.push([q[3], B, q[2]]); } }
  list.sort((a, b) => b[0] - a[0]); const vx = -Math.sin(CAMX.b), vy = Math.cos(CAMX.b);
  if (tall > .05) { g.beginPath(); for (const [, B] of list) { const o = B.h * tall * .55; P(B.f, true, 0, o * .5, o * .32, true); } g.fillStyle = TH.shadow; g.fill(); calls++; }
  for (const [, B, k] of list) { const h = B.h * tall, f = B.f;
    if (h * z * k < 1.2) { P(f, true); g.fillStyle = TH.bld; g.fill(); calls++; continue; }
    for (let i = 0; i + 3 < f.length; i += 2) { const ex = f[i + 2] - f[i], ey = f[i + 3] - f[i + 1], Ln = Math.hypot(ex, ey) || 1, nx = B.o * ey / Ln, ny = -B.o * ex / Ln; if (nx * vx + ny * vy <= 0) continue;
      const a0 = proj(f[i], f[i + 1]), b0 = proj(f[i + 2], f[i + 3]), b1 = proj(f[i + 2], f[i + 3], h), a1 = proj(f[i], f[i + 1], h), li = Math.max(0, Math.min(23, Math.round((nx * .45 - ny * .89 + 1) * 11.5)));
      g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(b0[0], b0[1]); g.lineTo(b1[0], b1[1]); g.lineTo(a1[0], a1[1]); g.closePath(); g.fillStyle = WALLC[li]; g.fill(); calls++; }
    P(f, true, h); g.fillStyle = ROOFC; g.fill(); if (k > .7) { g.strokeStyle = ROOFL; g.lineWidth = .7; g.stroke(); } calls++; }
  g.textAlign = "center"; g.textBaseline = "middle";
  if (z > .55) for (const r of ROADS) { if (r.lab < 0 || (r.c > 3 && z < 1.1)) continue; const i = r.lab, a = proj(r.f[i], r.f[i + 1]), b = proj(r.f[i + 2], r.f[i + 3]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, k = (a[2] + b[2]) / 2; if (k < .55 || mx < -40 || mx > CW + 40 || my < -20 || my > CH + 20) continue;
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI; g.save(); g.translate(mx, my); g.rotate(ang); g.globalAlpha = Math.min(1, (k - .55) * 3);
    g.font = `${r.c <= 1 ? 600 : 500} ${Math.round((r.c <= 1 ? 12 : 11) * Math.min(1.25, k))}px -apple-system, "PingFang SC", sans-serif`; g.lineWidth = 3; g.strokeStyle = TH.halo; g.strokeText(r.name, 0, 0); g.fillStyle = r.c <= 1 ? TH.lab[0] : TH.lab[1]; g.fillText(r.name, 0, 0); g.restore(); }
  const hz = Math.min(1, CAMX.p / .9), grd = g.createLinearGradient(0, 0, 0, CH * .42); grd.addColorStop(0, `rgba(${TH.haze},${.94 * hz})`); grd.addColorStop(1, `rgba(${TH.haze},0)`); g.fillStyle = grd; g.fillRect(0, 0, CW, CH * .42); PERF.calls = calls; };
function drawInkP() { const g = ctx, t = performance.now(); for (const s of G.shops) { if (s.owner === "house") continue; const col = hexRgb(OWNC(s)), reach = Math.min(INK_R, (t - (s.inkT0 || -1e9)) / 1700 * INK_R), flash = s.flashT && t - s.flashT < 900, faded = weathered(s);
  for (const pass of [0, 1]) { g.beginPath(); for (const e of shopStreets(s)) { if (e.d0 >= reach) continue; const f = Math.min(1, (reach - e.d0) / e.len), a = proj(e.a.x, e.a.y), b = proj(e.a.x + (e.b.x - e.a.x) * f, e.a.y + (e.b.y - e.a.y) * f); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
    g.strokeStyle = pass ? `rgba(${col},${flash ? 1 : faded ? .35 : .8})` : `rgba(${col},${flash ? .45 : faded ? .1 : .22})`; g.lineWidth = pass ? 2.4 : 12 * cam.z; g.lineCap = g.lineJoin = "round"; if (faded && pass) g.setLineDash([6, 6]); g.stroke(); g.setLineDash([]); } } }

/* ---------- markers: shrink with distance, pop in with a spring when they come into view */
const backOut = q => { const c = 1.9; q = Math.min(1, Math.max(0, q)); return 1 + (c + 1) * Math.pow(q - 1, 3) + c * Math.pow(q - 1, 2); };
function markerScale(s, t) { if (!s._lastDraw || t - s._lastDraw > 350) s._popT = t; s._lastDraw = t; const pop = backOut((t - s._popT) / 520), depth = isFlat() ? 1 : Math.max(.55, Math.min(1.35, proj(s.x, s.y)[2])); return pop * depth; }
const _drawShop14 = drawShop; drawShop = function (g, s, x, y, t) { const k = markerScale(s, t); if (Math.abs(k - 1) < .01) return _drawShop14(g, s, x, y, t); g.save(); g.translate(x, y); g.scale(k, k); g.translate(-x, -y); const top = _drawShop14(g, s, x, y, t); g.restore(); if (s._bubble) s._bubble = { x: s._bubble.x, y: y + (s._bubble.y - y) * k }; return y + (top - y) * k; };
const _drawChance14 = drawChance; drawChance = function (g, s, x, y, t) { const k = markerScale(s, t); g.save(); g.translate(x, y); g.scale(k, k); g.translate(-x, -y); const top = _drawChance14(g, s, x, y, t); g.restore(); return y + (top - y) * k; };

/* ---------- camera moves */
const lerp = (a, b, e) => a + (b - a) * e, angLerp = (a, b, e) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * e; };
const easeIO = q => q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
function flyTo(o, ms = 1100, done) { if (CAMX.flatOnly) o = { ...o, p: 0, b: 0, cy: o.cy ?? .5 }; zoomAnim2 = null; const z0 = G.cam.z, z1 = o.z ?? z0, dist = Math.hypot((o.x ?? G.cam.x) - G.cam.x, (o.y ?? G.cam.y) - G.cam.y);
  const bump = Math.min(1.6, Math.log2(1 + dist * Math.min(z0, z1) / (CW * .8)));
  CAMX.fly = { t0: performance.now(), ms: matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : ms, x0: G.cam.x, y0: G.cam.y, x1: o.x ?? G.cam.x, y1: o.y ?? G.cam.y, l0: Math.log2(z0), l1: Math.log2(z1), bump, p0: CAMX.p, p1: o.p ?? CAMX.p, b0: CAMX.b, b1: o.b ?? CAMX.b, c0: CAMX.cy, c1: o.cy ?? CAMX.cy, pdip: bump > .25 ? Math.min(CAMX.p, o.p ?? 0) * .5 : 0, done };
  CAMX.tp = CAMX.fly.p1; CAMX.tb = CAMX.fly.b1; CAMX.tcy = CAMX.fly.c1; }
function spring(cur, target, vel, dt, k = 90, c = 16) { const a = k * (target - cur) - c * vel; vel += a * dt; return [cur + vel * dt, vel]; }
function focusShop(s, ms = 1150) { CAMX.orbit = performance.now(); flyTo({ x: s.x, y: s.y, z: Math.min(2.15, Math.max(1.75, G.cam.z * 1.4)), p: .86, b: -.2, cy: .34 }, ms); }
function camTick(dt) { const t = performance.now();
  /* react to what the game is showing */
  const cid = G.card ? String(G.card.id) : null;
  if (cid !== CAMX.cardId) { const was = CAMX.cardId; CAMX.cardId = cid;
    if (cid) { if (!was) CAMX.homeZ = G.cam.z; const s = shopById2(cid); if (s) focusShop(s, was ? 950 : 1150); }
    else if (!G.sheet && !G.route) flyTo({ z: CAMX.homeZ, p: 0, b: 0, cy: .5 }, 900); }
  if (!cid && !G.sheet && !G.route && !CAMX.fly && !CAMX.follow && (CAMX.tp || CAMX.tb || CAMX.tcy !== .5)) { CAMX.tp = 0; CAMX.tb = 0; CAMX.tcy = .5; }
  const rk = G.route ? G.route.id + (G.walk ? ":walk" : "") : "";
  if (rk !== CAMX.routeKey) { CAMX.routeKey = rk;
    if (G.route && !G.walk) { const s = shopById2(G.route.id), w = Math.abs(s.x - G.me.x) + 80, h = Math.abs(s.y - G.me.y) + 120; CAMX.follow = false; flyTo({ x: (s.x + G.me.x) / 2, y: (s.y + G.me.y) / 2 + 20, z: Math.max(.5, Math.min(1.6, CW * .8 / w, CH * .55 / h)), p: 0, b: 0, cy: .5 }, 1000); }
    else if (G.route && G.walk) { CAMX.follow = true; flyTo({ x: G.me.x, y: G.me.y, z: 2.05, p: .95, b: CAMX.b, cy: .64 }, 1000); } }
  if (CAMX.follow && !G.walk) CAMX.follow = false;
  if (CAMX.fly) { const F = CAMX.fly, q = Math.min(1, (t - F.t0) / F.ms), e = easeIO(q), arc = Math.sin(Math.PI * e);
    G.cam.x = lerp(F.x0, F.x1, e); G.cam.y = lerp(F.y0, F.y1, e); G.cam.z = Math.pow(2, lerp(F.l0, F.l1, e) - F.bump * arc); CAMX.p = Math.max(0, lerp(F.p0, F.p1, e) - F.pdip * arc); CAMX.b = angLerp(F.b0, F.b1, e); CAMX.cy = lerp(F.c0, F.c1, e); CAMX.vp = CAMX.vb = CAMX.vcy = 0;
    G.camGoto = { x: G.cam.x, y: G.cam.y }; G.holdUntil = t + 300; if (q >= 1) { CAMX.fly = null; F.done && F.done(); } }
  else { let tb = CAMX.tb;
    if (CAMX.follow && G.walk) { const q = G.walk.path[G.walk.i]; if (q) { const hd = Math.atan2(q.y - G.me.y, q.x - G.me.x) + Math.PI / 2; CAMX.tb = angLerp(CAMX.tb, hd, Math.min(1, dt * 2.2)); tb = CAMX.tb; } G.camGoto = { x: G.me.x, y: G.me.y }; G.holdUntil = t + 300; }
    if (cid && !G.sheet) tb += Math.sin((t - CAMX.orbit) / 2600) * .07;                 // slow orbit while a place is open
    [CAMX.p, CAMX.vp] = spring(CAMX.p, CAMX.tp, CAMX.vp, dt); [CAMX.b, CAMX.vb] = spring(CAMX.b, tb, CAMX.vb, dt, 60, 14); [CAMX.cy, CAMX.vcy] = spring(CAMX.cy, CAMX.tcy, CAMX.vcy, dt);
    if (Math.abs(CAMX.p) < 1e-4 && !CAMX.tp) CAMX.p = 0; if (Math.abs(CAMX.b) < 1e-4 && !tb) CAMX.b = 0; if (Math.abs(CAMX.cy - .5) < 1e-4 && CAMX.tcy === .5) CAMX.cy = .5; }
  cam.x = G.cam.x; cam.y = G.cam.y; cam.z = G.cam.z; }
const _step14 = step2; step2 = function (dt) { _step14(dt); camTick(dt); };

/* dragging a tilted map moves it under the finger; a drag cancels any flight */
let prevP14 = null;
$("#roam").addEventListener("pointermove", () => { prevP14 = typeof gest !== "undefined" && gest ? gest.p.slice() : null; }, true);
mapEl.addEventListener("pointermove", () => { if (!gest || !gest.moved || !prevP14) return; CAMX.fly = null; if (isFlat()) return; const p = gest.p; if (p[0] === prevP14[0] && p[1] === prevP14[1]) return;
  G.cam.x += (p[0] - prevP14[0]) / G.cam.z; G.cam.y += (p[1] - prevP14[1]) / G.cam.z; cam.x = G.cam.x; cam.y = G.cam.y; const a = s2w(prevP14[0], prevP14[1]), b = s2w(p[0], p[1]); G.cam.x += a.x - b.x; G.cam.y += a.y - b.y; cam.x = G.cam.x; cam.y = G.cam.y; G.camGoto = { x: G.cam.x, y: G.cam.y }; });

/* ---------- the place card grows out of the pin you tapped, and shrinks back into it */
function pinInPhone(s) { const [x, y] = w2s(s.x, s.y), sc = $("#roam").classList.contains("p-card") ? .965 : 1, ox = CW / 2, oy = CH * .42; return [ox + (x - ox) * sc, oy + (y - 26 - oy) * sc]; }
const _render14 = render; render = function () { const before = $("#ovl .gcard"); _render14(); const card = $("#ovl .gcard.enter-up"); if (!card || before || !card.animate) return; const s = shopById2(card.dataset.id); if (!s) return;
  const [px, py] = pinInPhone(s), L = card.offsetLeft, T = card.offsetTop; card.classList.remove("enter-up"); card.style.transformOrigin = `${px - L}px ${py - T}px`;
  card.animate([{ transform: "scale(.08)" }, { transform: "scale(1)" }], { duration: EZ.bouncyMs, easing: EZ.bouncy }); card.animate([{ opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "blur(0px)" }], { duration: 260, easing: "ease-out" });
  $$("#ovl .gcard .gc-acts > *, #ovl .gcard .gc-pic, #ovl .gcard .gc-chip").forEach((el, i) => el.animate([{ transform: "translateY(14px) scale(.94)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: EZ.bouncyMs, delay: 120 + i * 40, easing: EZ.bouncy, fill: "backwards" })); };
window.addEventListener("click", e => { const el = e.target.closest("#phone [data-a='card-x']"); if (!el) return; const card = $("#ovl .gcard"), s = G.card && shopById2(G.card.id); if (!card || !s || !card.animate) return; e.stopImmediatePropagation(); e.preventDefault();
  const [px, py] = pinInPhone(s); card.style.transformOrigin = `${px - card.offsetLeft}px ${py - card.offsetTop}px`; const a = card.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(.06)", opacity: 0, filter: "blur(6px)" }], { duration: 300, easing: "cubic-bezier(.4,0,.9,.6)", fill: "forwards" });
  a.onfinish = () => { G.card = null; render(); }; }, true);

/* ---------- opening: flat overview → dive in tilted → settle flat on you (the mini-program map stays the resting state) */
function openingDive() { zoomAnim2 = null; G.cam.x = G.me.x + 120; G.cam.y = G.me.y + 260; G.cam.z = .32; CAMX.p = 0; CAMX.b = 0; CAMX.cy = .5; cam.x = G.cam.x; cam.y = G.cam.y; cam.z = G.cam.z;
  setTimeout(() => flyTo({ x: G.me.x, y: G.me.y, z: 1.9, p: .9, b: -.5, cy: .52 }, 2100, () => setTimeout(() => flyTo({ z: 1, p: 0, b: 0, cy: .5 }, 1500), 650)), 350); }
openingDive();

/* side panel: camera previews */
window.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p;
  if (k === "cam-dive") { e.stopImmediatePropagation(); previewState2("map"); CAMX.cardId = null; openingDive(); }
  if (k === "cam-focus") { e.stopImmediatePropagation(); previewState2("tap-rival"); render(); }
  if (k === "cam-follow") { e.stopImmediatePropagation(); previewState2("route"); render(); setTimeout(() => { if (G.route) act2("route-go", {}); }, 1300); }
  if (k === "cam-flat") { e.stopImmediatePropagation(); CAMX.flatOnly = !CAMX.flatOnly; b.textContent = CAMX.flatOnly ? "Camera: flat only ✓" : "Camera: flat only"; if (CAMX.flatOnly) { CAMX.fly = null; CAMX.tp = 0; CAMX.tb = 0; CAMX.tcy = .5; CAMX.follow = false; } } }, true);

/* ================= v14 · card interactions: tilt toward the finger, glare, springy presses, long-press lift + menu, count-up, reward burst ================= */
function bindCardFeel(card) { if (!card || card._feel) return; card._feel = true; let lp = null, start = null;
  card.addEventListener("pointermove", e => { const r = card.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height; card.style.setProperty("--mx", (mx * 100).toFixed(1) + "%"); card.style.setProperty("--my", (my * 100).toFixed(1) + "%"); if (card.classList.contains("dragging")) return; card.style.setProperty("--ry", ((mx - .5) * 7).toFixed(2) + "deg"); card.style.setProperty("--rx", ((.5 - my) * 6).toFixed(2) + "deg"); card.classList.add("glare");
    if (lp && start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 8) { clearTimeout(lp); lp = null; } });
  const rest = () => { card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg"); card.classList.remove("glare"); clearTimeout(lp); lp = null; };
  card.addEventListener("pointerleave", rest); card.addEventListener("pointerup", rest); card.addEventListener("pointercancel", rest);
  card.addEventListener("pointerdown", e => { start = [e.clientX, e.clientY]; if (e.target.closest("button")) return; lp = setTimeout(() => { lp = null; liftCard(card); }, 430); }); }
function liftCard(card) { const s = G.card && shopById2(G.card.id); if (!s) return; vib([8, 30, 14]); card.classList.add("lifted"); $("#roam").classList.add("p-lift");
  const r = card.getBoundingClientRect(), pr = $("#phone").getBoundingClientRect(), sc = pr.width / 393, top = (r.top - pr.top) / sc;
  const m = document.createElement("div"); m.className = "gctx-host"; m.innerHTML = `<div class="gctx-dim" data-a="ctx-x"></div><div class="gctx glass" style="bottom:${852 - top + 12}px">
    <button data-a="route" data-id="${s.id}">${i3("compass", 24)}<span>路线</span><small>${walkMin(dm(s))} 分钟</small></button>
    <button data-a="ctx-share" data-id="${s.id}">${i3("framed_picture", 24)}<span>分享地契</span><small>生成图片</small></button>
    <button data-a="ctx-want" data-id="${s.id}">${i3("round_pushpin", 24)}<span>${s._want ? "取消想去" : "标记想去"}</span><small>地图上留个记号</small></button></div>`;
  $("#ovl").appendChild(m); m.querySelectorAll(".gctx button").forEach((b, i) => b.animate && b.animate([{ transform: "translateY(16px) scale(.9)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: EZ.bouncyMs, delay: 40 + i * 55, easing: EZ.bouncy, fill: "backwards" })); }
function unlift() { $$("#ovl .gctx-host").forEach(n => n.remove()); $("#ovl .gcard")?.classList.remove("lifted"); $("#roam").classList.remove("p-lift"); }
document.addEventListener("click", e => { const el = e.target.closest("#phone [data-a]"); if (!el) return; const a = el.dataset.a;
  if (a === "ctx-x") { e.stopImmediatePropagation(); return unlift(); }
  if (a === "ctx-share") { e.stopImmediatePropagation(); unlift(); return toast("地契图已生成 · 原型未接分享"); }
  if (a === "ctx-want") { e.stopImmediatePropagation(); const s = shopById2(el.dataset.id); s._want = !s._want; unlift(); vib(10); return toast(s._want ? `已标记想去 · ${s.name}` : "已取消"); }
  if ($("#ovl .gctx-host")) unlift(); }, true);

/* springy press on every button: squash on down, overshoot on release */
document.addEventListener("pointerdown", e => { const b = e.target.closest("#phone button, #phone [role=button]"); if (!b || !b.animate) return; b._press = b.animate([{ transform: "scale(1)" }, { transform: "scale(.93)" }], { duration: 120, easing: "ease-out", fill: "forwards" });
  const up = () => { b._press?.cancel(); b.animate([{ transform: "scale(.93)" }, { transform: "scale(1.05)", offset: .45 }, { transform: "scale(.99)", offset: .75 }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" }); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true); };
  window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true); }, true);

/* numbers count up when a card arrives */
function countUp(root) { (root || document).querySelectorAll(".gc-chip b.num, .gstats b").forEach((b, i) => { const m = b.textContent.match(/^([^\d]*)(\d+)(.*)$/); if (!m || b._counted) return; b._counted = true; const n = +m[2], t0 = performance.now() + 140 + i * 60, dur = 650;
  const f = t => { const q = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - Math.pow(1 - q, 3); b.textContent = m[1] + Math.round(n * e) + m[3]; if (q < 1) requestAnimationFrame(f); }; b.textContent = m[1] + "0" + m[3]; requestAnimationFrame(f); }); }
const _render14b = render; render = function () { const had = $("#ovl .gcard")?.dataset.id, hadSheet = $("#ovl .psheet:not(.still)"); _render14b(); const card = $("#ovl .gcard"); if (card) { bindCardFeel(card); if (card.dataset.id !== had) countUp(card); } const sh = $("#ovl .psheet:not(.still)"); if (sh && sh !== hadSheet) countUp(sh); };

/* reward moment (CRED-style): shockwave ring, colour flash, particles that rush in then burst */
const _celebrate14 = celebrate; celebrate = function (icon, n = 14) { _celebrate14(icon, n); const el = $("#phone .gcele"); if (!el) return; const col = { money_bag: "#F6C544", coin: "#F6C544", crown: "#F6C544", glowing_star: "#A78BFA", triangular_flag: "#2EC4B6", chart_increasing: "#2EC4B6" }[icon] || "#F6C544";
  el.style.setProperty("--cc", col); el.insertAdjacentHTML("afterbegin", `<span class="gflash"></span><span class="gring"></span><span class="gring r2"></span>` + Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return `<span class="gin" style="--x:${Math.cos(a) * 210}px;--y:${Math.sin(a) * 260}px;animation-delay:${i * 18}ms"></span>`; }).join("")); };
