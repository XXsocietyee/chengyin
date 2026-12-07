/* ===== Vector route map (MapLibre GL, bundled OSM data; no network at runtime). Same choreography as map3d.js:
   top-down whole route → spiral down behind you → one steady ride, pins flash as passed → pull up → intro card;
   chapter legs ride low to the next stop and push in on it. Streets are real vector roads with upright labels,
   buildings are low extrusions, and the route is a line layer (lit part solid + glowing, the rest dotted), so any
   route — a player's uploaded one too, see vmapRoute() — draws on the same map. Data: tools/build_vmap.py →
   assets/vmap/<id>.js; library: assets/vmap/maplibre-gl.js (v2.4.0, BSD-3). Falls back to the raster Map3D
   versions when the library, WebGL or the theme's data is missing. ===== */
const VM = {base: 'assets/vmap/', custom: {}, glyphs: false, errs: [], cur: null,
  CJK: '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Source Han Sans SC","Microsoft YaHei",sans-serif'};
const _rasterOpening = themeOpening, _rasterLeg = chapterLeg;
function vmScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = rej; document.head.append(s); }); }
function vmData(id) { return (window.VMAPDATA || {})[id]; }
/* load the library first, then each theme's data (script tags work from file:// and over https alike) */
VM.ready = (() => {
  const lib = window.maplibregl ? Promise.resolve() : vmScript(VM.base + 'maplibre-gl.js');
  return lib.then(() => Promise.all(Object.keys(MAPS).map(id => vmData(id) ? 0 : vmScript(VM.base + id + '.js').catch(() => 0))))
    .then(() => { vmGlyphs(); /* demo: one theme's route is drawn from plain lng/lat, not from the baked image */
      const D = vmData('9914001'); if (D) vmapRoute(D.route, {id: '9914001', stops: D.stops}); })
    .catch(e => console.warn('vmap: library not loaded, raster maps stay', e));
})();
/* labels are CJK-only street names, drawn from the system font (localIdeographFontFamily). MapLibre still asks for a
   glyph range for any other character, so answer those locally with an empty set instead of a glyph server */
function vmGlyphs() { if (VM.glyphs || !window.maplibregl || !maplibregl.addProtocol) return; VM.glyphs = true;
  maplibregl.addProtocol('vmglyph', (p, cb) => { setTimeout(() => cb(null, new ArrayBuffer(0), null, null), 0); return {cancel() {}}; }); }
function vmOK(id) { try { return !!(window.maplibregl && VM.glyphs && maplibregl.supported() && (VM.custom[id] || (vmData(id) && MAPS[id]))); } catch (e) { return false; } }

/* ---------- projection: layout pixels (Web-Mercator pixels at zoom o.z, origin o.x0/o.y0) ↔ lng/lat ---------- */
function vmLL(o, x, y) { const n = 256 * Math.pow(2, o.z), X = (o.x0 + x) / n, Y = (o.y0 + y) / n; return [X * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * Y))) * 180 / Math.PI]; }
function vmPX(z, lng, lat) { const n = 256 * Math.pow(2, z), s = Math.sin(lat * Math.PI / 180); return {x: (lng + 180) / 360 * n, y: (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n}; }

/* a player's own route: any [lng, lat] line becomes a layout the vector map can play (no baked picture needed) */
function vmapRoute(coords, opt) {
  opt = opt || {}; const id = opt.id || (S && S.g && S.g.id); if (!id || !coords || coords.length < 2) return null;
  VM.custom[id] = {coords, stops: opt.stops}; return vmCustomLayout(id);
}
function vmCustomLayout(id) {
  const C = VM.custom[id], z = 17, P0 = C.coords.map(([lng, lat]) => vmPX(z, lng, lat));
  const xs = P0.map(p => p.x), ys = P0.map(p => p.y), x0 = Math.min(...xs) - 520, y0 = Math.min(...ys) - 520;
  const o = {z, x0, y0}, raw = P0.map(p => ({x: p.x - x0, y: p.y - y0}));
  const path = smoothPath(roundCorners(raw, 34)), cum = [0];
  for (let k = 1; k < path.length; k++) cum.push(cum[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y));
  const near = (x, y) => { let bi = 0, bd = 1e18; path.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
  const g = GAMES.find(x => x.id === id), n = (S && S.g === g) ? S.stops.length : Math.max(1, (C.stops || []).length - 1 || 6);
  const lat0 = C.coords[0][1], mpp = 156543.03 * Math.cos(lat0 * Math.PI / 180) / Math.pow(2, z), stopPts = [];
  for (let k = 0; k <= n; k++) {
    let i; if (C.stops && C.stops.length > 1) { const s = C.stops[Math.round(k / n * (C.stops.length - 1))], q = vmPX(z, s[0], s[1]); i = near(q.x - x0, q.y - y0); }
    else i = near(...(p => [p.x, p.y])(routePos({path, cum}, cum[cum.length - 1] * k / n)));
    stopPts.push({x: path[i].x, y: path[i].y, k: i}); }
  for (let k = 1; k < stopPts.length; k++) if (stopPts[k].k <= stopPts[k - 1].k) { stopPts[k].k = Math.min(path.length - 1, stopPts[k - 1].k + 1); Object.assign(stopPts[k], path[stopPts[k].k]); }
  return {real: true, custom: true, W: Math.max(...xs) - x0 + 520, H: Math.max(...ys) - y0 + 520, path, cum, stopPts, steps: [], mpp,
    km: +(cum[cum.length - 1] * mpp / 1000).toFixed(2), id, vo: o};
}
/* the layout for the current theme: the player's route if one was given, else the baked one (same as raster) */
function vmLayout() { const id = S.g.id; if (VM.custom[id]) return vmCustomLayout(id);
  delete LAYOUTS[id]; const L = cityLayout(S.g); return Object.assign({}, L, {vo: vmData(id).px}); }

/* ---------- decoded features (delta-encoded 1e-5° ints → GeoJSON), cached per theme ---------- */
function vmFeatures(id) {
  const D = vmData(id); if (!D) return null; if (D._fc) return D._fc;
  const q = D.q, ox = D.o[0], oy = D.o[1];
  const line = a => { const out = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; out.push([(x + ox) / q, (y + oy) / q]); } return out; };
  const ring = a => { const r = line(a); r.push(r[0]); return r; };
  const fc = f => ({type: 'FeatureCollection', features: f});
  const F = (geometry, properties) => ({type: 'Feature', properties: properties || {}, geometry});
  return (D._fc = {
    roads: fc(D.roads.map(([c, n, a]) => F({type: 'LineString', coordinates: line(a)}, n >= 0 ? {c, name: D.names[n]} : {c}))),
    b: fc(D.b.map(([hgt, a]) => F({type: 'Polygon', coordinates: [ring(a)]}, {h: hgt}))),
    water: fc(D.water.map(a => F({type: 'Polygon', coordinates: [ring(a)]}))),
    wl: fc(D.wl.map(([c, a]) => F({type: 'LineString', coordinates: line(a)}, {c}))),
    green: fc(D.green.map(a => F({type: 'Polygon', coordinates: [ring(a)]}))),
  });
}
const VMPAL = {
  dark: {bg: '#0b1220', green: '#10231f', water: '#0a2740', minor: '#1a2536', mid: '#24334a', major: '#2f4260', casing: '#060a13', path: '#22304a',
    bld: '#131b2b', bldTop: '#1b2538', label: '#9db0c8', halo: '#0b1220', base: 'rgba(255,255,255,.34)'},
  light: {bg: '#eeeeec', green: '#d4e5cb', water: '#b5d4e9', minor: '#ffffff', mid: '#ffffff', major: '#fff6d8', casing: '#d3d0c8', path: '#d9d6ce',
    bld: '#e0ddd6', bldTop: '#e6e3dc', label: '#55575d', halo: '#ffffff', base: 'rgba(20,24,32,.34)'},
};
function vmStyle(kind, fc, routeLL) {
  const c = VMPAL[kind], z = ['zoom'], w = (a, b) => ['interpolate', ['exponential', 1.6], z, 13, a, 18, b];
  const byC = v => ['match', ['get', 'c'], 0, v[0], 1, v[1], 2, v[2], v[3]], wc = (lo, hi) => w(byC(lo), byC(hi));
  const src = d => ({type: 'geojson', data: d, tolerance: .3, buffer: 64});
  return {version: 8, glyphs: 'vmglyph://{fontstack}/{range}',
    sources: {roads: src(fc.roads), b: src(fc.b), water: src(fc.water), wl: src(fc.wl), green: src(fc.green),
      route: {type: 'geojson', lineMetrics: true, data: {type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: routeLL}}}},
    layers: [
      {id: 'bg', type: 'background', paint: {'background-color': c.bg}},
      {id: 'green', type: 'fill', source: 'green', paint: {'fill-color': c.green}},
      {id: 'water', type: 'fill', source: 'water', paint: {'fill-color': c.water}},
      {id: 'wl', type: 'line', source: 'wl', layout: {'line-cap': 'round'}, paint: {'line-color': c.water, 'line-width': wc([6, 3, 1, 1], [60, 24, 6, 6])}},
      {id: 'path', type: 'line', source: 'roads', filter: ['==', ['get', 'c'], 4], minzoom: 15, paint: {'line-color': c.path, 'line-width': w(.6, 3), 'line-dasharray': [2, 1.5]}},
      {id: 'casing', type: 'line', source: 'roads', filter: ['<', ['get', 'c'], 4], layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {'line-color': c.casing, 'line-width': wc([4, 3, 2, 1], [34, 26, 18, 10])}},
      {id: 'road', type: 'line', source: 'roads', filter: ['<', ['get', 'c'], 4], layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {'line-color': ['match', ['get', 'c'], 0, c.major, 1, c.mid, c.minor], 'line-width': wc([2.6, 2, 1.2, .6], [28, 21, 14, 7])}},
      {id: 'bld', type: 'fill-extrusion', source: 'b', minzoom: 13.5, paint: {'fill-extrusion-color': c.bld,
        'fill-extrusion-height': ['interpolate', ['linear'], z, 13.5, 0, 15, ['*', ['min', 40, ['case', ['>', ['get', 'h'], 0], ['get', 'h'], 9]], .45]],
        'fill-extrusion-opacity': kind === 'dark' ? .92 : .85, 'fill-extrusion-vertical-gradient': true}},
      {id: 'route-base', type: 'line', source: 'route', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': c.base, 'line-width': 4.5, 'line-dasharray': [.2, 2.2]}},
      {id: 'route-glow', type: 'line', source: 'route', layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {'line-width': kind === 'dark' ? 16 : 0, 'line-blur': 9, 'line-opacity': .65, 'line-gradient': vmGrad(0, '#000')}},
      {id: 'route-lit', type: 'line', source: 'route', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-width': 6, 'line-gradient': vmGrad(0, '#000')}},
      {id: 'route-sweep', type: 'line', source: 'route', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-width': 8, 'line-gradient': vmGrad(0, '#000')}},
      {id: 'label', type: 'symbol', source: 'roads', minzoom: 14.6, filter: ['has', 'name'],
        layout: {'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Sans'], 'text-size': ['interpolate', ['linear'], z, 15, 11.5, 18, 15],
          'text-pitch-alignment': 'viewport', 'text-rotation-alignment': 'map', 'text-keep-upright': true, 'text-letter-spacing': .12, 'symbol-spacing': 320, 'text-max-angle': 32, 'text-padding': 6},
        paint: {'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.6, 'text-halo-blur': .4}},
    ]};
}
/* the lit part of the route: line-progress 0..k drawn, the rest transparent (line-progress is the same Web-Mercator
   length the layout's distances are measured in, so d / total is exact) */
function vmGrad(k, col, band) {
  const T = 'rgba(0,0,0,0)', s = [];
  const add = (p, c) => { p = Math.max(0, Math.min(1, p)); if (s.length && p <= s[s.length - 2]) p = s[s.length - 2] + 1e-5; if (p <= 1) s.push(p, c); };
  if (band) { add(0, T); add(k - .07, T); add(k - .01, col); add(k, '#ffffff'); add(k + .004, T); add(1, T); }
  else if (k <= .0005) { add(0, T); add(1, T); } else if (k >= .9995) { add(0, col); add(1, col); }
  else { add(0, col); add(k, col); add(k + .0004, T); add(1, T); }
  if (s[s.length - 2] < 1) s.push(1, s[s.length - 1]);
  return ['interpolate', ['linear'], ['line-progress'], ...s];
}
function vmColor(c) { c = (c || '').trim(); return /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i.test(c) ? c : '#5AB8FF'; }

class VMap {
  constructor(host, L, kind, top) {
    this.L = L; this.o = L.vo; this.top = top; this.total = L.cum[L.cum.length - 1]; this.v = {x: L.W / 2, y: L.H / 2, s: .3, rot: 0, tilt: 0};
    this.glow = vmColor(getComputedStyle(ph()).getPropertyValue('--acc')); this.kind = kind; this.k = -1; this.ready = false;
    this.el = h('div', {class: 'm3 m3--' + kind + ' vm'}); const box = h('div', {class: 'vm__map'});
    this.el.append(box, h('div', {class: 'm3__haze'}), h('div', {class: 'm3__edge'}), h('div', {class: 'vm__attr', text: (vmData(L.id) || {}).attr || '© OpenStreetMap 贡献者'}));
    host.append(this.el);
    const fc = vmFeatures(L.id), routeLL = L.path.map(p => vmLL(this.o, p.x, p.y));
    this.map = new maplibregl.Map({container: box, style: vmStyle(kind, fc, routeLL), interactive: false, attributionControl: false,
      localIdeographFontFamily: VM.CJK, fadeDuration: 0, renderWorldCopies: false, pixelRatio: Math.min(1.5, window.devicePixelRatio || 1), maxPitch: 70, minZoom: 10, maxZoom: 20,
      center: vmLL(this.o, this.v.x, this.v.y), zoom: 15});
    VM.cur = this; this.map.on('error', e => { const m = String((e && e.error && e.error.message) || e); if (VM.errs.length < 20) VM.errs.push(m); console.warn('vmap', m); });
    this.loaded = new Promise(res => this.map.once('load', () => { this.ready = true; const k = this.k; this.k = -1; this.setLitK(Math.max(0, k)); res(); }));
    /* dispose the GL context when the route screen leaves the DOM */
    this.watch = setInterval(() => { if (!host.isConnected) this.dispose(); }, 400);
  }
  dispose() { clearInterval(this.watch); if (VM.cur === this) VM.cur = null; if (this.map) { try { this.map.remove(); } catch (e) {} this.map = null; } }
  mk(p, node, cls) { const w = h('div', {class: 'm3__mk ' + (cls || '')}, node);
    w._m = new maplibregl.Marker({element: w, anchor: 'center'}).setLngLat(vmLL(this.o, p.x, p.y)).addTo(this.map); return w; }
  mv(w, p) { w._m.setLngLat(vmLL(this.o, p.x, p.y)); }
  setLit(d) { this.setLitK(clamp(d / Math.max(1, this.total), 0, 1)); }
  setLitK(k) { if (Math.abs(k - this.k) < 2e-4) return; this.k = k; if (!this.ready || !this.map) return; const g = vmGrad(k, this.glow);
    this.map.setPaintProperty('route-lit', 'line-gradient', g); this.map.setPaintProperty('route-glow', 'line-gradient', g); }
  /* a light runs the whole line start → finish */
  sweep(ms) { return new Promise(res => { const t0 = performance.now(); const step = now => { if (!this.map || !this.el.isConnected) return res(); const k = clamp((now - t0) / ms, 0, 1), e = io3(k);
    if (this.ready) this.map.setPaintProperty('route-sweep', 'line-gradient', k < 1 ? vmGrad(lerp(-.02, 1.08, e), this.glow, true) : vmGrad(0, '#000'));
    k < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }); }
  /* Map3D's camera {x, y, s, rot, tilt} → MapLibre: zoom from scale (512-px tiles), bearing = −rot, pitch = tilt; the
     followed point sits at `top` of the screen (CSS camera origin) via top padding */
  apply() { if (!this.map) return; const v = this.v, H = this.el.clientHeight || 844;
    this.map.jumpTo({center: vmLL(this.o, v.x, v.y), zoom: this.o.z + Math.log2(Math.max(.01, v.s)) - 1, bearing: -v.rot * 180 / Math.PI, pitch: clamp(v.tilt, 0, 70),
      padding: {top: Math.max(0, (this.top - .5) * 2 * H), bottom: 0, left: 0, right: 0}}); }
  heading(d) { return Map3D.prototype.heading.call(this, d); }
  tween(to, ms, ease, skip) { return Map3D.prototype.tween.call(this, to, ms, ease, skip); }
  ride(d0, d1, ms, opt) { return Map3D.prototype.ride.call(this, d0, d1, ms, opt); }
}

/* ---------- theme opening on the vector map ---------- */
function vmOpening() {
  S.opened = true; const el = screen('op op2 op3 vmop'), L = vmLayout(), kind = kindForLook();
  const W = 390, H = 844, map = new VMap(el, L, kind, .6), total = map.total, ov = m3Overview(L, W, H * .74);
  const S0 = L.stopPts[0], SN = L.stopPts[L.stopPts.length - 1];
  map.mk(S0, h('div', {class: 'm3start'}, h('i'), h('span', {text: '起点'})));
  const pins = []; for (let k = 1; k < L.stopPts.length - 1; k++) pins.push(map.mk(L.stopPts[k], m3Pin(k), 'm3__mk--stop'));
  const flag = map.mk(SN, h('div', {class: 'm3flag'}, flagNode(), h('span', {text: '终点'})), 'm3__mk--flag');
  const me = map.mk(S0, m3Me(), 'm3__mk--me');
  const black = h('div', {class: 'op2__black'}), clouds = h('div', {class: 'm3cloud'}, h('i'), h('i'), h('i'));
  el.append(clouds, black);
  const rm = typeof RM !== 'undefined' && RM.matches; let skipped = rm, done = false; const sk = () => skipped;
  el.addEventListener('click', () => { if (!done) skipped = true; });
  const skipBtn = h('button', {class: 'op3__skip', text: '跳过', onclick: e => { e.stopPropagation(); if (!done) skipped = true; }}); el.append(skipBtn); skipBtn.hidden = true; if (P.app && $('#di')) $('#di').classList.add('isl-quiet');
  el.style.setProperty('--glow', map.glow);
  /* 1 · the whole route from straight above; the line is drawn as you travel it */
  Object.assign(map.v, {x: ov.x, y: ov.y, s: ov.s * 1.02, rot: 0, tilt: 0}); map.apply();
  const lv = h('div', {class: 'm3lv', 'aria-live': 'polite'}, h('b', {text: '0'}), h('span', {text: ' / ' + pins.length + ' 关'})); el.append(lv);
  (async () => {
    await Promise.race([map.loaded, sleep(2500)]); await sleep(skipped ? 0 : 250); black.classList.add('off');
    /* 2+3 · one continuous camera move (owner, round 3: the opening felt stiff and laggy — it used to pause, spiral to
       a full stop, then start riding from rest). Now the spiral descends while the ride is already picking up speed:
       the follow point slides from the overview centre onto the moving walker, so there is never a moment at rest. */
    el.classList.add('m3-low'); lv.classList.add('on');
    { const f = {...map.v}, turns = -Math.PI * 1.1, SP = 2400, R0 = SP * .55, RIDE = clamp(total / 420 * 1000, 3200, 6000), ACC = 900, DEC = 700,
        smoother = x => x * x * x * (x * (x * 6 - 15) + 10), sm = x => x * x * (3 - 2 * x);
      /* distance ridden after time u (ms since the ride began): accelerate, cruise, settle — velocity is continuous */
      const vmax = total / (RIDE - (ACC + DEC) / 2), dist = u => { if (u <= 0) return 0; if (u < ACC) return vmax * u * u / (2 * ACC);
        const a = vmax * ACC / 2; if (u < RIDE - DEC) return a + vmax * (u - ACC); const w = Math.min(DEC, u - (RIDE - DEC)); return Math.min(total, a + vmax * (RIDE - DEC - ACC) + vmax * (w - w * w / (2 * DEC))); };
      let nextPin = 0, rot = f.rot, last = performance.now(); const t0 = last, T = R0 + RIDE;
      await new Promise(res => { const step = now => { if (!map.el.isConnected) return res(); const dt = Math.min(.05, (now - last) / 1000); last = now;
        const t = sk() ? T : now - t0, k = clamp(t / SP, 0, 1), e = smoother(k), d = sk() ? total : dist(t - R0), p = routePos(L, d);
        const ang = turns * (1 - e), rr = (1 - e) * 110 / Math.max(.3, map.v.s);
        map.v.x = lerp(f.x, p.x, e) + Math.cos(ang) * rr; map.v.y = lerp(f.y, p.y, e) + Math.sin(ang) * rr;
        map.v.s = Math.exp(lerp(Math.log(f.s), Math.log(1.25), e)); map.v.tilt = 56 * sm(clamp((k - .08) / .92, 0, 1));
        const want = -Math.PI / 2 - map.heading(d); let dr = want - rot; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); rot += dr * (1 - Math.exp(-dt * (k < 1 ? 2.2 : 3)));
        map.v.rot = rot + ang * .3 * (1 - e); map.apply();
        map.setLit(d); map.mv(me, p);
        while (nextPin < pins.length && d >= routeDist(L, nextPin + 1)) { const pin = pins[nextPin]; pin.classList.add('on', 'm3pass'); setTimeout(() => pin.classList.remove('m3pass'), 300); nextPin++; lv.firstChild.textContent = String(nextPin); lv.classList.remove('bump'); void lv.offsetWidth; lv.classList.add('bump'); vibrate(8); }
        t < T ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); }); }
    lv.firstChild.textContent = String(pins.length); setTimeout(() => lv.classList.remove('on'), 900);
    pins.forEach(p => p.classList.add('on')); map.setLit(total); map.mv(me, SN);
    done = true; skipped = false; el.classList.remove('m3-low');
    /* 4 · arrive: the flag waves; pull up to the whole lit route; a light runs the line */
    flag.classList.add('on'); chime(true, 0); setTimeout(() => chime(true, .6), 140); vibrate([10, 50, 10, 50, 30]);
    skipBtn.remove(); if ($('#di')) $('#di').classList.remove('isl-quiet'); await map.tween(ov, rm ? 1 : 1200, io3);
    if (!rm) { el.classList.add('m3-done'); pins.forEach((p, i) => p.style.setProperty('--i', i)); map.sweep(1250); await sleep(800); }
    introCard(el, L);
  })();
}

/* ---------- chapter 2+: start low behind you, ride the leg, push in on the next stop, then the route card ---------- */
function vmLeg() {
  const el = screen('route route3 vmleg'), L = vmLayout(), kind = kindForLook();
  const st = S.next(); const a = S.si, b = Math.min(S.si + 1, L.stopPts.length - 1), last = L.stopPts.length - 1;
  const map = new VMap(el, L, kind, .52), d0 = routeDist(L, a), d1 = routeDist(L, b);
  el.style.setProperty('--glow', map.glow);
  map.setLit(d0); map.el.classList.add('m3--leg');
  if (a === 0) map.mk(L.stopPts[0], h('div', {class: 'm3start'}, h('i'), h('span', {text: '起点'})));
  for (let k = 1; k < last; k++) map.mk(L.stopPts[k], m3Pin(k), 'm3__mk--stop' + (k <= a ? ' on' : '') + (k === b ? ' m3__mk--next' : ''));
  map.mk(L.stopPts[last], h('div', {class: 'm3flag'}, flagNode(), h('span', {text: '终点'})), 'm3__mk--flag' + (b === last ? ' on' : ''));
  const me = map.mk(L.stopPts[a], m3Me(), 'm3__mk--me');
  el.append(h('div', {class: 'tophd'}, circleBtn('back', () => leaveConfirm(), '返回'), h('div', {class: 'tophd__t', text: S.g.name + ' · 第' + chapterNo(S.ci) + '章'})));
  const card = h('div', {class: 'rcard'}, h('div', {class: 'rcard__row'}, h('div', {}, h('div', {class: 'rcard__k', text: '第' + chapterNo(S.ci) + '章 · 下一站'}), h('div', {class: 'rcard__t', text: st.n.name})), h('div', {class: 'rcard__min'}, h('b', {text: st.min + ' 分'}), h('span', {text: '步行 · ' + st.m + ' 米'}))),
    h('div', {class: 'rcard__st'}, icon('pin'), (st.n.addr || '').slice(0, 30)),
    h('div', {class: 'rcard__acts'}, btn('开始第' + chapterNo(S.ci) + '章', () => chapterGate(S.ci, () => openChapter()), 'pri'), P.app ? btn('Apple 地图', () => toast('交给 Apple 地图步行导航')) : btn('腾讯地图', () => mpHandoff(st))));
  el.append(card);
  const B = L.stopPts[b], rm = typeof RM !== 'undefined' && RM.matches;
  const lvw = legView(L, a, b, 390, 470, 300); const end = {x: lvw.x, y: lvw.y + 70 / lvw.s, s: lvw.s, rot: 0, tilt: 0};
  Object.assign(map.v, {x: L.stopPts[a].x, y: L.stopPts[a].y, s: 1.3, tilt: 55, rot: -Math.PI / 2 - map.heading(d0)}); map.apply();
  (async () => {
    if (rm) { Object.assign(map.v, end); map.apply(); map.setLit(d1); card.classList.add('on'); return; }
    await Promise.race([map.loaded, sleep(2000)]); await sleep(350);
    const eta = h('div', {class: 'm3eta', 'aria-live': 'polite'}, h('b'), h('span')); el.append(eta); requestAnimationFrame(() => eta.classList.add('on'));
    const paintEta = d => { const k = clamp((d - d0) / Math.max(1, d1 - d0), 0, 1); eta.firstChild.textContent = Math.round(st.m * (1 - k)) + ' 米'; eta.lastChild.textContent = '约 ' + Math.max(1, Math.round(st.min * (1 - k))) + ' 分钟 · ' + st.n.name.slice(0, 10); eta.style.setProperty('--k', k.toFixed(3)); };
    paintEta(d0);
    await map.ride(d0, d1, clamp((d1 - d0) / 260 * 1000, 1600, 3200), {ease: io3, onStep: (d, p) => { map.setLit(d); map.mv(me, p); paintEta(d); }});
    await map.tween({x: B.x, y: B.y + 40 / 1.7, s: 1.7, tilt: 46}, 1100, io3);
    eta.classList.remove('on'); setTimeout(() => eta.remove(), 400);
    card.classList.add('on');
  })();
  if (P.app) DI.set('→ ' + st.n.name.slice(0, 7), st.min + ' 分');
}

themeOpening = function () { if (!vmOK(S.g.id)) return _rasterOpening(); try { vmOpening(); } catch (e) { console.warn('vmap opening → raster', e); _rasterOpening(); } };
chapterLeg = function () { if (!vmOK(S.g.id)) return _rasterLeg(); try { vmLeg(); } catch (e) { console.warn('vmap leg → raster', e); _rasterLeg(); } };
