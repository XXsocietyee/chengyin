/* ===== 圣诞寻树 — the Christmas theme (mini-program only; owner 12-05).
   A relaxed walk for family and friends: real Christmas trees (free first; paid ones marked) and decorated shops in
   10 cities, several routes per city, each with its own starting point. One story for every city — 《圣诞颂歌》 retold by a grandmother by the fire,
   adapted from A Christmas Carol and The Gift of the Magi (story.json) — told beat by beat: at each tree the player
   takes a photo, the tree lights up in the 图鉴, and the story goes on. The story never names a place.
   Flow: home ticket → choose a city (real photos) → the whole city on a living map, every tree glowing, the camera
   drifting over the city as one → pick a starting point → chapters (a past / present / future) → ending.
   Data: XMAS_DATA = {trees (web/src/data/xmas/trees.json), story, index (assets/vmap/xmas-index.json)}. ===== */
const XMAS_DATA = /*__XMAS__*/null;
const XM = XMAS_DATA && XMAS_DATA.trees && XMAS_DATA.story ? XMAS_DATA : null;
const XM_IMG = 'assets/xmas/';
const xmCity = id => XM.trees.cities.find(c => c.id === id);
const xmTree = (c, id) => c.trees.find(t => t.id === id);
const xmImg = o => o && o.file ? XM_IMG + o.file : '';
/* Arthur Rackham's illustrations for A Christmas Carol (1915; public domain — Rackham d. 1939; via Wikimedia Commons).
   The owner (12-06) dropped the street clips: these are the story's own pictures, one consistent hand. Chapter faces on
   the 星尘 pyramid, the opening and ending scenes (a slow push-in on each plate), the city-list cover. */
const XM_PLATES = {chapters: ['rk-041', 'rk-079', 'rk-133', 'rk-157', 'rk-187', 'rk-183'], open: ['rk-107', 'rk-035', 'rk-041'], end: ['rk-183', 'rk-107'], cover: 'rk-107'};
const xmPlate = n => XM_IMG + 'img/' + n + '.jpg';
function xmFilm(plates, title, sub, goLabel) {
  return new Promise(done => {
    const rm = typeof RM !== 'undefined' && RM.matches, SEG = 2600;
    const frames = plates.map(n => h('div', {class: 'xfilm__p'}, h('img', {class: 'xfilm__bg', src: xmPlate(n), alt: ''}), h('img', {class: 'xfilm__img', src: xmPlate(n), alt: ''})));
    const tt = h('div', {class: 'xfilm__t'}, h('b', {text: title}), sub ? h('span', {text: sub}) : null);
    const go = h('button', {class: 'xfilm__go', text: goLabel || '继续'});
    const el = h('div', {class: 'xfilm'}, h('div', {class: 'xfilm__v'}, frames), h('div', {class: 'xfilm__sh'}), tt, go, h('small', {class: 'xfilm__cr', text: '插画：Arthur Rackham，1915'})); ph().append(el);
    let i = -1, tm = 0, over = false;
    const next = () => { if (over) return; i++; if (i >= frames.length) { el.classList.add('end'); return; }
      frames.forEach((f, k) => f.classList.toggle('on', k === i));
      const im = frames[i].querySelector('.xfilm__img'); im.style.transition = 'none'; im.style.transform = 'scale(1)';
      if (!rm) requestAnimationFrame(() => requestAnimationFrame(() => { im.style.transition = 'transform ' + (SEG * 1.6) + 'ms linear'; im.style.transform = 'scale(1.07)'; }));
      if (i === 0) setTimeout(() => tt.classList.add('on'), 700); tm = setTimeout(next, SEG); };
    const finish = () => { if (over) return; over = true; clearTimeout(tm); el.classList.add('out'); setTimeout(() => { el.remove(); done(); }, 600); };
    go.addEventListener('click', finish); requestAnimationFrame(() => { el.classList.add('in'); next(); });
    setTimeout(() => go.classList.add('on'), 900);
  });
}

/* ---------- the 图鉴: which trees this viewer has photographed (this device only) ---------- */
const XCOL = {get() { try { return JSON.parse(localStorage.getItem('xmas-col-v1') || '{}'); } catch (e) { return {}; } },
  add(id) { try { const c = XCOL.get(); c[id] = Date.now(); localStorage.setItem('xmas-col-v1', JSON.stringify(c)); } catch (e) {} },
  has(id) { return !!XCOL.get()[id]; }};

/* ---------- home: the seasonal ticket on top of the stack (mini-program only) ---------- */
function homeExtras() {
  if (!XM || P.app) return [];
  const n = XM.trees.cities.reduce((a, c) => a + c.trees.length, 0), c0 = XM.trees.cities[0], cover = xmImg((c0.bgs || [])[0]) || xmImg((c0.trees.find(t => t.img) || {}).img);
  const nr = XM.trees.cities.reduce((a, c) => a + c.routes.length, 0);
  return [{name: '圣诞寻树', routeLine: XM.trees.cities.length + ' 座城 · ' + nr + ' 条散步路线', city: XM.trees.cities.length + ' 城', lookName: '圣诞 · 限时', no: 'No.000', cover, tkCls: 'tkh__t--xmas',
    subtitle: '准备好了吗？在热闹的城市里，一起走进狄更斯的《圣诞颂歌》：吝啬的万斯、马利的鬼魂、三个圣诞幽灵。从一棵圣诞树走到另一棵，每到一处，故事往下讲一段。',
    stats: [[XM.trees.cities.length, '座城'], [n, '棵树'], ['免费', '多数'], ['圣诞', '外观']], live: '12 月限定 · 适合全家一起逛', goLabel: '去选城市', go: xmasCities}];
}

/* ---------- 1 · choose a city ---------- */
function xmasCities() {
  clearLayers(); S = null; document.body.classList.remove('xmas-on'); DI.off(); setLook('stardust', 'xmas');
  const el = screen('xcs'); el.append(h('div', {class: 'xcs__film'}, h('img', {src: xmPlate(XM_PLATES.cover), alt: ''})));
  el.append(h('div', {class: 'tophd'}, circleBtn('back', showHome, '返回主题'), h('div', {class: 'tophd__t', text: '圣诞寻树'})));
  const col = XCOL.get();
  const grid = h('div', {class: 'xcs__grid'}, XM.trees.cities.map((c, i) => {
    const got = c.trees.filter(t => col[t.id]).length, pic = xmImg((c.bgs || [])[0]) || xmImg((c.trees.find(t => t.img) || {}).img);
    return h('button', {class: 'xcs__c', style: {'--i': i}, onclick: () => xmasCity(c.id), 'aria-label': c.name + '，' + c.trees.length + ' 棵树'},
      pic ? h('img', {src: pic, alt: '', loading: 'lazy'}) : h('span', {class: 'xcs__knit'}), h('span', {class: 'xcs__sh'}),
      h('b', {text: c.name}), h('span', {class: 'xcs__n', text: c.trees.length + ' 棵树 · ' + c.routes.length + ' 条路线'}),
      got ? h('span', {class: 'xcs__got', text: '已点亮 ' + got}) : null);
  }));
  el.append(h('div', {class: 'xcs__body'},
    h('div', {class: 'xcs__lead'}, h('b', {text: '选一座城'}), h('span', {text: '每座城有好几条路线、好几个起点。大多数树免费看，要买票的会标出来。'})),
    grid, h('p', {class: 'xcs__credit', text: XM.story.credit})));
  requestAnimationFrame(() => el.classList.add('in'));
}

/* ---------- 2 · the city: a living map, every tree glowing, the whole city drifting as one ---------- */
function xmLoad(id) { const D = (window.VMAPDATA || {})[id]; if (D) return Promise.resolve(D); return VM.ready.then(() => vmScript(VM.base + id + '.js')).then(() => (window.VMAPDATA || {})[id]).catch(() => null); }
function xmFC(id) {   /* overview decode: roads with class rank, water, green, rail, place labels, land patches */
  const D = (window.VMAPDATA || {})[id]; if (!D) return null; if (D._xfc) return D._xfc;
  const q = D.q, ox = D.o[0], oy = D.o[1];
  const line = a => { const out = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; out.push([(x + ox) / q, (y + oy) / q]); } return out; };
  const ring = a => { const r = line(a); r.push(r[0]); return r; }, fc = f => ({type: 'FeatureCollection', features: f}), F = (geometry, properties) => ({type: 'Feature', properties: properties || {}, geometry});
  return (D._xfc = {
    roads: fc((D.roads || []).map(([c, n, a, k]) => F({type: 'LineString', coordinates: line(a)}, {c, k: k == null ? 4 : k, name: n >= 0 && D.names ? D.names[n] : ''}))),
    water: fc((D.water || []).map(a => F({type: 'Polygon', coordinates: [ring(a)]}))),
    land: fc((D.land || []).map(a => F({type: 'Polygon', coordinates: [ring(a)]}))),
    wl: fc((D.wl || []).map(([c, a]) => F({type: 'LineString', coordinates: line(a)}, {c}))),
    green: fc((D.green || []).map(a => F({type: 'Polygon', coordinates: [ring(a)]}))),
    rail: fc((D.rail || []).map(([k, tun, a]) => F({type: 'LineString', coordinates: line(a)}, {k, tun}))),
    b: fc((D.b || []).map(([hgt, a]) => F({type: 'Polygon', coordinates: [ring(a)]}, {h: hgt}))),
    places: fc((D.places || []).map(([name, k, x, y]) => F({type: 'Point', coordinates: [(x + ox) / q, (y + oy) / q]}, {name, k})))});
}
/* a winter-night city: navy land, ink-blue water, roads as warm threads of light (brighter = bigger), cream labels */
function xmStyle(base, details) {
  const src = {}, layers = [{id: 'bg', type: 'background', paint: {'background-color': '#141C38'}}];
  const add = (key, fc) => { src[key] = {type: 'geojson', data: fc}; };
  add('water', base.water); add('land', base.land); add('green', base.green); add('wl', base.wl); add('roads', base.roads); add('rail', base.rail); add('places', base.places);
  layers.push({id: 'green', type: 'fill', source: 'green', paint: {'fill-color': '#18264A', 'fill-opacity': .9}},
    {id: 'water', type: 'fill', source: 'water', paint: {'fill-color': '#0A1026'}}, {id: 'land', type: 'fill', source: 'land', paint: {'fill-color': '#141C38'}},
    {id: 'wl', type: 'line', source: 'wl', paint: {'line-color': '#0A1026', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, .6, 16, 3]}},
    {id: 'rail', type: 'line', source: 'rail', filter: ['==', ['get', 'tun'], 0], paint: {'line-color': '#2C3B6A', 'line-width': .8, 'line-dasharray': [2, 2]}},
    {id: 'roads-glow', type: 'line', source: 'roads', filter: ['<=', ['get', 'k'], 2], layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#E9B861', 'line-opacity': .18, 'line-blur': 3, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 16, 14]}},
    {id: 'roads', type: 'line', source: 'roads', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {
      'line-color': ['match', ['get', 'k'], 0, '#F2CC7E', 1, '#EDC478', 2, '#D9AF6A', 3, '#8E7A5C', '#4B4F6C'],
      'line-opacity': ['match', ['get', 'k'], 0, .95, 1, .9, 2, .85, 3, .7, .55],
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, ['match', ['get', 'k'], 0, 1.6, 1, 1.4, 2, 1.1, 3, .7, .4], 16, ['match', ['get', 'k'], 0, 7, 1, 6, 2, 5, 3, 3.2, 1.8]]}});
  (details || []).forEach((fc, i) => { add('b' + i, fc.b); add('dr' + i, fc.roads);
    layers.push({id: 'dr' + i, type: 'line', source: 'dr' + i, minzoom: 14, layout: {'line-cap': 'round'}, paint: {'line-color': '#5A5A78', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, .6, 17, 4], 'line-opacity': .7}},
      {id: 'b' + i, type: 'fill-extrusion', source: 'b' + i, minzoom: 14, paint: {'fill-extrusion-color': '#222D55', 'fill-extrusion-opacity': .9, 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 15.5, ['*', ['min', 60, ['case', ['>', ['get', 'h'], 0], ['get', 'h'], 12]], .5]]}}); });
  layers.push({id: 'places', type: 'symbol', source: 'places', filter: ['<=', ['get', 'k'], 1], layout: {'text-field': ['get', 'name'], 'text-size': ['match', ['get', 'k'], 0, 13, 11], 'text-letter-spacing': .2, 'text-allow-overlap': false, 'text-padding': 8},
    paint: {'text-color': '#CFC6B4', 'text-opacity': .78, 'text-halo-color': '#141C38', 'text-halo-width': 1.4}});
  return {version: 8, glyphs: 'vmglyph://{fontstack}/{range}', sources: src, layers};
}
function xmBounds(pts) { let a = 180, b = 90, c = -180, d = -90; pts.forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }); return [[a, b], [c, d]]; }

let XMAP = null;
function xmMap(host, city, opt) {   /* → Promise<{map, markers, drift(on), focus(...)}> */
  opt = opt || {};
  const idx = (XM.index || {})[city.id] || {}, baseId = idx.overview || 'xmas-' + city.id, detIds = (idx.details || []).map(d => d.id);
  return Promise.all([xmLoad(baseId), ...detIds.map(xmLoad)]).then(() => {
    const base = xmFC(baseId); if (!base || !window.maplibregl) return null; vmGlyphs();
    const dets = detIds.map(xmFC).filter(Boolean);
    /* frame the main cluster: a far-off tree (a theme park across town) stays on the map but not in the first view */
    const all = city.trees.map(t => [t.lng, t.lat]), med = k => all.map(p => p[k]).sort((a, b) => a - b)[all.length >> 1], c0 = [med(0), med(1)];
    const dist = p => Math.hypot((p[0] - c0[0]) * 96, (p[1] - c0[1]) * 111), ds = all.map(dist).sort((a, b) => a - b), lim = Math.max(3.5, ds[ds.length >> 1] * 2.6);
    let pts = all.filter(p => dist(p) <= lim), wideRoutes = false;
    /* the map opens on the routes themselves (owner: the routes show as lines from the start), when they fit a phone */
    if (opt.routes && opt.routes.length) { const rp = [].concat(...opt.routes), km = (a, b) => Math.hypot((a[0] - b[0]) * 96, (a[1] - b[1]) * 111);
      const span = Math.max(...rp.map(a => Math.max(...rp.filter((_, i) => i % 4 === 0).map(b => km(a, b)))));
      if (span <= 30) pts = rp; wideRoutes = span > 9; }
    /* a city spread wider than a phone can show (深圳): open on the densest group — trees within 3 km of the busiest one */
    { const km = (a, b) => Math.hypot((a[0] - b[0]) * 96, (a[1] - b[1]) * 111), wide = Math.max(...pts.map(a => Math.max(...pts.map(b => km(a, b)))));
      if (wide > 9 && !(opt.routes && opt.routes.length)) { const hub = pts.map(a => [a, pts.filter(b => km(a, b) < 3).length]).sort((x, y) => y[1] - x[1])[0][0]; pts = pts.filter(b => km(hub, b) < 3); } }
    const bb = xmBounds(pts.length > 1 ? pts : all);
    const map = new maplibregl.Map({container: host, style: xmStyle(base, dets), interactive: false, attributionControl: false, localIdeographFontFamily: VM.CJK, fadeDuration: 0,
      renderWorldCopies: false, maxPitch: 65, pixelRatio: Math.min(1.5, window.devicePixelRatio || 1), bounds: bb, fitBoundsOptions: {padding: {top: 150, bottom: 330, left: 40, right: 40}}});
    const markers = {};
    /* owner 12-06: the 3D trees move with the map — they grow when it zooms in, shrink when it zooms out */
    const zScale = () => { const z = map.getZoom(); host.style.setProperty('--mz', Math.max(.55, Math.min(2.2, Math.pow(2, (z - 13.2) * .55))).toFixed(3)); };
    map.on('zoom', zScale); map.once('load', zScale);
    city.trees.forEach(t => { const got = XCOL.has(t.id);
      const el = h('div', {class: 'xmk' + (got ? ' got' : '') + (t.free === false ? ' paid' : '') + (t.kind === 'shop' ? ' shop' : '')}, h('em', {}, h('img', {class: 'xmk__3d', src: XM_TREE3D, alt: ''})), h('span', {text: t.name.split(' · ')[0].slice(0, 10)}));
      markers[t.id] = {el, m: new maplibregl.Marker({element: el, anchor: 'bottom'}).setLngLat([t.lng, t.lat]).addTo(map)}; });
    const starts = city.routes.map((r, i) => { const el = h('div', {class: 'xst', style: '--rc:' + XROUTE_COL[i % XROUTE_COL.length]}, h('b', {text: String.fromCharCode(65 + i)})); new maplibregl.Marker({element: el, anchor: 'center'}).setLngLat([r.start.lng, r.start.lat]).addTo(map); return el; });
    /* the whole city moves together: a slow orbit of the bearing, a gentle tilt and zoom breathing — no follow cam */
    let on = !opt.still && !xmRM(), raf = 0, t0 = performance.now(), cam = null;
    const loop = now => { if (!host.isConnected) return; raf = requestAnimationFrame(loop); flow(now / 1000); if (!on || !cam) return; const t = (now - t0) / 1000;
      map.jumpTo({center: cam.center, zoom: cam.zoom + Math.sin(t * .21) * .08, bearing: cam.bearing + Math.sin(t * .07) * 8, pitch: 0}); };
    const settle = () => { cam = {center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch()}; };
    /* never show past the edge of the map data: the first view zooms in until its height fits inside the data */
    { let s0 = 90, n0 = -90; base.roads.features.forEach(f => f.geometry.coordinates.forEach(c => { if (c[1] < s0) s0 = c[1]; if (c[1] > n0) n0 = c[1]; }));
      const fit = () => { map.setPadding({top: 110, bottom: 330, left: 0, right: 0});
        /* centre on the middle of what must be seen (not the average point), a little room for the slow drift */
        const cb = map.cameraForBounds(bb, {padding: {top: 40, bottom: 40, left: 36, right: 36}});
        if (cb) { map.setCenter(cb.center); map.setZoom(Math.min(cb.zoom, map.getZoom()) - .15); }
        /* only the part above the route sheet has to stay inside the data (the sheet covers the bottom ~300 px) */
        const b = map.getBounds(), hh = map.getContainer().clientHeight || 844, span = (b.getNorth() - b.getSouth()) * Math.max(.5, (hh - 300) / hh), have = (n0 - s0) * .98; if (span > have && have > 0 && !wideRoutes) map.setZoom(map.getZoom() + Math.log2(span / have)); };
      map.once('load', fit); }
    const ready = new Promise(res => map.once('load', () => { map.easeTo({pitch: 0, duration: 1600, easing: x => 1 - Math.pow(1 - x, 3)}); setTimeout(() => { settle(); res(); }, 1650); }));
    /* all routes of the city on the map at once, each with the same light running along it from its start, in step */
    const flows = []; let flowSel = -1;
    /* each route its own colour (owner, 12-06); a light runs start → end along every route in step, brightening to white */
    const rgbOf = hx => [1, 3, 5].map(i => parseInt(hx.substr(i, 2), 16));
    const flowGrad = (ph, on, glow, col) => { const c = rgbOf(col || '#FFFFFF'), st = []; for (let i = 0; i <= 32; i++) { const x = i / 32, d = ((ph - x) % 1 + 1) % 1, a = d < .3 ? Math.pow(1 - d / .3, 1.6) : 0;
      const al = glow ? a * (on ? .7 : .25) : (on ? .85 : .35); const k = glow ? 0 : a * .6, m = v => Math.round(v + (255 - v) * k);
      st.push(x, `rgba(${m(c[0])},${m(c[1])},${m(c[2])},${al.toFixed(3)})`); } return ['interpolate', ['linear'], ['line-progress'], ...st]; };
    function flow(t) { if (!flows.length || (flows._n = (flows._n || 0) + 1) % 2) return; const ph = typeof RM !== 'undefined' && RM.matches ? .6 : (t * .16) % 1;
      flows.forEach(id => { const i = +id.slice(5); const on = flowSel < 0 || flowSel === i; try { const col = XROUTE_COL[i % XROUTE_COL.length]; map.setPaintProperty(id, 'line-gradient', flowGrad(ph, on, false, col)); map.setPaintProperty(id + '-g', 'line-gradient', flowGrad(ph, on, true, col)); map.setPaintProperty(id, 'line-opacity', on ? 1 : .3); map.setPaintProperty(id + '-c', 'line-opacity', on ? .9 : .2); map.setPaintProperty(id + '-k', 'line-opacity', on ? 1 : .3); } catch (e) {} }); }
    ready.then(() => { if (!opt.routes) return; opt.routes.forEach((ln, i) => { if (!ln || ln.length < 2) return; const id = 'xflow' + i;
      map.addSource(id, {type: 'geojson', lineMetrics: true, data: {type: 'Feature', geometry: {type: 'LineString', coordinates: ln}}});
      map.addLayer({id: id + '-c', type: 'line', source: id, layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#F7F1E3', 'line-width': 11, 'line-opacity': .9}});
      map.addLayer({id: id + '-k', type: 'line', source: id, layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#0B1230', 'line-width': 8.5}});
      map.addLayer({id: id + '-g', type: 'line', source: id, layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-width': 14, 'line-blur': 8, 'line-gradient': flowGrad(0, true, true, XROUTE_COL[i % XROUTE_COL.length])}});
      map.addLayer({id, type: 'line', source: id, layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-width': 5.5, 'line-gradient': flowGrad(0, true, false, XROUTE_COL[i % XROUTE_COL.length])}}); flows.push(id); }); });
    raf = requestAnimationFrame(loop);
    const api = {map, host, markers, starts, ready, select(i) { flowSel = i; },
      drift(v) { on = v && !xmRM(); if (on) { settle(); t0 = performance.now(); } },
      /* glide to a set of points (a route, a tree) and keep drifting there */
      focus(lnglats, pad, pitch) { on = false; const b = xmBounds(lnglats); const c = map.cameraForBounds(b, {padding: pad || {top: 40, bottom: 60, left: 50, right: 50}, maxZoom: 16.2}) || map.cameraForBounds(b, {padding: 10, maxZoom: 16.2}); if (!c) { on = true; return; }
        map.easeTo({center: c.center, zoom: c.zoom, pitch: 0, bearing: map.getBearing(), duration: 1400, easing: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2});
        setTimeout(() => { settle(); t0 = performance.now(); on = !xmRM() && !api.still; }, 1450); },
      line(id, coords, lit) { const src = map.getSource(id); const data = {type: 'Feature', geometry: {type: 'LineString', coordinates: coords}};
        if (src) src.setData(data); else { map.addSource(id, {type: 'geojson', data}); map.addLayer({id: id + '-g', type: 'line', source: id, layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#FFE2A0', 'line-width': 12, 'line-opacity': .22, 'line-blur': 6}});
          map.addLayer({id, type: 'line', source: id, layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#FFF2D2', 'line-width': 3, 'line-dasharray': lit ? [1, 0] : [1.2, 1.6]}}); } },
      stop() { cancelAnimationFrame(raf); try { map.remove(); } catch (e) {} }};
    XMAP = api; return api;
  });
}
/* route colours on the navy map: ice blue, rose, lavender, mint, apricot, silver (gold is the roads' colour) */
/* 3D Christmas-tree marker: Microsoft Fluent Emoji "Christmas tree" 3D (MIT, github.com/microsoft/fluentui-emoji), embedded */
const XM_TREE3D = 'data:image/png;base64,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';
const XROUTE_COL = ['#7CC8FF', '#FF8FB1', '#B9A2FF', '#7FE3C4', '#FFB27A', '#E6E9F2'];
function xmRouteLine(city, r) { const p = (XM.paths || {})[r.id]; if (p && p.length > 1) return p; return [[r.start.lng, r.start.lat]].concat(r.stops.map(id => { const t = xmTree(city, id); return t ? [t.lng, t.lat] : null; }).filter(Boolean)); }

let XM_CUR = null, XM_SEL = -1;
/* the city screen (owner 12-06): the sheet lists the routes without scrolling; tapping a start marker, a route line or
   a card selects that route — the map zooms onto it and the sheet turns into the route's description (its stops, in
   order, with rough locations) with 返回 (zoom back out to the whole city) on the left and 选择 on the right. */
function xmasCity(cid) {
  const city = xmCity(cid); XM_CUR = cid; XM_SEL = -1; clearLayers(); S = null; setLook('stardust', 'xmas');
  const el = screen('xcity'); const host = h('div', {class: 'xcity__map'}); el.append(host);
  el.append(h('div', {class: 'tophd'}, circleBtn('back', xmasCities, '换一座城'), h('div', {class: 'tophd__t', text: city.name + ' · 圣诞寻树'})));
  const col = XCOL.get(), got = city.trees.filter(t => col[t.id]).length, L = String.fromCharCode;
  const head = h('div', {class: 'xcity__head'}, h('b', {text: city.blurb || ''}), h('span', {text: city.best_time || ''}));
  const book = h('button', {class: 'xcity__book', onclick: () => xmBook(city)}, h('b', {text: got + ' / ' + city.trees.length}), h('span', {text: '图鉴'}));
  const cards = city.routes.map((r, i) => { const fr = r.stops.map(id => xmTree(city, id)).filter(Boolean);
    return h('button', {class: 'xr', style: '--rc:' + XROUTE_COL[i % XROUTE_COL.length], onclick: () => pick(i)}, h('i', {text: L(65 + i)}),
      h('div', {}, h('b', {text: r.name}), h('span', {class: 'xr__m', text: '走路 ' + r.km + ' 公里 · 约 ' + xmHm(r.mins) + ' · ' + fr.length + ' 棵树' + (xmRouteFacts(city, r).paid.length ? ' · 含 ' + xmRouteFacts(city, r).paid.length + ' 处收费' : '')}), h('span', {class: 'xr__fit', text: xmRouteFacts(city, r).fit}))); });
  const list = h('div', {class: 'xcity__pane xcity__pane--list'}, head, h('div', {class: 'xcity__rs'}, cards), h('div', {class: 'xcity__acts'}, book, h('div', {class: 'xcity__hint', text: '点地图上的路线，或下面的一条'})));
  const detail = h('div', {class: 'xcity__pane xcity__pane--detail', hidden: true});
  const run = XRUN.get(), rr = run && run.city === city.id && city.routes.find(q => q.id === run.route);
  if (rr) list.prepend(h('div', {class: 'xcity__resume'}, h('div', {}, h('small', {text: '上次走到'}), h('b', {text: rr.name + ' · ' + C_NO(run.ci || 0)})),
    h('button', {class: 'xd__back', text: '重新开始', onclick: e => { XRUN.set(null); e.currentTarget.closest('.xcity__resume').remove(); }}), h('button', {class: 'xcity__go', text: '继续', onclick: () => xmResume(run)})));
  const sheet = h('div', {class: 'xcity__sheet'}, list, detail); el.append(sheet);
  let api = null, sel = -1, xmMapReady = null;
  xmMap(host, city, {routes: city.routes.map(r => xmRouteLine(city, r))}).then(a => { api = a; if (!a) { host.append(h('div', {class: 'xcity__nomap', text: '地图加载失败，仍可直接选路线出发'})); return; }
    a.starts.forEach((s, i) => s.addEventListener('click', () => pick(i))); xmMapReady && xmMapReady(a);
    a.ready.then(() => { a.home = {center: a.map.getCenter(), zoom: a.map.getZoom()}; });
    /* the map is not draggable; a tap on a route line (12 px slop) picks that route */
    host.addEventListener('click', ev => { if (ev.target.closest('.xst,.maplibregl-marker')) return; const r0 = host.getBoundingClientRect(), x = ev.clientX - r0.left, y = ev.clientY - r0.top;
      const layers = city.routes.map((_, i) => 'xflow' + i + '-c').filter(id => a.map.getLayer(id)); if (!layers.length) return;
      const f = a.map.queryRenderedFeatures([[x - 12, y - 12], [x + 12, y + 12]], {layers})[0]; if (f) pick(+f.layer.id.replace(/\D/g, '')); }); });
  /* the sheet animates its height between list and detail (owner rule: popup height follows its content) */
  const morph = fn => { const h0 = sheet.offsetHeight; fn(); const h1 = sheet.offsetHeight; if (!xmRM() && Math.abs(h1 - h0) > 2) sheet.animate([{height: h0 + 'px'}, {height: h1 + 'px'}], {duration: 340, easing: 'cubic-bezier(.2,.9,.3,1)'}); return h1; };
  const allLines = () => [].concat(...city.routes.map(q => xmRouteLine(city, q)));
  function pick(i) { if (!api && XMAP && XMAP.host === host) api = XMAP; sel = i; XM_SEL = i; const r = city.routes[i], fr = r.stops.map(id => xmTree(city, id)).filter(Boolean), c = XROUTE_COL[i % XROUTE_COL.length];
    const sh = morph(() => { detail.innerHTML = ''; detail.style.setProperty('--rc', c);
      detail.append(h('div', {class: 'xd__hd'}, h('i', {text: L(65 + i)}), h('div', {}, h('b', {text: r.name}), h('span', {text: '走路 ' + r.km + ' 公里 · 约 ' + xmHm(r.mins) + ' · ' + fr.length + ' 棵树'}))),
        h('div', {class: 'xd__from', text: '从 ' + r.start.name + ' 出发' + (r.start.how ? ' · ' + r.start.how : '')}),
        (() => { const f = xmRouteFacts(city, r), sm = xmStoryMin(); return h('div', {class: 'xd__facts'},
          h('span', {text: '故事约 ' + xmHm(sm) + '，比走路长，可以坐下来听；中途可「今天先到这儿」，改天接着走'}),
          f.rest ? h('span', {text: f.rest + ' 处可以歇脚、上洗手间、暖和一下'}) : null,
          city.best_time ? h('span', {text: '建议：' + city.best_time}) : null,
          f.paid.length ? h('span', {class: 'paid', text: '收费：' + f.paid.map(t => t.name.split(' · ')[0] + (t.fee ? ' ' + t.fee : '')).join('；')}) : null,
          f.old.length ? h('span', {text: f.old.length + ' 处是往年信息，以现场为准'}) : null,
          f.cold ? h('span', {text: f.cold}) : null); })(),
        h('ol', {class: 'xd__stops'}, fr.map((t, k) => h('li', {}, h('b', {text: t.name.split(' · ')[0]}), h('span', {text: (t.addr || t.venue || '').slice(0, 20) + (t.free === false ? ' · 需购票' : '')})))),
        h('div', {class: 'xcity__acts xd__acts'}, h('button', {class: 'xd__back', text: '返回', onclick: back}), h('button', {class: 'xcity__go', text: '选择这条路线', onclick: () => xmStart(city, r)})));
      list.hidden = true; detail.hidden = false; el.classList.add('picked'); });
    cards.forEach((c0, k) => c0.classList.toggle('on', k === i));
    if (api) { api.still = true; api.drift(false); api.select(i);
      Object.entries(api.markers).forEach(([id, m]) => { const n = r.stops.indexOf(id); m.el.classList.toggle('dim', n < 0); m.el.dataset.n = n >= 0 ? String(n + 1) : ''; m.el.classList.toggle('num', n >= 0); });
      api.starts.forEach((s0, k) => s0.classList.toggle('on', k === i));
      const extra = Math.max(20, sh - 330 + 24); api.focus(xmRouteLine(city, r), {top: 24, bottom: extra, left: 40, right: 40}, 0); } }
  function back() { if (!api && XMAP && XMAP.host === host) api = XMAP; sel = -1; XM_SEL = -1; morph(() => { detail.hidden = true; list.hidden = false; el.classList.remove('picked'); });
    cards.forEach(c0 => c0.classList.remove('on'));
    if (api) { api.still = false; api.select(-1); Object.values(api.markers).forEach(m => { m.el.classList.remove('dim', 'num'); m.el.dataset.n = ''; }); api.starts.forEach(s0 => s0.classList.remove('on'));
      api.focus(allLines(), {top: 24, bottom: 40, left: 40, right: 40}, 0); } }
  /* tapping a tree on the map: if it belongs to a route, open that route; its name and line either way */
  xmMapReady = a => { Object.entries(a.markers).forEach(([id, m]) => { m.el.style.pointerEvents = 'auto'; m.el.setAttribute('role', 'button'); const t = xmTree(city, id); m.el.setAttribute('aria-label', t ? t.name : id);
      m.el.addEventListener('click', ev => { ev.stopPropagation(); const k = sel >= 0 && city.routes[sel].stops.includes(id) ? sel : city.routes.findIndex(q => q.stops.includes(id));
        if (k >= 0 && k !== sel) pick(k); toast((t ? t.name : id) + (t && t.say ? '　' + t.say : '')); }); });
    a.starts.forEach((s0, k) => { s0.setAttribute('role', 'button'); s0.setAttribute('aria-label', '路线 ' + L(65 + k) + '：' + city.routes[k].name); }); };
  el._cleanup = () => api && api.stop();
  requestAnimationFrame(() => el.classList.add('in'));
}

/* the 图鉴: every tree of the city, lit once photographed */
function xmBook(city) {
  const col = XCOL.get();
  const grid = h('div', {class: 'xbk'}, city.trees.map(t => h('button', {class: 'xbk__c' + (col[t.id] ? ' got' : ''), onclick: e => { const im = e.currentTarget.querySelector('img'); if (im) lightbox(im, t.name); }},
    t.img ? h('img', {src: xmImg(t.img), alt: t.name, loading: 'lazy'}) : h('span', {class: 'xbk__ph'}), h('b', {text: t.name}), h('span', {text: col[t.id] ? '已点亮' : (t.free === false ? '需购票' : t.kind === 'shop' ? '小店' : '未点亮')}))));
  pop({k: city.name + ' · 圣诞树图鉴', t: Object.keys(col).filter(id => city.trees.some(t => t.id === id)).length + ' / ' + city.trees.length + ' 棵已点亮', extra: grid, cls: 'pop--xbk', go: '好'});
}

/* ---------- 3 · build the route as a theme and start it ---------- */
function xmGame(city, r) {
  const st = XM.story, trees = r.stops.map(id => xmTree(city, id)).filter(Boolean), N = trees.length, id = 'xm-' + r.id;
  /* spread the route's trees over the story's chapters as evenly as they go (a short route leaves later chapters
     without a stop: their story then plays straight on after the last tree) */
  const NC = st.chapters.length;
  /* five photo moments (owner 12-06): each is a new Dickens-style paragraph that describes a Christmas tree inside a
     scene (chapters[].tree_moments, anchored after a scenery paragraph, or at the chapter's END); the photo stop
     follows it and earns that moment's badge — five badges in all. The route's real trees fill the moments in order
     (first and last tree at the first and last moment); a route with fewer trees gets "沿途的一棵圣诞树" moments, where
     any Christmas tree or Christmas window on the way counts. */
  const moments = []; st.chapters.forEach((C, ci) => (C.tree_moments || []).forEach(m => moments.push({ci, ...m})));
  const M = moments.length, slot = new Array(M).fill(null);
  /* every tree of the route is walked, in route order (audits A-05 / B-08): the first one (or more, on long routes)
     are 路过 stops in stave one — you arrive, it goes into the 图鉴, no photo — and the rest fill the owner's photo
     moments; the route's last tree is always the last moment. Moments without a tree: 沿途的一棵圣诞树. */
  const nPass = N >= 2 ? Math.max(1, N - M) : 0, passT = trees.slice(0, nPass), momT = trees.slice(nPass);
  if (momT.length) { slot[M - 1] = momT[momT.length - 1]; const mid = momT.slice(0, -1); const pref = mid.length >= M - 1 ? [...Array(M - 1).keys()] : [0, 2, 1, 3].filter(j => j < M - 1).slice(0, mid.length).sort((x, y) => x - y); pref.forEach((j, q) => { slot[j] = mid[q]; }); }
  const first = trees[0], last = trees[N - 1], short = t => (t ? t.name.split(' · ')[0] : ''), fill = x => String(x).replace(/\{城\}/g, city.name).replace(/\{首树\}/g, short(first)).replace(/\{末树\}/g, short(last));
  const nodes = {}, chapters = [], T = (who, text) => ({k: 'text', text: fill(text)});   /* speakers are for the voice actors only: a name on screen would give the twist away */
  let k = 0;
  const anyTree = j => ({id: id + '-any' + j, anywhere: true, name: '沿途的一棵圣诞树', venue: '', addr: '', kind: 'any', free: true, season: '2026',
    say: '路上看见的任何一棵圣诞树，或者一扇圣诞橱窗，都算。', photo: '找一棵最亮的，退后两步竖拍整棵树', photo_time: '', img: null});
  const momentNode = (j, cid) => { const t = slot[j] || anyTree(j), m = moments[j], nid = id + '-n' + (++k);
    nodes[nid] = {num: k, name: t.name, addr: t.addr || t.venue || '', desc: t.say || t.style || '', chapter: cid, tree: t, badge: m.badge, badgeNo: j + 1,
      kit: {type: 'photo', title: t.name, cardTitle: '圣诞寻树 · ' + m.badge, note: t.photo || '站到最好的位置，把整棵树拍进来', req: st.photoReq || '画面里有圣诞树或圣诞氛围', style: 'foil'},
      story: st.arrive[(k - 1) % st.arrive.length], hints: [], pass: st.leave[(k - 1) % st.leave.length], fail: '', cool: 0};
    return {k: 'node', id: nid}; };
  const passNode = (t, cid) => { const nid = id + '-n' + (++k);
    nodes[nid] = {num: k, name: t.name, addr: t.addr || t.venue || '', desc: t.say || t.style || '', chapter: cid, tree: t, passBy: true,
      kit: {type: 'photo', title: t.name, note: t.photo || '', req: ''}, story: st.arrive[(k - 1) % st.arrive.length], hints: [], pass: st.leave[(k - 1) % st.leave.length], fail: '', cool: 0};
    return {k: 'node', id: nid}; };
  st.chapters.forEach((C, ci) => {
    const cid = id + '-c' + (ci + 1), blocks = [];
    if (ci === 0) st.intro.lines.forEach(([w, t]) => blocks.push(T(w, t)));
    const here = moments.map((m, j) => ({m, j})).filter(x => x.m.ci === ci);
    const put = x => { x.m.lines.forEach(([w, t]) => blocks.push(T(w, t))); blocks.push(momentNode(x.j, cid)); };
    const BL = [C.open_lines].concat(C.beat_lines), passAt = {};
    if (ci === 0 && passT.length) passT.forEach((t, q) => { passAt[Math.min(BL.length - 1, Math.round((q + 1) * BL.length / (passT.length + 1)))] = (passAt[Math.round((q + 1) * BL.length / (passT.length + 1))] || []).concat([t]); });
    /* owner 12-06: a photo moment with no real tree on this route reads the original paragraph (no Christmas tree) and has no stop */
    BL.forEach((B, bi) => { (passAt[bi] || []).forEach(t => blocks.push(passNode(t, cid))); B.forEach(([w, x]) => {
      const hit = here.find(h0 => h0.m.anchor !== 'END' && !h0.done && x.startsWith(h0.m.anchor));
      if (hit && !slot[hit.j]) { hit.done = true; if (hit.m.alt) blocks.push(T(w, hit.m.alt)); return; }
      blocks.push(T(w, x)); if (hit) { hit.done = true; put(hit); } }); });
    here.filter(h0 => !h0.done).forEach(h0 => { if (slot[h0.j]) put(h0); });   /* END moments, and any anchor not found, close the chapter */
    /* the last photo is a choice: two happy endings on the same route */
    if (ci === st.chapters.length - 1 && st.choice) { const nid = id + '-choice'; const ch = st.choice;
      nodes[nid] = {num: ++k, name: ch.title, addr: '', desc: ch.body, chapter: cid, choice: true, story: ch.body, hints: [], pass: '', fail: '', cool: 0,
        kit: {type: 'branch', title: ch.title, start: 's', steps: Object.assign({s: {title: ch.title, body: ch.body, end: false, label: '', opts: ch.opts.map((o, q) => ({t: o.t, next: 'e' + q}))}},
          ...ch.opts.map((o, q) => ({['e' + q]: {title: o.end, body: '', end: true, label: o.end.split(' · ')[1] || o.end, opts: []}})))}};
      blocks.push({k: 'node', id: nid}); }
    chapters.push({id: cid, name: C.name, desc: C.description || '', end: false, img: xmPlate(XM_PLATES.chapters[ci]), blocks});
  });
  chapters.push({id: id + '-end', name: st.ending.name, desc: st.ending.description, end: true, img: xmPlate(XM_PLATES.chapters[4]), blocks: st.ending.lines.map(([w, t]) => T(w, t))});
  if (st.ending2) chapters.push({id: id + '-end2', name: st.ending2.name, desc: st.ending2.description, end: true, img: xmPlate(XM_PLATES.chapters[5]), blocks: st.ending2.lines.map(([w, t]) => T(w, t))});
  /* the corner mini-map and nav popup draw this route's real walking path (no invented streets or turns) */
  { const ln = xmRouteLine(city, r), lat0 = ln[0][1], lng0 = ln[0][0], mpp = 1.6, kx = 111320 * Math.cos(lat0 * Math.PI / 180) / mpp, ky = 110540 / mpp;
    const P = ln.map(([x, y]) => [(x - lng0) * kx, (lat0 - y) * ky]), xs = P.map(p => p[0]), ys = P.map(p => p[1]), pad = 240, x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
    const pts = P.map(([x, y]) => [Math.round(x - x0), Math.round(y - y0)]), tp = trees.map(t => [Math.round((t.lng - lng0) * kx - x0), Math.round((lat0 - t.lat) * ky - y0)]);
    if (typeof MAPS !== 'undefined') { MAPS[id] = {path: pts, stops: [pts[0]].concat(tp), steps: [], w: Math.round(Math.max(...xs) - x0 + pad), h: Math.round(Math.max(...ys) - y0 + pad), mpp, km: r.km, img: {dark: '', light: ''}}; if (typeof LAYOUTS !== 'undefined') delete LAYOUTS[id]; } }
  /* minutes of story after each stop, until the next one — so a family knows when to sit down (review 12-06) */
  { let last = null, acc = 0; chapters.forEach(ch => ch.blocks.forEach(b => { if (b.k === 'text') acc += b.text.length; else if (b.k === 'node') { if (last) nodes[last].after = Math.round(acc / XM_CPM); last = b.id; acc = 0; } }));
    if (last) nodes[last].after = Math.round(acc / XM_CPM); }
  return {id, xmas: true, xcity: city.id, xroute: r.id, name: '圣诞寻树', subtitle: st.subtitle, desc: st.credit, city: city.name, addr: r.start.name, mins: String(r.mins), km: String(r.km),
    look: {style: 'STARDUST', palette: 'xmas', font: 'hand', tone: 'WARM'}, card: xmImg((city.bgs || [])[0]) || xmImg((trees[0] || {}).img), cover: xmImg((city.bgs || [])[0]) || xmImg((trees[0] || {}).img),
    bgm: (GAMES[0] || {}).bgm, chapters, nodes};
}
function xmPrep(g) {
  EXTRA[g.id] = {year: 1996, guide: 'cat', char: {n: '讲故事的人', d: '陪你边走边讲故事', av: '讲', open: '准备好了吗？在这座热闹的城市里，我们一起走进一个狄更斯的故事。',
    persona: '你是一位带人边逛边讲故事的长辈（像一位亲切的阿姨，但从不自称阿姨或奶奶），说话亲切、轻快、带一点幽默。玩家正在城里看圣诞树，你陪着聊天、提醒保暖、夸他拍的树。不剧透故事结局。', sugs: ['小提姆后来怎么样了？', '这棵树哪里拍最好看？', '你最喜欢哪棵树？'],
    fb: ['慢慢看，不着急。冷了就买杯热的。', '站到灯最亮的那一侧，人站在树的三分之一处。', '冷了就进商场暖一暖，故事等你。', '拍树的时候，往后退两步，把树顶的星星也拍进去。']}};
    Object.defineProperty(THEME_REWARD, g.id, {configurable: true, enumerable: true, get: () => ({take: S && S.ending && /结局二/.test(S.ending.name) ? '收下 2026 年的这一页' : '收下 2027 年的那盏灯', mark: '颂歌'})});
}
function xmStart(city, r) {
  const g = xmGame(city, r); xmPrep(g);
  if (XMAP) { XMAP.stop(); XMAP = null; }
  OVR = {style: null, pal: null}; startGame(g, true); S.opened = true; panelPaint();
  chapterGate(0, () => openChapter());
}

/* stops: the card is the tree itself — its real photo (tap to enlarge), free or paid, when it lights, where to stand */
const _nextCardX = nextCard;
nextCard = function (st) {
  if (!S || !S.g.xmas) return _nextCardX(st);
  if (st.n.choice) { const el = h('div', {class: 'nx xnx xnx--choice', 'data-i': st.i, role: 'button', tabindex: '0'}, h('div', {class: 'nx__b'}, h('div', {class: 'nx__k', text: st.n.name}), h('div', {class: 'xnx__say', text: st.n.desc}), h('div', {class: 'nx__r'}, h('span', {class: 'nx__go', text: '做个选择'}))));
    /* owner 12-06: the choice decides the ending — say so clearly once it is made */
    const chosen = () => { const e = S && S.ending, o = e && (XM.story.choice.opts || []).find(x => x.end === e.name); return {e, o}; };
    el.addEventListener('click', () => { if (st.done) return; if (el.classList.contains('playing')) return;
      playStop(st, () => { S._sheetOpen = false; S.resolve && S.resolve(st); const {e} = chosen(); if (e) { toast('结局已定：' + e.name); vibrate(14); } }); });   /* resolve: reveals 进入结局 (audit B-01) */
    el._st = st; el._paint = () => { el.classList.toggle('done', !!st.done); if (!st.done) return; const {e, o} = chosen();
      el.querySelector('.nx__k').textContent = '你替万斯选了'; el.querySelector('.xnx__say').textContent = o ? o.t : (st.result || '');
      el.querySelector('.nx__r').innerHTML = ''; if (e) el.querySelector('.nx__r').append(h('span', {class: 'xnx__end', text: '→ ' + e.name + '，往下读'})); }; el._paint(); return el; }
  const t = st.n.tree || {}, got = XCOL.has(t.id);
  const pic = t.img ? h('button', {class: 'xnx__pic', 'aria-label': t.name + '，点开看大图', onclick: e => { e.stopPropagation(); lightbox(e.currentTarget.querySelector('img'), t.name); }}, h('img', {src: xmImg(t.img), alt: t.name, loading: 'lazy'})) : null;
  const tags = h('div', {class: 'xnx__tags'}, h('span', {class: t.free === false ? 'paid' : 'free', text: t.free === false ? '需购票' + (t.fee ? ' · ' + t.fee : '') : '免费'}), xmRest(t) ? h('span', {class: 'rest', text: xmRest(t)}) : null, t.lights && t.lights !== 'unknown' ? h('span', {text: t.lights}) : null, t.height_m ? h('span', {text: '约 ' + t.height_m + ' 米'}) : null, t.kind === 'shop' ? h('span', {text: '小店'}) : t.kind === 'market' ? h('span', {text: '市集'}) : t.kind === 'church' ? h('span', {text: '教堂'}) : t.kind === 'hotel' ? h('span', {text: '酒店大堂'}) : null,
    String(t.season || '').indexOf('2026') !== 0 ? h('span', {class: 'old', text: '往年信息 · 以现场为准'}) : null);
  const el = h('div', {class: 'nx xnx', 'data-i': st.i, role: 'button', tabindex: '0'}, pic,
    h('div', {class: 'nx__b'}, h('div', {class: 'nx__k'}), st.n.badge ? h('div', {class: 'xnx__badge'}, h('i', {text: String(st.n.badgeNo)}), '拍下这里，得徽章「' + st.n.badge + '」') : st.n.passBy ? h('div', {class: 'xnx__badge xnx__badge--pass', text: '顺路经过 · 到了就收进图鉴'}) : null, h('div', {class: 'nx__t', text: st.n.name}), tags,
      (t.say || t.style) ? h('div', {class: 'xnx__style', text: t.say || t.style}) : null,   /* owner 12-06: little narration on the card — one line on the spot, then where to stand */
      t.photo ? h('div', {class: 'xnx__tip'}, h('b', {text: '最佳机位' + (t.photo_time ? ' · ' + t.photo_time : '')}), h('span', {text: t.photo})) : null,
      t.eat && t.eat.length ? h('div', {class: 'xnx__tip'}, h('b', {text: '顺路暖一暖'}), h('span', {text: t.eat.slice(0, 2).join('；')})) : null,
      h('div', {class: 'nx__a'}), h('div', {class: 'nx__r'})));
  el.addEventListener('click', () => { if (st.done) return toast(st.n.name + ' · 已收进图鉴'); if (el.classList.contains('playing')) return; openStop(st, null, true); });
  el._st = st; el._paint = () => { paintCard(el, st); el.querySelector('.nx__a').textContent = st.done ? '' : (t.addr || ''); if (got || st.done) el.classList.add('xgot'); if (st.done) { if (st.n.after >= 20 && !el.querySelector('.xnx__sit')) el.querySelector('.nx__b').append(h('div', {class: 'xnx__sit', text: '下面这段故事约 ' + xmHm(st.n.after) + (t.eat && t.eat.length ? '，适合在「' + t.eat[0] + '」坐下来听' : '，找个暖和的地方坐下来听吧')})); el.querySelector('.nx__k').textContent = '第 ' + (st.i + 1) + ' 棵 · ' + (st.result === '已路过' ? '已路过 · 收进图鉴' : /未拍照/.test(st.result || '') ? '已到过' : '已拍下 · 收进图鉴'); const r = el.querySelector('.nx__r'); r.innerHTML = ''; r.append(h('i', {class: 'nx__ok', text: '✓'}), /未拍照/.test(st.result || '') ? '到过了，没拍照' : '已拍下'); } }; el._paint(); return el;
};
/* a stop is done → the tree lights up in the 图鉴 */
const _playStopX = playStop;
playStop = function (st, cb) { if (!S || !S.g.xmas) return _playStopX(st, cb); const n0 = S.photos.length;
  return _playStopX(st, (...a) => { if (st.n.badge) (S.xbadges = S.xbadges || {})[st.n.badgeNo] = st.n.badge;
    if (st.n.tree) { if (!st.n.tree.anywhere) XCOL.add(st.n.tree.id); if (S.photos.length > n0) (S._xshots = S._xshots || {})[st.n.tree.id] = S.photos[S.photos.length - 1].src; } cb && cb(...a); }); };

/* between chapters: back to the living city map — the next tree glows, the route lit up to here */
const _showRouteX = showRoute;
showRoute = function () {
  if (!S || !S.g.xmas) return _showRouteX();
  const city = S.xcity, r = S.xroute, st = S.next(); clearLayers();
  const el = screen('xcity xleg'); const host = h('div', {class: 'xcity__map'}); el.append(host);
  el.append(h('div', {class: 'tophd'}, circleBtn('back', () => leaveConfirm(), '返回'), h('div', {class: 'tophd__t', text: city.name + ' · ' + C_NO(S.ci)})));
  const t = st && st.n.tree;
  el.append(h('div', {class: 'xcity__sheet'}, h('div', {class: 'xleg__k', text: '下一棵树'}), h('div', {class: 'xleg__t', text: t ? t.name : ''}), h('div', {class: 'xleg__a', text: t ? (t.anywhere ? '路上看见的任何一棵圣诞树都算' : (t.addr || '')) : ''}),
    t && !t.anywhere && st ? h('div', {class: 'xleg__m', text: '约 ' + Math.max(50, Math.round(st.m / 10) * 10) + ' 米 · 步行 ' + Math.max(1, Math.ceil(st.min)) + ' 分钟'}) : null,
    h('div', {class: 'xcity__acts'}, t && !t.anywhere && st ? h('button', {class: 'xd__back', text: '导航去这里', onclick: () => openInMaps(st)}) : null, h('button', {class: 'xcity__go', text: '开始' + C_NO(S.ci), onclick: () => chapterGate(S.ci, () => openChapter())}))));
  /* only this route on the leg map, drawn once the style has loaded (audit B-02) */
  const ri = city.routes.indexOf(r);
  xmMap(host, city, {pitch: 0, routes: city.routes.map((q, i) => i === ri ? xmRouteLine(city, q) : [])}).then(a => { if (!a) return; el._cleanup = () => a.stop(); const ln = xmRouteLine(city, r);
    a.starts.forEach(s0 => { s0.style.display = 'none'; });   /* the next tree matters here, not the route's start letter (r3-8) */
    Object.entries(a.markers).forEach(([id, m]) => { m.el.classList.toggle('dim', !r.stops.includes(id)); m.el.classList.toggle('next', !!(t && id === t.id)); m.el.classList.toggle('got', S.stops.some(x => x.done && x.n.tree && x.n.tree.id === id)); });
    a.ready.then(() => { a.select(ri); a.focus(t && t.lng != null ? [[t.lng, t.lat], ...ln] : ln, {top: 56, bottom: 40, left: 46, right: 46}, 0); }); });   /* the map's own padding already clears the sheet; a little more room under the header (r3-8) */
};

/* any start of a Christmas route (the ticket flow or a test driver) gets its companion, reward and city */
const _startGameX = startGame;
startGame = function (g, quiet) { document.querySelectorAll('.xdone,.xcard,.xbau,.xflip').forEach(n => n.remove()); if (g && g.xmas) xmPrep(g); document.body.classList.toggle('xmas-on', !!(g && g.xmas)); const r = _startGameX.apply(this, arguments); if (g && g.xmas && S) { S.xcity = xmCity(g.xcity); S.xroute = S.xcity.routes.find(x => x.id === g.xroute); S.opened = true; } return r; };

/* a relaxed walk for family and friends: none of the puzzle themes' bookkeeping — no backpack items, no stats,
   no 念头 / 伏笔 cards, no points toast. The tree card collapses to the tree once it is collected. */
const xmQuiet = () => typeof S !== 'undefined' && S && S.g && S.g.xmas;
{ const _ig = itemGive; itemGive = function () { if (xmQuiet()) return; return _ig.apply(this, arguments); };
  const _sa = statAdd; statAdd = function () { if (xmQuiet()) return 0; return _sa.apply(this, arguments); };
  const _ec = eggCard; eggCard = function () { if (xmQuiet()) return; return _ec.apply(this, arguments); }; }

/* a photo that is not there (not copied in yet, or offline) falls back to a knit panel instead of a broken image */
document.addEventListener('error', e => { const im = e.target; if (!im || im.tagName !== 'IMG') return;
  const box = im.closest('.xnx__pic,.xcs__c,.xbk__c,.tkh__t--xmas .tkh__head,.sc__img'); if (!box || !(xmQuiet() || box.closest('.xcs,.tkh__t--xmas,.pop--xbk'))) return;
  im.remove(); if (!box.querySelector('.xknit')) box.prepend(h('span', {class: 'xknit'})); }, true);

/* ===== knitted animations at the start and the end (owner's Pinterest motion references: ugly-sweater knit loops,
   cross-stitch tree, knitted lettering). A knitting machine works up from the bottom row by row — a needle of light
   runs along each row and leaves stitches behind — until a cross-stitch Christmas tree stands on the sweater; the
   star springs in, the ornament stitches twinkle, snow falls over the wool. The end knits the same tree with a
   Polaroid frame below and every light on. Each loop is drawn with its own shading (knitFabric's stitch). ===== */
function xmKnitChart(cols, rows, mode) {
  const g = Array.from({length: rows}, () => Array(cols).fill('n')), put = (r, c, v) => { if (r >= 0 && r < rows && c >= 0 && c < cols) g[r][c] = v; };
  const band = (r0, flip) => { for (let c = 0; c < cols; c++) { put(r0, c, 'r'); put(r0 + 1, c, c % 4 === 1 ? 'w' : 'r'); put(r0 + 2, c, 'r'); const k = c % 6, hh = k < 3 ? k : 6 - k; put(flip ? r0 - 1 - hh : r0 + 3 + hh, c, 'w'); } };
  band(1, false); band(rows - 4, true);
  const cx = cols >> 1, top = Math.round(rows * .2), tiers = [[0, 5, 1], [5, 11, 3], [11, 18, 5]];
  tiers.forEach(([a, b, w0]) => { for (let r = a; r < b; r++) { const half = w0 + (r - a); for (let c = -half; c <= half; c++) put(top + r, cx + c, 'g2'); } });
  for (let r = 18; r < 21; r++) for (let c = -1; c <= 1; c++) put(top + r, cx + c, 'b');
  /* the garland: a diagonal of ivory stitches, and ornaments (red / gold / ivory) on alternate tiers */
  for (let r = 2; r < 18; r++) { const half = (r < 5 ? 1 + r : r < 11 ? 3 + r - 5 : 5 + r - 11); const c = -half + ((r * 3) % (half * 2 + 1)); if ((r % 3) === 0) put(top + r, cx + c, ['o1', 'o2', 'o3'][r % 3 === 0 ? (r / 3) % 3 : 0]); }
  [[3, -1, 'o1'], [7, 2, 'o2'], [9, -4, 'o3'], [13, 4, 'o1'], [15, -3, 'o2'], [16, 7, 'o3'], [12, -7, 'o2']].forEach(([r, c, v]) => put(top + r, cx + c, v));
  /* the end: the gold pocket watch hangs under the tree on its chain, hands at twelve */
  if (mode === 'end') { const r0 = top + 28, R0 = 5; for (let r = -R0 - 1; r <= R0 + 1; r++) for (let c = -R0 - 1; c <= R0 + 1; c++) { const d = Math.hypot(c, r * 1.15); if (d <= R0 + .6) put(r0 + r, cx + c, d > R0 - .6 ? 'o2' : 'w'); }
    for (let r = 1; r <= 4; r++) put(r0 - r, cx, 'n'); put(r0, cx, 'n'); for (let r = top + 21; r < r0 - R0 - 1; r++) put(r, cx, 'o2'); }
  return {g, cx, top};
}
const XK_COL = {n: '#1F2B5E', w: '#EFE7D6', r: '#B8333A', g2: '#EFE7D6', b: '#8A6A4A', o1: '#D9454D', o2: '#E9B85A', o3: '#9FD0FF', p: '#33427A', s: '#F2CC6B'};
function xmKnitAnim(mode, title, sub, goLabel) {
  return new Promise(done => {
    const W = 390, H = 844, S = 15, R = 13, cols = Math.ceil(W / S), rows = Math.ceil(H / R), dpr = Math.min(2, devicePixelRatio || 1);
    const {g, cx, top} = xmKnitChart(cols, rows, mode);
    const wrap = h('div', {class: 'xkv xkv--' + mode}); const cv = h('canvas', {width: W * dpr, height: H * dpr}); wrap.append(cv);
    const tt = h('div', {class: 'xkv__t'}, h('b', {text: title}), sub ? h('span', {text: sub}) : null);
    const go = h('button', {class: 'xkv__go', text: goLabel || '继续'}); wrap.append(tt, go); ph().append(wrap);
    const x = cv.getContext('2d'); x.scale(dpr, dpr);
    const rgb = hx => [1, 3, 5].map(i => parseInt(hx.substr(i, 2), 16)), sh = (a, k) => `rgb(${a.map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')})`;
    const stitch = (r, c, lit) => { const v = g[r][c], base = rgb(XK_COL[v] || XK_COL.n), cxp = c * S + S / 2 + (r % 2 ? .5 : -.5), cyp = r * R + R / 2;
      const glow = /^o|^s/.test(v) ? lit : 0; const k = 1 + glow * .35;
      [-1, 1].forEach(side => { x.save(); x.translate(cxp + side * S * .23, cyp); x.rotate(side * -.5);
        const gr = x.createLinearGradient(0, -R * .75, 0, R * .75); gr.addColorStop(0, sh(base, 1.3 * k)); gr.addColorStop(.45, sh(base, 1.03 * k)); gr.addColorStop(1, sh(base, .62 * k));
        x.fillStyle = gr; x.beginPath(); x.ellipse(0, 0, S * .27, R * .8, 0, 0, 6.29); x.fill(); x.restore(); });
      if (glow > .05) { const q = x.createRadialGradient(cxp, cyp, 0, cxp, cyp, S * 1.6); q.addColorStop(0, `rgba(${base.join(',')},${(.45 * glow).toFixed(3)})`); q.addColorStop(1, `rgba(${base.join(',')},0)`); x.fillStyle = q; x.fillRect(cxp - S * 2, cyp - S * 2, S * 4, S * 4); } };
    const rm = typeof RM !== 'undefined' && RM.matches, ROWMS = rm ? 0 : 34, t0 = performance.now(), flakes = Array.from({length: 60}, () => ({x: Math.random() * W, y: Math.random() * H, z: Math.random()}));
    let starAt = 0, raf = 0;
    const frame = now => {
      const t = now - t0, doneRows = rm ? rows : Math.min(rows, Math.floor(t / ROWMS)), part = rm ? 1 : (t % ROWMS) / ROWMS;
      x.fillStyle = '#0D1430'; x.fillRect(0, 0, W, H);
      const lit = doneRows >= rows ? .5 + .5 * Math.sin(now / 260) : 0;
      for (let r = rows - 1; r >= rows - doneRows; r--) for (let c = 0; c < cols; c++) stitch(r, c, (mode === 'end' ? 1 : lit) * (0.6 + 0.4 * Math.sin(now / 300 + c * 1.7 + r)));
      /* the row being knitted: stitches appear behind a moving needle of light */
      if (doneRows < rows) { const r = rows - 1 - doneRows, upto = Math.floor(part * cols); for (let c = 0; c < upto; c++) stitch(r, c, 0);
        const nx = upto * S, ny = r * R + R / 2, q = x.createRadialGradient(nx, ny, 0, nx, ny, 40); q.addColorStop(0, 'rgba(255,236,190,.85)'); q.addColorStop(1, 'rgba(255,236,190,0)'); x.fillStyle = q; x.fillRect(nx - 40, ny - 40, 80, 80); }
      else { if (!starAt) { starAt = now; wrap.classList.add('on'); vibrate && vibrate(12); }
        /* the star springs in on top of the tree */
        const k = Math.min(1, (now - starAt) / 650), e = 1 - Math.pow(1 - k, 3) * Math.cos(k * 7), sx = cx * S + S / 2, sy = (top - 2) * R;
        x.save(); x.translate(sx, sy); x.scale(e, e); x.rotate(Math.sin(now / 900) * .08); x.fillStyle = '#F2CC6B'; x.shadowColor = 'rgba(255,214,120,.9)'; x.shadowBlur = 24;
        x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 9 : 22; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); x.fill(); x.restore();
        flakes.forEach(f => { f.y += .4 + f.z * 1.2; f.x += Math.sin(now / 900 + f.z * 9) * .3; if (f.y > H) { f.y = -4; f.x = Math.random() * W; } x.fillStyle = `rgba(255,255,255,${.35 + f.z * .55})`; x.beginPath(); x.arc(f.x, f.y, 1 + f.z * 2.2, 0, 6.29); x.fill(); }); }
      if (wrap.isConnected) raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
    go.addEventListener('click', () => { wrap.classList.add('out'); setTimeout(() => { cancelAnimationFrame(raf); wrap.remove(); done(); }, 500); });
  });
}
/* the opening plays when a route starts; the ending plays when the story is done, before the reward card */
{ const _xs = xmStart; xmStart = function (city, r) { xmFilm(XM_PLATES.open, '圣诞颂歌', '一起走进一个狄更斯的故事', '继续').then(() => xmKnitAnim('start', '圣诞颂歌', city.name + ' · ' + r.name, '出发')).then(() => _xs(city, r)); }; }
{ const _fin = finale; finale = function () { if (!xmQuiet()) return _fin.apply(this, arguments); if (S._xfin) return; S._xfin = true; const a = arguments, me = this, two = S.ending && /结局二/.test(S.ending.name);
    xmBaubles('圣诞快乐', S.ending ? S.ending.name.replace(/^结局[一二] · /, '') : '').then(() => xmCard()).then(() => xmDone()); }; }

/* the side panel's chapter jumps (owner 12-06: "the Christmas ending will not be seen"): on the Christmas screens no
   story is running yet, so the jump used the theme list's pick (一猫三主). Here it builds the current city's route
   instead, and 结局二 gets its own button. */
{ const xmOn = () => (S && S.g.xmas) || (OVR && OVR.pal === 'xmas') || document.querySelector('.scr.xcs,.scr.xcity');
  const xmEnsure = () => { if (S && S.g.xmas) return; const c = xmCity(XM_CUR || XM.trees.cities[0].id), r = c.routes[XM_SEL >= 0 ? XM_SEL : 0] || c.routes[0];
    const g = xmGame(c, r); xmPrep(g); OVR = {style: null, pal: null}; startGame(g, true); S.opened = true; };
  const _jumpX = jumpTo;
  jumpTo = function (target) { if (!xmOn()) return _jumpX.call(this, target === 'end2' ? 'end' : target); xmEnsure();
    if (target !== 'end2') return _jumpX.call(this, target);
    const g = S.g; prepRun(g); S.stops.forEach(st => { st.done = true; st.shown = true; st.result = '已跳过'; }); S.si = S.stops.length; S.trace = Math.min(S.traceMax, S.si);
    S.ci = S.route.length - 1; S.ending = g.chapters.filter(c => c.end)[1] || g.chapters.find(c => c.end); S.inEnding = true; openChapter(); panelPaint(); };
  const _ppX = panelPaint;
  panelPaint = function () { _ppX.apply(this, arguments); if (!xmOn()) return; const p = document.getElementById('cpanel'); if (!p) return;
    const chs = p.querySelector('.cp__chs'); if (!chs || chs.querySelector('[data-x2]')) return;
    const end = [...chs.querySelectorAll('button')].find(b => b.textContent === '结局'); if (!end) return;
    const two = S && S.inEnding && S.ending && /结局二/.test(S.ending.name);
    end.textContent = '结局一'; end.classList.toggle('on', !!(S && S.inEnding && !two));
    const b2 = h('button', {'data-x2': '1', class: two ? 'on' : '', onclick: () => jumpTo('end2')}, '结局二'); end.after(b2);
    if (!S) { const now = p.querySelector('.cp__now'); if (now) now.textContent = '圣诞寻树 · 圣诞'; } };
}

/* ---------- start and end scenes (owner 12-06, after two Pinterest references) ----------
   start: a knitted Christmas-sweater panel (Fair Isle bands top and bottom, snow) flips up from its bottom edge in 3D;
   end: inside a papercut Christmas bauble, pull out; the page turns to baubles hanging on strings, each holding one of
   the player's tree photos; then a close-up back into the big bauble. Reduce Motion: no movement, same content. */
const C_NO = ci => '第' + chapterNo(ci) + '节';   /* this story counts 节, not 章 (audit A-10) */
const xmRM = () => typeof RM !== 'undefined' && RM.matches;
const xmAnim = (el, kf, o) => { if (xmRM()) { const last = kf[kf.length - 1]; Object.assign(el.style, last); return Promise.resolve(); } return el.animate(kf, Object.assign({fill: 'forwards'}, o)).finished.catch(() => {}); };
function xmSnow(cv, n) { const x = cv.getContext('2d'), W = cv.width, H = cv.height, f = Array.from({length: n || 70}, () => ({x: Math.random() * W, y: Math.random() * H, z: .3 + Math.random() * .7}));
  const loop = () => { if (!cv.isConnected) return; x.clearRect(0, 0, W, H); f.forEach(p => { p.y += .5 + p.z * 1.4; p.x += Math.sin((p.y + p.z * 99) / 60) * .4; if (p.y > H) { p.y = -4; p.x = Math.random() * W; }
    x.globalAlpha = .35 + p.z * .55; x.fillStyle = '#fff'; x.beginPath(); x.arc(p.x, p.y, 1 + p.z * 2.2, 0, 6.29); x.fill(); }); if (!xmRM()) requestAnimationFrame(loop); }; loop(); }
function xmFlipUp(title, sub, goLabel) {
  return new Promise(done => {
    const W = 390, H = 844, panel = h('div', {class: 'xflip__p'}), cv = knitFabric(W, H, false), band = h('canvas', {class: 'xflip__band'}), band2 = h('canvas', {class: 'xflip__band xflip__band--b'});
    cv.className = 'xflip__knit'; const yk = knitFabric(W, KNIT.R * 20, true); [band, band2].forEach(b => { b.width = yk.width; b.height = yk.height; b.getContext('2d').drawImage(yk, 0, 0); });
    const snow = h('canvas', {class: 'xflip__snow', width: W, height: H});
    const tt = h('div', {class: 'xflip__t'}, h('b', {text: title}), sub ? h('span', {text: sub}) : null), go = h('button', {class: 'xflip__go', text: goLabel || '出发'});
    panel.append(cv, band, band2, snow, tt, go); const el = h('div', {class: 'xflip'}, panel); ph().append(el); xmSnow(snow, 80);
    xmAnim(panel, [{transform: 'perspective(900px) rotateX(-88deg)', opacity: .2}, {transform: 'perspective(900px) rotateX(8deg)', opacity: 1, offset: .78}, {transform: 'perspective(900px) rotateX(0deg)', opacity: 1}], {duration: 1100, easing: 'cubic-bezier(.2,.8,.2,1)'})
      .then(() => { vibrate(10); tt.classList.add('on'); setTimeout(() => go.classList.add('on'), 400); auto = setTimeout(leave, xmRM() ? 2400 : 2600); });
    let auto = 0, gone = false; const leave = () => { if (gone) return; gone = true; clearTimeout(auto); xmAnim(panel, [{transform: 'perspective(900px) rotateX(0deg)', opacity: 1}, {transform: 'perspective(900px) rotateX(80deg)', opacity: 0}], {duration: 520, easing: 'cubic-bezier(.6,0,.8,.4)'}).then(() => { el.remove(); done(); }); };
    el.addEventListener('click', leave);
  });
}
const XM_BAUBLE = `<svg viewBox="0 0 200 230" class="xbau__svg" aria-hidden="true"><path d="M86 8 Q100 -6 114 8 M80 8 Q60 -6 70 14 Q80 24 100 14 Q120 24 130 14 Q140 -6 120 8" fill="none" stroke="#1F7A43" stroke-width="7" stroke-linecap="round"/><rect x="84" y="14" width="32" height="16" rx="3" fill="#E2B65A"/><circle cx="100" cy="130" r="96" fill="#1F7A43"/><defs><clipPath id="xbauClip"><circle cx="100" cy="130" r="80"/></clipPath></defs><circle cx="100" cy="130" r="80" fill="#0E3B2E"/><g clip-path="url(#xbauClip)"><path d="M20 160 Q50 120 80 150 Q110 175 140 140 Q165 115 180 150 L180 210 L20 210Z" fill="#13553A"/><path d="M22 180 Q60 150 100 175 Q140 198 178 170 L178 215 L22 215Z" fill="#1A6B45"/><circle cx="128" cy="78" r="12" fill="#F2E6CF"/><circle cx="133" cy="74" r="12" fill="#0E3B2E"/><g fill="#F2CC6B"><circle cx="62" cy="80" r="2"/><circle cx="84" cy="66" r="1.6"/><circle cx="150" cy="104" r="1.8"/><circle cx="70" cy="104" r="1.4"/></g><path d="M100 92 L116 140 L84 140Z M100 112 L120 160 L80 160Z" fill="#2E8B57"/><rect x="96" y="160" width="8" height="10" fill="#7A4A26"/></g></svg>`;
/* wire them in: the flip-up after a route is chosen; the baubles at the end, before the card */
{ const _xs2 = xmStart; xmStart = function (city, r) { xmFlipUp('圣诞颂歌', city.name + ' · ' + r.name, '出发').then(() => { const g = xmGame(city, r); xmPrep(g); if (XMAP) { XMAP.stop(); XMAP = null; } OVR = {style: null, pal: null}; startGame(g, true); S.opened = true; panelPaint(); chapterGate(0, () => openChapter()); }); }; }

/* ================= the conclusion (final pass, after the ending audit) =================
   One continuous close, modelled on Apple Photos Memories / Fitness+ awards: the story's last line → a short bauble
   moment → ONE card (the only souvenir) → a quiet done sheet. No sound (haptics only), no score, no second card. */
{ const _ch = chime; chime = function () { if (xmQuiet()) return vibrate(10); return _ch.apply(this, arguments); }; }
const XCARDS = {get() { try { return JSON.parse(localStorage.getItem('xmas-cards-v1') || '[]'); } catch (e) { return []; } },
  add(c) { try { const a = XCARDS.get().filter(x => x.no !== c.no); a.unshift(c); localStorage.setItem('xmas-cards-v1', JSON.stringify(a.slice(0, 40))); } catch (e) {} }};
const XM_PRIZE = {t: '圣诞限定明信片一套', where: '活动合作门店', until: '12 月 31 日'};
function xmTiles() { const stops = S ? S.stops.filter(s => s.n.tree) : [], shots = (S && S._xshots) || {};
  const plate = ['rk-041', 'rk-079', 'rk-107', 'rk-133', 'rk-183'];
  return stops.map((s, i) => { const t = s.n.tree, own = shots[t.id]; return {name: t.anywhere ? '沿途的圣诞树' : t.name.split(' · ')[0], src: own || xmImg(t.img) || xmPlate(plate[(s.n.badgeNo || i + 1) - 1] || XM_PLATES.cover), own: !!own, story: !own && !t.img, badge: s.n.badge, earned: !!(S.xbadges || {})[s.n.badgeNo]}; }); }
function xmSerial() { if (S._xno) return S._xno; const r = new Uint32Array(2); try { crypto.getRandomValues(r); } catch (e) { r[0] = Date.now(); r[1] = Math.random() * 1e9; }
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = [...Array(8)].map((_, i) => A[((i < 4 ? r[0] : r[1]) >>> ((i % 4) * 5)) % A.length]).join('');
  return (S._xno = {no: 'No.' + String(10000 + r[0] % 90000), code: code.slice(0, 4) + '-' + code.slice(4)}); }
function xmBaubles(title, sub) {
  return new Promise(done => {
    const tiles = xmTiles(), shot = tiles.filter(t => t.own).length;
    const big = h('div', {class: 'xbau__big'}); big.innerHTML = XM_BAUBLE;
    const t1 = h('div', {class: 'xbau__t'}, h('b', {text: title || '圣诞快乐'}), sub ? h('span', {text: sub}) : null);
    const page1 = h('div', {class: 'xbau__pg xbau__pg--1'}, big, t1);
    const garland = h('div', {class: 'xbau__garland', role: 'list'}, tiles.map((t, i) => h('figure', {class: 'xbau__o', role: 'listitem', style: `--i:${i};--n:${tiles.length}`},
      h('i'), h('span', {}, h('img', {src: t.src, alt: t.name})), h('figcaption', {text: t.name}))));
    const t2 = h('div', {class: 'xbau__t xbau__t--2'}, h('b', {text: '这一晚，你们走过 ' + tiles.length + ' 棵树' + (shot ? '，拍下 ' + shot + ' 张' : '')}), h('span', {text: '愿我们每一个人，都平安喜乐'}));
    const go = h('button', {class: 'xbau__go', text: '拼成圣诞卡', disabled: true}), snow = h('canvas', {class: 'xbau__snow', width: 390, height: 844});
    const page2 = h('div', {class: 'xbau__pg xbau__pg--2'}, snow, garland, t2, go);
    const el = h('div', {class: 'xbau', role: 'dialog', 'aria-label': '圣诞快乐'}, page2, page1); ph().append(el); xmSnow(snow, 40);
    let shown = false; const show2 = () => { if (shown) return; shown = true; page1.classList.add('gone');
      [...garland.children].forEach((o, i) => setTimeout(() => o.classList.add('on'), xmRM() ? 0 : 80 + i * 110));
      setTimeout(() => { t2.classList.add('on'); go.disabled = false; go.classList.add('on'); vibrate(12); }, xmRM() ? 0 : 300 + tiles.length * 110); };
    requestAnimationFrame(() => el.classList.add('in'));
    /* pull out of the bauble (1.1s), hold the greeting (0.9s), cross to the garland — about 3s, any tap skips ahead */
    xmAnim(big, [{transform: 'scale(4.5)'}, {transform: 'scale(1)'}], {duration: 1100, easing: 'cubic-bezier(.16,.84,.24,1)'})
      .then(() => { t1.classList.add('on'); setTimeout(show2, xmRM() ? 0 : 900); });
    el.addEventListener('click', e => { if (e.target === go) return; show2(); });
    go.addEventListener('click', () => { el.classList.add('out'); setTimeout(() => { el.remove(); done(); }, 420); });
  });
}
function xmCard() {
  return new Promise(done => {
    const tiles = xmTiles(), n = tiles.length, ser = xmSerial(), city = S.xcity ? S.xcity.name : '', route = S.xroute ? S.xroute.name : '';
    const d = new Date(), date = d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
    const cols = n === 5 ? 6 : n <= 4 ? 2 : 3, rows = n === 5 ? 2 : Math.ceil(n / cols);
    const grid = h('div', {class: 'xcard__g', style: `grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)`},
      tiles.map((t, i) => h('div', {class: 'xcard__t', style: '--i:' + i + (n === 5 ? ';grid-column:span ' + (i < 2 ? 3 : 2) : '')}, h('img', {src: t.src, alt: t.name}), t.story ? h('em', {text: '故事插画'}) : null)));
    const earned = tiles.filter(t => t.earned);
    const card = h('div', {class: 'xcard__c', 'data-noink': '1'},
      h('div', {class: 'xcard__hd', 'data-noink': '1'}, h('img', {src: xmPlate('rk-079'), alt: ''}), h('b', {text: '圣诞快乐'})), grid,
      h('div', {class: 'xcard__ft'}, h('span', {text: city + ' · ' + route}), h('span', {class: 'xcard__no', text: date + ' · ' + ser.no})));
    const badges = earned.length ? h('div', {class: 'xcard__bd'}, earned.map(t => h('span', {class: 'xcard__b on'}, h('i', {text: '✦', 'aria-hidden': 'true'}), h('small', {text: t.badge})))) : null;
    const prize = h('div', {class: 'xcard__prize'}, h('small', {text: '这张卡可以领取'}), h('b', {text: XM_PRIZE.t}),
      h('span', {}, XM_PRIZE.where + ' · ' + XM_PRIZE.until + '前 · 领取码 ', h('b', {class: 'xcard__code', text: ser.code})));
    const save = h('button', {class: 'xcard__go', text: '保存到相册'}), share = h('button', {class: 'xcard__go xcard__go--2', text: '发给朋友'}), keep = h('button', {class: 'xcard__lnk', text: '收好了'});
    const el = h('div', {class: 'xcard', role: 'dialog', 'aria-label': '圣诞卡'}, card, badges, prize, h('div', {class: 'xcard__acts'}, h('div', {class: 'xcard__row'}, save, share), keep)); ph().append(el);
    requestAnimationFrame(() => el.classList.add('in'));
    [...grid.children].forEach((t, i) => setTimeout(() => t.classList.add('on'), xmRM() ? 0 : 200 + i * 160)); setTimeout(() => { card.classList.add('whole'); vibrate(14); }, xmRM() ? 0 : 300 + n * 160);
    const rec = {no: ser.no, code: ser.code, city, route, date, ending: S.ending ? S.ending.name : '', tiles: tiles.map(t => ({name: t.name, own: t.own})), prize: XM_PRIZE.t}; XCARDS.add(rec);
    save.addEventListener('click', () => xmCardImage(tiles, rec).then(url => { /* mini-program: wx.saveImageToPhotosAlbum(url); prototype: show it to long-press */
      pop({k: '保存到相册', t: '长按图片，保存到相册', extra: h('img', {class: 'xcard__img', src: url, alt: '圣诞卡'}), go: '好'}); vibrate(10); }));
    share.addEventListener('click', () => { /* mini-program: onShareAppMessage with this card image */ toast('已生成分享卡片 · 发给朋友'); vibrate(10); });
    keep.addEventListener('click', () => { el.classList.add('out'); setTimeout(() => { el.remove(); done(); }, 420); });
  });
}
/* the card as one image (1080×1440) for saving / sharing */
function xmCardImage(tiles, rec) {
  return new Promise(res => { const W = 1080, H = 1440, c = h('canvas', {width: W, height: H}), x = c.getContext('2d'); x.fillStyle = '#F7F1E3'; x.fillRect(0, 0, W, H);
    const load = src => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = src; });
    const cover = (im, dx, dy, dw, dh, rad) => { x.save(); x.beginPath(); x.roundRect(dx, dy, dw, dh, rad); x.clip(); if (im) { const s = Math.max(dw / im.width, dh / im.height), w = im.width * s, hh = im.height * s; x.drawImage(im, dx + (dw - w) / 2, dy + (dh - hh) / 2, w, hh); } else { x.fillStyle = '#E9DFC8'; x.fillRect(dx, dy, dw, dh); } x.restore(); };
    Promise.all([load(xmPlate('rk-079'))].concat(tiles.map(t => load(t.src)))).then(([hd, ...ims]) => {
      cover(hd, 40, 40, W - 80, 260, 36); const g = x.createLinearGradient(0, 160, 0, 300); g.addColorStop(0, 'rgba(10,12,28,0)'); g.addColorStop(1, 'rgba(10,12,28,.75)'); x.fillStyle = g; x.beginPath(); x.roundRect(40, 40, W - 80, 260, 36); x.fill();
      x.fillStyle = '#fff'; x.font = '700 72px PingFang SC, sans-serif'; x.fillText('圣诞快乐', 80, 270);
      const n = ims.length, top = 340, gh = 900, gap = 16; const rowsSpec = n === 5 ? [2, 3] : n <= 2 ? [n] : n <= 4 ? [2, n - 2] : [3, n - 3].filter(Boolean);
      let k = 0; rowsSpec.forEach((m, ri) => { const rh = (gh - gap * (rowsSpec.length - 1)) / rowsSpec.length, cw = (W - 80 - gap * (m - 1)) / m; for (let j = 0; j < m && k < n; j++, k++) cover(ims[k], 40 + j * (cw + gap), top + ri * (rh + gap), cw, rh, 24); });
      x.fillStyle = '#4A3B22'; x.font = '600 36px PingFang SC, sans-serif'; x.fillText(rec.city + ' · ' + rec.route, 50, 1320); x.fillStyle = '#9A7A33'; x.font = '600 32px PingFang SC, sans-serif'; x.fillText(rec.date + ' · ' + rec.no + ' · 城印 · 圣诞寻树', 50, 1380);
      try { res(c.toDataURL('image/jpeg', .9)); } catch (e) { res(''); } }); });
}
function xmDone() {
  const city = S.xcity, col = XCOL.get(), got = city ? city.trees.filter(t => col[t.id]).length : 0, tot = city ? city.trees.length : 0;
  const el = h('div', {class: 'xdone', role: 'dialog', 'aria-label': '今晚的圣诞树'},
    h('div', {class: 'xdone__c'}, h('b', {text: '今晚的圣诞树都收好了'}), h('span', {text: '圣诞卡和领取码都存在本机。'}), h('button', {class: 'xdone__row', onclick: () => xmCards()}, h('span', {text: '我的圣诞卡'}), h('b', {text: XCARDS.get().length + ' 张 ›'})),
      S.ending ? h('div', {class: 'xdone__end'}, '这个故事有两个结局 · 你看到了「' + S.ending.name.replace(/^结局[一二] · /, '') + '」，下次可以跟另一个幽灵走。') : null,   /* audit C-14 */
      city ? h('button', {class: 'xdone__row', onclick: () => xmBook(city)}, h('span', {text: city.name + '图鉴'}), h('b', {text: got + ' / ' + tot + ' ›'})) : null,
      h('button', {class: 'xcard__go', text: '再走一条 · ' + (city ? city.name : ''), onclick: () => { el.remove(); xmasCity(city.id); }}),
      h('button', {class: 'xcard__lnk', text: '回到首页', onclick: () => { el.remove(); showHome(); }})));
  ph().append(el); requestAnimationFrame(() => el.classList.add('in')); vibrate(10); DI && DI.set && DI.set('圣诞寻树', '完成');
}

/* photo stops in this theme are always a plain photo of the tree (audit B-04): no 拍物成卡, no 审核 / 证据卡 / AI score */
{ const _kk = kitKey; kitKey = function (n) { if (S && S.g && S.g.xmas && n.kit && n.kit.type === 'photo') return 'photoCheck'; return _kk(n); }; }

/* 路过 stops: arriving is the whole stop — into the 图鉴, a leave line, on with the story (no camera) */
{ const _os = openStop; openStop = function (st, after, arrived) { if (!S || !S.g.xmas || !st.n.passBy) return _os.apply(this, arguments);
    if (st.done) return; st.done = true; st.shown = true; st.result = '已路过'; if (!st.n.tree.anywhere) XCOL.add(st.n.tree.id);
    S.si = Math.max(S.si, st.i + 1); vibrate(10); toast(st.n.name.split(' · ')[0] + ' · 收进图鉴　' + (st.n.pass || ''));
    S.resolve && S.resolve(st); after && after(); }; }

/* the chapter gate and reading header say 第X节 · N 站 in this theme (audit A-10) */
{ const _gc = gateCaption; gateCaption = function (el, ci) { const cap = _gc.apply(this, arguments); if (S && S.g.xmas) { const k = cap.querySelector('.gate__k'); if (k) k.textContent = k.textContent.replace(/第(.)章/, '第$1节'); } return cap; }; }

/* a badge moment after a photo stop (replaces the 星尘 constellation stamp; owner: five badges) + that stop's leave line */
function xmBadgeShow(st) { if (!st.n.badge || st.n.passBy) return; const got = !!(S.xbadges || {})[st.n.badgeNo];
  const el = h('div', {class: 'xbadge', role: 'status'}, h('i', {text: String(st.n.badgeNo)}), h('div', {}, h('small', {text: got ? '获得徽章 · ' + Object.keys(S.xbadges).length + ' / ' + S.stops.filter(x => x.n.badge).length : '路过了这一处'}), h('b', {text: st.n.badge}), st.n.pass ? h('span', {text: st.n.pass}) : null));
  ph().append(el); requestAnimationFrame(() => el.classList.add('on')); vibrate(got ? [8, 30, 14] : 8); setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 400); }, 2600); }

/* 更多 for this theme (audit B-10): what a family on a walk needs — no puzzle tools */
{ const _ot = openTools; openTools = function () { if (!S || !S.g.xmas) return _ot.apply(this, arguments);
    const got = S.xbadges || {}, BS = S.stops.filter(x => x.n.badge), BN = BS.map(x => x.n.badge), n = S.next(), city = S.xcity;   /* only this route's badges */
    sheet(v => { v.append(shTop('更多', v), h('h2', {text: '圣诞寻树 · ' + (city ? city.name : '')}));
      const l = h('div', {class: 'list'}), row = (t, d, fn) => l.append(h('button', {class: 'row', onclick: () => { v.close(); setTimeout(fn, 220); }}, h('div', {class: 'row__b'}, h('b', {text: t}), d ? h('small', {text: d}) : null), icon('chev')));
      row('下一棵树', n ? n.n.name.split(' · ')[0] : '都走完了', () => n ? mapPopup() : toast('这条路线的树都走完了'));
      row('徽章', Object.keys(got).length + ' / ' + BN.length, () => listSheet('徽章', '拍下圣诞树，得徽章', BS.map((x, i) => lrow(String(i + 1), x.n.badge, got[x.n.badgeNo] ? '已获得' : '还没拍到')), ''));
      if (city) row(city.name + '图鉴', city.trees.filter(t => XCOL.has(t.id)).length + ' / ' + city.trees.length, () => xmBook(city));
      if (XCARDS.get().length) row('我的圣诞卡', XCARDS.get().length + ' 张 · 领取码在这里', xmCards);
      row('设置', '动态效果 · 字号', settings);
      row('换一条路线', '回到' + (city ? city.name : '城市') + '地图', () => pop({k: '换一条路线', t: '离开这条路线？', b: '这一路已收进图鉴的树会保留。', acts: [['留在这里', false, 'ghost'], ['回到地图', true]]}).then(ok => { if (ok && city) xmasCity(city.id); }));
      v.append(l); }); }; }

/* ending chapter + end box (audit C-11 / C-13): a quieter header, theme copy, a breath before the box */
{ const _oc = openChapter; openChapter = function () { _oc.apply(this, arguments); if (!S || !S.g.xmas || !SCR) return;
    if (S.inEnding) { const k = SCR.querySelector('.chh__k, .ch__k'); if (k) k.textContent = '最后一段'; const t = SCR.querySelector('.chh__t, .ch__t'); if (t) t.textContent = t.textContent.replace(/^结局[一二]\s*·\s*/, '');
      const nt = SCR.querySelector('.tophd__t'); if (nt) nt.textContent = '圣诞寻树'; }
    const end = SCR.querySelector('.rd__end'); if (end && S.inEnding) { end.querySelectorAll('.endc__k, .rd__end small').forEach(n => { n.textContent = '故事讲完了'; });
      const tt = end.querySelector('.endc__t, h3, b'); if (tt) tt.textContent = '把今晚的树挂起来'; const b = end.querySelector('.endc .b, .b'); if (b) b.textContent = '挂上圣诞球';
      if (!xmRM()) { end.style.opacity = '0'; const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); setTimeout(() => { end.style.transition = 'opacity .6s'; end.style.opacity = '1'; vibrate(8); }, 1200); } }); io.observe(end); } } }; }

/* 边走边听 for this theme (audit B-11): the chapter's picture behind a calm player, real progress instead of
   invented turns, the next tree by name; the long caption scrolls instead of being cut at three lines */
{ const _ow = openWalk; openWalk = function () { _ow.apply(this, arguments); if (!S || !S.g.xmas) return; const el = document.querySelector('.walk'); if (!el) return;
    el.classList.add('walk--xmas'); const ch = S.route[S.ci]; if (ch && ch.img) el.style.setProperty('--wimg', 'url("' + ch.img + '")');
    const ttl = el.querySelector('.walk__ttl'); if (ttl) ttl.textContent = C_NO(S.ci) + ' · 边走边听';
    const turn = el.querySelector('.walk__turn'), arrow = el.querySelector('.walk__arrow'); if (arrow) arrow.remove();
    const nxt = S.stops.find(x => !x.done && !x.n.choice), nm = el.querySelector('.walk__next'); if (nm) nm.textContent = nxt ? '下一棵树 · ' + nxt.n.name.split(' · ')[0] + (nxt.ci !== S.ci ? '（' + C_NO(nxt.ci) + '）' : '') : '树都收好了 · 慢慢听完';
    const bar = h('div', {class: 'walk__bar'}, h('i')); if (turn) turn.replaceWith(bar);
    const t0 = performance.now(), est = Math.max(60, (ch && ch.blocks ? ch.blocks.filter(b => b.k === 'text').reduce((a, b) => a + b.text.length, 0) : 6000) / 4.4);
    const tk = setInterval(() => { if (!el.isConnected) return clearInterval(tk); bar.firstChild.style.width = Math.min(100, (performance.now() - t0) / 10 / est) + '%'; }, 1000); }; }

/* ================= family walk pass (review 12-06) =================
   1 · save and resume: stop halfway, come back another day, carry on where you were */
const XRUN = {key: 'xmas-run-v1', get() { try { return JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { return null; } },
  set(v) { try { v ? localStorage.setItem(this.key, JSON.stringify(v)) : localStorage.removeItem(this.key); } catch (e) {} }};
function xmSave() { if (!S || !S.g || !S.g.xmas || S._xfin) return;
  XRUN.set({city: S.g.xcity, route: S.g.xroute, ci: S.ci, inEnding: !!S.inEnding, ending: S.ending ? S.ending.name : null, badges: S.xbadges || {}, top: SCR && SCR.querySelector('.rd') ? SCR.querySelector('.rd').scrollTop : 0,
    done: S.stops.map(x => x.done ? (x.result || '已到过') : null), t: Date.now()}); }
setInterval(xmSave, 4000);
function xmResume(run) { const c = xmCity(run.city), r = c && c.routes.find(x => x.id === run.route); if (!r) return XRUN.set(null);
  const g = xmGame(c, r); xmPrep(g); if (XMAP) { XMAP.stop(); XMAP = null; } OVR = {style: null, pal: null}; startGame(g, true); S.opened = true;
  (run.done || []).forEach((res, i) => { const st = S.stops[i]; if (st && res) { st.done = true; st.shown = true; st.result = res; } });
  S.si = S.stops.filter(x => x.done).length; S.xbadges = run.badges || {}; S.ci = Math.min(run.ci || 0, S.route.length - 1);
  if (run.ending) S.ending = g.chapters.find(x => x.end && x.name === run.ending) || null; S.inEnding = !!run.inEnding && !!S.ending; panelPaint();
  const go = () => { openChapter(); const rd = SCR && SCR.querySelector('.rd'); if (rd && run.top) setTimeout(() => { rd.scrollTop = run.top; rd.dispatchEvent(new Event('scroll')); }, 900); };
  S.inEnding ? go() : chapterGate(S.ci, go); }
/* the run is finished → nothing to resume */
{ const _xd = xmDone; xmDone = function () { XRUN.set(null); return _xd.apply(this, arguments); }; }
/* 2 · honest time: walking vs. listening; 3 · where to rest; 4 · old info / closed days; 5 · prices; 6 · who it suits */
const XM_CPM = 250;   /* characters a minute, unhurried reading */
function xmStoryMin() { const st = XM.story; let n = st.intro.lines.reduce((a, [, t]) => a + t.length, 0);
  st.chapters.forEach(C => { n += C.open_lines.concat(...C.beat_lines).reduce((a, [, t]) => a + t.length, 0); }); return Math.round((n + st.ending.lines.reduce((a, [, t]) => a + t.length, 0)) / XM_CPM); }
const xmHm = m => m >= 90 ? (Math.round(m / 30) / 2) + ' 小时' : m + ' 分钟';
function xmRest(t) { const k = t.kind; return k === 'mall' || k === 'landmark' && /商场|广场|中心|城|汇/.test(t.name) ? '商场 · 洗手间 · 可歇脚' : k === 'hotel' ? '酒店大堂 · 可进去暖和' : k === 'market' ? '市集 · 有热饮' : k === 'shop' ? '小店 · 可以坐坐' : ''; }
function xmRouteFacts(city, r) { const fr = r.stops.map(id => xmTree(city, id)).filter(Boolean), paid = fr.filter(t => t.free === false), old = fr.filter(t => String(t.season || '').indexOf('2026') !== 0);
  const indoor = fr.filter(t => /mall|hotel|shop/.test(t.kind) || /商场|广场|中心/.test(t.name)).length, shortest = Math.min(...city.routes.map(q => q.km)) === r.km;
  const fit = shortest ? '路最短 · 适合带老人小孩' : indoor / fr.length >= .6 ? '室内多 · 好歇脚' : r.km >= 4 ? '路长一些 · 可以分两天走' : '边逛边走';
  const cold = city.id === 'hrb' ? '哈尔滨户外很冷，多在室内歇脚，注意保暖' : city.id === 'qd' ? '海边风大，记得围巾帽子' : '';
  return {fr, paid, old, fit, cold, rest: fr.filter(t => xmRest(t)).length}; }
/* the 更多 sheet: 今天先到这儿 */
{ const _ot2 = openTools; openTools = function () { _ot2.apply(this, arguments); if (!S || !S.g.xmas) return; setTimeout(() => { const l = [...document.querySelectorAll('.sh .list')].pop(); if (!l || l.querySelector('[data-x-pause]')) return;
    const b = h('button', {class: 'row', 'data-x-pause': '1', onclick: () => { xmSave(); document.querySelectorAll('.sh').forEach(x => x.closest('.shw') && x.closest('.shw').remove()); toast('已保存，下次从这里接着走'); showHome(); }}, h('div', {class: 'row__b'}, h('b', {text: '今天先到这儿'}), h('small', {text: '保存进度，改天接着走'})), icon('chev'));
    l.prepend(b); }, 30); }; }


/* ================= round-3 review (12-06) ================= */
/* saved cards can be reopened, with their 领取码 (r3-4) */
function xmCards() { const cs = XCARDS.get();
  listSheet('我的圣诞卡', cs.length ? '领奖时出示领取码' : '还没有圣诞卡', cs.map((c, i) => { const r = lrow(String(cs.length - i), c.city + ' · ' + c.route, c.date + ' · ' + c.no + (c.prize ? ' · ' + c.prize : ''), c.code); r.setAttribute('aria-label', c.city + c.route + '，领取码 ' + c.code); return r; }), '走完一条路线就会有一张'); }
/* the story counts 节, not 章 — also in the reading header, the stop strip and the compass label (r3-9) */
{ const RE = /本章|第([一二三四五六七八九十\d]+)章/, fix = tn => { if (RE.test(tn.data)) tn.data = tn.data.replace(/本章/g, '本节').replace(/第([一二三四五六七八九十\d]+)章/g, '第$1节'); };
  const fixJie = root => { if (!root || !S || !S.g || !S.g.xmas) return; if (root.nodeType === 3) return fix(root); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) fix(n); };
  const _oc3 = openChapter; openChapter = function () { const r = _oc3.apply(this, arguments); fixJie(SCR); return r; };
  new MutationObserver(ms => { if (!S || !S.g || !S.g.xmas) return; ms.forEach(m => { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(fixJie); }); })
    .observe(document.getElementById('ph') || document.body, {childList: true, subtree: true, characterData: true}); }
