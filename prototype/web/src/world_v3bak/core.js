/* ===== core: platform chrome, theme picker, story flow with the mini-program HUD ===== */
const GAMES = /*__GAMES__*/null;
const P = {app: PLATFORM === 'app', mp: PLATFORM === 'mp'};
const $ = (s, r) => (r || document).querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const vibrate = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
function famOf(look) { return {STARDUST: 'stardust', PAPER: 'paper', SURVIVAL: 'survival', CYBER: 'cyber'}[look.style] || 'stardust'; }
function lookKey(g) { const f = famOf(g.look); return f === 'paper' ? (g.look.paper === 'kraft' ? 'paper-kraft' : 'paper-xuan') : f; }
const LOOK_NAME = {stardust: '星尘', paper: '纸本', survival: '末世', cyber: '夜城'};
const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><path d="M6 9h12l-1 11H7L6 9z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M9 9V7a3 3 0 016 0v2" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="18" cy="12" r="1.8" fill="currentColor"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  fold: '<svg viewBox="0 0 24 24"><path d="M7 14l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14 M15 6v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="10" r="2.5" fill="currentColor"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chevl: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
function icon(name, cls) { const s = h('span', {class: 'ic ' + (cls || '')}); s.innerHTML = ICON[name]; return s; }
function btn(label, on, cls) { return h('button', {class: 'b ' + (cls || ''), onclick: on}, label); }
function circleBtn(name, on, label, cls) { return h('button', {class: 'cb ' + (cls || ''), onclick: on, 'aria-label': label}, icon(name)); }

/* ---------- phone + platform chrome ---------- */
const ph = () => $('#ph');
function fitPhone() {
  const full = matchMedia('(pointer:coarse) and (max-width:520px)').matches;
  const side = P.app && innerWidth > 860 ? 270 : 0;
  const fit = full ? 1 : Math.min(1, (innerWidth - 32 - side) / (390 + 24), (innerHeight - 24) / (844 + 24));
  document.documentElement.style.setProperty('--fit', String(Math.max(0.3, fit)));
}
addEventListener('resize', fitPhone);
function setLook(key, lightBar) { ph().dataset.look = key; ph().classList.toggle('light-sb', !!lightBar); }
function chrome() {
  const p = ph(); p.classList.add(P.app ? 'is-app' : 'is-mp');
  p.append(h('div', {class: 'sb'}, h('span', {text: '9:41'}), h('div', {class: 'sb__r'}, h('i'), h('i', {class: 'b'}))));
  if (P.app) p.append(h('div', {class: 'di', id: 'di', onclick: () => DI.toggle()}, h('div', {class: 'di__l'}, h('b'), h('span', {id: 'diL'})), h('div', {class: 'di__r', id: 'diR'}), h('div', {class: 'di__big', id: 'diBig'})), h('div', {class: 'home-ind'}));
  else p.append(h('div', {class: 'cap'}, h('span', {text: '···'}), h('i', {class: 'o'})));
}
const DI = {
  set(l, r) { if (!P.app) return; $('#diL').textContent = l || ''; $('#diR').textContent = r || ''; $('#di').classList.toggle('is-on', !!(l || r)); },
  off() { if (P.app) $('#di').classList.remove('is-on', 'is-big'); },
  toggle() { const d = $('#di'); if (d.classList.contains('is-big')) { d.classList.remove('is-big'); return; } const st = S && S.next(); if (!st) return;
    $('#diBig').innerHTML = '';
    $('#diBig').append(h('div', {style: {fontSize: '11px', opacity: .55, letterSpacing: '.12em', fontWeight: 700}, text: '城印 · ' + S.g.name}),
      h('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '8px'}}, h('div', {style: {font: '800 19px/1.25 var(--ui)', maxWidth: '220px'}, text: '前往 ' + st.n.name}), h('div', {style: {font: '800 28px/1 var(--ui)', color: 'var(--acc)'}, text: (S.walkLeft != null ? S.walkLeft : st.min) + ' 分'})),
      h('div', {style: {height: '5px', borderRadius: '3px', background: 'rgba(255,255,255,.15)', marginTop: '14px', overflow: 'hidden'}}, h('b', {style: {display: 'block', height: '100%', width: Math.round(S.si / S.stops.length * 100) + '%', background: 'var(--acc)'}})));
    d.classList.add('is-big'); setTimeout(() => d.classList.remove('is-big'), 4200); },
};
function toast(t, ms) { const el = h('div', {class: 'toast', text: t}); ph().append(el); setTimeout(() => el.remove(), ms || 2200); }

/* ---------- screens and layers ---------- */
let SCR = null;
function screen(cls) {
  const old = SCR; const el = h('div', {class: 'scr fade-in ' + (cls || '')});
  ph().insertBefore(el, $('.sb', ph()));
  if (old) { old.classList.add('fade-out'); old._cleanup && old._cleanup(); setTimeout(() => old.remove(), 460); }
  SCR = el; return el;
}
function clearLayers() { document.querySelectorAll('.kit,.arr,.rp,.popw,.lock,.ar,.sheetw,.nb,.racebar').forEach(x => x.remove()); }

/* ---------- centered popup: same structure for every look, no outline ---------- */
function pop(o) {
  return new Promise(res => {
    const w = h('div', {class: 'popw'}); const card = h('div', {class: 'pop' + (o.cls ? ' ' + o.cls : '')});
    let closed = false; const close = v => { if (closed) return; closed = true; w.classList.add('out'); setTimeout(() => w.remove(), 250); res(v); };
    if (o.x !== false) card.append(h('button', {class: 'pop__x', 'aria-label': '关闭', onclick: () => close(false)}, icon('close')));
    if (o.emb) card.append(h('div', {class: 'pop__emb'}, o.emb));
    if (o.k) card.append(h('div', {class: 'pop__k', text: o.k}));
    if (o.t) card.append(h('div', {class: 'pop__t', text: o.t}));
    if (o.b) card.append(h('div', {class: 'pop__b', text: o.b}));
    if (o.extra) card.append(o.extra);
    const acts = h('div', {class: 'pop__acts'});
    (o.acts || (o.go === false ? [] : [[o.go || '继续', true]])).forEach(([label, v, cls]) => acts.append(h('button', {class: 'pop__go ' + (cls || ''), onclick: () => close(v), text: label})));
    if (acts.children.length) card.append(acts);
    w.append(card); w.addEventListener('click', e => { if (e.target === w && o.x !== false) close(false); });
    ph().append(w); if (o.auto) setTimeout(() => close(true), o.auto);
    o.onOpen && o.onOpen(card, close);
  });
}
function emblem(kind) {
  const f = S ? S.fam : 'stardust';
  if (kind === 'bad') return h('div', {class: 'emb-x', text: f === 'cyber' ? 'ERR' : f === 'paper' ? '退' : f === 'survival' ? '…' : '✕'});
  if (f === 'stardust') return h('div', {class: 'emb-star'});
  if (f === 'paper') return h('div', {class: 'emb-seal', text: S && S.key === 'paper-kraft' ? '封缄' : '通过'});
  if (f === 'survival') { const b = h('div', {class: 'emb-bloom'}); for (let i = 0; i < 6; i++) { const p = h('i'); p.style.setProperty('--r', i * 60 + 'deg'); p.style.animationDelay = i * 60 + 'ms'; b.append(p); } b.append(h('b')); return b; }
  return h('div', {class: 'emb-cy', text: 'ACCESS ✓'});
}

/* ---------- state ---------- */
let S = null;
function startGame(g) {
  clearLayers();
  const route = g.chapters.filter(c => !c.end); const stops = [];
  route.forEach((c, ci) => c.blocks.forEach(b => { if (b.k === 'node' && g.nodes[b.id]) stops.push({nid: b.id, ci, n: g.nodes[b.id]}); }));
  const leg = Math.max(2, Math.round((parseFloat(g.km) || 1.2) * 1000 / Math.max(1, stops.length) / 70));
  stops.forEach((s, i) => { s.i = i; s.min = leg + ((i * 7) % 3); s.m = s.min * 70; });
  const pov = POV[g.id] || null;
  S = {g, key: lookKey(g), fam: famOf(g.look), ex: EXTRA[g.id], pov, route, ci: 0, stops, si: 0, trace: 0,
    traceMax: Math.max(1, stops.filter(s => s.n.kit.type !== 'branch').length + (pov ? 1 : 0)),
    right: 0, wrong: 0, hints: 0, lamp: 1, photos: [], clues: [], notes: [], ending: null, inEnding: false, chat: [], t0: Date.now(), choices: [],
    mapKind: kindForLook(lookKey(g)), nav: 'compass', voice: false, caseDone: false,
    next() { return this.stops[this.si] || null; }};
  delete LAYOUTS[g.id];
  setLook(S.key, S.fam === 'paper');
  showBrief();
}
function chapterNo(i) { return '一二三四五六七八九十'[i] || String(i + 1); }
function timeLabel() { const t = (S.g.look.times || [])[S.ci]; return {noon: '正午', dusk: '黄昏', night: '入夜'}[t] || ['午后', '傍晚', '黄昏', '夜里'][S.ci] || '午后'; }

/* ---------- theme picker: one black prism, a world inside, tap arrows to turn ---------- */
let PICK = 0;
function showHome() {
  clearLayers(); S = null; DI.off();
  const g0 = GAMES[PICK]; setLook(lookKey(g0), false);
  const el = screen('pick');
  const top = h('div', {class: 'pick__top'}, h('div', {class: 'pick__brand', text: '城印'}), h('div', {class: 'pick__t', text: '主题'}));
  const cv = h('canvas', {class: 'world'});
  const pr = prism(300, cv, 'pick__prism');
  const name = h('div', {class: 'pick__n'}), desc = h('div', {class: 'pick__d'}), meta = h('div', {class: 'pick__m'}), live = h('div', {class: 'pick__live'});
  const dots = h('div', {class: 'pick__dots'}, GAMES.map(() => h('i')));
  let w = null;
  const fill = () => {
    const g = GAMES[PICK]; const f = famOf(g.look); setLook(lookKey(g), false);
    el.dataset.look = lookKey(g);
    name.textContent = g.name; desc.textContent = g.subtitle;
    meta.innerHTML = ''; meta.append(h('span', {text: LOOK_NAME[f]}), h('span', {text: g.city}), h('span', {text: g.mins + ' 分钟'}), h('span', {text: g.km + ' 公里'}));
    const n = 3 + (+g.id % 13);
    live.textContent = P.app ? '● ' + n + ' 人正在玩这条线' : '今天 ' + (n * 3 + 8) + ' 人走过';
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === PICK));
    w && w.stop(); w = new World(cv, f, {img: g.cover, mode: 'brief'}); w.start();
  };
  const go = d => { PICK = (PICK + d + GAMES.length) % GAMES.length; pr.spin(fill); };
  el.append(top, h('div', {class: 'pick__stage'}, h('button', {class: 'pick__arr l', 'aria-label': '上一个主题', onclick: () => go(-1)}, icon('chevl')), pr, h('button', {class: 'pick__arr r', 'aria-label': '下一个主题', onclick: () => go(1)}, icon('chev'))),
    h('div', {class: 'pick__b'}, name, desc, meta, live, dots, h('button', {class: 'pick__go', onclick: () => startGame(GAMES[PICK]), text: '选择这条线'}), h('button', {class: 'pick__lib', onclick: showGallery, text: '组件库 · 四种外观'})));
  let sx = null; el.addEventListener('pointerdown', e => { sx = e.clientX; }); el.addEventListener('pointerup', e => { if (sx != null && Math.abs(e.clientX - sx) > 60) go(e.clientX < sx ? 1 : -1); sx = null; });
  el._cleanup = () => w && w.stop();
  fill();
}

/* ---------- briefing: before you leave home ---------- */
function showBrief() {
  const g = S.g; const el = screen();
  const cv = h('canvas', {class: 'world'}); el.append(cv);
  const w = new World(cv, S.fam, {img: g.cover, mode: 'brief'}); w.start(); el._cleanup = () => w.stop();
  if (S.fam === 'stardust' || S.fam === 'survival') el.append(h('div', {class: 'brief__glass'}), h('div', {class: 'brief__grid'}));
  if (S.fam === 'cyber') el.append(h('div', {class: 'scan'}));
  const first = S.stops[0];
  el.append(h('div', {class: 'tophd'}, circleBtn('back', () => showHome(), '返回主题'), h('div', {class: 'tophd__t', text: g.name})));
  el.append(h('div', {class: 'brief__c'},
    h('div', {class: 'kick', text: '出发前 · ' + timeLabel() + ' · ' + g.city}),
    h('div', {class: 'brief__t', text: g.name}),
    h('div', {class: 'brief__s', text: g.subtitle}),
    h('div', {class: 'brief__meta'}, h('div', {}, h('b', {text: g.mins}), '分钟'), h('div', {}, h('b', {text: g.km}), '公里'), h('div', {}, h('b', {text: S.stops.length}), '站'), h('div', {}, h('b', {text: S.ex.year}), '年')),
    S.pov ? h('div', {class: 'brief__pov'}, '这条线有 ', h('b', {text: S.pov.povs.length + ' 个视角'}), '：' + S.pov.povs.map(p => p.name).join(' · ') + '。合起来才能破案。') : null,
    h('div', {class: 'brief__first'}, icon('pin'), h('div', {}, h('b', {text: '第一站 · ' + first.n.name}), h('span', {text: first.n.addr})))));
  el.append(h('div', {class: 'brief__acts'}, btn('看路线，出发', () => showRoute(), 'pri'), btn('先听' + S.ex.char.n + '说两句', greet, 'ghost')));
}

function greet() { const stg = charStage(charKind(S.g)); stg.voice = S.voice; pop({k: '出发前', t: S.ex.char.n, extra: stg.el, cls: 'pop--chr', go: '出发', onOpen: () => setTimeout(() => stg.say(S.ex.char.open, {react: 'hop'}), 350)}); }

/* ---------- story HUD (from the mini-program): back · title · compass→radar→map · backpack · character · tools ---------- */
function storyHud(el, getP, onChar) {
  const ch = S.inEnding ? S.ending : S.route[S.ci];
  el.append(h('div', {class: 'tophd'}, circleBtn('back', () => leaveConfirm(), '返回'), h('div', {class: 'tophd__t', text: S.g.name + ' · ' + ch.name.replace(/^结局 · /, '')})));
  const nav = h('div', {class: 'nav'}); const dist = h('div', {class: 'nav__d'});
  const fold = h('button', {class: 'nav__fold', 'aria-label': '收起成罗盘', onclick: e => { e.stopPropagation(); S.nav = 'compass'; drawNav(); }}, icon('fold'));
  const navBox = h('div', {class: 'navbox'}, nav, dist, fold);
  let radar = null;
  function drawNav() {
    nav.innerHTML = ''; navBox.classList.toggle('is-radar', S.nav === 'radar');
    if (S.nav === 'compass') { const dial = h('div', {class: 'compass'}, h('i', {class: 'compass__n', text: 'N'}), h('i', {class: 'compass__tip'}), h('i', {class: 'compass__dot'})); nav.append(dial); nav._dial = dial; }
    else { radar = flatCanvas(132, 132, (ctx, W, H) => { const L = cityLayout(S.g); const p = playerPos(L, getP()); const tgt = L.stopPts[Math.min(S.si + 1, L.stopPts.length - 1)];
      const rot = -(Math.atan2(tgt.y + 30 - p.y, tgt.x + 30 - p.x) + Math.PI / 2);
      drawFlat(ctx, W, H, L, S.mapKind, {x: p.x, y: p.y, s: .42, rot}, {walked: lerp(routeDist(L, S.si), routeDist(L, S.si + 1 < L.stopPts.length ? S.si + 1 : S.si), clamp(getP(), 0, .96)), done: S.si, next: S.si + 1, player: {x: p.x, y: p.y}});
      nav.style.setProperty('--north', rot + 'rad'); });
      nav.append(h('div', {class: 'radar'}, radar, h('i', {class: 'radar__n', text: 'N'}), h('i', {class: 'radar__tip'}))); }
  }
  nav.addEventListener('click', () => { if (S.nav === 'compass') { S.nav = 'radar'; drawNav(); } else mapPopup(); });
  drawNav();
  const pill = h('div', {class: 'gpill'}, h('span', {}), h('i'));
  const bag = h('button', {class: 'cb', 'aria-label': '背包', onclick: openBag}, icon('bag'), h('small', {class: 'cb__n'}));
  const chr = h('button', {class: 'cb cb--chr', 'aria-label': '和' + S.ex.char.n + '说话', onclick: onChar}, h('span', {class: 'cb__av', text: S.ex.char.av}));
  const tools = circleBtn('more', openTools, '工具');
  el.append(h('div', {class: 'hud2'}, navBox, h('div', {class: 'hud2__r'}, pill, bag, chr, tools)));
  return {
    update(p) {
      const st = S.next(); const left = st && st.ci === S.ci && !S.inEnding ? Math.max(0, Math.round(st.m * (1 - clamp(p, 0, 1)))) : null;
      dist.textContent = left == null ? (S.inEnding ? '结局' : '本章走完') : left > 20 ? left + ' 米' : '到了';
      if (nav._dial) { const L = cityLayout(S.g); const pp = playerPos(L, p); const tgt = L.stopPts[Math.min(S.si + 1, L.stopPts.length - 1)]; nav._dial.style.setProperty('--a', (Math.atan2(tgt.y - pp.y, tgt.x - pp.x) * 180 / Math.PI + 90) + 'deg'); }
      pill.firstChild.textContent = S.si + '/' + S.stops.length; pill.lastChild.style.transform = `scaleX(${S.si / S.stops.length})`;
      const n = S.clues.length + S.photos.length; bag.querySelector('.cb__n').textContent = n ? n : '';
      S.walkLeft = st ? Math.max(0, Math.round(st.min * (1 - clamp(p, 0, 1)))) : null;
      if (st && left != null) DI.set('→ ' + st.n.name.slice(0, 7), S.walkLeft ? S.walkLeft + ' 分' : '到了'); else DI.set(S.g.name, S.inEnding ? '结局' : '✓');
    },
  };
}
function leaveConfirm() { pop({k: '暂停', t: '回到主题列表？', b: '进度会保存在这一站，回来时从这里继续。', acts: [['留在故事里', false, 'ghost'], ['回到主题', true]]}).then(v => { if (v) showHome(); }); }

/* ---------- map popup: tap the radar; tap the map to switch view; chips switch base style ---------- */
function mapPopup() {
  const L = cityLayout(S.g); let mode = 'follow', is3d = false; const box = h('div', {class: 'mpop__map'});
  const cv = flatCanvas(316, 380, (ctx, W, H) => { const p = playerPos(L, S._readP || 0); const v = mode === 'follow' ? {x: p.x, y: p.y - 40, s: .62, rot: 0} : overviewView(L, W, H);
    const st = S.next(); drawFlat(ctx, W, H, L, S.mapKind, v, {walked: lerp(routeDist(L, S.si), routeDist(L, Math.min(S.si + 1, L.stopPts.length - 1)), clamp(S._readP || 0, 0, .96)), done: S.si, next: S.si + 1, player: p, tag: st ? st.n.name.slice(0, 10) + ' · ' + st.min + ' 分钟' : null, ghosts: P.app ? ghostsFor(L) : null}); });
  box.append(cv, h('div', {class: 'mpop__mode', text: '全览'}));
  cv.addEventListener('click', () => { mode = mode === 'follow' ? 'all' : 'follow'; box.querySelector('.mpop__mode').textContent = mode === 'follow' ? '全览' : '跟随我'; });
  const chips = h('div', {class: 'chips'});
  const kinds = MAPKINDS;
  const paint = () => { [...chips.children].forEach(c => c.classList.toggle('on', is3d ? c.dataset.k === '3d' : c.dataset.k === S.mapKind)); };
  kinds.forEach(k => chips.append(h('button', {'data-k': k, text: MAPKIND[k].label, onclick: () => { S.mapKind = k; if (is3d) { is3d = false; box.querySelector('.map') && box.querySelector('.map').remove(); cv.hidden = false; } paint(); }})));
  if (P.app) chips.append(h('button', {'data-k': '3d', text: '3D', onclick: () => { if (is3d) return; is3d = true; cv.hidden = true; const m = new CityMap(box, S.g, S.fam, false); Object.assign(m.v, {x: L.stopPts[S.si + 1 < L.stopPts.length ? S.si + 1 : S.si].x, y: L.stopPts[Math.min(S.si + 1, L.stopPts.length - 1)].y, tilt: 55, rot: -30, s: .9}); m.apply(); paint(); }}));
  paint();
  const st = S.next();
  pop({cls: 'pop--map', k: '路线 · ' + S.stops.length + ' 站 · 已走 ' + S.si, t: st ? '下一站：' + st.n.name : '路线', extra: h('div', {}, box, chips, h('div', {class: 'mpop__hint', text: '点地图切换「跟随我 / 全览」，下面切换底图' + (P.app ? '，App 可看 3D' : '')})), go: '收起'});
}
function ghostsFor(L) { const t = performance.now() / 4000; return NICKS.slice(0, 4).map((n, i) => { const p = routePos(L, (L.cum[L.cum.length - 1] * ((i * .21 + t * .02) % 1))); return {x: p.x + 14, y: p.y - 10, c: n[1], t: n[0][0]}; }); }

/* ---------- backpack + tools ---------- */
function openBag() {
  const box = h('div', {class: 'bag'});
  box.append(h('div', {class: 'bag__h', text: '案件册'}));
  if (S.clues.length) S.clues.forEach(c => box.append(h('div', {class: 'bag__row'}, h('i', {class: 'bag__av', text: c.av}), h('div', {}, h('b', {text: c.t}), h('span', {text: c.who + ' · ' + c.time}))))); else box.append(h('div', {class: 'bag__empty', text: '还没有记下线索'}));
  box.append(h('div', {class: 'bag__h', text: '今昔对照'}));
  if (S.photos.length) { const ps = h('div', {class: 'pair'}); S.photos.slice(-2).forEach(p => ps.append(h('div', {}, h('img', {src: p.src}), h('span', {text: p.name.slice(0, 8)})))); box.append(ps); } else box.append(h('div', {class: 'bag__empty', text: '到站后对齐老照片，就会收进这里'}));
  box.append(h('div', {class: 'bag__h', text: '我留下的话'}));
  box.append(S.notes.length ? h('div', {class: 'bag__empty', text: S.notes.map(n => '“' + n + '”').join('  ')}) : h('div', {class: 'bag__empty', text: '在到站页可以给后来的人留一句'}));
  pop({k: '背包', t: S.si + '/' + S.stops.length + ' 站 · 点亮 ' + S.trace, extra: box, go: '收起'});
}
function openTools() {
  const list = h('div', {class: 'tools'});
  const row = (label, sub, on) => h('button', {class: 'tools__r', onclick: on}, h('div', {}, h('b', {text: label}), sub ? h('span', {text: sub}) : null), icon('chev'));
  list.append(row('路线地图', '查看全部站点', () => { closeP(); mapPopup(); }),
    row('提示', '本站卡住时用', () => { closeP(); const st = S.next(); pop({k: '提示', t: st ? st.n.name : '提示', b: st && st.n.hints[0] ? st.n.hints[0].text : '跟着故事往下读，下一站写在卡片上。', go: '知道了'}); }),
    row('角色语音', S.voice ? '已开启' : '已关闭', () => { S.voice = !S.voice; closeP(); toast(S.voice ? S.ex.char.n + '会开口说话' : '已关闭语音'); }),
    row('底图', MAPKIND[S.mapKind].label, () => { const ks = MAPKINDS; S.mapKind = ks[(ks.indexOf(S.mapKind) + 1) % ks.length]; closeP(); toast('底图：' + MAPKIND[S.mapKind].label); }),
    row('回到主题列表', '', () => { closeP(); leaveConfirm(); }));
  let closeP = () => {};
  pop({k: '工具', t: S.g.name, extra: list, go: false, onOpen: (c, close) => { closeP = () => close(false); }});
}

/* ---------- reading flow ---------- */
function openChapter() {
  const ch = S.inEnding ? S.ending : S.route[S.ci];
  const el = screen(); const pager = h('div', {class: 'pager'}); el.append(pager);
  const pg1 = h('div', {class: 'page'}), pg2 = h('div', {class: 'page'}); pager.append(pg1, pg2);
  const cv = h('canvas', {class: 'world'}); el.prepend(cv);
  const w = new World(cv, S.fam, {img: ch.img || S.g.cover, mode: 'read', chapter: S.ci}); w.trace(S.trace, S.traceMax); w.start(); S.world = w;
  if (S.fam === 'cyber') el.append(h('div', {class: 'scan'}));
  const rd = h('div', {class: 'rd'}); const inn = h('div', {class: 'rd__in'}); rd.append(inn); pg1.append(rd);
  inn.append(h('div', {class: 'chh'}, h('div', {class: 'chh__k', text: S.inEnding ? '结局' : '第' + chapterNo(S.ci) + '章 · ' + S.g.name}), h('div', {class: 'chh__t', text: ch.name.replace(/^结局 · /, '')})));
  if (!S.inEnding) inn.append(chapterRoute());
  let imgDone = false, nLines = 0; const groups = []; let cur = []; groups.push(cur);
  const povHere = S.pov && S.pov.ci === S.ci && !S.inEnding;
  ch.blocks.forEach(b => {
    if (b.k === 'text' || b.k === 'optional') {
      String(b.text).split(/\n+/).filter(s => s.trim()).forEach(t => {
        const ln = h('p', {class: 'ln pre' + (b.k === 'optional' ? ' opt' : '')}); if (b.who) ln.append(h('span', {class: 'who', text: b.who})); ln.append(t.trim()); cur.push(ln); nLines++;
        if (S.fam === 'paper' && nLines % 4 === 0) cur.push(h('div', {class: 'fold'}));
        if (povHere && nLines === 2) cur.push(povBlock());
      });
      if (!imgDone && nLines >= 2 && ch.img) { imgDone = true; cur.push(hero(ch.img, ch.desc || ch.name)); }
    } else if (b.k === 'image' && ch.img && !imgDone) { imgDone = true; cur.push(hero(ch.img, b.alt || ch.desc)); }
    else if (b.k === 'node') { const st = S.stops.find(s => s.nid === b.id); if (!st) return; cur.push(nextCard(st)); cur = []; groups.push(cur); }
  });
  if (povHere && nLines < 2) groups[0].push(povBlock());
  if (!imgDone && ch.img) groups[0].splice(Math.min(2, groups[0].length), 0, hero(ch.img, ch.desc || ch.name));
  groups[groups.length - 1].push(endCard());
  const wraps = groups.map((g, i) => { const d = h('div', {class: 'grp'}, g); if (i > 0) { const prev = groups[i - 1]; const bc = prev.find(x => x._st); if (bc && !bc._st.done) d.hidden = true; } inn.append(d); return d; });
  inn.append(h('div', {class: 'rd__end'}));
  const gauge = h('div', {class: 'gauge'}, h('div', {class: 'gauge__y', text: '2026'}), h('div', {class: 'gauge__bar'}, h('b')), h('div', {text: String(S.ex.year)}));
  if (!S.inEnding) el.append(gauge);
  if (S.fam === 'paper') { const se = h('div', {class: 'seals'}); for (let i = 0; i < S.trace; i++) se.append(h('i')); el.append(se); S.sealsEl = se; }
  if (S.fam === 'survival') { const lp = h('div', {class: 'lamp'}); lp.style.setProperty('--l', S.lamp); el.append(lp); S.lampEl = lp; }
  let mode = 0;
  const hud = storyHud(el, () => S._readP || 0, () => setMode(mode ? 0 : 1));
  buildAI(pg2, ch, () => setMode(0));
  function setMode(m) { mode = m; pager.classList.toggle('is-ai', m === 1); gauge.style.opacity = m ? 0 : 1; el.classList.toggle('in-ai', m === 1); if (m) aiOpened(pg2); }
  let hx = null, hy = null;
  el.addEventListener('pointerdown', e => { if (e.target.closest('input,button,.ai__log,.nx__map,.cactor')) return; hx = e.clientX; hy = e.clientY; });
  el.addEventListener('pointerup', e => { if (hx == null) return; const dx = e.clientX - hx, dy = e.clientY - hy; hx = null; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) setMode(dx < 0 ? 1 : 0); });
  let my = null, ms = 0;
  rd.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !e.target.closest('button,.nx__map')) { my = e.clientY; ms = rd.scrollTop; } });
  const mv = e => { if (my != null) rd.scrollTop = ms - (e.clientY - my) / (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fit')) || 1); };
  const upf = () => { my = null; }; addEventListener('pointermove', mv); addEventListener('pointerup', upf);
  let lastTop = 0, vel = 0;
  function onScroll() {
    const top = rd.scrollTop, max = Math.max(1, rd.scrollHeight - rd.clientHeight);
    vel = lerp(vel, top - lastTop, .3); lastTop = top; const p = clamp(top / max, 0, 1); w.set(p, vel); S._readP = p;
    const H = rd.clientHeight, pr = rd.getBoundingClientRect(), fit = pr.height / H;
    inn.querySelectorAll('.ln,.hero').forEach(ln => { const r = ln.getBoundingClientRect(); const y = (r.top - pr.top) / fit + r.height / fit / 2; const d = (y - H * .5) / (H * .5);
      if (d < .75 && ln.classList.contains('pre')) { ln.classList.remove('pre'); ln.classList.add('in'); }
      if (ln.classList.contains('ln') && !ln.classList.contains('pre')) { ln.style.opacity = clamp(1 - (Math.abs(d) - .55) / .45, .12, 1); ln.style.transform = d < 0 ? `translateY(${d * 10}px) scale(${1 - Math.max(0, -d - .5) * .06})` : ''; } });
    if (!S.inEnding) { const g = clamp((S.ci + p) / S.route.length, 0, 1); gauge.querySelector('.gauge__bar').style.setProperty('--g', g); gauge.querySelector('.gauge__y').textContent = String(Math.round(lerp(2026, S.ex.year, g))); }
    hud.update(p);
  }
  rd.addEventListener('scroll', onScroll, {passive: true}); requestAnimationFrame(() => { onScroll(); setTimeout(onScroll, 80); });
  S.resolve = st => {
    const card = inn.querySelector('.nx[data-i="' + st.i + '"]'); if (card) markDone(card, st);
    const i = wraps.findIndex(wr => card && wr.contains(card)); const nx = wraps[i + 1];
    w.trace(S.trace, S.traceMax); if (S.sealsEl) { S.sealsEl.innerHTML = ''; for (let k = 0; k < S.trace; k++) S.sealsEl.append(h('i')); }
    if (nx) { nx.hidden = false; requestAnimationFrame(() => { rd.scrollTo({top: rd.scrollTop + 240, behavior: 'smooth'}); onScroll(); }); } else onScroll();
  };
  el._cleanup = () => { w.stop(); S.world = null; removeEventListener('pointermove', mv); removeEventListener('pointerup', upf); };
}
function hero(src, cap) { return h('div', {class: 'hero pre'}, h('img', {src, alt: cap || ''}), cap ? h('div', {class: 'hero__cap', text: cap.slice(0, 40)}) : null); }
/* the chapter's stops, listed where the chapter begins */
function chapterRoute() {
  const sts = S.stops.filter(s => s.ci === S.ci);
  return h('div', {class: 'cr'}, h('div', {class: 'cr__k', text: '本章要走 ' + sts.length + ' 站 · 约 ' + sts.reduce((a, s) => a + s.min, 0) + ' 分钟'}),
    h('div', {class: 'cr__list'}, sts.map(s => h('div', {class: 'cr__i' + (s.done ? ' done' : s === S.next() ? ' now' : '')}, h('i', {text: s.done ? '✓' : String(s.i + 1)}), h('span', {text: s.n.name})))));
}
/* next destination, inline in the story: tap the map for the popup; buttons to arrive */
function nextCard(st) {
  const L = () => cityLayout(S.g);
  const map = flatCanvas(300, 118, (ctx, W, H) => { const l = L(); const a = l.stopPts[Math.min(st.i, l.stopPts.length - 1)], b = l.stopPts[st.i + 1]; drawFlat(ctx, W, H, l, S.mapKind, {x: (a.x + b.x) / 2 + 15, y: (a.y + b.y) / 2 + 15, s: .38, rot: 0}, {walked: routeDist(l, Math.min(S.si, l.stopPts.length - 1)), done: S.si, next: st.i + 1, player: st.i === S.si ? playerPos(l, S._readP || 0) : null}); });
  const mapBox = h('div', {class: 'nx__map', onclick: () => mapPopup()}, map, h('span', {class: 'nx__open'}, icon('map'), '地图'));
  const acts = h('div', {class: 'nx__acts'});
  const arriveNow = () => arrive(st, () => S.resolve && S.resolve(st));
  acts.append(btn('我到了', arriveNow, 'pri'));
  if (P.app) acts.append(btn('锁屏走过去', () => lockWalk(st, arriveNow)), btn('AR 箭头', () => arTurn(st)));
  else acts.append(btn('腾讯地图导航', () => mpHandoff(st)), btn('到达提醒', () => mpSubscribe(st, arriveNow)));
  const el = h('div', {class: 'nx' + (st.done ? ' done' : ''), 'data-i': st.i}, mapBox,
    h('div', {class: 'nx__b'}, h('div', {class: 'nx__k', text: '下一站 · 第 ' + (st.i + 1) + ' 站'}), h('div', {class: 'nx__t', text: st.n.name}), h('div', {class: 'nx__a', text: st.n.addr}),
      h('div', {class: 'nx__m'}, h('b', {text: '步行约 ' + st.min + ' 分钟'}), ' · 约 ' + st.m + ' 米 · ' + {qa: '到站答题', photo: '到站拍今昔对照', branch: '到站做选择'}[st.n.kit.type]), acts));
  el._st = st; if (st.done) markDone(el, st); return el;
}
function markDone(card, st) { card.classList.add('done'); const a = card.querySelector('.nx__acts'); if (a) { a.innerHTML = ''; a.append(h('div', {class: 'nx__ok', text: '✓ 已到达 · 继续往下读'})); } }
function endCard() {
  const last = S.inEnding ? null : S.ci < S.route.length - 1 ? S.route[S.ci + 1] : 'end';
  return h('div', {class: 'endc'}, h('div', {class: 'endc__k', text: S.inEnding ? '故事讲完了' : '本章走完'}),
    h('div', {class: 'endc__t', text: S.inEnding ? '看看你点亮的世界' : last === 'end' ? '下一段：结局' : '下一章：' + last.name}),
    btn(S.inEnding ? '查看纪念' : last === 'end' ? '进入结局' : '进入下一章', () => { const pend = S.stops.find(s => s.ci === S.ci && !s.done); if (pend && !S.inEnding) { toast('还有一站没到：' + pend.n.name); return; } leaveChapter(); }, 'pri'));
}
function leaveChapter() {
  if (S.inEnding) { finale(); return; }
  if (S.ci < S.route.length - 1) { S.ci++; showRoute(); return; }
  S.ending = S.ending || S.g.chapters.find(c => c.end); S.inEnding = true; openChapter();
}

/* ---------- multiple perspectives: switch who tells the chapter; clues combine into the answer ---------- */
function povBlock() {
  const pv = S.pov; let cur = 0; const el = h('div', {class: 'pov'});
  const tabs = h('div', {class: 'pov__tabs'}); const body = h('div', {class: 'pov__body'}); const foot = h('div', {class: 'pov__foot'});
  el.append(h('div', {class: 'pov__k', text: '多视角 · ' + pv.title}), h('div', {class: 'pov__ask', text: '案子：' + pv.ask}), tabs, body, foot);
  const render = () => {
    tabs.innerHTML = ''; pv.povs.forEach((p, i) => { const got = S.clues.some(c => c.id === p.clue.id);
      tabs.append(h('button', {class: 'pov__tab' + (i === cur ? ' on' : '') + (got ? ' got' : ''), onclick: () => { cur = i; render(); if (S.world) S.world.cv.style.filter = `hue-rotate(${p.hue}deg)`; }}, h('i', {text: p.av}), h('b', {text: p.name}), h('span', {text: p.role}))); });
    const p = pv.povs[cur]; body.innerHTML = ''; body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap');
    body.append(h('div', {class: 'pov__who', text: p.name + ' 的视角'}), ...p.lines.map(t => h('p', {text: t})));
    const got = S.clues.some(c => c.id === p.clue.id);
    body.append(h('div', {class: 'pov__clue' + (got ? ' got' : '')}, h('span', {text: '线索 · ' + p.clue.time}), h('b', {text: p.clue.t}),
      got ? h('em', {text: '已记进案件册'}) : btn('记进案件册', () => { S.clues.push({...p.clue, who: p.name, av: p.av}); chime(true); vibrate(15); toast('记下：' + p.clue.t); render(); }, 'pri sm')));
    foot.innerHTML = '';
    const n = pv.povs.filter(q => S.clues.some(c => c.id === q.clue.id)).length;
    if (S.caseDone) foot.append(h('div', {class: 'pov__done', text: '✓ 已合案：' + pv.deduce}));
    else if (n < pv.povs.length) foot.append(h('div', {class: 'pov__need', text: '还差 ' + (pv.povs.length - n) + ' 个视角的线索。点上面的人，切换视角。'}));
    else foot.append(btn('三条线索齐了 · 合案', () => combineKit(() => render()), 'pri'));
  };
  render(); return el;
}

/* ---------- component gallery: the same components in all four looks ---------- */
function showGallery() {
  DI.off(); setLook('gal', false); const el = screen('gal');
  const sc = h('div', {class: 'gal__s'});
  sc.append(h('div', {class: 'tophd static'}, circleBtn('back', () => showHome(), '返回'), h('div', {class: 'tophd__t', text: '组件库'})),
    h('div', {class: 'gal__intro', text: '同一套组件，换四种材质。任何新主题选一种外观、一套底图、一个角色，就能用。'}));
  const looks = [['stardust', '星尘', 'black', 'cat'], ['paper-xuan', '纸本', 'paper', 'clock'], ['survival', '末世', 'black', 'grandpa'], ['cyber', '夜城', '2077', 'meter']];
  looks.forEach(([key, name, kind, chr]) => {
    const sec = h('section', {class: 'gl', 'data-look': key}); const fam = key.split('-')[0];
    const L = cityLayout(GAMES[0]);
    const radar = flatCanvas(110, 110, (ctx, W, H) => drawFlat(ctx, W, H, L, kind, {x: L.stopPts[2].x, y: L.stopPts[2].y, s: .4, rot: -.6}, {walked: routeDist(L, 2), done: 2, next: 3, player: L.stopPts[2]}));
    const pv = h('div', {class: 'pg__face'}, h('div', {class: 'pg__num', text: fam === 'cyber' ? '02' : '二'}));
    sec.append(h('div', {class: 'gl__h'}, h('b', {text: name}), h('span', {text: key + ' · 底图 ' + MAPKIND[kind].label})),
      h('div', {class: 'gl__row'},
        h('div', {class: 'gl__c'}, prism(96, pv), h('small', {text: '章节棱镜'})),
        h('div', {class: 'gl__c'}, h('div', {class: 'navbox is-radar'}, h('div', {class: 'nav'}, h('div', {class: 'radar'}, radar, h('i', {class: 'radar__n', text: 'N'}), h('i', {class: 'radar__tip'})))), h('small', {text: '雷达小地图'})),
        h('div', {class: 'gl__c'}, h('div', {class: 'gl__btns'}, h('button', {class: 'cb'}, icon('bag')), h('button', {class: 'cb'}, icon('more')), h('div', {class: 'compass'}, h('i', {class: 'compass__n', text: 'N'}), h('i', {class: 'compass__tip'}), h('i', {class: 'compass__dot'}))), h('small', {text: '罗盘 · 背包 · 工具'}))),
      h('div', {class: 'gl__row'}, h('div', {class: 'pop pop--static'}, h('div', {class: 'pop__k', text: '弹窗'}), h('div', {class: 'pop__t', text: '同一结构'}), h('div', {class: 'pop__b', text: '标题、正文、按钮，材质跟着外观走。'}), h('div', {class: 'pop__acts'}, h('button', {class: 'pop__go', text: '继续'}))),
        h('div', {class: 'gl__c'}, h('div', {class: 'gl__obj'}, galleryObj(fam, key)), h('small', {text: '答题物件'}))),
      h('div', {class: 'gl__row'}, h('div', {class: 'gl__c'}, h('div', {class: 'gl__chr'}, charEl(chr)), h('small', {text: '会动的角色'})),
        h('div', {class: 'gl__c'}, h('div', {class: 'ch ch--' + {stardust: 'planet', paper: 'env', survival: 'lantern', cyber: 'line'}[fam], style: {'--c1': '#ffcf7a', '--c2': '#c0587a', '--p': .6}}, h('div', {class: 'ch__o'}, h('div', {class: 'ch__ring'})), h('div', {class: 'ch__t', text: '选择物件'}))),
        h('div', {class: 'gl__c'}, h('div', {class: 'pov__tab on'}, h('i', {text: '周'}), h('b', {text: '视角切换'}), h('span', {text: '多视角'})))));
    sc.append(sec);
  });
  el.append(sc);
}
function galleryObj(fam, key) {
  if (fam === 'stardust') return h('div', {class: 'obj met', style: {position: 'relative'}}, h('div', {class: 'obj__t', text: '西爱咸斯路'}));
  if (fam === 'paper') return h('div', {class: 'obj stamp' + (key === 'paper-kraft' ? ' wax' : ''), style: {position: 'relative'}}, h('div', {class: 'obj__t', text: '《四季歌》'}));
  if (fam === 'survival') return h('div', {class: 'obj drop', style: {position: 'relative'}}, h('div', {class: 'obj__t', text: '皇帝仪仗专用'}));
  return h('div', {class: 'obj sign', style: {position: 'relative', '--nc': '#19f0ff', width: '170px'}}, h('div', {class: 'obj__t', text: '保留老马路尺度'}));
}

/* ---------- boot ---------- */
function boot() { fitPhone(); chrome(); if (P.app) buildWatch(); showHome(); }
