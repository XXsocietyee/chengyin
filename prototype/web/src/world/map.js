/* ===== Route map: same world zoomed out. App = 3D toy city; mini-program = flat map ===== */
const MAPLOOK = {
  stardust: {bg: '#070a18', ground: '#0c1026', road: '#1b2350', park: '#10203a', water: '#081634', bt: '#2b3260', bs: '#1c2246', be: '#141a38', edge: 'rgba(169,184,255,.25)', card: 'rgba(18,20,38,.94)', cink: '#f3efe6'},
  paper: {bg: '#e6d9bd', ground: '#eadfc4', road: '#f8f1df', park: '#cdd4ad', water: '#b7cad2', bt: '#f5ead0', bs: '#cdb791', be: '#b9a178', edge: 'rgba(42,31,21,.55)', card: '#fbf6ea', cink: '#2a1f15'},
  survival: {bg: '#151c1b', ground: '#1b2422', road: '#2c3634', park: '#2b4532', water: '#1a3340', bt: '#4b5351', bs: '#353c3b', be: '#2a302f', edge: 'rgba(0,0,0,.3)', card: '#1f2526', cink: '#e9e3d6'},
  cyber: {bg: '#05050a', ground: '#07070e', road: '#141027', park: '#0a181a', water: '#071328', bt: '#141430', bs: '#0d0d1f', be: '#0a0a18', edge: 'rgba(25,240,255,.7)', card: '#0a0a12', cink: '#e8f8ff'},
};
const CELL = 140, ROAD = 28;
class CityMap {
  constructor(host, g, fam, flat) {
    this.g = g; this.fam = fam; this.flat = flat; this.L = MAPLOOK[fam]; this.r = rng(+g.id * 7);
    this.el = h('div', {class: 'map'}); this.el.style.setProperty('--mapbg', this.L.bg);
    this.cam = h('div', {class: 'map__cam'}); this.plane = h('div', {class: 'map__plane'}); this.cam.append(this.plane); this.el.append(this.cam);
    this.el.append(h('div', {class: 'map__shade'}));
    host.append(this.el);
    this.v = {x: 700, y: 700, tilt: 0, rot: 0, s: .5};
    this.layout(); this.paint(); this.buildings(); this.route(); this.apply();
  }
  inter(i, j) { return {x: i * CELL + ROAD / 2, y: j * CELL + ROAD / 2}; }
  layout() { const L = cityLayout(this.g); this.L = L; this.path = L.path; this.stopPts = L.stopPts; this.river = L.river; this.parks = L.parks; }
  inRiver(x, y) { if (!this.river) return false; const c = 1400 - x * .55 - 80; return Math.abs(y - c) < 70; }
  paint() {
    const c = h('canvas', {width: 1400, height: 1400}); const x = c.getContext('2d'), L = this.L;
    x.fillStyle = L.ground; x.fillRect(0, 0, 1400, 1400);
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) { if (this.parks.has(i + ',' + j)) { x.fillStyle = L.park; x.fillRect(i * CELL + ROAD, j * CELL + ROAD, CELL - ROAD, CELL - ROAD); } }
    x.fillStyle = L.road; for (let i = 0; i <= 10; i++) { x.fillRect(i * CELL, 0, ROAD, 1400); x.fillRect(0, i * CELL, 1400, ROAD); }
    if (this.fam === 'cyber') { x.strokeStyle = 'rgba(25,240,255,.18)'; x.lineWidth = 1; for (let i = 0; i <= 10; i++) { x.strokeRect(i * CELL + .5, -1, ROAD, 1402); x.strokeRect(-1, i * CELL + .5, 1402, ROAD); } }
    if (this.fam === 'paper') { x.strokeStyle = 'rgba(42,31,21,.35)'; x.lineWidth = 1.2; for (let i = 0; i <= 10; i++) { x.beginPath(); x.moveTo(i * CELL, 0); x.lineTo(i * CELL, 1400); x.moveTo(i * CELL + ROAD, 0); x.lineTo(i * CELL + ROAD, 1400); x.moveTo(0, i * CELL); x.lineTo(1400, i * CELL); x.moveTo(0, i * CELL + ROAD); x.lineTo(1400, i * CELL + ROAD); x.stroke(); } }
    if (this.river) { x.fillStyle = L.water; x.beginPath(); x.moveTo(0, 1400 - 80 - 70); x.lineTo(1400, 1400 - 80 - 770 - 70); x.lineTo(1400, 1400 - 80 - 770 + 70); x.lineTo(0, 1400 - 80 + 70); x.closePath(); x.fill(); }
    this.plane.append(c);
  }
  buildings() {
    const frag = document.createDocumentFragment(); this.lm = [];
    this.stopPts.forEach((s, k) => { if (!k) return; const b = this.box(s.x + 24, s.y + 24, 40, 40, this.flat ? 6 : 110, 'lm'); this.lm[k] = b; frag.append(b); });
    this.L.blds.forEach(b => { if (this.stopPts.some((s, k) => k && Math.abs(s.x + 44 - (b.x + b.w / 2)) < 46 && Math.abs(s.y + 44 - (b.y + b.d / 2)) < 46)) return; frag.append(this.box(b.x, b.y, b.w, b.d, this.flat ? 3 : b.h)); });
    this.plane.append(frag);
  }
  box(x, y, w, d, hh, cls) {
    const L = this.L; const b = h('div', {class: 'bld' + (cls ? ' ' + cls : '')}); Object.assign(b.style, {left: x + 'px', top: y + 'px', width: w + 'px', height: d + 'px'});
    b.style.setProperty('--h', hh + 'px'); b.style.setProperty('--bt', L.bt); b.style.setProperty('--bs', L.bs); b.style.setProperty('--be', L.be);
    const t = h('i', {class: 't'}); if (this.fam === 'cyber' || this.fam === 'paper') t.style.boxShadow = 'inset 0 0 0 1px ' + L.edge;
    b.append(t); if (!this.flat || cls) b.append(h('i', {class: 's'}), h('i', {class: 'e'}), h('i', {class: 'w'}), h('i', {class: 'n'}));
    return b;
  }
  route() {
    const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 1400 1400');
    const d = this.path.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' ');
    const mk = (stroke, w, dash) => { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', stroke); p.setAttribute('stroke-width', w); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); if (dash) p.setAttribute('stroke-dasharray', dash); svg.append(p); return p; };
    mk(this.fam === 'paper' ? 'rgba(42,31,21,.25)' : 'rgba(255,255,255,.18)', 10, '2 18');
    this.done = mk(getComputedStyle(ph()).getPropertyValue('--acc2').trim() || '#9fb4ff', 12);
    this.prog = mk(getComputedStyle(ph()).getPropertyValue('--acc').trim() || '#ffcf7a', 12);
    this.prog.style.filter = 'drop-shadow(0 0 8px ' + (getComputedStyle(ph()).getPropertyValue('--acc').trim() || '#ffcf7a') + ')';
    this.len = this.prog.getTotalLength();
    [this.done, this.prog].forEach(p => { p.style.strokeDasharray = this.len; p.style.strokeDashoffset = this.len; });
    this.plane.append(svg);
    this.segLen = []; let acc = 0; this.cum = [0]; for (let i = 1; i < this.path.length; i++) { acc += Math.hypot(this.path[i].x - this.path[i - 1].x, this.path[i].y - this.path[i - 1].y); this.cum.push(acc); }
    this.dot = h('div', {class: 'mdot'}); this.plane.append(this.dot);
  }
  at(k) { return this.cum[this.stopPts[k].k]; }
  posAt(dist) { let i = 1; while (i < this.cum.length - 1 && this.cum[i] < dist) i++; const a = this.path[i - 1], b = this.path[i]; const t = clamp((dist - this.cum[i - 1]) / Math.max(1, this.cum[i] - this.cum[i - 1]), 0, 1); return {x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI}; }
  pin(x, y, z, html, cls) { const p = h('div', {class: 'mpin ' + (cls || '')}); p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.setProperty('--z', z + 'px'); const b = h('div', {class: 'mpin__b'}); b.append(html, h('div', {class: 'mpin__stem'})); p.append(b); this.plane.append(p); this.pins = this.pins || []; this.pins.push(p); return p; }
  apply() {
    const v = this.v; this.plane.style.transform = `rotateX(${v.tilt}deg) rotateZ(${v.rot}deg) scale(${v.s}) translate(${-v.x}px,${-v.y}px)`;
    (this.pins || []).forEach(p => { p.style.transform = `translateZ(${p.style.getPropertyValue('--z')}) rotateZ(${-v.rot}deg) rotateX(${-v.tilt}deg) scale(${Math.min(1 / v.s, 1.8)})`; });
  }
  tween(to, ms) {
    const from = {...this.v}; const t0 = performance.now();
    if (to.rot != null) { let d = to.rot - from.rot; while (d > 180) d -= 360; while (d < -180) d += 360; to.rot = from.rot + d; }
    return new Promise(res => { const step = now => { if (!this.el.isConnected) return res(); const k = clamp((now - t0) / ms, 0, 1), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      for (const key in to) this.v[key] = lerp(from[key], to[key], e); this.apply(); k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  }
  overview() { const xs = this.path.map(p => p.x), ys = this.path.map(p => p.y); const bw = Math.max(...xs) - Math.min(...xs) + 260, bh = Math.max(...ys) - Math.min(...ys) + 260;
    return {x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, tilt: this.flat ? 0 : 42, rot: this.flat ? 0 : -24, s: clamp(Math.min(360 / bw, 520 / bh), .26, .9)}; }
  /* drive the camera from stop a to stop b while the route line draws */
  drive(a, b, ms) {
    const d0 = this.at(a), d1 = this.at(b); const t0 = performance.now(); this.done.style.strokeDashoffset = this.len - d0;
    return new Promise(res => { const step = now => { if (!this.el.isConnected || this.stopped) return res(); const k = clamp((now - t0) / ms, 0, 1), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const dist = lerp(d0, d1, e); const p = this.posAt(dist); this.prog.style.strokeDashoffset = this.len - dist;
      const look = this.posAt(Math.min(dist + 80, d1)); const tgt = this.flat ? 0 : -90 - look.ang; let dr = tgt - this.v.rot; while (dr > 180) dr -= 360; while (dr < -180) dr += 360;
      this.v.rot += dr * (this.flat ? 0 : .08); this.v.x = p.x; this.v.y = p.y; this.v.tilt = lerp(this.v.tilt, this.flat ? 0 : 60, .06); this.v.s = lerp(this.v.s, this.flat ? 1.1 : 1.45, .05);
      this.dot.style.left = p.x + 'px'; this.dot.style.top = p.y + 'px'; this.apply(); k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  }
  ghosts(n) {
    const r = rng(+this.g.id + 99); this.gh = [];
    for (let k = 0; k < n; k++) { const nk = NICKS[k % NICKS.length]; const pi = Math.floor(r() * this.path.length); const p = this.path[pi];
      const el = h('div', {class: 'mghost', style: {background: nk[1], color: nk[1]}, text: nk[0][0]});
      const pin = h('div', {class: 'mpin mghost__w'}); pin.style.left = p.x + 'px'; pin.style.top = p.y + 'px'; pin.style.setProperty('--z', '4px'); pin.append(el); this.plane.append(pin); this.pins.push(pin);
      this.gh.push({pin, pi, nk}); }
    this.ghT = setInterval(() => { if (!this.el.isConnected) return clearInterval(this.ghT); this.gh.forEach(g => { g.pi = clamp(g.pi + (Math.random() < .7 ? 1 : -1), 0, this.path.length - 1); const p = this.path[g.pi]; g.pin.style.transition = 'left 2.8s linear, top 2.8s linear'; g.pin.style.left = p.x + 'px'; g.pin.style.top = p.y + 'px'; }); }, 3000);
  }
}

/* ---------- theme opening: fall into the city from the sky, then the route lights up stop by stop ---------- */
function showRoute() { if (S.ci === 0 && !S.opened) themeOpening(); else chapterLeg(); }
/* Theme opening: black → the real map fades up and nothing else; the camera rides the head of the line as it lights
   stop by stop → it pulls back to the whole route and celebrates → a centred card introduces the whole walk. */
function themeOpening() {
  S.opened = true; const el = screen('op op2'); delete LAYOUTS[S.g.id]; const L = cityLayout(S.g), kind = kindForLook();
  const W = 390, H = 844; const ov = overviewView(L, W, H * .78); ov.y += 40 / ov.s;
  const v = {x: L.stopPts[0].x, y: L.stopPts[0].y, s: Math.max(ov.s * 2.4, .62), rot: 0};
  let lit = 0, unlocked = 0, head = null; const glow = getComputedStyle(ph()).getPropertyValue('--acc').trim();
  const cv = flatCanvas(W, H, (ctx, w, hh) => { drawFlat(ctx, w, hh, L, kind, v, {full: true, all: true, lit, unlocked, glow});
    if (head) { const p = toScreen(head.x, head.y, w, hh, clampView(L, w, hh, v)); const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26); g.addColorStop(0, '#fff'); g.addColorStop(.25, glow); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, 6.29); ctx.fill(); } });
  cv.classList.add('op2__map');
  const black = h('div', {class: 'op2__black'}); const fx = h('canvas', {class: 'op2__fx', width: W * 2, height: H * 2});
  el.append(cv, h('div', {class: 'op2__vig'}), fx, black);
  let done = false, skipped = typeof RM !== 'undefined' && RM.matches;
  const tw = (obj, to, ms, ease) => new Promise(res => { const f = {...obj}, t0 = performance.now(); const step = now => { if (skipped) { Object.assign(obj, to); return res(); } const k = clamp((now - t0) / ms, 0, 1), e = (ease || (x => 1 - Math.pow(1 - x, 3)))(k); for (const key in to) obj[key] = lerp(f[key], to[key], e); k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  const io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  el.addEventListener('click', () => { if (!done) { skipped = true; } });
  (async () => {
    const rm = typeof RM !== 'undefined' && RM.matches;
    await sleep(rm ? 0 : 500); black.classList.add('off'); await sleep(rm ? 0 : 1500);
    const total = L.cum[L.cum.length - 1];
    /* the head runs the route; the camera follows it with a little lag */
    const st = {d: 0}; let k = 1;
    const follow = () => { if (done) return; head = routePos(L, lit); v.x = lerp(v.x, head.x, .08); v.y = lerp(v.y, head.y, .08); requestAnimationFrame(follow); }; follow();
    for (k = 1; k < L.stopPts.length && !skipped; k++) {
      const to = routeDist(L, k), ms = clamp((to - st.d) / total * 7000, 450, 1600);
      await tw(st, {d: to}, ms, x => x); lit = st.d;
      unlocked = k; chime(true, (k / L.stopPts.length) * 2 - 1); vibrate(8); await sleep(skipped ? 0 : 160);
    }
    const ticker = () => { if (!done && !skipped) { lit = st.d; requestAnimationFrame(ticker); } };
    lit = 1e9; unlocked = L.stopPts.length; head = null; done = true; skipped = false;
    /* pull back to the whole route, then celebrate */
    if (rm) Object.assign(v, {x: ov.x, y: ov.y, s: ov.s}); else await tw(v, {x: ov.x, y: ov.y, s: ov.s}, 1500, io);
    celebrate(fx, glow); chime(true, 0); setTimeout(() => chime(true, .6), 140); vibrate([10, 50, 10, 50, 30]);
    await sleep(rm ? 150 : 1300); introCard(el, L);
  })();
}
function celebrate(fx, glow) {
  if (typeof confetti !== 'function') return;
  const fire = confetti.create(fx, {resize: false}); const cols = [glow, '#FFFFFF', '#FFD66B', '#7FD1FF'];
  fire({particleCount: 90, spread: 70, startVelocity: 48, origin: {x: .5, y: .62}, colors: cols, scalar: 1.1, ticks: 260});
  setTimeout(() => { fire({particleCount: 50, angle: 60, spread: 55, origin: {x: 0, y: .7}, colors: cols}); fire({particleCount: 50, angle: 120, spread: 55, origin: {x: 1, y: .7}, colors: cols}); }, 260);
}
function introCard(el, L) {
  const km = L.real ? L.km : S.g.km, games = new Set(S.stops.map(s => kitKey(s.n))).size, mins = S.g.mins;
  const pop = h('div', {class: 'op2__pop', 'data-noink': ''},
    h('div', {class: 'op2__k', text: S.g.city + ' · 一条步行路线'}),
    h('div', {class: 'op2__t', text: S.g.name}),
    h('div', {class: 'op2__stats'}, h('div', {}, h('b', {text: km}), '公里'), h('div', {}, h('b', {text: mins}), '分钟'), h('div', {}, h('b', {text: S.stops.length}), '站'), h('div', {}, h('b', {text: games}), '个玩法')),
    h('div', {class: 'op2__chs'}, S.route.map((c, i) => h('div', {}, h('i', {text: chapterNo(i)}), h('span', {text: c.name}), h('em', {text: S.stops.filter(s => s.ci === i).length + ' 站'})))),
    h('button', {class: 'op2__go', text: '进入第一章', onclick: () => { pop.classList.add('out'); setTimeout(() => chapterGate(0, () => openChapter()), 300); }}));
  const w = h('div', {class: 'op2__popw'}, pop); el.append(w); setTimeout(() => w.classList.add('on'), 30);
}
/* chapter 2+: a short glide from where you are to the next stop */
function chapterLeg() {
  const el = screen('route'); delete LAYOUTS[S.g.id]; const L = cityLayout(S.g), kind = kindForLook();
  const st = S.next(); const a = S.si, b = Math.min(S.si + 1, L.stopPts.length - 1);
  const v = legView(L, a, b, 390, 520, 300); v.y += 60; let d = routeDist(L, a);
  const cv = flatCanvas(390, 844, (ctx, W, H) => drawFlat(ctx, W, H, L, kind, v, {leg: [routeDist(L, a), d], next: b, player: routePos(L, routeDist(L, a)), tag: st.n.name.slice(0, 12) + ' · ' + st.min + ' 分钟'}));
  cv.classList.add('route__map'); el.append(cv, h('div', {class: 'map__shade'}), h('div', {class: 'tophd'}, circleBtn('back', () => leaveConfirm(), '返回'), h('div', {class: 'tophd__t', text: S.g.name + ' · 第' + chapterNo(S.ci) + '章'})));
  const card = h('div', {class: 'rcard'}, h('div', {class: 'rcard__row'}, h('div', {}, h('div', {class: 'rcard__k', text: '第' + chapterNo(S.ci) + '章 · 下一站'}), h('div', {class: 'rcard__t', text: st.n.name})), h('div', {class: 'rcard__min'}, h('b', {text: st.min + ' 分'}), h('span', {text: '步行 · ' + st.m + ' 米'}))),
    h('div', {class: 'rcard__st'}, icon('pin'), (st.n.addr || '').slice(0, 30)),
    h('div', {class: 'rcard__acts'}, btn('开始第' + chapterNo(S.ci) + '章', () => chapterGate(S.ci, () => openChapter()), 'pri'), P.app ? btn('Apple 地图', () => toast('交给 Apple 地图步行导航')) : btn('腾讯地图', () => mpHandoff(st))));
  el.append(card);
  const d0 = routeDist(L, a), d1 = routeDist(L, b), t0 = performance.now();
  /* the camera starts close on you, rides the line to the next stop, then settles back to show the whole leg */
  const end = {...v}, A = routePos(L, d0); Object.assign(v, {x: A.x, y: A.y + 60 / (end.s * 1.7), s: end.s * 1.7});
  const io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const step = now => { if (!el.isConnected) return; const t = now - t0;
    if (t < 400) { requestAnimationFrame(step); return; }
    const k = clamp((t - 400) / 2000, 0, 1); d = lerp(d0, d1, io(k)); const hd = routePos(L, d); v.x = lerp(v.x, hd.x, .1); v.y = lerp(v.y, hd.y + 60 / v.s, .1);
    if (k < 1) { requestAnimationFrame(step); return; }
    const f = {...v}, t1 = performance.now(); const back = n2 => { if (!el.isConnected) return; const q = io(clamp((n2 - t1) / 1100, 0, 1)); v.x = lerp(f.x, end.x, q); v.y = lerp(f.y, end.y, q); v.s = lerp(f.s, end.s, q); q < 1 ? requestAnimationFrame(back) : card.classList.add('on'); }; requestAnimationFrame(back); };
  requestAnimationFrame(step);
  if (P.app) DI.set('→ ' + st.n.name.slice(0, 7), st.min + ' 分');
}
