/* ===== island.js — iPhone build only: turn-by-turn navigation lives in the Dynamic Island (reference: Sean Galt's
   Dynamic Island navigation concept). Compact = turn arrow + distance in blue. Tap = the pill grows on a spring into a
   350 × 190 card: arrow tile, distance + instruction, street, minutes and stop badges, a tilted heading-up route map,
   and a thin progress stroke running round the island's outline. It stays open until it is tapped again, the handle
   is tapped, or anything outside it is tapped. Short in-theme messages surface here too (islandNotify).
   The mini-program build gets none of this and keeps its compass. ===== */
/* islandNotify({title, sub?, tile?, color?, ms?}) → true when the island took the message; false in the mini-program
   (the caller then shows its own on-page banner) */
function islandNotify(o) { return false; }
(() => {
  if (!P.app) return;
  const WC = 196, HC = 36, WX = 350, HX = 190, RX = 44;                   /* compact pill → expanded card */
  const WM = 300, HM = 64, EX = 36;                                       /* message pill; extra card height for a message row */
  const PW = 520, PH = 240, TP = 66, AHEAD = 60, TILT = 50, PD = 300;     /* map plane, player anchor, camera (matches island.css) */
  const SIN = Math.sin(TILT * Math.PI / 180), CEN = PH / 2 - TP, DOT = 24;
  const ARW = {
    s: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5M6 11l6-6 6 6"/></svg>',
    r: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 20v-6.5A4.5 4.5 0 0 1 11.5 9H19M14.5 4.5L19 9l-4.5 4.5"/></svg>',
    l: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 20v-6.5A4.5 4.5 0 0 0 12.5 9H5M9.5 4.5L5 9l4.5 4.5"/></svg>',
    e: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2" fill="currentColor" stroke="none"/></svg>',
  };
  const rm = () => typeof RM !== 'undefined' && RM.matches;
  const setT = (n, v) => { if (n.textContent !== v) n.textContent = v; };
  const setArw = (n, t) => { if (n._t !== t) { n._t = t; n.innerHTML = ARW[t]; } };
  const fmtM = m => m >= 1000 ? (m / 1000).toFixed(1) + ' 公里' : m + ' 米';
  const nice = m => m >= 100 ? Math.round(m / 10) * 10 : m >= 30 ? Math.round(m / 5) * 5 : Math.round(m);
  const _set = DI.set, _off = DI.off;
  let d = null, ui = null;                       /* #di and the nodes built inside it */
  let chScr = null, navOn = false, open = false; /* the chapter screen being navigated; compact nav showing; card open */
  let iv = 0, raf = 0, lastT = 0, last = ['', ''], walkM = null, cur = null, tgt = null;
  /* shape springs: q = pill → map card, n = pill → message pill, e = room for a message row inside the card */
  const sp = {q: {x: 0, y: 0}, n: {x: 0, y: 0}, e: {x: 0, y: 0}}, gens = {q: 0, n: 0, e: 0};
  const queue = []; let msg = null, msgT = 0;

  /* ---------- DOM (built once, inside the existing #di) ---------- */
  function note(cls) {
    const tile = h('i', {class: 'isl-n__tile', 'aria-hidden': 'true'}), title = h('b'), sub = h('span');
    return {el: h('div', {class: cls}, tile, h('div', {class: 'isl-n__tx', 'aria-live': 'polite'}, title, sub)), tile, title, sub};
  }
  function ensure() {
    const el = $('#di'); if (!el) return false; if (el === d) return true; d = el;
    const c = h('div', {class: 'isl-c', 'aria-hidden': 'true'}, h('i', {class: 'isl-c__a'}), h('span', {class: 'isl-c__t'}));
    const tile = h('div', {class: 'isl-tile'}), big = h('b', {class: 'isl-big'}), turn = h('span', {class: 'isl-turn'}), street = h('div', {class: 'isl-st'});
    const min = h('b'), no = h('b'), name = h('span', {class: 'isl-name'}), left = h('span', {class: 'isl-left'});
    const dpr = Math.min(2, devicePixelRatio || 1), cv = h('canvas', {class: 'isl-cv', width: PW * dpr, height: PH * dpr});
    const pin = h('div', {class: 'isl-pin'}, h('b')), ring = h('i', {class: 'isl-ring'}), row = note('isl-n isl-row'), pill = note('isl-n isl-msg');
    const card = h('div', {class: 'isl-card', hidden: true}, row.el,
      h('div', {class: 'isl-top'}, tile, h('div', {class: 'isl-main'}, h('div', {class: 'isl-line'}, big, turn), street),
        h('div', {class: 'isl-bdg isl-bdg--min'}, min, h('span', {text: '分钟'})), h('div', {class: 'isl-bdg'}, no, h('span', {text: '站'}))),
      h('div', {class: 'isl-map'}, h('div', {class: 'isl-plane'}, cv, ring, pin), h('div', {class: 'isl-foot'}, name, left)),
      h('button', {class: 'isl-x', type: 'button', 'aria-label': '收起导航'}));
    const edge = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); edge.setAttribute('class', 'isl-edge'); edge.setAttribute('aria-hidden', 'true');
    edge.innerHTML = '<path class="isl-edge__t"/><path class="isl-edge__g" pathLength="1"/><path class="isl-edge__p" pathLength="1"/>';
    d.append(c, pill.el, card, edge);
    d.setAttribute('role', 'button'); d.tabIndex = 0; d.setAttribute('aria-expanded', 'false');
    d.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === d) { e.preventDefault(); DI.toggle(); } });
    ui = {c, cA: c.firstChild, cT: c.lastChild, card, tile, big, turn, street, min, no, name, left, cv, ctx: cv.getContext('2d'), dpr, pin, ring, row, pill, edge, paths: [...edge.children], cs: ''};
    return true;
  }

  /* ---------- what to show: the leg from the last finished stop to the next one, at the reading (or walking) progress ---------- */
  function leg() {
    if (!S || S.inEnding || !chScr || SCR !== chScr || !chScr.isConnected) return null;
    const st = S.next(); if (!st || st.ci !== S.ci) return null;
    let p = S._readP || 0; if (walkM != null && st.m) p = 1 - walkM / st.m;
    return {st, p: clamp(p, 0, 1)};
  }
  function model() {
    const g = leg(); if (!g) return null;
    const st = g.st, p = g.p, L = cityLayout(S.g), left = Math.max(0, Math.round(st.m * (1 - p)));
    let gd = null; try { gd = guidance(L, p); } catch (e) {}
    if (!gd) gd = {turn: '到达', street: '前方', toTurn: left, left};
    const arrived = left <= 20, a = routeDist(L, S.si), b = routeDist(L, S.si + 1), dist = lerp(a, b, clamp(p, 0, .96));
    let t = arrived ? 'e' : gd.turn === '左转' ? 'l' : gd.turn === '右转' ? 'r' : gd.turn === '直行' ? 's' : 'e';
    /* the side comes from the line the map draws: at a real corner the route's own bend decides left or right, so the
       arrow can never disagree with the map under it (the baked step data names the wrong side on a few corners) */
    if (t !== 'e') { const dT = dist + gd.toTurn / (L.real ? L.mpp : .5), h0 = routePos(L, Math.max(0, dT - 30)).ang, h1 = routePos(L, Math.min(L.cum[L.cum.length - 1], dT + 30)).ang, bend = Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0));
      if (Math.abs(bend) > .5) t = bend > 0 ? 'r' : 'l'; }
    const side = {l: '左转', r: '右转', s: '直行'}[t];
    /* the HUD, the stop cards and walk mode all count the leg in st.m metres; the turn distance is put on that same scale */
    const to = t === 'e' ? left : Math.min(left, nice(left * gd.toTurn / Math.max(1, gd.left)));
    const now = !arrived && t !== 'e' && to < 10, known = gd.street && gd.street !== '前方';
    return {st, p, L, t, left, arrived,
      short: arrived ? '到了' : now ? '现在' : fmtM(to),
      turn: arrived ? '' : t === 'e' ? '后到达' : now ? side : '后' + side,
      street: arrived ? '目的地就在附近' : t === 'e' ? (known ? '沿 ' + gd.street : '沿当前道路') : (known ? '进入 ' + gd.street : '前方路口'),
      mins: arrived ? 0 : Math.max(1, Math.ceil(st.min * (1 - p))),
      key: S.g.id + ':' + S.si, dist, end: b, stop: L.stopPts[Math.min(S.si + 1, L.stopPts.length - 1)]};
  }
  function paint() {
    const m = model(); if (!m) return false;
    const cs = m.t + m.short;
    if (cs !== ui.cs) { ui.cs = cs; setArw(ui.cA, m.t); setT(ui.cT, m.short); }
    const label = '导航：' + (m.arrived ? '到了，' : m.short + m.turn + '，') + '下一站 ' + m.st.n.name + (open ? '。点按收起' : '。点按展开');
    if (d.getAttribute('aria-label') !== label) d.setAttribute('aria-label', label);
    if (!open) return true;
    setArw(ui.tile, m.t); setT(ui.big, m.short); setT(ui.turn, m.turn); setT(ui.street, m.street);
    setT(ui.min, String(m.mins)); setT(ui.no, (m.st.i + 1) + '/' + S.stops.length);
    setT(ui.name, '第 ' + (m.st.i + 1) + ' 站 · ' + m.st.n.name); setT(ui.left, m.arrived ? '已到达' : '剩 ' + fmtM(m.left));
    setT(ui.pin.firstChild, String(m.st.i + 1));
    const da = m.p.toFixed(3) + ' 1';   /* a zero-length dash with round caps would leave a dot at the start */
    if (ui.da !== da) { ui.da = da; ui.paths[1].style.strokeDasharray = ui.paths[2].style.strokeDasharray = da; ui.paths[1].style.visibility = ui.paths[2].style.visibility = m.p < .004 ? 'hidden' : ''; }
    const moved = !tgt || tgt.key !== m.key || Math.abs(tgt.d - m.dist) > .2;
    tgt = {key: m.key, d: m.dist, end: m.end, L: m.L, stop: m.stop};
    if (moved) kick();
    return true;
  }
  function tick() {
    if (!d || !d.isConnected) { clearInterval(iv); iv = 0; return; }
    if (walkM != null && !$('.walk:not(.out)', ph())) walkM = null;
    if (!paint()) { leaveNav(); if (S) _set.call(DI, last[0], last[1]); }
  }
  function enterNav() { navOn = true; d.classList.add('isl-nav'); ui.cs = ''; paint(); if (!iv) iv = setInterval(tick, 400); }
  function leaveNav() { navOn = false; shut(); d.classList.remove('isl-nav'); clearInterval(iv); iv = 0; }
  function sync() { if (!ensure()) return; if (leg()) { if (!navOn) enterNav(); else paint(); } else if (navOn) { leaveNav(); if (S) _set.call(DI, last[0], last[1]); } }

  /* ---------- the map: one canvas drawn heading-up, laid back with CSS 3D; redrawn only while it is moving ---------- */
  /* which way the line is going, taken a little ahead so a stray first segment cannot spin the view; the turn itself is eased in mapStep */
  function heading(L, dist, ahead) { const a = routePos(L, dist), b = routePos(L, Math.min(dist + (ahead || 26), L.cum[L.cum.length - 1])); return Math.hypot(b.x - a.x, b.y - a.y) < 1 ? a.ang : Math.atan2(b.y - a.y, b.x - a.x); }
  function zoomFor(L, dist, stop) { const p = routePos(L, dist); return clamp(AHEAD / Math.max(1, Math.hypot(stop.x - p.x, stop.y - p.y)), .5, 1.15); }
  function kick() { if (open && !raf) { lastT = performance.now(); raf = requestAnimationFrame(mapStep); } }
  function mapStep(now) {
    raf = 0; if (!open || !tgt || !ui.cv.isConnected) return;
    const L = tgt.L, dt = clamp((now - lastT) / 1000, 0, .1); lastT = now; let moving = false;
    if (!cur || cur.key !== tgt.key || rm()) cur = {key: tgt.key, d: tgt.d, rot: -Math.PI / 2 - heading(L, tgt.d), s: zoomFor(L, tgt.d, tgt.stop)};
    else { const f = 1 - Math.exp(-dt * 7); cur.d += (tgt.d - cur.d) * f;
      let dr = -Math.PI / 2 - heading(L, cur.d) - cur.rot; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); cur.rot += dr * f;
      const ds = zoomFor(L, cur.d, tgt.stop) - cur.s; cur.s += ds * f;
      moving = Math.abs(tgt.d - cur.d) > .3 || Math.abs(dr) > .004 || Math.abs(ds) > .004; }
    drawMap(L);
    if (moving) raf = requestAnimationFrame(mapStep);
  }
  function drawMap(L) {
    const ctx = ui.ctx, s = cur.s, pos = routePos(L, cur.d), ang = -cur.rot - Math.PI / 2;
    const view = {x: pos.x + Math.cos(ang) * CEN / s, y: pos.y + Math.sin(ang) * CEN / s, s, rot: cur.rot};
    const world = () => { ctx.translate(PW / 2, PH / 2); ctx.rotate(view.rot); ctx.scale(s, s); ctx.translate(-view.x, -view.y); };
    ctx.setTransform(ui.dpr, 0, 0, ui.dpr, 0, 0); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = MAPKIND.dark.bg; ctx.fillRect(0, 0, PW, PH);
    ctx.save(); world();
    if (L.real) { const im = mapImg(L.id, 'dark'); if (im.complete && im.naturalWidth) ctx.drawImage(im, 0, 0, L.W, L.H); else if (!im._isl) { im._isl = true; im.addEventListener('load', kick, {once: true}); } }
    else drawProcedural(ctx, L, MAPKIND.dark, s);
    ctx.restore();
    /* the island's map is always night-blue, whatever the theme: lift the streets out of the dark base, then tint */
    ctx.globalCompositeOperation = 'color-dodge'; ctx.fillStyle = '#8C8C8C'; ctx.fillRect(0, 0, PW, PH);
    ctx.globalCompositeOperation = 'color'; ctx.fillStyle = '#1B4FB0'; ctx.fillRect(0, 0, PW, PH);
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#93A4D6'; ctx.fillRect(0, 0, PW, PH);
    ctx.globalCompositeOperation = 'source-over';
    /* route: what is still ahead is dotted (faint beyond the next stop); what you have walked is solid and glows */
    ctx.save(); world(); ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(59,155,255,.26)'; ctx.lineWidth = 15 / s; routeLine(ctx, L, cur.d, tgt.end); ctx.stroke();
    ctx.setLineDash([.01, DOT]);
    ctx.lineDashOffset = tgt.end % (DOT + .01); ctx.strokeStyle = 'rgba(130,185,255,.4)'; ctx.lineWidth = 6 / s; routeLine(ctx, L, tgt.end, 1e9); ctx.stroke();
    ctx.lineDashOffset = cur.d % (DOT + .01); ctx.strokeStyle = '#A9D6FF'; ctx.lineWidth = 9 / s; routeLine(ctx, L, cur.d, tgt.end); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    if (cur.d > 1) { ctx.shadowColor = '#2F8CFF'; ctx.shadowBlur = 16 * ui.dpr; ctx.strokeStyle = '#1F74E8'; ctx.lineWidth = 12 / s; routeLine(ctx, L, 0, cur.d); ctx.stroke();
      ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#6DB9FF'; ctx.lineWidth = 5.5 / s; routeLine(ctx, L, 0, cur.d); ctx.stroke(); }
    ctx.restore();
    /* you: an orange heading arrow lying on the map (drawn long, the tilt shortens it) */
    const ax = PW / 2, ay = PH - TP;
    ctx.save(); ctx.translate(ax, ay); ctx.fillStyle = 'rgba(255,159,10,.22)'; ctx.beginPath(); ctx.arc(0, 0, 23, 0, 6.29); ctx.fill();
    ctx.rotate(heading(L, cur.d, 12) + cur.rot + Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, -23); ctx.lineTo(13.5, 16); ctx.lineTo(0, 8); ctx.lineTo(-13.5, 16); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 8 * ui.dpr; ctx.fillStyle = '#FF9F0A'; ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
    /* the next stop: an upright pin; when it is too far to be in view it waits at the edge, in its direction */
    const at = toScreen(tgt.stop.x, tgt.stop.y, PW, PH, view), x0 = ax - 170, x1 = ax + 170, y0 = PH - 130, y1 = PH - 8;
    let px = at.x, py = at.y, far = false;
    if (px < x0 || px > x1 || py < y0 || py > y1) { far = true; const dx = px - ax, dy = py - ay; let k = 1;
      if (dx > 0) k = Math.min(k, (x1 - ax) / dx); if (dx < 0) k = Math.min(k, (x0 - ax) / dx); if (dy < 0) k = Math.min(k, (y0 - ay) / dy); if (dy > 0) k = Math.min(k, (y1 - ay) / dy);
      px = ax + dx * k; py = ay + dy * k; }
    const ps = PD / (PD + (PH - py) * SIN), css = `left:${px.toFixed(1)}px;top:${py.toFixed(1)}px;--k:${((far ? .84 : 1) / ps).toFixed(3)}`;
    if (ui.pinCss !== css) { ui.pinCss = css; ui.pin.style.cssText = css; ui.ring.style.cssText = css; ui.pin.classList.toggle('isl-far', far); ui.ring.hidden = far; }
  }

  /* ---------- the shape: every state is a blend of three springs, so they can overlap (a message arriving while the
     card is still closing) without fighting over the island's size ---------- */
  function outline(w, hg, r) {
    const o = 1.5, R = Math.max(0, r - o), x1 = w - o, y1 = hg - o, f = n => n.toFixed(1), arc = `A${f(R)} ${f(R)} 0 0 1 `;
    const p = `M${f(w / 2)} ${o}H${f(x1 - R)}${arc}${f(x1)} ${f(o + R)}V${f(y1 - R)}${arc}${f(x1 - R)} ${f(y1)}H${f(o + R)}${arc}${o} ${f(y1 - R)}V${f(o + R)}${arc}${f(o + R)} ${o}Z`;
    ui.paths.forEach(n => n.setAttribute('d', p));
  }
  function apply() {
    const {q, n, e} = sp, s = d.style, cs = ui.card.style;
    if (!open && !q.x && !q.y && !ui.card.hidden) { ui.card.hidden = true; d.classList.remove('isl-open'); cur = tgt = null; }
    if (!q.x && !q.y && !n.x && !n.y && !e.x && !open && !msg) {   /* at rest as the pill: hand the size back to the stylesheet */
      s.width = s.marginLeft = s.height = s.borderRadius = cs.height = cs.paddingTop = ui.c.style.opacity = ui.edge.style.opacity = ''; d.classList.remove('isl-spr'); return; }
    const wB = d.classList.contains('isl-nav') ? WC : d.classList.contains('is-on') ? 210 : 124;
    const wP = lerp(wB, WM, n.x), hP = Math.max(28, lerp(HC, HM, n.y)), hX = HX + EX * e.x;
    const w = Math.max(HC, lerp(wP, WX, q.x)), hg = Math.max(28, lerp(hP, hX, q.y)), r = Math.min(hg / 2, lerp(hP / 2, RX, clamp(q.y, 0, 1)));
    s.width = w.toFixed(1) + 'px'; s.marginLeft = (-w / 2).toFixed(1) + 'px'; s.height = hg.toFixed(1) + 'px'; s.borderRadius = r.toFixed(1) + 'px';
    cs.height = hX.toFixed(1) + 'px'; cs.paddingTop = (14 + EX * e.x).toFixed(1) + 'px';
    ui.c.style.opacity = clamp(1 - Math.max(q.x, n.x) * 4, 0, 1).toFixed(3); ui.edge.style.opacity = clamp((q.y - .45) / .4, 0, 1).toFixed(3);
    outline(w, hg, r);
  }
  function go(key, to, k, c, instant) {
    const my = ++gens[key]; d.classList.add('isl-spr');
    if (instant || rm()) { sp[key] = {x: to, y: to}; return apply(); }
    spring2({x: sp[key].x, y: sp[key].y}, {x: to, y: to}, k, c, v => { if (my !== gens[key]) return; sp[key] = {x: v.x, y: v.y}; apply(); })
      .then(() => { if (my !== gens[key]) return; sp[key] = {x: to, y: to}; apply(); });
  }
  const covers = () => ph().classList.toggle('isl-exp', open || !!(msg && !msg.row));   /* an open island hides the status bar */
  const outside = e => { if (open && d && !d.contains(e.target)) collapse(); };
  const esc = e => { if (e.key === 'Escape') collapse(); };
  function listen(on) { const f = on ? 'addEventListener' : 'removeEventListener'; document[f]('pointerdown', outside, true); document[f]('keydown', esc, true); }
  function expand() {
    open = true; vibrate(8); ui.card.hidden = false; void ui.card.offsetWidth;   /* shown before the class changes, so the blur-in runs */
    d.classList.add('isl-open', 'isl-show'); d.setAttribute('aria-expanded', 'true'); covers();
    cur = null; tgt = null; paint(); cancelAnimationFrame(raf); raf = 0; mapStep(performance.now());
    listen(true); go('q', 1, 125, 23.5);   /* about 600 ms, eased out, no overshoot; the content clears from a blur a beat later (CSS) */
  }
  function closing() { open = false; cancelAnimationFrame(raf); raf = 0; listen(false); d.classList.remove('isl-show'); d.setAttribute('aria-expanded', 'false'); if (msg && msg.row) endMsg(true); covers(); }
  function collapse() { if (!open) return; closing(); vibrate(6); if (navOn) paint(); go('q', 0, 340, 31); }
  /* straight back to the pill, no motion (the chapter went away, or the island was switched off) */
  function shut() { if (!d || !ui) return; if (open) closing(); go('q', 0, 0, 0, true); }

  /* ---------- messages: a medium pill when the island is compact, a slim row on top of the card when it is open ---------- */
  function fill(v, o) {
    v.tile.hidden = !o.tile; setT(v.tile, o.tile); v.tile.style.background = o.color || ''; v.tile.style.color = '';
    /* dark or light glyph, whichever reads on the tile colour (read back resolved, so theme variables work too) */
    if (o.tile && o.color) { const c = (getComputedStyle(v.tile).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      if (c.length >= 3 && c[3] !== 0) v.tile.style.color = c[0] * .299 + c[1] * .587 + c[2] * .114 > 150 ? '#1b1205' : '#fff'; }
    setT(v.title, o.title); setT(v.sub, o.sub); v.sub.hidden = !o.sub;
  }
  function nextMsg() {
    const o = queue.shift(); if (!o) return; if (!d.isConnected) { queue.length = 0; return; }
    msg = {row: open}; d.classList.add(msg.row ? 'isl-row-on' : 'isl-msg-on'); fill(msg.row ? ui.row : ui.pill, o);
    if (msg.row) go('e', 1, 260, 27); else go('n', 1, 260, 20);
    covers(); msgT = setTimeout(endMsg, o.ms);
  }
  function endMsg(instant) {
    clearTimeout(msgT); if (!msg) return; const row = msg.row; msg = null;
    if (row) { d.classList.remove('isl-row-on'); go('e', 0, 340, 31, instant === true); } else { d.classList.remove('isl-msg-on'); go('n', 0, 340, 31); }
    covers(); if (queue.length) setTimeout(() => { if (!msg) nextMsg(); }, 460);   /* back to the pill first, then the next one grows */
  }
  islandNotify = function (o) {
    if (!o || !o.title || !ensure()) return false;
    queue.push({title: String(o.title), sub: o.sub ? String(o.sub) : '', tile: o.tile ? [...String(o.tile)][0] : '', color: o.color ? String(o.color) : '', ms: Math.max(900, +o.ms || 2600)});
    if (!msg) nextMsg();
    return true;
  };

  /* ---------- the island's API, as the rest of the prototype calls it ---------- */
  DI.set = function (l, r) {
    if (!ensure()) return _set.apply(DI, arguments);
    last = [l, r];
    /* walk mode reports its own progress ("↑ 站名", "86 米"): follow it while the walk screen is up */
    const w = typeof l === 'string' && l.charAt(0) === '↑' && /^(\d+) 米$/.exec(r || ''); if (w) walkM = +w[1];
    if (leg()) { if (!navOn) enterNav(); return; }
    if (navOn) leaveNav();
    _set.call(DI, l, r);
  };
  DI.off = function () { if (ensure()) { if (navOn) leaveNav(); else shut(); } last = ['', '']; walkM = null; _off.call(DI); };
  DI.toggle = function () {
    if (!ensure()) return;
    if (msg && !msg.row) return endMsg();   /* a tap on a message puts it away */
    if (open) return collapse();
    if (!navOn) { if (!leg()) return; enterNav(); }
    expand();
  };
  const _oc = openChapter;
  openChapter = function () {
    const r = _oc.apply(this, arguments);
    chScr = SCR && SCR.querySelector('.rd') ? SCR : null; walkM = null; setTimeout(sync, 60);
    return r;
  };
})();
