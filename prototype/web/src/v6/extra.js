/* ===== v6 additions on top of the mini-program port =====
   1. every chapter opens on the map: the route draws itself to the next stop (slow), then the pyramid + particles gate
   2. a control panel beside the phone: game · style · palette (4 × 5 = 20) · chapter · skip the station
*/
if (typeof rng === 'undefined') var rng = seed => { let a = seed >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
if (typeof clamp === 'undefined') var clamp = (x, a, b) => Math.max(a, Math.min(b, x));
if (typeof lerp === 'undefined') var lerp = (a, b, t) => a + (b - a) * t;

/* ---------- map data for the current run ---------- */
function routeStops() { const out = []; S.route.forEach((c, ci) => chapterNodeIds(c).forEach(id => out.push({id, ci, n: S.game.nodes[id]}))); return out; }
function mapSync() { S.g = S.game; S.stops = routeStops(); S.si = S.stops.filter(s => S.done[s.id]).length; }
function mapKind() { const l = S.look; if (l.palette === 'WHITE') return 'white'; return l.style === 'PAPER' ? 'paper' : l.style === 'CYBER' ? '2077' : 'black'; }
const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/* ---------- 1. chapter opens on the map ---------- */
function routeIntro(ch, done) {
  mapSync(); delete LAYOUTS[S.game.id];
  const L = cityLayout(S.game), idx = S.route.indexOf(ch), from = S.si, to = Math.min(from + 1, L.stopPts.length - 1);
  const st = S.stops[from] || S.stops[S.stops.length - 1];
  const leg = Math.max(2, Math.round((parseFloat(S.game.km) || 1.3) * 1000 / Math.max(1, S.stops.length) / 70)), mins = leg + (from * 7) % 3;
  const W = 390, H = 844, ov = overviewView(L, W, H - 320); ov.y += 70;
  const v = {x: ov.x, y: ov.y, s: ov.s * .82, rot: 0}; let walked = routeDist(L, from), tag = null, alpha = 0;
  const cv = flatCanvas(W, H, (ctx, w, hh) => { ctx.globalAlpha = 1; drawFlat(ctx, w, hh, L, mapKind(), v, {walked, done: from, next: to, player: routePos(L, walked), tag}); });
  const lay = h('section', {class: 'ri'}); lay.append(cv, h('div', {class: 'ri__shade'}));
  const head = h('div', {class: 'ri__hd'}, h('div', {class: 'ri__k'}, '第 ' + (idx + 1) + ' 章 · 路线'), h('div', {class: 'ri__t'}, ch.name), h('div', {class: 'ri__s'}, S.stops.filter(s => s.ci === idx).length + ' 站 · 先看看要去哪儿'));
  const card = h('div', {class: 'ri__card'},
    h('div', {class: 'ri__ck'}, '下一站 · 第 ' + (from + 1) + ' 站'),
    h('div', {class: 'ri__row'}, h('div', {class: 'ri__ct'}, st.n.name), h('div', {class: 'ri__min'}, h('b', null, String(mins)), h('span', null, '分钟'))),
    h('div', {class: 'ri__ca'}, st.n.addr || ''),
    h('div', {class: 'ri__bar'}, h('i', {style: 'width:' + Math.round(from / S.stops.length * 100) + '%'})),
    h('button', {class: 'ri__go', onclick: () => finish()}, '开始第 ' + (idx + 1) + ' 章'));
  const skip = h('button', {class: 'ri__skip', onclick: () => finish()}, '跳过');
  lay.append(head, card, skip, h('button', {class: 'play-back', 'aria-label': '退出游戏', onclick: showHome}, icon('back', 17)));
  app.append(lay); setChrome(mapKind() !== 'black' && mapKind() !== '2077');
  setTimeout(() => lay.classList.add('is-in'), 30);
  setTimeout(() => head.classList.add('is-in'), 500);
  let left = false;
  const tween = (to2, ms) => new Promise(res => { const f = {...v}, t0 = Date.now(); const step = () => { if (left) return res(); const k = clamp((Date.now() - t0) / ms, 0, 1), e = easeIO(k); for (const key in to2) v[key] = lerp(f[key], to2[key], e); k < 1 ? setTimeout(step, 16) : res(); }; step(); });
  (async () => {
    await tween({s: ov.s}, 1800);
    if (left) return;
    const p0 = L.stopPts[from], p1 = L.stopPts[to];
    await tween({x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 + 90, s: Math.min(1.05, ov.s * 2.2)}, 1700);
    const d0 = routeDist(L, from), d1 = routeDist(L, to), t0 = Date.now(), ms = 3600;
    await new Promise(res => { const step = () => { if (left) return res(); const k = clamp((Date.now() - t0) / ms, 0, 1); walked = lerp(d0, d1, easeIO(k)); const p = routePos(L, walked); v.x = lerp(v.x, p.x, .05); v.y = lerp(v.y, p.y + 100, .05); k < 1 ? setTimeout(step, 16) : res(); }; step(); });
    if (left) return;
    tag = st.n.name.slice(0, 12) + ' · ' + mins + ' 分钟'; walked = d0;
    await tween({x: p1.x + 30, y: p1.y + 150, s: 1.15}, 1400);
    card.classList.add('is-in');
  })();
  function finish() { if (left) return; left = true; lay.classList.add('is-out'); setTimeout(() => { lay.remove(); done(); }, 900); }
}
const _origGate = showChapterGate;
showChapterGate = function () {
  const ch = currentChapter();
  S.mapSeen = S.mapSeen || {};
  if (!S.gatesSeen[ch.id] && !S.mapSeen[ch.id] && !S.inEnding) { S.mapSeen[ch.id] = true; routeIntro(ch, () => _origGate()); return; }
  _origGate();
};
const _origClear = clearAll;
clearAll = function () { app.querySelectorAll('.ri').forEach(n => n.remove()); _origClear(); };

/* ---------- 2. control panel beside the phone ---------- */
const STYLE_DEF = {STARDUST: {font: 'hand', tone: 'WARM'}, PAPER: {font: 'song'}, SURVIVAL: {font: 'kai', climate: 'rain', times: ['noon', 'dusk', 'night']}, CYBER: {font: 'hei', neon: 'yellow_cyan'}};
let OVR = null;
function effGame(g) {
  if (!g || !OVR) return g;
  const look = Object.assign({}, g.look, STYLE_DEF[OVR.style], {style: OVR.style, palette: OVR.palette});
  if (OVR.style === 'PAPER') look.paper = OVR.palette === 'yellow' ? 'kraft' : 'xuan';
  return Object.assign({}, g, {look});
}
const _origLookOf = lookOf, _origApply = applyLook;
lookOf = g => _origLookOf(effGame(g));
applyLook = g => _origApply(effGame(g));

function freshRun(g) {
  const route = g.chapters.filter(c => !c.end);
  S = {game: g, look: lookOf(g), route, ci: 0, ending: null, inEnding: false, done: {}, arrived: {}, embed: {}, autoOpened: {}, photos: [], right: 0, wrong: 0,
    total: Object.keys(g.nodes).length, start: Date.now(), gatesSeen: {}, booted: true, mapSeen: {}};
  applyLook(g); startBgm(g.bgm);
}
function jump(target) {
  const g = S ? S.game : GAMES[PANEL.game];
  clearAll(); app.querySelectorAll('.lk-popwrap,.st,.pv').forEach(n => n.remove());
  freshRun(g);
  if (target === 'fin') { S.route.forEach(c => chapterNodeIds(c).forEach(id => { S.done[id] = true; })); S.ending = g.chapters.find(c => c.end); S.inEnding = true; showFinale(); return panelPaint(); }
  const ci = target === 'end' ? S.route.length : target;
  S.route.forEach((c, i) => { if (i < ci) chapterNodeIds(c).forEach(id => { S.done[id] = true; }); });
  if (target === 'end') { S.ci = S.route.length - 1; S.ending = g.chapters.find(c => c.end); S.inEnding = true; }
  else S.ci = ci;
  openChapter(); panelPaint();
}
function skipStation() {
  if (!S) return toast('先开始一个主题');
  const id = chapterNodeIds(currentChapter()).find(x => !S.done[x]);
  if (!id) return toast('这一章的站都过了');
  app.querySelectorAll('.lk-popwrap,.st,.pv').forEach(n => n.remove());
  const n = S.game.nodes[id];
  if (n.kit.type === 'branch' && !S.ending) { let sid = n.kit.start, guard = 0; while (sid && guard++ < 10) { const x = n.kit.steps[sid]; if (!x) break; if (x.end) { const e = S.game.chapters.find(c => c.end && c.name === x.title); if (e) S.ending = e; break; } sid = x.opts[0] && x.opts[0].next; } }
  S.kitReady = id; continueStoryGame(); toast('已跳过：' + n.name);
}
const PANEL = {game: 0};
const STY = [['STARDUST', '星尘'], ['PAPER', '纸本'], ['SURVIVAL', '末世'], ['CYBER', '夜城']];
const PALS = [['default', '黑'], ['blue', '松绿'], ['red', '红'], ['yellow', '黄'], ['white', '白']];
function curLook() { const g = S ? S.game : GAMES[PANEL.game]; const e = effGame(g).look; return {style: e.style, palette: (e.palette || 'default').toLowerCase()}; }
function panelPaint() {
  const p = document.getElementById('cpanel'); if (!p) return;
  const g = S ? S.game : GAMES[PANEL.game], L = curLook();
  p.querySelectorAll('[data-g]').forEach(b => b.classList.toggle('on', GAMES[+b.dataset.g] === g));
  p.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === L.style));
  p.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === L.palette));
  const chs = p.querySelector('.cp__chs'); chs.innerHTML = '';
  g.chapters.filter(c => !c.end).forEach((c, i) => chs.append(h('button', {class: S && !S.inEnding && S.ci === i ? 'on' : '', title: c.name, onclick: () => jump(i)}, '第' + '一二三四五六七八'[i] + '章')));
  chs.append(h('button', {class: S && S.inEnding ? 'on' : '', onclick: () => jump('end')}, '结局'), h('button', {onclick: () => jump('fin')}, '通关'));
  p.querySelector('.cp__now').textContent = g.name + ' · ' + STY.find(x => x[0] === L.style)[1] + ' · ' + PALS.find(x => x[0] === L.palette)[1];
}
function buildPanel() {
  const sec = (t, ...k) => h('div', {class: 'cp__sec'}, h('div', {class: 'cp__h'}, t), ...k);
  const p = h('aside', {class: 'cpanel', id: 'cpanel'},
    h('div', {class: 'cp__now'}),
    sec('主题', h('div', {class: 'cp__g'}, GAMES.map((g, i) => h('button', {'data-g': i, onclick: () => { PANEL.game = i; OVR = null; S = null; freshRun(g); S.ci = 0; clearAll(); openChapter(); panelPaint(); }}, g.name)))),
    sec('外观', h('div', {class: 'cp__row'}, STY.map(([k, n]) => h('button', {'data-s': k, onclick: () => { const L = curLook(); OVR = {style: k, palette: L.palette}; jump(S && !S.inEnding ? S.ci : 0); }}, n)))),
    sec('配色', h('div', {class: 'cp__row'}, PALS.map(([k, n]) => h('button', {'data-p': k, onclick: () => { const L = curLook(); OVR = {style: L.style, palette: k}; jump(S && !S.inEnding ? S.ci : 0); }}, h('i', {class: 'sw sw--' + k}), n)))),
    sec('章节', h('div', {class: 'cp__chs cp__row'})),
    sec('游玩', h('div', {class: 'cp__row'}, h('button', {onclick: skipStation}, '跳过本站'), h('button', {onclick: () => { if (S) jump(S.inEnding ? 'end' : S.ci); }}, '重播本章开场'))),
    sec('动画速度', h('div', {class: 'cp__row'}, [['1', '原速'], ['1.8', '慢'], ['2.6', '更慢']].map(([v, n]) => h('button', {'data-sp': v, class: +v === CF_SLOW ? 'on' : '', onclick: e => { CF_SLOW = +v; document.querySelectorAll('[data-sp]').forEach(b => b.classList.toggle('on', b === e.currentTarget)); }}, n)))));
  document.querySelector('.stage').append(p);
  panelPaint();
}
const _origHome = showHome;
showHome = function () { _origHome(); panelPaint(); };
const _origStart = startRun;
startRun = function (g) { PANEL.game = GAMES.indexOf(g); _origStart(g); panelPaint(); };
const _origOpen = openChapter;
openChapter = function () { _origOpen(); panelPaint(); };
const _origFit = fitPhone;
fitPhone = function () {
  const full = matchMedia('(pointer:coarse) and (max-width:520px)').matches, side = innerWidth > 900 ? 300 : 0;
  const fit = full ? 1 : Math.min(1, (innerWidth - 32 - side) / (390 + 22), (innerHeight - 32) / (844 + 22));
  app.style.setProperty('--fit', String(Math.max(0.3, fit))); setRpx();
  document.querySelector('.stage').classList.toggle('has-panel', !!side);
};
removeEventListener('resize', _origFit); addEventListener('resize', fitPhone);
buildPanel();
