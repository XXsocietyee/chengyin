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

/* ---------- chapter transition: black prism gate → flat map flies to the next stop → route card (buttons) ---------- */
async function showRoute() {
  const el = screen('route'); const L0 = MAPLOOK[S.fam];
  ph().style.setProperty('--card', L0.card); ph().style.setProperty('--cink', L0.cink);
  delete LAYOUTS[S.g.id]; const L = cityLayout(S.g);
  const st = S.next(); const kNext = Math.min(st.i + 1, L.stopPts.length - 1), cur = S.si;
  const W = 390, H = 844; const v = {...overviewView(L, W, H - 300)}; v.y += 60; let walked = routeDist(L, cur), player = L.stopPts[cur];
  let m3 = null;
  const cv = flatCanvas(W, H, (ctx, w, hh) => drawFlat(ctx, w, hh, L, S.mapKind, v, {walked, done: cur, next: kNext, player, tag: card.classList.contains('on') ? st.n.name.slice(0, 10) + ' · ' + st.min + ' 分钟' : null, ghosts: P.app ? ghostsFor(L) : null}));
  cv.classList.add('route__map'); el.append(cv, h('div', {class: 'map__shade'}));
  el.append(h('div', {class: 'tophd'}, circleBtn('back', () => leaveConfirm(), '返回'), h('div', {class: 'tophd__t', text: S.g.name + ' · 第' + chapterNo(S.ci) + '章'})));
  const card = h('div', {class: 'rcard'}); el.append(card);
  const side = h('div', {class: 'mapbtns'}); el.append(side);
  const gate = prismGate(el, S.ci, S.route[S.ci].name);
  let skipped = false;
  const skip = h('button', {class: 'pill route__skip', text: '跳过动画', onclick: () => finish()}); el.append(skip);
  const tween = (to, ms) => new Promise(res => { const f = {...v}, t0 = performance.now(); const step = now => { if (skipped && ms > 400) return res(); const k = clamp((now - t0) / ms, 0, 1), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; for (const key in to) v[key] = lerp(f[key], to[key], e); k < 1 && el.isConnected ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  await sleep(1900); if (!skipped) await gate.out();
  if (!skipped) await tween({s: v.s * 1.15}, 700);
  if (!skipped) { const d0 = routeDist(L, cur), d1 = routeDist(L, kNext), t0 = performance.now(), ms = 2200;
    await new Promise(res => { const step = now => { if (skipped || !el.isConnected) return res(); const k = clamp((now - t0) / ms, 0, 1), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; walked = lerp(d0, d1, e); const p = routePos(L, walked); v.x = lerp(v.x, p.x, .08); v.y = lerp(v.y, p.y + 70, .08); v.s = lerp(v.s, .95, .04); k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }); }
  finish();
  function finish() {
    if (skipped) return; skipped = true; skip.remove(); gate.el.isConnected && gate.out();
    walked = routeDist(L, cur); const s = L.stopPts[kNext]; Object.assign(v, {x: s.x, y: s.y + 120, s: .95});
    const total = S.stops.length; card.innerHTML = '';
    card.append(h('div', {class: 'rcard__row'},
        h('div', {}, h('div', {class: 'rcard__k', text: '第' + chapterNo(S.ci) + '章 · ' + S.route[S.ci].name}), h('div', {class: 'rcard__t', text: '前往 ' + st.n.name})),
        h('div', {class: 'rcard__min'}, h('b', {text: st.min + ' 分'}), h('span', {text: '步行 · ' + st.m + ' 米'}))),
      h('div', {class: 'rcard__st'}, icon('pin'), (st.n.addr || '').slice(0, 30)),
      h('div', {class: 'rcard__bar'}, h('b', {style: {width: Math.round(cur / total * 100) + '%'}})),
      h('div', {class: 'rcard__acts'}, btn('开始第' + chapterNo(S.ci) + '章 · 边走边读', () => openChapter(), 'pri'),
        P.app ? btn('Apple 地图', () => toast('交给 Apple 地图步行导航；到站时城印会在锁屏提醒你')) : btn('腾讯地图', () => mpHandoff(st))));
    card.classList.add('on');
    side.innerHTML = '';
    side.append(h('button', {class: 'mapbtn', onclick: () => { const ks = MAPKINDS; S.mapKind = ks[(ks.indexOf(S.mapKind) + 1) % ks.length]; toast('底图：' + MAPKIND[S.mapKind].label); }}, '底图'));
    if (P.app) {
      DI.set('→ ' + st.n.name.slice(0, 7), st.min + ' 分');
      side.append(h('button', {class: 'mapbtn', onclick: () => playersSheet()}, '同玩', h('small', {text: '4'})), h('button', {class: 'mapbtn', onclick: () => spatialPing(L, kNext)}, '听向'),
        h('button', {class: 'mapbtn', onclick: () => { if (m3) { m3.el.remove(); m3 = null; cv.hidden = false; return; } cv.hidden = true; m3 = new CityMap(el, S.g, S.fam, false); el.insertBefore(m3.el, el.querySelector('.map__shade')); const p = L.stopPts[kNext]; Object.assign(m3.v, {x: p.x, y: p.y, tilt: 58, rot: -30, s: 1.2}); m3.apply(); }}, '3D'));
      el.append(h('div', {class: 'mapchip'}, h('i', {class: 'dot'}), '4 人正在玩' + S.g.name));
    } else el.append(h('div', {class: 'mapchip'}, '今天 ' + (20 + S.g.id % 30) + ' 人走过 · 留下 ' + (6 + S.g.id % 9) + ' 句话'));
  }
}
