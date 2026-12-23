/* 地图走一遍。【map】底和线由 LAND 画，这里只管：站点摆进屏幕、曲线、走路、刷亮、邮票弹出来、收拢。
   结尾那一摞按 FIN.pile 摆，纪念卡从那儿接 */
const MAP = (() => {
  /* 米 → 屏幕：不变形，居中；特别扁或特别长的路线最多拉 1.35 倍。挨得太近的站推开 */
  const place = (s, W, H) => { const B = {l: 44, r: W - 44, t: Math.max(150, H * .185), b: H - 196}, xs = s.map(q => q.x), ys = s.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = Math.max(1, x1 - x0), h0 = Math.max(1, y1 - y0), kx = (B.r - B.l) / w, ky = (B.b - B.t) / h0, k = Math.min(kx, ky), sx = Math.min(kx, k * 1.35), sy = Math.min(ky, k * 1.35), p = s.map(q => ({x: (B.l + B.r) / 2 + (q.x - (x0 + x1) / 2) * sx, y: (B.t + B.b) / 2 + (q.y - (y0 + y1) / 2) * sy})), D = Math.min(54, 420 / s.length);
    for (let n = 0; n < 60; n++) for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { let dx = p[j].x - p[i].x, dy = p[j].y - p[i].y, d = Math.hypot(dx, dy); if (d >= D) continue; if (d < .01) { dx = Math.cos(i * 2.4); dy = Math.sin(i * 2.4); d = 1; } const m = (D - d) / 2 / d * .6; p[i].x -= dx * m; p[i].y -= dy * m; p[j].x += dx * m; p[j].y += dy * m; } p.forEach(q => { q.x = clamp(q.x, B.l, B.r); q.y = clamp(q.y, B.t, B.b); }); return p; };
  /* 过每个站的平滑曲线（向心 Catmull-Rom，不打结），每 2 像素一个点 */
  const curve = s => { const f = [], P = i => s[i] || (i < 0 ? {x: 2 * s[0].x - s[1].x, y: 2 * s[0].y - s[1].y} : {x: 2 * s[s.length - 1].x - s[s.length - 2].x, y: 2 * s[s.length - 1].y - s[s.length - 2].y}), at = [0]; let last = s[0], acc = 0; f.push({x: last.x, y: last.y}); for (let i = 0; i < s.length - 1; i++) { const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), K = (p, q) => Math.max(1e-3, Math.pow(Math.hypot(q.x - p.x, q.y - p.y), .5)), t1 = K(a, b), t2 = t1 + K(b, c), t3 = t2 + K(c, d), L = (p, q, u, v, t) => ({x: (p.x * (v - t) + q.x * (t - u)) / (v - u), y: (p.y * (v - t) + q.y * (t - u)) / (v - u)}); for (let k = 1; k <= 240; k++) { const t = t1 + (t2 - t1) * k / 240, A1 = L(a, b, 0, t1, t), A2 = L(b, c, t1, t2, t), A3 = L(c, d, t2, t3, t), q = L(L(A1, A2, 0, t2, t), L(A2, A3, t1, t3, t), t1, t2, t); let l = Math.hypot(q.x - last.x, q.y - last.y); while (acc + l >= 2) { const u = (2 - acc) / l; last = {x: last.x + (q.x - last.x) * u, y: last.y + (q.y - last.y) * u}; f.push(last); l = Math.hypot(q.x - last.x, q.y - last.y); acc = 0; } acc += l; last = q; } at.push(f.length - 1); } return {pts: f, at}; };
  /* 邮票摆哪儿：每张在站点四周试很多个位置，压到路、别的站、别的邮票、宠物走过的地方、出界都扣分，来回调几遍 */
  const lay = (s, pts, box, W, H, seed) => { const r = rng(seed + 77), way = pts.filter((_, i) => i % 6 === 0), out = [], [w, hh] = box, cost = (i, x, y) => { let c = 0; const l = x - w / 2, t = y - hh / 2, R = x + w / 2, b = y + hh / 2, o = (d, m) => { if (d > 0) c += m * d; }; o(10 - l, 60); o(R - W + 10, 60); o((x > W - 130 ? 106 : 72) - t, 60); o(b - H + 156, 60); for (const p of way) { const dx = Math.max(l - p.x, p.x - R, 0), dy = Math.max(t - p.y, p.y - b, 0), d = Math.hypot(dx, dy); if (d < 9) c += 14 + (9 - d) * 3; const py = Math.max(t - p.y + 26, p.y - 26 - b, 0) - 22; if (dx < 14 && py <= 0) c += 2.2; } { const ox = Math.min(R, s[i].x + 22) - Math.max(l, s[i].x - 22), oy = Math.min(b, s[i].y + 6) - Math.max(t, s[i].y - 48); if (ox > 0 && oy > 0) c += 30 + Math.min(ox, oy) * 5; } s.forEach((q, j) => { const dx = Math.max(l - q.x, q.x - R, 0), dy = Math.max(t - q.y, q.y - b, 0), d = Math.hypot(dx, dy); if (d < 13) c += 40 + (13 - d) * 9; if (j !== i && Math.hypot(q.x - x, q.y - y) < Math.hypot(s[i].x - x, s[i].y - y)) c += 26; }); out.forEach((q, j) => { if (j === i || !q) return; const ox = w + 9 - Math.abs(q.x - x), oy = hh + 9 - Math.abs(q.y - y); if (ox > 0 && oy > 0) c += 60 + Math.min(ox, oy) * 12; }); return c + Math.hypot(s[i].x - x, s[i].y - y) * .28; };
    for (let n = 0; n < 5; n++) s.forEach((q, i) => { let best = null; for (let a = 0; a < 32; a++) for (const d of [50, 58, 68, 80, 94, 110]) { const x = q.x + Math.cos(a / 32 * 6.2832) * d * .92, y = q.y + Math.sin(a / 32 * 6.2832) * d * 1.04, c = cost(i, x, y); if (!best || c < best.c) best = {x, y, c}; } out[i] = best; }); out.forEach(o => { o.rz = (r() < .5 ? -1 : 1) * (2.5 + r() * 5); }); return out; };
  
/* 站点记号和那道亮的通用样子 */
  const plain = {
    node(on) { const C = LAND.kit.col(), e = h('canvas', {width: 108, height: 108}), x = e.getContext('2d'); x.scale(3, 3); x.beginPath(); x.arc(18, 18, 6, 0, 7); x.fillStyle = LAND.kit.css(on ? C.acc : C.bg); x.fill(); x.lineWidth = 2; x.strokeStyle = LAND.kit.css(C.ink); x.stroke(); return e; },
    glow(x, p, a, b) { const C = LAND.kit.col(), c = LAND.kit.mx(C.acc, [255, 255, 255], .7), N = 8; x.lineCap = 'round'; for (let k = 0; k < N; k++) { const i = Math.round(a + (b - a) * k / N), j = Math.round(a + (b - a) * (k + 1) / N); x.strokeStyle = LAND.kit.css(c, (k + 1) / N); x.lineWidth = 1.5 + 2.5 * k / N; x.beginPath(); for (let q = Math.max(0, i); q <= j && q < p.length; q++) q === Math.max(0, i) ? x.moveTo(p[q].x, p[q].y) : x.lineTo(p[q].x, p[q].y); x.stroke(); } }
  };
  return {place, curve, lay, plain};
})();

FIN.scene('map', {async build(r, T, c) {
  const {seg, E, mix, put} = FIN, {W, H} = c, n = T.stops.length, dpr = Math.min(2, 1365 / H), S0 = MAP.place(T.stops, W, H), {pts, at} = MAP.curve(S0), view = {W, H, dpr, pts, stops: S0.map((s, i) => ({...s, at: at[i]}))};
  const {base, lit} = await LAND.bake(T, view), cv = () => { const e = h('canvas', {width: base.width, height: base.height}); r.append(e); return e; };
  const G = cv(), gx = G.getContext('2d'), Fd = h('div', {class: 'map-f'}); r.append(Fd); const L = cv(), lx = L.getContext('2d'); gx.drawImage(base, 0, 0); lx.scale(dpr, dpr);
  const [dh, dx] = LAND.kit.sheet(view); LAND.dash(dx, T.look, pts);
  /* 站点 */
  const own = LAND.of[T.look] || {}, mk = own.node ? own.node.bind(own) : MAP.plain.node, glow = own.glow ? own.glow.bind(own) : MAP.plain.glow;
  const nodes = S0.map((s, i) => { const a = mk(false, i), b = mk(true, i), e = h('div', {class: 'map-n'}, a, b); r.append(e); return {e, b, s}; });
  const K = h('div', {class: 'map-k'}); r.append(K);
  /* 邮票：量一下原来多大，缩到约 54×66 */
  const st = T.stops.map((s, i) => { const e = T.stampOf(s.i), sh = h('i'), b = h('div', {class: 'map-s'}, sh, e); r.append(b); return {b, e, sh}; }); let bw = 0, bh = 0; st.forEach(o => { o.w = o.e.offsetWidth || 81; o.h = o.e.offsetHeight || 99; o.k = Math.min(54 / o.w, 66 / o.h); bw = Math.max(bw, o.w * o.k); bh = Math.max(bh, o.h * o.k); });
  const pos = MAP.lay(S0, pts, [bw, bh], W, H, T.seed); st.forEach((o, i) => { Object.assign(o, pos[i]); o.q = FIN.pile(i, n); o.K = Math.min(c.hand.stack.w / o.w, c.hand.stack.h / o.h); o.b.style.cssText = `width:${o.w}px;height:${o.h}px;margin:${-o.h / 2}px 0 0 ${-o.w / 2}px`; o.sh.style.cssText = `left:5px;top:5px;width:${o.w - 10}px;height:${(T.look === 'stardust' ? o.w : o.h) - 10}px`; });
  /* 宠物 */
  await FIN.petReady(['walkr', 'walks', 'walkb', 'walkf', 'idle', 'cheer']); const pc = h('canvas', {width: 480, height: 508}), pet = h('div', {class: 'map-p'}, h('i'), pc); FIN.pet(pc, 'idle', 0); if (pc._f == null) { pet.textContent = ''; pet.append(h('b')); } r.append(pet);
  /* 站名一行 + 走到第几站 */
  const y = H - 140, cnt = h('div', {class: 'map-c'}); cnt.style.top = y + 'px'; r.append(cnt); cnt.textContent = `${n} / ${n}`; const room = W - 52 - cnt.offsetWidth - 16, nm = T.stops.map(s => { const e = h('div', {class: 'map-w', text: s.name}); e.style.top = y + 'px'; e.style.fontSize = '31px'; r.append(e); const w = e.offsetWidth; if (w > room) e.style.fontSize = Math.max(17, Math.floor(31 * room / w)) + 'px'; return e; });

  /* ---------- 时间表：每站到、每站走 ---------- */
  let ta, tl, D0 = 0; const TAIL = 900, times = D => { if (D === D0) return; D0 = D; const A = 420, B = D - TAIL - 160, dw = Math.min(170, (B - A) / n * .32), len = at.slice(1).map((q, i) => Math.pow(q - at[i], .6)), sum = len.reduce((a, b) => a + b, 0), go = B - A - dw * n; let t = A; ta = [t]; tl = [t += dw]; len.forEach(l => { ta.push(t += go * l / sum); tl.push(t += dw); }); };
  const head = t => { if (t <= tl[0]) return {i: 0, f: 0, go: 0}; for (let i = 1; i < n; i++) if (t < tl[i]) { const u = clamp((t - tl[i - 1]) / (ta[i] - tl[i - 1]), 0, 1), e = mix(u, u * u * (3 - 2 * u), .75); return {i: u >= 1 ? i : i - 1, f: mix(at[i - 1], at[i], e), go: u < 1 ? 1 : 0}; } return {i: n - 1, f: pts.length - 1, go: 0}; };

  /* ---------- 走过的地方刷亮：一笔一笔的湿刷子，按固定步长补；往回拨就从头来 ---------- */
  const RB = 62, bs = Math.round(RB * 2 * dpr), br = (() => { const N = LAND.kit.noise(T.seed + 5), e = h('canvas', {width: bs, height: bs}), x = e.getContext('2d'), m = x.createImageData(bs, bs); for (let j = 0, i = 3; j < bs; j++) for (let q = 0; q < bs; q++, i += 4) { const u = q / bs * 2 - 1, v = j / bs * 2 - 1, d = Math.hypot(u, v) + (N.fbm(u * 3 + 9, v * 3 + 9) - .5) * .55; m.data[i] = clamp((.86 - d) / .36, 0, 1) * 120; } x.putImageData(m, 0, 0); return e; })(), tmp = h('canvas', {width: bs, height: bs}), tx = tmp.getContext('2d');
  const dabs = []; for (let i = 0; i < pts.length; i += 6) dabs.push({n: i, x: pts[i].x, y: pts[i].y}); let done = 0;
  const paint = f => { let to = 0; while (to < dabs.length && dabs[to].n <= f + 4) to++; if (f <= 0) to = 0; if (to < done) { gx.globalCompositeOperation = 'source-over'; gx.drawImage(base, 0, 0); done = 0; } for (; done < to; done++) { const d = dabs[done], X = Math.round((d.x - RB) * dpr), Y = Math.round((d.y - RB) * dpr); tx.globalCompositeOperation = 'copy'; tx.drawImage(br, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.drawImage(lit, -X, -Y); gx.drawImage(tmp, X, Y); } };
  let lf = -1, lg = -1; const ink = (f, g, t) => { if (f === lf && g === lg) return; lf = f; lg = g; lx.clearRect(0, 0, W, H); lx.drawImage(dh, 0, 0, W, H); LAND.line(lx, T.look, pts, f + 1, t); if (g > 0 && g < 1) { const b = g * pts.length * 1.3; glow(lx, pts, b - pts.length * .3, b); } };

  const s = {dark: false, frame(t, D) {
    const rm = c.rm; if (rm) { times(9e3); } else times(D); const T1 = D - TAIL, q = rm ? 9e3 - TAIL - 1 : t, tail = rm ? 0 : t - T1, hd = head(q);
    r.style.opacity = rm ? Math.min(seg(t, 0, 260), 1).toFixed(3) : seg(t, 0, 300, E.out2).toFixed(3);
    paint(hd.f); ink(hd.f, seg(tail, 0, 420), t);
    /* 地图暗下去 */
    const dk = rm ? seg(t, D - 260, D) : seg(tail, 260, 860, E.io); K.style.opacity = dk.toFixed(3); s.dark = dk > .5;
    /* 站点：先一个个落上去，走到时点亮，跳一下 */
    nodes.forEach((o, i) => { const a = seg(q, 90 + i * 34, 330 + i * 34, E.back), b = q - ta[i], on = b >= 0, j = on ? Math.sin(Math.min(1, b / 340) * Math.PI) * .55 : 0; put(o.e, {x: o.s.x, y: o.s.y, s: a * (1 + j), o: a > 0 ? 1 : 0}); o.b.style.opacity = on ? 1 : 0; });
    /* 宠物：走的方向决定用哪一面 */
    const f0 = Math.floor(hd.f), p = pts[f0], p1 = pts[Math.min(pts.length - 1, f0 + 1)], u = hd.f - f0, a = pts[Math.max(0, f0 - 9)], b = pts[Math.min(pts.length - 1, f0 + 9)], vx = b.x - a.x, vy = b.y - a.y; const act = !hd.go ? (hd.i === n - 1 && q > ta[n - 1] ? 'cheer' : 'idle') : Math.abs(vx) > Math.abs(vy) * .62 ? (vx > 0 ? 'walkr' : 'walks') : vy > 0 ? 'walkf' : 'walkb'; if (pc.parentNode) FIN.pet(pc, act, act === 'cheer' ? q - ta[n - 1] : q);
    put(pet, {x: mix(p.x, p1.x, u), y: mix(p.y, p1.y, u) - (hd.go ? Math.abs(Math.sin(q / 95)) * 1.6 : 0), s: seg(q, 240, 520, E.back), o: rm ? 1 - dk : seg(q, 240, 300) * (1 - seg(tail, 180, 420))});
    /* 邮票：从站点弹出来，落在旁边；最后一张张飞拢 */
    const FL = 400, gap = n > 1 ? (TAIL - 170 - FL) / (n - 1) : 0; st.forEach((o, i) => { const v = q - ta[i] - 40; if (v < 0) { if (o.on !== 0) { o.b.style.opacity = 0; o.on = 0; } return; } o.on = 1; const e = E.spring(clamp(v / 620, 0, 1), 6.5, 11), m = E.out3(clamp(v / 420, 0, 1)), k = tail - 150 - i * gap, g = seg(k, 0, FL, E.io), sw = Math.sin(g * Math.PI); put(o.b, {x: mix(mix(S0[i].x, o.x, m), c.hand.stack.x + o.q.x, g) + sw * (o.x < W / 2 ? -14 : 14), y: mix(mix(S0[i].y, o.y, m) - Math.sin(m * Math.PI) * 16, c.hand.stack.y + o.q.y, g) - sw * 20, rz: mix(mix(o.rz * 4, o.rz, e), o.q.rz, g), s: mix(o.k * mix(.15, 1, e), o.K, g), o: Math.min(1, v / 90) * (rm ? 1 - dk : 1)}); });
    /* 站名：旧的往上淡出，新的从下面清楚起来 */
    const bye = rm ? 1 - dk : 1 - seg(tail, 160, 460); let cur = 0; for (let i = 0; i < n; i++) if (q >= ta[i] - 90) cur = i; nm.forEach((e, i) => { const x = q - ta[i] + 90, z = i < n - 1 ? q - ta[i + 1] + 90 : -99; if (x < 0 || z > 200) { if (e._o !== 0) { e.style.opacity = 0; e._o = 0; } return; } e._o = 1; const g = E.out3(clamp(x / 340, 0, 1)), k = clamp((z + 60) / 130, 0, 1); e.style.filter = g < 1 ? `blur(${((1 - g) * 7).toFixed(1)}px)` : 'none'; put(e, {y: (1 - g) * 15 - k * 13, o: g * g * (1 - k) * bye}); });
    const tx1 = `${cur + 1} / ${n}`; if (cnt._t !== tx1) cnt.textContent = cnt._t = tx1; cnt.style.opacity = (seg(q, 320, 520) * bye).toFixed(3);
  }}; return s;
}});
