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
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const vibrate = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
/* look = 4 styles × 5 palettes (mini-program tokens); the side panel can override both */
let OVR = {style: null, pal: null};
function famOf(look) { return OVR.style || {STARDUST: 'stardust', PAPER: 'paper', SURVIVAL: 'survival', CYBER: 'cyber'}[look.style] || 'stardust'; }
function palOf(g) { return OVR.pal || String(g.look.palette || 'default').toLowerCase(); }
function lookKey(g) { return famOf(g.look); }
const LOOK_NAME = {stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市'};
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
  const side = innerWidth > 860 ? 300 : 0;
  const fit = full ? 1 : Math.min(1, (innerWidth - 32 - side) / (390 + 24), (innerHeight - 24) / (844 + 24));
  document.documentElement.style.setProperty('--fit', String(Math.max(0.3, fit)));
}
addEventListener('resize', fitPhone);
function setLook(fam, pal) { pal = pal || 'default'; ph().dataset.look = fam; ph().dataset.pal = pal; ph().classList.toggle('light-sb', !!(PAL_LIGHT[fam] && PAL_LIGHT[fam][pal])); }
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
  document.querySelectorAll('.pvpop,.lbx').forEach(x => x.remove());
  SCR = el; return el;
}
function clearLayers() { document.querySelectorAll('.kit,.arr,.rp,.popw,.lock,.ar,.sheetw,.shw,.pg,.nb,.racebar,.gate,.gfull,.gpopw,.pvpop,.lbx,.walk').forEach(x => x.remove()); if (S) S._sheetOpen = false; }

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
  if (f === 'paper') return h('div', {class: 'emb-seal', text: S && S.pal === 'yellow' ? '封缄' : '通过'});
  if (f === 'survival') { const b = h('div', {class: 'emb-bloom'}); for (let i = 0; i < 6; i++) { const p = h('i'); p.style.setProperty('--r', i * 60 + 'deg'); p.style.animationDelay = i * 60 + 'ms'; b.append(p); } b.append(h('b')); return b; }
  return h('div', {class: 'emb-cy', text: 'ACCESS ✓'});
}

/* ---------- state ---------- */
let S = null;
function startGame(g, quiet) {
  clearLayers();
  const route = g.chapters.filter(c => !c.end); const stops = [];
  route.forEach((c, ci) => c.blocks.forEach(b => { if (b.k === 'node' && g.nodes[b.id]) stops.push({nid: b.id, ci, n: g.nodes[b.id]}); }));
  const leg = Math.max(2, Math.round((parseFloat(g.km) || 1.2) * 1000 / Math.max(1, stops.length) / 70));
  stops.forEach((s, i) => { s.i = i; s.min = leg + ((i * 7) % 3); s.m = s.min * 70; });
  const pov = POV[g.id] || null;
  S = {g, key: lookKey(g), fam: famOf(g.look), pal: palOf(g), ex: EXTRA[g.id], pov, route, ci: 0, stops, si: 0, trace: 0,
    traceMax: Math.max(1, stops.filter(s => s.n.kit.type !== 'branch').length + (pov ? 1 : 0)),
    right: 0, wrong: 0, hints: 0, lamp: 1, photos: [], clues: [], notes: [], ending: null, inEnding: false, chat: [], t0: Date.now(), choices: [],
    mapKind: palOf(g) === 'white' ? 'white' : kindForLook(lookKey(g)), nav: 'compass', voice: false, caseDone: false,
    next() { return this.stops[this.si] || null; }};
  delete LAYOUTS[g.id];
  setLook(S.fam, S.pal); S.mapKind = kindForLook();
  if (quiet) return;
  panelPaint();
  showBrief();
}
function chapterNo(i) { return '一二三四五六七八九十'[i] || String(i + 1); }
function timeLabel() { const t = (S.g.look.times || [])[S.ci]; return {noon: '正午', dusk: '黄昏', night: '入夜'}[t] || ['午后', '傍晚', '黄昏', '夜里'][S.ci] || '午后'; }

/* ---------- theme picker: the triangular pyramid; each face is a theme's living world ---------- */
let PICK = 0;
function showHome() {
  clearLayers(); S = null; DI.off();
  setLook('home', 'default');
  const el = screen('pick');
  el.append(h('div', {class: 'tophd'}, h('div', {class: 'tophd__t', text: '主题'})));
  const p = pyramid(268, {tall: 1.0});
  const name = h('div', {class: 'pick__n'}), desc = h('div', {class: 'pick__d'}), meta = h('div', {class: 'pick__m'}), live = h('div', {class: 'pick__live'});
  const dots = h('div', {class: 'pick__dots'}, GAMES.map(() => h('i')));
  let worlds = [null, null, null], slot = 0, busy = false;
  const put = (k, gi) => { const g = GAMES[gi]; worlds[k] && worlds[k].stop(); worlds[k] = null; p.set(k, h('img', {class: 'pyr__img', src: g.cover, alt: g.name})); };
  const text = () => { const g = GAMES[PICK]; name.textContent = g.name; desc.textContent = g.subtitle;
    meta.innerHTML = ''; meta.append(h('span', {text: LOOK_NAME[famOf(g.look)]}), h('span', {text: g.city}), h('span', {text: g.mins + ' 分钟'}), h('span', {text: g.km + ' 公里'}));
    const n = 3 + (+g.id % 13); live.textContent = P.app ? '● ' + n + ' 人正在玩这条线' : '今天 ' + (n * 3 + 8) + ' 人走过';
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === PICK)); el.querySelector('.pick__b').classList.remove('swap'); void el.offsetWidth; el.querySelector('.pick__b').classList.add('swap'); panelPaint(); };
  const go = async d => { if (busy) return; busy = true; PICK = (PICK + d + GAMES.length) % GAMES.length; slot = (slot + (d > 0 ? 1 : 2)) % 3; put(slot, PICK); text(); await p.turnTo(slot, 1300, d); busy = false; };
  el.append(h('div', {class: 'pick__stage'}, h('button', {class: 'pick__arr l', 'aria-label': '上一个主题', onclick: () => go(-1)}, icon('chevl')), p.el, h('button', {class: 'pick__arr r', 'aria-label': '下一个主题', onclick: () => go(1)}, icon('chev'))),
    h('div', {class: 'pick__b'}, name, desc, meta, live, dots, h('button', {class: 'pick__go', onclick: () => startGame(GAMES[PICK]), text: '选择'}), h('button', {class: 'pick__lib', onclick: showGallery, text: '组件库'})));
  el._cleanup = () => worlds.forEach(w => w && w.stop());
  put(0, PICK); put(1, (PICK + 1) % GAMES.length); put(2, (PICK + GAMES.length - 1) % GAMES.length);
  p.spinIn(0, 1, 3000); text();
}

/* ---------- briefing: before you leave home ---------- */
function showBrief() {
  const g = S.g; const el = screen();
  const cv = h('canvas', {class: 'world'}); el.append(cv);
  const w = new World(cv, S.fam, {img: g.cover, mode: 'brief'}); w.start(); el._cleanup = () => w.stop();
  if (S.fam === 'survival') el.append(h('div', {class: 'brief__glass'}));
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
    else { radar = flatCanvas(132, 132, (ctx, W, H) => { const L = cityLayout(S.g); const pp = getP(); const p = playerPos(L, pp); const gd = guidance(L, pp); const rot = -(gd.ang + Math.PI / 2);
      drawFlat(ctx, W, H, L, S.mapKind, {x: p.x, y: p.y, s: .55, rot}, {leg: [lerp(routeDist(L, S.si), routeDist(L, S.si + 1), clamp(pp, 0, .96)), routeDist(L, S.si + 1)], next: S.si + 1, player: {x: p.x, y: p.y, ang: gd.ang}});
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
      const setT = (n, v) => { if (n.textContent !== v) n.textContent = v; };
      setT(dist, left == null ? (S.inEnding ? '结局' : '本章走完') : left > 20 ? left + ' 米' : '到了');
      if (nav._dial) { const L = cityLayout(S.g); const pp = playerPos(L, p); const tgt = L.stopPts[Math.min(S.si + 1, L.stopPts.length - 1)]; nav._dial.style.setProperty('--a', (Math.atan2(tgt.y - pp.y, tgt.x - pp.x) * 180 / Math.PI + 90) + 'deg'); }
      { const real = S.g.xmas ? S.stops.filter(x => !x.n.choice) : S.stops, dn = S.g.xmas ? real.filter(x => x.done).length : S.si;   /* the story choice is not a stop (audit B-12) */
        setT(pill.firstChild, dn + '/' + real.length); pill.lastChild.style.transform = `scaleX(${dn / Math.max(1, real.length)})`; }
      const n = S.clues.length + S.photos.length; setT(bag.querySelector('.cb__n'), n ? String(n) : '');
      S.walkLeft = st ? Math.max(0, Math.round(st.min * (1 - clamp(p, 0, 1)))) : null;
      if (st && left != null) DI.set('→ ' + st.n.name.slice(0, 7), S.walkLeft ? S.walkLeft + ' 分' : '到了'); else DI.set(S.g.name, S.inEnding ? '结局' : '✓');
    },
  };
}
function leaveConfirm() { pop({k: '暂停', t: '回到主题列表？', b: '进度会保存在这一站，回来时从这里继续。', acts: [['留在故事里', false, 'ghost'], ['回到主题', true]]}).then(v => { if (v) showHome(); }); }

/* ---------- map popup: tap the radar; tap the map to switch view; chips switch base style ---------- */
function mapPopup() {
  const L = cityLayout(S.g); let sim = S._readP || 0, follow = true; const st = S.next(); if (!st) return toast('路线已经走完');
  sheet(v => {
    const arrow = h('div', {class: 'nav2__arr'}), turn = h('b'), sub = h('span'), left = h('b'), eta = h('span');
    const cv = flatCanvas(342, 440, (ctx, W, H) => { sim = Math.min(.97, sim + .0006); const p = playerPos(L, sim), gd = guidance(L, sim);
      const vw = follow ? {x: p.x + Math.cos(gd.ang) * 70, y: p.y + Math.sin(gd.ang) * 70, s: 1.05, rot: -(gd.ang + Math.PI / 2)} : legView(L, S.si, S.si + 1, W, H, 240);
      drawFlat(ctx, W, H, L, S.mapKind, vw, {leg: [lerp(routeDist(L, S.si), routeDist(L, S.si + 1), sim), routeDist(L, S.si + 1)], next: S.si + 1, player: {...p, ang: gd.ang}, tag: follow ? null : st.n.name.slice(0, 12)}); });
    const tick = () => { if (!cv.isConnected) { if (cv._seen) return; setTimeout(tick, 60); return; } const gd = guidance(L, sim), m = Math.max(0, Math.round(st.m * (1 - sim)));
      arrow.className = 'nav2__arr ' + (gd.turn === '左转' ? 'l' : gd.turn === '右转' ? 'r' : gd.turn === '到达' ? 'end' : 's');
      turn.textContent = gd.turn === '到达' ? Math.max(0, m) + ' 米后到达' : gd.toTurn + ' 米后' + gd.turn; sub.textContent = gd.turn === '到达' ? st.n.name : '进入 ' + gd.street;
      left.textContent = m + ' 米'; eta.textContent = '约 ' + Math.max(1, Math.ceil(st.min * (1 - sim))) + ' 分钟 · ' + st.n.name; setTimeout(tick, 300); };
    const lab = h('span', {class: 'mapv__lab', text: '跟随'}); const mv = h('div', {class: 'mapv', onclick: () => { follow = !follow; lab.textContent = follow ? '跟随' : '全段'; }}, cv, lab);
    v.append(shTop('导航 · 第 ' + (st.i + 1) + ' 站', v), h('div', {class: 'nav2'}, arrow, h('div', {}, turn, sub)), mv, h('div', {class: 'nav2__foot'}, h('div', {}, left, eta)), h('div', {class: 'acts'}, P.mp ? sbtn('导航去这里', () => openInMaps(st), 'pri w') : null, sbtn('好的', () => v.close(), (P.mp ? '' : 'pri ') + 'w')));
    tick();
  }, {cls: 'neutral' + (S.mapKind === 'light' ? ' light' : '')});
}
/* hand the next stop to the phone's map app (wx.openLocation in the real mini-program; the prototype shows a notice) */
/* WeChat's map in mainland China wants GCJ-02; our coordinates are WGS-84 (OpenStreetMap) — convert outside HK / Macau (audit A-04) */
function wgsToGcj(lng, lat) { const a = 6378245, ee = .00669342162296594323, PI = Math.PI;
  const tl = (x, y) => -100 + 2 * x + 3 * y + .2 * y * y + .1 * x * y + .2 * Math.sqrt(Math.abs(x)) + (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3 + (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3 + (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
  const tg = (x, y) => 300 + x + 2 * y + .1 * x * x + .1 * x * y + .1 * Math.sqrt(Math.abs(x)) + (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3 + (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3 + (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
  let dl = tl(lng - 105, lat - 35), dg = tg(lng - 105, lat - 35); const rl = lat / 180 * PI; let m = Math.sin(rl); m = 1 - ee * m * m; const sm = Math.sqrt(m);
  dl = dl * 180 / ((a * (1 - ee)) / (m * sm) * PI); dg = dg * 180 / (a / sm * Math.cos(rl) * PI); return [lng + dg, lat + dl]; }
function openInMaps(st) { const n = st.n, t = n.tree || {}, name = n.name; let lng = t.lng != null ? t.lng : n.lng, lat = t.lat != null ? t.lat : n.lat;
  if (lat != null && !(S && S.xcity && /^(hk|mo)$/.test(S.xcity.id))) [lng, lat] = wgsToGcj(lng, lat);
  if (typeof wx !== 'undefined' && wx.openLocation && lat != null) wx.openLocation({latitude: lat, longitude: lng, name, address: n.addr || t.addr || '', scale: 17});
  else toast('将打开地图 App：' + name.split(' · ')[0]); vibrate(10); }
function ghostsFor(L) { const t = performance.now() / 4000; return NICKS.slice(0, 4).map((n, i) => { const p = routePos(L, (L.cum[L.cum.length - 1] * ((i * .21 + t * .02) % 1))); return {x: p.x + 14, y: p.y - 10, c: n[1], t: n[0][0]}; }); }

/* ---------- reading flow ---------- */
function openChapter() {
  const ch = S.inEnding ? S.ending : S.route[S.ci];
  const el = screen(); const pager = h('div', {class: 'pager'}); el.append(pager);
  const pg1 = h('div', {class: 'page'}), pg2 = h('div', {class: 'page'}); pager.append(pg1, pg2);
  const cv = h('canvas', {class: 'world'}); el.prepend(cv);
  const w = new World(cv, S.fam, {img: ch.img || S.g.cover, mode: 'read', chapter: S.ci}); w.trace(S.trace, S.traceMax); w.start(); S.world = w;
  const rd = h('div', {class: 'rd'}); const inn = h('div', {class: 'rd__in'}); rd.append(inn); pg1.append(rd);
  inn.append(h('div', {class: 'chh'}, h('div', {class: 'chh__k', text: S.inEnding ? '结局' : '第' + chapterNo(S.ci) + '章 · ' + S.g.name}), h('div', {class: 'chh__t', text: ch.name.replace(/^结局 · /, '')})));
  if (!S.inEnding) inn.append(chapterRoute());
  let imgDone = false, nLines = 0; const groups = []; let cur = []; groups.push(cur);
  const povHere = S.pov && S.pov.ci === S.ci && !S.inEnding;
  ch.blocks.forEach(b => {
    if (b.k === 'text' || b.k === 'optional') {
      String(b.text).split(/\n+/).filter(s => s.trim()).forEach(t => {
        const ln = h('p', {class: 'ln' + (b.k === 'optional' ? ' opt' : '')}); if (b.who) ln.append(h('span', {class: 'who', text: b.who})); ln.append(t.trim()); cur.push(ln); nLines++;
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
  /* scrolling never measures the page: each line's position is cached (and re-read only when the content's height
     changes), the effect is plain arithmetic from scrollTop, styles are written only when they change, and all of it
     runs once per frame */
  let lines = null, cards = null; const measureLines = () => { const base = rd.getBoundingClientRect().top - rd.scrollTop * (rd.getBoundingClientRect().height / rd.clientHeight), fit = rd.getBoundingClientRect().height / rd.clientHeight;
    const els = [...inn.querySelectorAll('.ln,.hero')], trs = els.map(e => e.style.transform); els.forEach(e => { e.style.transform = 'none'; });
    const rs = els.map(e => e.getBoundingClientRect()); els.forEach((e, i) => { e.style.transform = trs[i]; });
    lines = els.map((ln, i) => ({ln, mid: (rs[i].top - base) / fit + rs[i].height / fit / 2, o: null, t: null})); };
  try { new ResizeObserver(() => { lines = null; queue(); }).observe(inn); } catch (e) {}
  let queued = false; const queue = e => { if (e && e.isTrusted === false) lines = null; if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; onScroll(); }); };
  function onScroll() {
    if (!S || !rd.isConnected) return;
    const top = rd.scrollTop, H = rd.clientHeight, max = Math.max(1, rd.scrollHeight - H);
    w.sv = (w.sv || 0) + (top - lastTop); vel = lerp(vel, top - lastTop, .3); lastTop = top; const p = clamp(top / max, 0, 1); w.set(p, vel); w.top = top; S._readP = p;
    if (!lines) measureLines();
    const star = S.fam === 'stardust' && !S.g.xmas && !(typeof RM !== 'undefined' && RM.matches) && !ph().classList.contains('reduced');   /* Christmas walk + Reduce Motion: every line full strength, no per-line motion (audit B-09) */
    for (const L of lines) { const y = L.mid - top;
      const t = clamp((y - H * .56) / (H * .36), 0, 1), u = clamp((H * .3 - y) / (H * .2), 0, 1);
      const o = ((1 - t * t) * (1 - u * .92)).toFixed(2);
      if (!star) { if (L.o !== '1') { L.ln.style.opacity = ''; L.ln.style.transform = ''; L.o = '1'; } continue; }
      const tf = star ? `translate3d(0,${(t * 34 - u * 14).toFixed(1)}px,0) scale(${(1 - t * .1 - u * .05).toFixed(3)})` : `translate3d(0,${(t * 38 - u * 12).toFixed(1)}px,0) scale(${(1 - t * .06).toFixed(3)})`;
      if (o !== L.o) { L.ln.style.opacity = o; L.o = o; } if (tf !== L.t) { L.ln.style.transform = tf; L.t = tf; } }
    if (!S.inEnding) { const g = clamp((S.ci + p) / S.route.length, 0, 1); gauge.querySelector('.gauge__bar').style.setProperty('--g', g); const yr = String(Math.round(lerp(2026, S.ex.year, g))); const gy = gauge.querySelector('.gauge__y'); if (gy.textContent !== yr) gy.textContent = yr; }
    hud.update(p);
  }
  rd.addEventListener('scroll', queue, {passive: true}); requestAnimationFrame(() => { onScroll(); setTimeout(() => { lines = null; onScroll(); }, 80); });
  S.resolve = st => {
    const card = inn.querySelector('.nx[data-i="' + st.i + '"]'); if (card) card._paint();
    const i = wraps.findIndex(wr => card && wr.contains(card)); const nx = wraps[i + 1];
    w.trace(S.trace, S.traceMax); if (S.sealsEl) { S.sealsEl.innerHTML = ''; for (let k = 0; k < S.trace; k++) S.sealsEl.append(h('i')); }
    if (nx) { nx.hidden = false; requestAnimationFrame(() => { rd.scrollTo({top: rd.scrollTop + 240, behavior: 'smooth'}); onScroll(); }); } else onScroll();
  };
  el._cleanup = () => { w.stop(); if (S) S.world = null; removeEventListener('pointermove', mv); removeEventListener('pointerup', upf); };
}
function hero(src, cap) { const el = h('button', {class: 'hero', 'aria-label': (cap ? cap.slice(0, 30) + '，' : '') + '点开看大图'}, h('img', {src, alt: cap || ''})); el.addEventListener('click', e => { e.stopPropagation(); lightbox(el.querySelector('img'), cap); }); return el; }
/* tap a picture: it grows out of where it sits (spring), and only then shows its caption */
function lightbox(img, cap) { if (document.querySelector('.lbx')) return; const r = img.getBoundingClientRect(), pr = ph().getBoundingClientRect(), fit = pr.width / 390;
  const big = h('img', {src: img.currentSrc || img.src, alt: cap || ''}), capEl = cap ? h('div', {class: 'lbx__cap', text: cap}) : null, x = h('button', {class: 'lbx__x', 'aria-label': '关闭'}, icon('close'));
  const w = h('div', {class: 'lbx', role: 'dialog', 'aria-label': '图片'}, h('div', {class: 'lbx__img'}, big), capEl, x); ph().insertBefore(w, $('.sb', ph()));
  const box = w.querySelector('.lbx__img'), close = () => { w.classList.remove('on'); setTimeout(() => w.remove(), 320); }; w.addEventListener('click', close);
  requestAnimationFrame(() => { const b = box.getBoundingClientRect(); const dx = (r.left + r.width / 2 - (b.left + b.width / 2)) / fit, dy = (r.top + r.height / 2 - (b.top + b.height / 2)) / fit, s0 = r.width / b.width; w.classList.add('on');
    if (typeof spring2 === 'function' && !(typeof RM !== 'undefined' && RM.matches)) { box.style.transform = `translate(${dx}px,${dy}px) scale(${s0})`; spring2({x: 0, y: 0}, {x: 1, y: 1}, 230, 20, q => { box.style.transform = `translate(${(dx * (1 - q.x)).toFixed(1)}px,${(dy * (1 - q.y)).toFixed(1)}px) scale(${(s0 + (1 - s0) * q.x).toFixed(4)})`; }).then(() => { box.style.transform = ''; }); } }); }
/* the chapter's stops, listed where the chapter begins */
function chapterRoute() {
  const sts = S.stops.filter(s => s.ci === S.ci);
  return h('div', {class: 'cr'}, h('div', {class: 'cr__k', text: '本章要走 ' + sts.length + ' 站 · 约 ' + sts.reduce((a, s) => a + s.min, 0) + ' 分钟'}),
    h('div', {class: 'cr__list'}, sts.map(s => h('div', {class: 'cr__i' + (s.done ? ' done' : s === S.next() ? ' now' : '')}, h('i', {text: s.done ? '✓' : String(s.i + 1)}), h('span', {text: s.n.name})))));
}
function endCard() {
  const last = S.inEnding ? null : S.ci < S.route.length - 1 ? S.route[S.ci + 1] : 'end';
  return h('div', {class: 'endc'}, h('div', {class: 'endc__k', text: S.inEnding ? '故事讲完了' : '本章走完'}),
    h('div', {class: 'endc__t', text: S.inEnding ? (S.g.xmas ? '把今晚的树挂起来' : '看看你点亮的世界') : last === 'end' ? '下一段：结局' : (S.g.xmas ? '下一节：' : '下一章：') + last.name}),
    btn(S.inEnding ? (S.g.xmas ? '挂上圣诞球' : '查看纪念') : last === 'end' ? '进入结局' : (S.g.xmas ? '进入下一节' : '进入下一章'), () => { const pend = S.stops.find(s => s.ci === S.ci && !s.done); if (pend && !S.inEnding) { toast('还有一站没到：' + pend.n.name); return; } leaveChapter(); }, 'pri'));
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

/* ---------- component gallery: the same components in 4 looks × 5 palettes ---------- */
function showGallery() {
  DI.off(); setLook('gal', 'default'); const el = screen('gal');
  const sc = h('div', {class: 'gal__s'}); const worlds = [];
  sc.append(h('div', {class: 'tophd static'}, circleBtn('back', () => showHome(), '返回'), h('div', {class: 'tophd__t', text: '组件库'})),
    h('div', {class: 'gal__intro', text: '同一套组件，4 种外观 × 5 种配色。新主题只要选外观、配色和一个角色。'}));
  const PALS = [['default', '黑'], ['blue', '松绿'], ['red', '红'], ['yellow', '黄'], ['white', '白']];
  [['stardust', '星尘', 'cat'], ['paper', '纸本', 'clock'], ['survival', '末世', 'grandpa'], ['cyber', '夜城', 'meter']].forEach(([fam, name, chr]) => {
    const sec = h('section', {class: 'gl', 'data-look': fam, 'data-pal': 'default'});
    const bg = h('canvas', {class: 'gl__bg'}); const sw = h('div', {class: 'gl__sw'});
    const paintBg = () => { worlds.forEach(w => w.cv === bg && w.stop()); const w = new World(bg, fam, {host: sec, w: 358, h: 520, img: GAMES[3].cover, mode: 'brief', constellation: false}); w.start(); worlds.push(w); };
    PALS.forEach(([k, n]) => sw.append(h('button', {class: k === 'default' ? 'on' : '', onclick: e => { sec.dataset.pal = k; sw.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.currentTarget)); paintBg(); }}, h('i', {class: 'sw sw--' + k}), n)));
    const opts = h('div', {class: 'opts'}, ['西爱咸斯路', '霞飞路'].map((t, i) => h('button', {class: 'opt' + (i ? '' : ' sel')}, h('i'), t)));
    sec.append(bg, h('div', {class: 'gl__in'},
      h('div', {class: 'gl__h'}, h('b', {text: name}), sw),
      h('div', {class: 'gl__row'}, h('div', {class: 'gl__btns'}, h('div', {class: 'compass'}, h('i', {class: 'compass__n', text: 'N'}), h('i', {class: 'compass__tip'}), h('i', {class: 'compass__dot'})), h('div', {class: 'gpill'}, h('span', {text: '2/8'}), h('i', {style: {transform: 'scaleX(.25)'}})), h('button', {class: 'cb'}, icon('bag')), h('button', {class: 'cb'}, icon('more')))),
      h('p', {class: 'ln', text: '红砖院墙上并排贴着三张手绘寻猫启事，浆糊还没干透。'}),
      h('div', {class: 'sh sh--static'}, h('div', {class: 'sh__g'}), h('div', {class: 'sh__b'}, h('div', {class: 'sh__top'}, h('div', {class: 'sh__k', text: '问题 · 底部弹窗'})), h('h2', {text: '永嘉路改名之前叫什么？'}), opts, h('div', {class: 'acts'}, h('button', {class: 'sbtn2 pri w', text: '确认'})))),
      h('div', {class: 'gl__row'}, h('div', {class: 'gl__chr'}, charEl(chr)))));
    sc.append(sec); setTimeout(paintBg, 50);
  });
  el.append(sc); el._cleanup = () => worlds.forEach(w => w.stop());
}

/* ---------- boot ---------- */
function boot() { fitPhone(); chrome(); buildPanel(); if (P.app) buildWatch(); showHome(); }
