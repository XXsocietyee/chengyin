/* ===== Route map with a real camera (reference: the user's driving-app clip). The baked OSM map and the route are one
   plane moved only by CSS 3D transforms (no per-frame canvas redraw): high above the city → it drops through the
   cloud to the start → low, tilted ~55°, heading-up, riding the line behind you → pulls up to the whole route.
   Markers stand upright (billboards); the start is marked, the finish is a chequered flag. ===== */
function flagSVG() { let sq = ''; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) if ((r + c) % 2 === 0) sq += `<rect x="${3 + c * 5}" y="${2 + r * 5}" width="5" height="5"/>`;
  return `<svg viewBox="0 0 30 46" width="30" height="46" aria-hidden="true"><rect x="1" y="1" width="2.2" height="45" rx="1.1" fill="#fff" stroke="rgba(0,0,0,.35)" stroke-width=".6"/><g class="m3flag__cloth"><rect x="3" y="2" width="25" height="20" fill="#fff" stroke="rgba(0,0,0,.4)" stroke-width=".6"/><g fill="#111">${sq}</g></g></svg>`; }
function flagNode() { const d = h('div', {class: 'm3flag__svg'}); d.innerHTML = flagSVG(); return d; }
class Map3D {
  constructor(host, L, kind) {
    this.L = L; this.total = L.cum[L.cum.length - 1]; this.v = {x: L.W / 2, y: L.H / 2, s: .3, rot: 0, tilt: 0};
    this.el = h('div', {class: 'm3 m3--' + kind}); this.cam = h('div', {class: 'm3__cam'});
    this.plane = h('div', {class: 'm3__plane', style: {width: L.W + 'px', height: L.H + 'px'}});
    const src = L.real ? MAPS[L.id].img[kind === 'dark' ? 'dark' : 'light'] : '';
    if (src) this.plane.append(h('img', {class: 'm3__img', src, alt: '', draggable: 'false'}));
    const d = 'M' + L.path.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', `0 0 ${L.W} ${L.H}`); svg.setAttribute('class', 'm3__svg');
    svg.innerHTML = `<path class="m3__base" d="${d}"/><path class="m3__lit" d="${d}"/><path class="m3__sweep" d="${d}"/>`;
    this.lit = svg.querySelector('.m3__lit'); this.sweep = svg.querySelector('.m3__sweep'); this.plane.append(svg);
    this.cam.append(this.plane); this.el.append(this.cam, h('div', {class: 'm3__haze'}), h('div', {class: 'm3__edge'}));
    host.append(this.el); this.setLit(0); this.apply();
  }
  mk(p, node, cls) { const w = h('div', {class: 'm3__mk ' + (cls || ''), style: {left: p.x + 'px', top: p.y + 'px'}}, node); this.plane.append(w); return w; }
  setLit(d) { this.lit.style.strokeDasharray = `${Math.max(0, d).toFixed(1)} 100000`; }
  apply() { const v = this.v; this.cam.style.transform = `rotateX(${v.tilt.toFixed(2)}deg) rotate(${v.rot.toFixed(4)}rad) scale(${v.s.toFixed(4)}) translate(${(-v.x).toFixed(1)}px,${(-v.y).toFixed(1)}px)`;
    const st = this.el.style; st.setProperty('--s', v.s.toFixed(4)); st.setProperty('--rot', v.rot.toFixed(4) + 'rad'); st.setProperty('--tilt', v.tilt.toFixed(2) + 'deg'); }
  /* the direction the line is heading, averaged a little ahead so corners turn the camera smoothly */
  heading(d) { const a = routePos(this.L, clamp(d, 0, this.total)), b = routePos(this.L, clamp(d + 70, 0, this.total)); if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return a.ang; return Math.atan2(b.y - a.y, b.x - a.x); }
  tween(to, ms, ease, skip) { const f = {...this.v}; if (to.rot != null) { let dr = to.rot - f.rot; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); to = {...to, rot: f.rot + dr}; }
    return new Promise(res => { const t0 = performance.now(); const step = now => { if (!this.el.isConnected) return res(); const k = skip && skip() ? 1 : clamp((now - t0) / ms, 0, 1), e = (ease || io3)(k);
      for (const key in to) this.v[key] = lerp(f[key], to[key], e); this.apply(); k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }); }
  /* ride the line from d0 to d1, camera low behind the head */
  ride(d0, d1, ms, opt) { opt = opt || {}; return new Promise(res => { const t0 = performance.now(); let last = t0;
    const step = now => { if (!this.el.isConnected) return res(); const dt = Math.min(.05, (now - last) / 1000); last = now;
      const k = opt.skip && opt.skip() ? 1 : clamp((now - t0) / ms, 0, 1), d = lerp(d0, d1, opt.ease ? opt.ease(k) : k), p = routePos(this.L, d);
      const want = -Math.PI / 2 - this.heading(d); let dr = want - this.v.rot; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      const f = 1 - Math.exp(-dt * 3.2); this.v.rot += dr * f; this.v.x = p.x; this.v.y = p.y; this.apply(); opt.onStep && opt.onStep(d, p);
      k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }); }
}
const io3 = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const m3Pin = (k) => h('div', {class: 'm3pin'}, h('b', {text: String(k)}));
const m3Me = () => h('div', {class: 'm3me'}, h('b', {text: ((S.ex && S.ex.char && S.ex.char.n) || '我').slice(0, 1)}));
function m3Overview(L, W, H) { const ov = overviewView(L, W, H); return {x: ov.x, y: ov.y + 30 / ov.s, s: ov.s, rot: 0, tilt: 0}; }

/* ---------- theme opening ---------- */
themeOpening = function () {
  S.opened = true; const el = screen('op op2 op3'); delete LAYOUTS[S.g.id]; const L = cityLayout(S.g), kind = kindForLook();
  const W = 390, H = 844, map = new Map3D(el, L, kind), total = map.total, ov = m3Overview(L, W, H * .74);
  /* markers: start, numbered stops, the finish flag, and you */
  const S0 = L.stopPts[0], SN = L.stopPts[L.stopPts.length - 1];
  map.mk(S0, h('div', {class: 'm3start'}, h('i'), h('span', {text: '起点'})));
  const pins = []; for (let k = 1; k < L.stopPts.length - 1; k++) pins.push(map.mk(L.stopPts[k], m3Pin(k), 'm3__mk--stop'));
  const flag = map.mk(SN, h('div', {class: 'm3flag'}, flagNode(), h('span', {text: '终点'})), 'm3__mk--flag');
  const me = map.mk(S0, m3Me(), 'm3__mk--me');
  const black = h('div', {class: 'op2__black'}), clouds = h('div', {class: 'm3cloud'}, h('i'), h('i'), h('i'));
  el.append(clouds, black);
  let skipped = typeof RM !== 'undefined' && RM.matches, done = false; const sk = () => skipped;
  el.addEventListener('click', () => { if (!done) skipped = true; });
  const skipBtn = h('button', {class: 'op3__skip', text: '跳过', onclick: e => { e.stopPropagation(); if (!done) skipped = true; }}); el.append(skipBtn); skipBtn.hidden = true; if (P.app && $('#di')) $('#di').classList.add('isl-quiet');
  const glow = getComputedStyle(ph()).getPropertyValue('--acc').trim(); el.style.setProperty('--glow', glow);
  /* 1 · the whole route from straight above, filling the screen (nothing cropped); the line is not drawn yet —
     it is drawn as you travel it, so any player's uploaded route can play the same way */
  Object.assign(map.v, {x: ov.x, y: ov.y, s: ov.s * 1.02, rot: 0, tilt: 0}); map.apply(); map.el.classList.add('m3--draw');
  const lv = h('div', {class: 'm3lv', 'aria-live': 'polite'}, h('b', {text: '0'}), h('span', {text: ' / ' + pins.length + ' 关'})); el.append(lv);
  (async () => {
    await sleep(skipped ? 0 : 250); black.classList.add('off');
    if (!skipped) { el.classList.add('m3-falling'); await sleep(700); }
    /* 2 · spiral down: from top-down, the camera circles inward while it descends and tilts, ending behind you,
       facing the way you will walk (one smooth curve, smootherstep, no linear segments) */
    { const f = {...map.v}, endRot = -Math.PI / 2 - map.heading(0), turns = -Math.PI * 1.25, dur = 2600, t0 = performance.now(), sm = x => x * x * x * (x * (x * 6 - 15) + 10);
      await new Promise(res => { const step = now => { if (!map.el.isConnected) return res(); const k = sk() ? 1 : clamp((now - t0) / dur, 0, 1), e = sm(k);
        const ang = turns * (1 - e), rr = (1 - e) * 120 / Math.max(.3, map.v.s);   /* the circle tightens as it descends */
        map.v.x = lerp(f.x, S0.x, e) + Math.cos(ang) * rr; map.v.y = lerp(f.y, S0.y, e) + Math.sin(ang) * rr;
        map.v.s = Math.exp(lerp(Math.log(f.s), Math.log(1.25), e)); map.v.tilt = 56 * sm(clamp((k - .15) / .85, 0, 1)); map.v.rot = lerp(f.rot, endRot, e) + ang * .35 * (1 - e);
        map.apply(); k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }); }
    el.classList.remove('m3-falling'); el.classList.add('m3-low'); lv.classList.add('on');
    /* 3 · one continuous ride at a steady speed: each game point lights up as you pass it (no stopping) */
    let nextPin = 0;
    await map.ride(0, total, clamp(total / 420 * 1000, 3200, 6000), {skip: sk, ease: x => x < .06 ? x * x / .12 : x > .94 ? 1 - (1 - x) * (1 - x) / .12 : x - .03, onStep: (d, p) => {
      map.setLit(d); me.style.left = p.x + 'px'; me.style.top = p.y + 'px';
      while (nextPin < pins.length && d >= routeDist(L, nextPin + 1)) { const pin = pins[nextPin]; pin.classList.add('on', 'm3pass'); setTimeout(() => pin.classList.remove('m3pass'), 300); nextPin++; lv.firstChild.textContent = String(nextPin); lv.classList.remove('bump'); void lv.offsetWidth; lv.classList.add('bump'); vibrate(8); } }});
    lv.firstChild.textContent = String(pins.length); setTimeout(() => lv.classList.remove('on'), 900);
    map.el.classList.remove('m3--draw'); pins.forEach(p => p.classList.add('on')); map.setLit(total); me.style.left = SN.x + 'px'; me.style.top = SN.y + 'px';
    done = true; skipped = false; el.classList.remove('m3-low');
    /* 4 · arrive: the flag waves; pull up to see the whole lit route; a light runs the line start → finish */
    flag.classList.add('on'); chime(true, 0); setTimeout(() => chime(true, .6), 140); vibrate([10, 50, 10, 50, 30]);
    skipBtn.remove(); if ($('#di')) $('#di').classList.remove('isl-quiet'); await map.tween(ov, typeof RM !== 'undefined' && RM.matches ? 1 : 1200, io3);
    if (!(typeof RM !== 'undefined' && RM.matches)) { el.classList.add('m3-done'); map.sweep.style.setProperty('--len', total.toFixed(0)); pins.forEach((p, i) => p.style.setProperty('--i', i)); await sleep(800); }
    introCard(el, L);
  })();
};

/* ---------- chapter 2+: start low behind you, ride the leg to the next stop, then lift to show it ---------- */
chapterLeg = function () {
  const el = screen('route route3'); delete LAYOUTS[S.g.id]; const L = cityLayout(S.g), kind = kindForLook();
  const st = S.next(); const a = S.si, b = Math.min(S.si + 1, L.stopPts.length - 1);
  const map = new Map3D(el, L, kind), d0 = routeDist(L, a), d1 = routeDist(L, b), last = L.stopPts.length - 1;
  el.style.setProperty('--glow', getComputedStyle(ph()).getPropertyValue('--acc').trim());
  map.setLit(d0); map.el.classList.add('m3--leg');
  if (a === 0) map.mk(L.stopPts[0], h('div', {class: 'm3start'}, h('i'), h('span', {text: '起点'})));
  for (let k = 1; k < last; k++) { const m = map.mk(L.stopPts[k], m3Pin(k), 'm3__mk--stop' + (k <= a ? ' on' : '') + (k === b ? ' m3__mk--next' : '')); }
  map.mk(L.stopPts[last], h('div', {class: 'm3flag'}, flagNode(), h('span', {text: '终点'})), 'm3__mk--flag' + (b === last ? ' on' : ''));
  const me = map.mk(L.stopPts[a], m3Me(), 'm3__mk--me');
  el.append(h('div', {class: 'tophd'}, circleBtn('back', () => leaveConfirm(), '返回'), h('div', {class: 'tophd__t', text: S.g.name + ' · 第' + chapterNo(S.ci) + '章'})));
  const card = h('div', {class: 'rcard'}, h('div', {class: 'rcard__row'}, h('div', {}, h('div', {class: 'rcard__k', text: '第' + chapterNo(S.ci) + '章 · 下一站'}), h('div', {class: 'rcard__t', text: st.n.name})), h('div', {class: 'rcard__min'}, h('b', {text: st.min + ' 分'}), h('span', {text: '步行 · ' + st.m + ' 米'}))),
    h('div', {class: 'rcard__st'}, icon('pin'), (st.n.addr || '').slice(0, 30)),
    h('div', {class: 'rcard__acts'}, btn('开始第' + chapterNo(S.ci) + '章', () => chapterGate(S.ci, () => openChapter()), 'pri'), P.app ? btn('Apple 地图', () => toast('交给 Apple 地图步行导航')) : btn('腾讯地图', () => mpHandoff(st))));
  el.append(card);
  const A = L.stopPts[a], B = L.stopPts[b], rm = typeof RM !== 'undefined' && RM.matches;
  const lv = legView(L, a, b, 390, 470, 300); const end = {x: lv.x, y: lv.y + 70 / lv.s, s: lv.s, rot: 0, tilt: 0};
  Object.assign(map.v, {x: A.x, y: A.y, s: 1.3, tilt: 55, rot: -Math.PI / 2 - map.heading(d0)}); map.apply();
  (async () => {
    if (rm) { Object.assign(map.v, end); map.apply(); map.setLit(d1); card.classList.add('on'); return; }
    await sleep(350);
    /* a live bar while riding: metres and minutes left count down as the camera travels the leg */
    const eta = h('div', {class: 'm3eta', 'aria-live': 'polite'}, h('b'), h('span')); el.append(eta); requestAnimationFrame(() => eta.classList.add('on'));
    const paintEta = d => { const k = clamp((d - d0) / Math.max(1, d1 - d0), 0, 1); eta.firstChild.textContent = Math.round(st.m * (1 - k)) + ' 米'; eta.lastChild.textContent = '约 ' + Math.max(1, Math.round(st.min * (1 - k))) + ' 分钟 · ' + st.n.name.slice(0, 10); eta.style.setProperty('--k', k.toFixed(3)); };
    paintEta(d0);
    await map.ride(d0, d1, clamp((d1 - d0) / 260 * 1000, 1600, 3200), {ease: io3, onStep: d => { map.setLit(d); paintEta(d); }});
    /* arrive: push in on the next stop (not pull out to an overview), still facing the way you walked */
    await map.tween({x: B.x, y: B.y + 40 / 1.7, s: 1.7, tilt: 46}, 1100, io3);
    eta.classList.remove('on'); setTimeout(() => eta.remove(), 400);
    card.classList.add('on');
  })();
  if (P.app) DI.set('→ ' + st.n.name.slice(0, 7), st.min + ' 分');
};
