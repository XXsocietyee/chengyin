/* ======================================================================
   run state & screens (v2: cube gates, swipe navigation, full-bleed
   backdrop, per-look popups, story ⇄ character pager, AI characters)
   ====================================================================== */
let S = null;          // current run
let gate = null;       // ChapterFlip (finale) or CubeGate on screen
let dustStop = null;
function clearAll() {
  if (dustStop) dustStop(); dustStop = null;
  if (gate) gate.destroy(); gate = null;
  app.querySelectorAll('.lk-popwrap,.tools,.tools-mask,.lt,.st,.phl-pop,.tp').forEach(n => n.remove());
  screens.innerHTML = '';
}

/* ---------- chapter time of day: accent + tint per chapter, per look ---------- */
const TIMES = ['午后', '黄昏', '暮色', '夜'];
const TIME_PAL = {
  STARDUST: [['#F2D58A', '242,213,138', 'rgba(255,200,120,.30)'], ['#FFB38A', '255,179,138', 'rgba(255,130,80,.32)'], ['#C9B2FF', '201,178,255', 'rgba(140,100,230,.34)'], ['#8FB4FF', '143,180,255', 'rgba(30,60,160,.40)']],
  PAPER_LIGHT: [['#A3281D', '163,40,29', 'rgba(255,220,150,.22)'], ['#B5651D', '181,101,29', 'rgba(255,160,80,.24)'], ['#6B3F8E', '107,63,142', 'rgba(140,90,170,.20)'], ['#1F3A6B', '31,58,107', 'rgba(20,40,100,.24)']],
  PAPER_DARK: [['#E8C66A', '232,198,106', 'rgba(255,220,150,.22)'], ['#F0A35E', '240,163,94', 'rgba(255,150,80,.26)'], ['#D9A6E8', '217,166,232', 'rgba(150,90,180,.26)'], ['#9EC5FF', '158,197,255', 'rgba(30,60,140,.34)']],
  SURVIVAL: [['#FFB35C', '255,179,92', 'rgba(255,250,225,.14)'], ['#FF8A3D', '255,138,61', 'rgba(240,130,70,.32)'], ['#F08DB0', '240,141,176', 'rgba(120,60,140,.32)'], ['#7FB7FF', '127,183,255', 'rgba(0,10,40,.48)']],
  CYBER: [['#F3E600', '243,230,0', 'rgba(243,230,0,.12)'], ['#24E0E8', '36,224,232', 'rgba(36,224,232,.16)'], ['#FF3B6B', '255,59,107', 'rgba(255,59,107,.16)'], ['#B26BFF', '178,107,255', 'rgba(178,107,255,.18)']],
};
function timeIndex() { return S.inEnding ? 3 : Math.min(S.ci, 2); }
function applyTime() {
  const st = S.look.style, set = st === 'PAPER' ? (lightBg() ? TIME_PAL.PAPER_LIGHT : TIME_PAL.PAPER_DARK) : TIME_PAL[st];
  const [a, rgb, tint] = set[timeIndex()];
  app.style.setProperty('--ch-a', a); app.style.setProperty('--ch-a-rgb', rgb); app.style.setProperty('--ch-tint', tint);
}

/* ---------- tilt: pointer on desktop, device orientation on a phone ---------- */
const tilt = {x: 0, y: 0};
app.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = app.getBoundingClientRect(); tilt.x = ((e.clientX - r.left) / r.width - 0.5) * 2; tilt.y = ((e.clientY - r.top) / r.height - 0.5) * 2; });
addEventListener('deviceorientation', e => { if (e.gamma == null) return; tilt.x = Math.max(-1, Math.min(1, e.gamma / 30)); tilt.y = Math.max(-1, Math.min(1, (e.beta - 45) / 30)); });

/* ---------- vertical swipe: drag, wheel or keys; content follows the finger ---------- */
function swipeV(el, o) {
  let y0 = null, t0 = 0, dy = 0, acc = 0, accT = 0, wt = 0;
  el.addEventListener('pointerdown', e => { if (e.target.closest('button,input,textarea,a,[role="button"]')) return; y0 = e.clientY; t0 = Date.now(); dy = 0; try { el.setPointerCapture(e.pointerId); } catch (_) {} });
  el.addEventListener('pointermove', e => { if (y0 == null) return; dy = e.clientY - y0; if (Math.abs(dy) > 4 && o.onMove) o.onMove(dy); });
  const end = () => {
    if (y0 == null) return;
    const v = Math.abs(dy) / (Date.now() - t0 + 1), ok = Math.abs(dy) > 70 || (Math.abs(dy) > 26 && v > 0.45);
    y0 = null;
    if (ok) o.onCommit(dy > 0 ? 'down' : 'up'); else if (o.onCancel) o.onCancel();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', () => { y0 = null; if (o.onCancel) o.onCancel(); });
  el.addEventListener('wheel', e => {
    e.preventDefault();
    const now = Date.now(); if (now - accT > 380) acc = 0; accT = now; acc += e.deltaY;
    if (o.onMove) o.onMove(-Math.max(-160, Math.min(160, acc)) * 0.5);
    clearTimeout(wt); wt = setTimeout(() => { acc = 0; if (o.onCancel) o.onCancel(); }, 280);
    if (Math.abs(acc) > 150) { const d = acc > 0 ? 'up' : 'down'; acc = 0; clearTimeout(wt); o.onCommit(d); }
  }, {passive: false});
  el.addEventListener('keydown', e => { if (['Enter', ' ', 'ArrowDown', 'ArrowUp', 'PageDown'].includes(e.key)) { e.preventDefault(); o.onCommit('up'); } });
}

/* ---------- home ---------- */
function showHome() {
  S = null; stopBgm(); clearAll(); applyLook(null); setChrome(false);
  const list = h('div', {class: 'home__cards'}, GAMES.map(g => h('button', {class: 'tcard', 'aria-label': `${g.name}，${g.city}`, onclick: () => showIntro(g)},
    h('img', {src: g.card, alt: ''}), h('span', {class: 'tcard__look'}, LOOKS[g.look.style].name),
    h('span', {class: 'tcard__copy'}, h('span', {class: 'tcard__t'}, g.name),
      h('span', {class: 'tcard__m'}, h('span', null, g.city), h('span', null, '轻松城市漫游'), h('span', null, `${g.km} km · ${g.mins} 分钟`))))));
  screens.append(h('section', {class: 'scr home'}, h('div', {class: 'home__in'},
    h('div', {class: 'home__brand'}, '城瘾'), h('div', {class: 'home__sub'}, '五条城市漫游路线 · 边走边玩 · 角色可以聊'), list,
    h('p', {class: 'home__foot'}, '剧情、题目与路线全部来自小程序线上主题。网页里不用真的走到现场：到点、拍照这类步骤轻点即可通过。故事里向左滑，可以和这条路线的角色聊天。'))));
}

/* ---------- 开场页: swipe up (or the button) to start ---------- */
function showIntro(game) {
  clearAll(); applyLook(game); setChrome(false);
  const go = () => { if (el.dataset.gone) return; el.dataset.gone = '1'; el.classList.add('st-intro--out'); setTimeout(() => startRun(game), RM.READ_RISE_MS); };
  const el = h('section', {class: 'scr st-intro st-intro--cover', tabindex: '0'},
    h('div', {class: 'st-intro__bg', 'aria-hidden': 'true'}, h('img', {class: 'st-intro__im', src: game.cover, alt: ''})),
    h('div', {class: 'st-intro__body'}, h('div', {class: 'st-intro__t'}, game.name), h('div', {class: 'st-intro__line'}, introLine(game.desc))),
    h('button', {class: 'play-back', 'aria-label': '返回', onclick: showHome}, icon('back', 17)),
    h('button', {class: 'st-intro__go', onclick: go}, '开始游戏'));
  swipeV(el, {onCommit: go});
  screens.append(el);
}

/* ---------- run ---------- */
function startRun(game) {
  const route = game.chapters.filter(c => !c.end);
  S = {game, look: lookOf(game), route, ci: 0, ending: null, inEnding: false, done: {}, arrived: {}, embed: {}, autoOpened: {}, photos: [], right: 0, wrong: 0,
    total: Object.keys(game.nodes).length, start: Date.now(), gatesSeen: {}, booted: false, choices: [], words: [], hintLv: {}, readHistory: new Set(),
    chat: [], aiTab: 'chat', persuade: {}, mode: 'story', recap: ''};
  startBgm(game.bgm);
  clearAll();
  openChapter();
}
function currentChapter() { return S.inEnding ? S.ending : S.route[S.ci]; }
function chapterNodeIds(ch) { return ch.blocks.filter(b => b.k === 'node').map(b => b.id).filter(id => S.game.nodes[id]); }
function doneCount() { return Object.keys(S.done).length; }
function chapterNo() { return S.inEnding ? S.route.length + 1 : S.ci + 1; }

/* openChapterFull: hero image, opening, blocks up to the first unfinished station, closing once complete */
function buildParas(ch) {
  const items = [];
  const push = (t, extra) => String(t || '').split(/\n+/).forEach(x => { const v = x.trim(); if (v) items.push(Object.assign({kind: 'text', text: v}, extra || {})); });
  items.push({kind: 'hero', url: ch.img || S.game.cover, k: (S.inEnding ? '结局' : `第 ${S.ci + 1} 章`) + ' · ' + TIMES[timeIndex()], t: ch.name.replace(/^结局\s*·\s*/, '')});
  ch.blocks.filter(b => b.cap === 'open').forEach(b => push(b.text));
  let stopped = false, ev = 0;
  for (const b of ch.blocks) {
    if (b.k === 'node') {
      const n = S.game.nodes[b.id];
      if (!n) continue;
      if (!S.done[b.id]) { items.push({kind: n.kit.type === 'branch' || S.embed[b.id] ? 'kit' : 'game', nodeId: b.id}); stopped = true; break; }
      push(n.story);
      continue;
    }
    if (b.cap) continue;
    if (b.k === 'optional') { items.push({kind: 'history', who: b.who || '延伸阅读', lines: String(b.text || '').split(/\n+/).map(x => x.trim()).filter(Boolean), src: b.text}); S.readHistory.add(b.text); }
    else if (b.k === 'text') push(b.text);
    else if (b.k === 'image') items.push({kind: 'evidence', alt: b.alt, n: ++ev});
  }
  if (!stopped) { ch.blocks.filter(b => b.cap === 'end').forEach(b => push(b.text)); items.push({kind: 'pull'}); }
  let seq = -1;
  return items.map((it, k) => {
    it.i = k; it.key = it.kind + ':' + (it.nodeId || '') + ':' + k + ':' + (it.text || it.alt || it.t || '').slice(0, 24);
    if (it.kind === 'text') { seq++; Object.assign(it, textFx(seq, it.text)); }
    return it;
  });
}
function pendingEnd(paras) { const last = paras[paras.length - 1]; return !!last && (last.kind === 'kit' || last.kind === 'game'); }

function openChapter() {
  clearAll();
  applyTime();
  const ch = currentChapter();
  const times = S.look.times;
  const timeCls = S.look.style === 'SURVIVAL' && times[S.ci] && !S.inEnding ? ' look-time--' + times[S.ci].toLowerCase() : '';
  const back = h('canvas', {class: 'fx-story__dust', id: 'stBack', 'aria-hidden': 'true'});
  const front = h('canvas', {class: 'fx-story__dust fx-story__dust--front', id: 'stFront', 'aria-hidden': 'true'});
  const bdImgs = [ch.img || S.game.cover, S.game.cover, S.game.card].map((src, i) => h('img', {class: 'bd__im' + (i === 0 ? ' is-on' : ''), src, alt: ''}));
  const bd = h('div', {class: 'bd', 'aria-hidden': 'true'}, ...bdImgs, h('div', {class: 'bd__tint'}), h('div', {class: 'bd__veil'}));
  const scroll = h('div', {class: 'chfull__scroll st-scroll', tabindex: '-1'});
  const flow = h('div', {class: 'chfull__flow'});
  scroll.append(h('div', {class: 'chfull__pad', style: 'height:calc(100px + var(--cy-btn-h) + 8rpx)'}), flow, h('div', {class: 'chfull__pad'}));
  const pill = h('div', {class: 'theme-gpill lk-num'}, h('span', {class: 'gp-n'}), h('div', {class: 'theme-gpill__i'}));
  const helpBtn = h('button', {class: 'fx-story__act', 'aria-label': '提示', hidden: true, onclick: openHelp}, icon('info', 15));
  const compass = h('button', {class: 'fx-story__compass', 'aria-label': '罗盘，查看路线与下一站', onclick: openRouteMap},
    h('div', {class: 'compass__dial'}, h('div', {class: 'compass__n'}, 'N'), h('div', {class: 'compass__dot'})), h('span', {class: 'compass__dist'}));
  const sw = h('div', {class: 'modesw' + (S.mode === 'ai' ? ' is-ai' : ''), role: 'tablist', 'aria-label': '故事与角色'}, h('i'),
    h('button', {role: 'tab', class: S.mode === 'story' ? 'is-on' : '', onclick: () => setMode('story')}, '故事'),
    h('button', {role: 'tab', class: S.mode === 'ai' ? 'is-on' : '', onclick: () => setMode('ai')}, '角色'));
  const hd = h('div', {class: 'fx-story__hd'}, compass,
    h('div', {class: 'hud2'}, h('div', {class: 'theme-story-hud'}, pill, sw)),
    h('div', {class: 'fx-story__acts'}, helpBtn, h('button', {class: 'fx-story__act', 'aria-label': '游玩工具', onclick: openTools}, icon('more', 15))));
  const aiPage = h('section', {class: 'page page--ai', 'aria-label': '角色'});
  const storyPage = h('section', {class: 'page page--story', 'aria-label': '故事'}, scroll, h('div', {class: 'chfull__cap', 'aria-hidden': 'true'}));
  const pager = h('div', {class: 'pager', style: S.mode === 'ai' ? 'transform:translateX(-50%)' : ''}, storyPage, aiPage);
  const el = h('section', {class: 'scr chfull' + timeCls},
    bd, back, h('div', {class: 'look-tex'}), pager, front, hd,
    h('div', {class: 'theme-chapter-nav'}, `${S.game.name} · ${ch.name}`),
    h('button', {class: 'play-back', 'aria-label': '退出游戏', onclick: showHome}, icon('back', 17)),
    h('div', {class: 'st-flash', 'aria-hidden': 'true'}));
  if (!S.seenModeHint) el.append(h('div', {class: 'mode-hint', 'aria-hidden': 'true'}, '‹ 左滑和' + CHAR().name + '聊聊'));
  screens.append(el);
  setChrome(lightBg());
  S.ui = {el, scroll, flow, pill, helpBtn, compass, bd, bdImgs, pager, aiPage, sw};
  S.paras = []; S.kitReady = null;
  renderParas(buildParas(ch));
  wireStory();
  wirePager();
  renderAI();
  updateHud();
  startStoryDust(back, front);
  loopBackdrop();
  if (!S.inEnding) showChapterGate(); else measureChapter();
}

/* backdrop: crossfade through the chapter's images as you read, parallax with scroll and tilt */
function loopBackdrop() {
  const ui = S.ui;
  const tick = () => {
    if (!S || S.ui !== ui || !ui.el.isConnected) return;
    const sc = ui.scroll, max = Math.max(1, sc.scrollHeight - sc.clientHeight), p = sc.scrollTop / max;
    const idx = Math.min(ui.bdImgs.length - 1, Math.floor(p * ui.bdImgs.length * 0.999));
    ui.bdImgs.forEach((im, i) => im.classList.toggle('is-on', i === idx));
    if (!reduced()) ui.bd.style.transform = `translate3d(${(-tilt.x * 14).toFixed(1)}px,${(-tilt.y * 10 - p * 26).toFixed(1)}px,0) scale(1.06)`;
    ui.flow.querySelectorAll('.hero img').forEach(im => { const r = im.parentNode.getBoundingClientRect(); im.style.transform = `translateY(${(-(r.top) * 0.18).toFixed(1)}px)`; });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function renderParas(next) {
  const old = S.paras;
  let keep = 0;
  while (keep < old.length && keep < next.length && old[keep].key === next[keep].key) keep++;
  for (let k = keep; k < old.length; k++) old[k].el.remove();
  const kept = old.slice(0, keep);
  next.slice(keep).forEach(it => { it.el = paraEl(it); it.in = reduced(); if (it.in) it.el.classList.add('is-in'); S.ui.flow.append(it.el); });
  S.paras = kept.concat(next.slice(keep));
}
function paraEl(it) {
  const wide = it.kind !== 'text';
  const cls = 'chfull__para st-line ' + (wide ? 'chfull__para--wide' : 'cy-story-hand') + (it.kind === 'hero' ? ' chfull__para--hero' : '') + (it.fx && it.fx !== 'rise' ? ' tfx tfx--' + it.fx : '');
  const el = h('div', {class: cls, id: it.nodeId ? 'chapter-game-' + it.nodeId : 'chapter-block-' + it.i});
  if (it.kind === 'hero') el.append(h('figure', {class: 'hero', style: 'margin:0'}, h('img', {src: it.url, alt: ''}), h('figcaption', {class: 'hero__cap'}, h('span', {class: 'hero__k'}, it.k), it.t)));
  else if (it.kind === 'evidence') el.append(artifact('evidence', it));
  else if (it.kind === 'history') el.append(artifact('history', it));
  else if (it.kind === 'game') el.append(placeCue(it.nodeId));
  else if (it.kind === 'kit') el.append(kitFor(it.nodeId));
  else if (it.kind === 'pull') el.append(pullEl());
  else if (it.chars) {
    it.chars.forEach(c => { const s = h('span', {class: 'tfx__c', 'aria-hidden': 'true'}, c.ch); s.style.cssText = `--i:${c.i};--r:${c.r};--dx:${c.dx}px;--dy:${c.dy}px`; el.append(s); });
    el.append(h('span', {class: 'tfx__sr'}, it.text));
  } else el.textContent = it.text;
  return el;
}
/* in-world artifacts: the look decides what an evidence card or a history note is made of */
const ART_KICK = {
  STARDUST: {evidence: n => '✦ 线索 ' + pad2(n), history: () => '✧ 这条街的旧事'},
  PAPER: {evidence: n => '档案 · No.' + pad2(n), history: () => '剪报 · 史料'},
  SURVIVAL: {evidence: n => 'EVIDENCE // ' + pad2(n), history: () => 'ARCHIVE // 史料'},
  CYBER: {evidence: n => 'DATA_LOG_' + pad2(n), history: () => 'HISTORY.TXT'},
};
function artifact(kind, it) {
  const k = ART_KICK[S.look.style][kind](it.n || 0);
  if (kind === 'evidence') {
    const m = String(it.alt || '').match(/^([^：:]+)[：:](.*)$/);
    return h('figure', {class: 'art', role: 'note', 'aria-label': it.alt}, h('figcaption', {class: 'art__k'}, k), h('div', {class: 'art__t'}, m ? m[2].trim() : it.alt));
  }
  return h('aside', {class: 'art', role: 'note'}, h('div', {class: 'art__k'}, k), h('div', {class: 'art__t'}, it.who),
    ...it.lines.filter(l => !/^来源[:：]/.test(l)).map(l => h('div', {class: 'art__p'}, l)),
    ...it.lines.filter(l => /^来源[:：]/.test(l)).map(l => h('div', {class: 'art__src'}, l)));
}
/* station place stamp: the real street the story is standing on */
function placeCue(id) {
  const n = S.game.nodes[id];
  const cue = h('div', {class: 'place', role: 'button', tabindex: '0', 'aria-label': `第${n.num}站，${n.name}，开始这一站`},
    h('div', {class: 'place__k'}, `第 ${n.num} 站 · 现场`), h('div', {class: 'place__t'}, n.name), h('div', {class: 'place__a'}, n.addr),
    h('div', {class: 'place__go'}, '开始这一站 · ' + KIT_LABELS[n.kit.type]));
  cue.addEventListener('click', e => { e.stopPropagation(); openKitStart(id); });
  cue.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openKitStart(id); } });
  return cue;
}
function pullEl() {
  const lastRoute = !S.inEnding && S.ci === S.route.length - 1;
  const next = S.inEnding ? '本局完成' : lastRoute ? (S.ending ? '结局 · ' + S.ending.name.replace(/^结局\s*·\s*/, '') : '本局完成') : `第 ${S.ci + 2} 章 · ${S.route[S.ci + 1].name}`;
  return h('div', {class: 'pull', 'aria-label': '继续下滑进入 ' + next},
    h('div', {class: 'chev', 'aria-hidden': 'true'}, h('i'), h('i')),
    h('div', {class: 'pull__t'}, '继续下滑'), h('div', {class: 'pull__n'}, next), h('div', {class: 'pull__bar'}, h('i')));
}

/* 故事流: reveal when scrolling stops; at the end of a chapter keep swiping down to go on */
function wireStory() {
  const sc = S.ui.scroll;
  let settleT = 0, pull = 0, pullT = 0, ty0 = null, my0 = null;
  S.storyTop = 0; S.storyAt = 0; S.storyDir = 'up'; S.revealAt = 0;
  sc.addEventListener('scroll', () => {
    const now = Date.now(), top = sc.scrollTop;
    if (top === S.storyTop) return;
    S.storyDir = top >= S.storyTop ? 'up' : 'down';
    S.storyTop = top; S.storyAt = now;
    S.ui.el.classList.remove('is-read-skip');
    clearTimeout(settleT); settleT = setTimeout(settleStory, 24);
  }, {passive: true});
  sc.addEventListener('pointerup', skipReveal);
  const atBottom = () => sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 8;
  const ready = () => !pendingEnd(S.paras) && !S.kitReady && S.paras.some(p => p.kind === 'pull');
  const setPull = v => {
    pull = Math.max(0, Math.min(1, v));
    const el = S.ui.flow.querySelector('.pull'); if (!el) return;
    el.style.setProperty('--p', pull.toFixed(3)); el.style.transform = `translateY(${(-pull * 36).toFixed(1)}px)`;
    if (pull >= 1) { pull = 0; ty0 = my0 = null; continueChapterStory(); }
  };
  sc.addEventListener('wheel', e => {
    if (!ready() || !atBottom() || e.deltaY <= 0) return;
    setPull(pull + e.deltaY / 420);
    clearTimeout(pullT); pullT = setTimeout(() => setPull(0), 700);
  }, {passive: true});
  sc.addEventListener('touchstart', e => { ty0 = atBottom() ? e.touches[0].clientY : null; }, {passive: true});
  sc.addEventListener('touchmove', e => { if (ty0 == null || !ready()) return; if (!atBottom()) { ty0 = e.touches[0].clientY; return; } const d = ty0 - e.touches[0].clientY; if (d > 0) setPull(d / 160); }, {passive: true});
  sc.addEventListener('touchend', () => { if (pull < 1) setPull(0); ty0 = null; });
  sc.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && atBottom() && ready()) my0 = e.clientY; });
  sc.addEventListener('pointermove', e => { if (my0 == null || e.pointerType !== 'mouse') return; const d = my0 - e.clientY; if (d > 0) setPull(d / 160); });
  addEventListener('pointerup', () => { if (my0 != null) { my0 = null; if (pull < 1) setPull(0); } });
}
function measureChapter() { setTimeout(() => { if (S && S.ui && S.ui.el.isConnected) settleStory(); }, 120); }
function settleStory() {
  if (!S || !S.ui) return;
  S.revealAt = Date.now();
  const box = S.ui.scroll.getBoundingClientRect(), dir = S.storyDir === 'down' ? 'down' : 'up';
  let order = 0;
  S.paras.forEach(it => {
    const r = it.el.getBoundingClientRect(), cy = r.top + r.height / 2 - box.top;
    const inView = reduced() || (r.bottom > box.top + 60 && r.top < box.bottom - 30);
    if (it.in && !inView) { it.in = false; it.el.classList.remove('is-in'); it.el.classList.toggle('from-top', cy < 0); it.el.style.setProperty('--d', '0s'); }
    else if (!it.in && inView) {
      it.in = true; it.el.style.setProperty('--d', (order++ * RM.READ_STAGGER_MS / 1000) + 's');
      it.el.classList.toggle('from-top', dir === 'down');
      if (it.fx === 'decode') decodeLine(it);
      void it.el.offsetWidth; it.el.classList.add('is-in');
      if (it.kind === 'game' && !S.autoOpened[it.nodeId]) { S.autoOpened[it.nodeId] = true; const id = it.nodeId; setTimeout(() => { if (S && S.mode === 'story' && !gate && !app.querySelector('.tp,.st,.smap')) openKitStart(id); }, 700); }
    }
  });
}
function decodeLine(it) {
  if (reduced() || !it.chars) return;
  const spans = [...it.el.querySelectorAll('.tfx__c')], real = it.chars.map(c => c.ch), steps = 6, G = 'ｱｲｳｴｵｶｷｸｹｺ01#%&*<>/=+';
  clearTimeout(it.decodeT);
  const tick = k => {
    if (!it.el.isConnected) return;
    spans.forEach((s, j) => { const done = j < (real.length * k) / steps; s.textContent = done ? real[j] : G[(Math.random() * G.length) | 0]; s.classList.toggle('is-raw', !done); });
    if (k < steps) it.decodeT = setTimeout(() => tick(k + 1), RM.READ_DECODE_TICK_MS); else it.decodeT = 0;
  };
  tick(0);
}
function skipReveal() {
  if (S.storyAt && Date.now() - S.storyAt < 150) return;
  S.paras.forEach(p => { if (p.decodeT) { clearTimeout(p.decodeT); p.decodeT = 0; p.el.querySelectorAll('.tfx__c').forEach((s, j) => { s.textContent = p.chars[j].ch; s.classList.remove('is-raw'); }); } });
  S.ui.el.classList.add('is-read-skip');
}
function updateHud() {
  if (!S || !S.ui) return;
  const n = doneCount();
  S.ui.pill.querySelector('.gp-n').textContent = `${n}/${S.total}`;
  S.ui.pill.setAttribute('aria-label', `第 ${n} / ${S.total} 站`);
  S.ui.pill.querySelector('.theme-gpill__i').style.transform = `scaleX(${n / S.total})`;
  const next = nextNode();
  S.ui.compass.querySelector('.compass__dist').textContent = next ? `第${next.num}站` : '';
  const node = currentStation();
  S.ui.helpBtn.hidden = !(node && node.kit.type === 'qa' && node.hints.length && !S.kitReady);
}
function nextNode() { return Object.keys(S.game.nodes).filter(id => !S.done[id]).map(id => S.game.nodes[id]).sort((a, b) => a.num - b.num)[0] || null; }
function currentStationId() { const p = S.paras.find(p => p.kind === 'kit' || p.kind === 'game'); return p ? p.nodeId : null; }
function currentStation() { const id = currentStationId(); return id ? S.game.nodes[id] : null; }

function startStoryDust(back, front) {
  if (dustStop) dustStop();
  if (reduced() || S.look.style === 'PAPER') { dustStop = null; return; }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const setup = c => { c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; const x = c.getContext('2d'); x.scale(dpr, dpr); return x; };
  const bx = setup(back), fx = setup(front), W = back.clientWidth, H = back.clientHeight;
  const state = LookFx.create(S.look, W, H);
  let alive = true, raf = 0;
  const loop = () => {
    if (!alive || !back.isConnected) return;
    if (!gate && !app.querySelector('.smap')) { bx.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); const now = Date.now(); LookFx.draw(state, bx, W, H, now); LookFx.drawFront(state, fx, W, H, now); }
    raf = requestAnimationFrame(loop);
  };
  loop();
  dustStop = () => { alive = false; cancelAnimationFrame(raf); };
}

/* ======================================================================
   cube gate: every chapter opens on a cube of its photos that spins in and
   follows your tilt; the front face is the chapter number in the look's own
   material. A finished chapter rolls the cube to the next chapter's face.
   Swipe (drag / wheel / keys) to go on.
   ====================================================================== */
const DIGITS = {0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111',
  3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110',
  6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100'};
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
function numberFace(idx, img) {
  const st = S.look.style, num = pad2(idx);
  if (st === 'STARDUST') return h('div', {class: 'nf nf--stardust'}, h('img', {src: img, alt: ''}), h('b', null, num), h('i', null, 'CHAPTER'));
  if (st === 'PAPER') return h('div', {class: 'nf nf--paper'}, h('img', {src: img, alt: ''}),
    h('div', {class: 'nf__post'}, S.game.city + '\n' + TIMES[timeIndex()]), h('div', {class: 'nf__seal'}, '第' + CN_NUM[idx] + '章'));
  if (st === 'SURVIVAL') {
    const f = h('div', {class: 'nf nf--survival'}, h('img', {src: img, alt: ''}), h('b', null, num), h('i', null, 'SECTOR'));
    [[16, 16], [16, 'r'], ['b', 16], ['b', 'r']].forEach(([t, l]) => f.append(h('span', {class: 'nf__rv', style: (t === 'b' ? 'bottom:70rpx;' : `top:${t}rpx;`) + (l === 'r' ? 'right:16rpx' : `left:${l}rpx`)})));
    return f;
  }
  const dm = h('div', {class: 'dm'}, [...num].map(d => h('div', {class: 'dm__d'}, [...DIGITS[d]].map(b => h('i', {class: b === '1' ? 'on' : ''})))));
  return h('div', {class: 'nf nf--cyber'}, h('img', {src: img, alt: ''}), dm, h('u', null, 'CHAPTER.' + num));
}
const GATE_NOISE = {STARDUST: '·✦✧∙', PAPER: '□▢◻▫', SURVIVAL: '#/\\|', CYBER: '01▓░█'};
class CubeGate {
  constructor(o) {
    this.o = o; this.stage = o.end ? 'end' : 'start'; this.rotY = -720; this.rotX = -28; this.target = 0; this.t0 = performance.now();
    const ch = o.ch, g = S.game;
    const face = (cls, child) => h('div', {class: 'cg__f cg__f--' + cls}, child);
    const img = src => h('img', {src, alt: ''});
    const faces = o.end
      ? [face('front', h('div', {class: 'nf'}, img(o.prev.img || g.cover), h('div', {class: 'done-stamp'}, `第${CN_NUM[o.idx - 1]}章 完成`))),
        face('right', numberFace(o.idx, ch.img || g.cover)), face('back', img(ch.img || g.cover)), face('left', img(g.card)),
        face('top', img(g.cover)), face('bottom', img(g.card))]
      : [face('front', numberFace(o.idx, ch.img || g.cover)), face('right', img(ch.img || g.cover)), face('back', img(g.cover)), face('left', img(g.card)),
        face('top', img(g.card)), face('bottom', img(g.cover))];
    this.cube = h('div', {class: 'cg__cube'}, ...faces);
    this.copy = h('div', {class: 'cg__copy', 'aria-live': 'polite'});
    this.move = h('div', {class: 'cg__move'}, h('div', {class: 'cg__shadow'}), h('div', {class: 'cg__scene'}, this.cube), this.copy);
    this.fx = h('canvas', {class: 'cg__fx', 'aria-hidden': 'true'});
    this.root = h('section', {class: 'scr cg', role: 'button', tabindex: '0', 'aria-label': (o.end ? `第${o.idx - 1}章完成。` : '') + `第${o.idx}章 ${ch.name}。向下滑动继续`},
      h('div', {class: 'cg__bg', style: `background-image:url("${(o.end ? o.prev.img : ch.img) || g.cover}")`}), h('div', {class: 'cg__tint'}), this.fx, h('div', {class: 'cg__veil'}), this.move,
      h('div', {class: 'swipe-hint', 'aria-hidden': 'true'}, h('div', {class: 'chev'}, h('i'), h('i')), '下滑继续'));
    app.append(this.root);
    this.renderCopy(o.end ? this.endInfo() : this.startInfo(), 520);
    swipeV(this.root, {
      onMove: dy => { this.move.style.transition = 'none'; this.move.style.transform = `translateY(${dy * 0.45}px)`; this.move.style.opacity = String(1 - Math.min(0.5, Math.abs(dy) / 500)); },
      onCancel: () => { this.move.style.transition = 'transform .4s cubic-bezier(.2,.9,.3,1.3),opacity .3s'; this.move.style.transform = ''; this.move.style.opacity = ''; },
      onCommit: dir => this.next(dir),
    });
    setTimeout(() => this.root.classList.add('is-ready'), 900);
    this.startFx(); this.loop();
    this.root.focus({preventScroll: true});
  }
  startInfo() {
    const o = this.o, ids = chapterNodeIds(o.ch);
    return {time: TIMES[timeIndex()], k: `第 ${o.idx} 章 / 共 ${S.route.length} 章`, t: o.ch.name, d: introLine(o.ch.desc), stats: [[String(ids.length), '站'], [S.game.city, '城市']]};
  }
  endInfo() {
    const o = this.o;
    return {time: '完成', k: `第 ${o.idx - 1} 章完成`, t: o.prev.name, d: o.next ? '下一站 · ' + o.next : '', stats: o.rows.map(r => [r.v, r.k])};
  }
  renderCopy(info, delay) {
    const c = this.copy; c.innerHTML = '';
    const line = (cls, text) => { const el = h('div', {class: cls}); c.append(el); this.decode(el, text, delay); return el; };
    c.append(h('div', {class: 'cg__time'}, info.time));
    line('cg__k', info.k); line('cg__t', info.t); if (info.d) line('cg__d', info.d);
    if (info.stats && info.stats.length) c.append(h('div', {class: 'cg__stats'}, info.stats.map(([v, k]) => h('div', {class: 'cg__st'}, h('div', {class: 'cg__v'}, v), h('div', {class: 'cg__sk'}, k)))));
  }
  decode(el, text, delay) {
    const chars = [...String(text || '')], noise = GATE_NOISE[S.look.style];
    if (reduced()) { el.textContent = text; return; }
    const spans = chars.map(ch => { const s = h('span', {class: 'cf__c is-n'}, ''); el.append(s); return s; });
    const t0 = performance.now() + delay;
    const tick = () => {
      if (!el.isConnected) return;
      const t = performance.now() - t0; let pending = 0;
      spans.forEach((s, i) => { const at = i * 14; if (t < at) { s.textContent = ''; pending++; } else if (t < at + 70 && chars[i] !== ' ') { s.textContent = noise[(Math.random() * noise.length) | 0]; pending++; } else { s.textContent = chars[i]; s.className = 'cf__c'; } });
      if (pending) setTimeout(tick, 40);
    };
    tick();
  }
  startFx() {
    const cv = this.fx, dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || reduced() || S.look.style === 'PAPER') return;
    cv.width = W * dpr; cv.height = H * dpr; const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const st = LookFx.create(S.look, W, H);
    const loop = () => { if (this.gone) return; ctx.clearRect(0, 0, W, H); const now = Date.now(); LookFx.draw(st, ctx, W, H, now); LookFx.drawFront(st, ctx, W, H, now); requestAnimationFrame(loop); };
    loop();
  }
  loop() {
    const ease = t => 1 - Math.pow(1 - t, 4);
    const frame = now => {
      if (this.gone) return;
      const t = Math.min(1, (now - this.t0) / (reduced() ? 1 : 1700)), e = ease(t);
      const y = this.from == null ? -720 + (this.target + 720) * e : this.from + (this.target - this.from) * e;
      const idle = reduced() ? 0 : Math.sin(now / 1300) * 6;
      const x = -28 + 16 * e;
      this.cube.style.transform = `rotateX(${(x - tilt.y * 14).toFixed(2)}deg) rotateY(${(y + idle + tilt.x * 18).toFixed(2)}deg)`;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  turnTo(deg) { this.from = this.target; this.target = deg; this.t0 = performance.now(); }
  next(dir) {
    if (this.busy) return;
    if (this.stage === 'end') {
      // roll the cube a quarter turn to the next chapter's face
      this.stage = 'start'; this.turnTo(-90);
      this.copy.classList.add('is-swap');
      this.move.style.transition = 'transform .4s ease,opacity .3s'; this.move.style.transform = ''; this.move.style.opacity = '';
      setTimeout(() => { this.renderCopy(this.startInfo(), 0); this.copy.classList.remove('is-swap'); }, 320);
      this.root.setAttribute('aria-label', `第${this.o.idx}章 ${this.o.ch.name}。向下滑动继续`);
      return;
    }
    this.busy = true;
    const away = dir === 'down' ? '60%' : '-60%';
    this.move.style.transition = 'transform .5s cubic-bezier(.5,0,.2,1),opacity .4s ease';
    this.move.style.transform = `translateY(${away}) scale(.7)`; this.move.style.opacity = '0';
    setTimeout(() => { this.root.classList.add('is-out'); }, 220);
    setTimeout(() => this.o.onDone(), 480);
  }
  destroy() { this.gone = true; this.root.remove(); }
}
function showChapterGate() {
  const ch = currentChapter();
  if (S.gatesSeen[ch.id]) { measureChapter(); return; }
  const idx = S.route.indexOf(ch) + 1, prev = idx > 1 ? S.route[idx - 2] : null;
  let end = null;
  if (prev) {
    const prevIds = chapterNodeIds(prev), prevDone = prevIds.filter(id => S.done[id]).length;
    if (prevDone > 0) {
      const nextId = chapterNodeIds(ch).find(id => !S.done[id]);
      end = {prev, rows: [{k: '用时', v: fmtElapsed(Date.now() - S.start)}, {k: '站', v: prevDone + '/' + prevIds.length}], next: nextId ? S.game.nodes[nextId].name : ''};
    }
  }
  const boot = !S.booted && !reduced();
  S.booted = true;
  setChrome(isLightHex(S.look.colors.bg));
  gate = new CubeGate(Object.assign({ch, idx, end: !!end, onDone: continueChapterGate}, end || {}));
  if (boot) playBoot();
}
function continueChapterGate() {
  S.gatesSeen[currentChapter().id] = true;
  lookTransition(() => { if (gate) gate.destroy(); gate = null; setChrome(lightBg()); measureChapter(); });
}
function playBoot() {
  const el = h('div', {class: 'scr st-boot st-boot--on', 'aria-hidden': 'true'}, h('div', {class: 'st-boot__warm'}), h('div', {class: 'st-boot__line'}));
  app.append(el);
  [['line', 30], ['open', 30 + RM.READ_RISE_MS], ['fade', 30 + 2 * RM.READ_RISE_MS]].forEach(([st, at]) => setTimeout(() => { el.className = 'scr st-boot st-boot--' + st; }, at));
  setTimeout(() => el.remove(), 30 + 2 * RM.READ_RISE_MS + RM.READ_TRANSITION_MS);
}
function continueChapterStory() {
  if (S.inEnding) { showEnding(); return; }
  if (S.ci < S.route.length - 1) { S.ci++; openChapter(); return; }
  if (S.ending) { S.inEnding = true; openChapter(); return; }
  showEnding();
}

/* ======================================================================
   per-look centred popups (same structure, different material)
   ====================================================================== */
function themedPop(o) {
  const close = h('button', {class: 'tp__x', 'aria-label': o.closeLabel || '关闭'}, icon('close', 15));
  const wrap = h('div', {class: 'tp tp--' + S.look.style, role: 'dialog', 'aria-label': o.title},
    h('div', {class: 'tp__mask'}),
    h('div', {class: 'tp__card'},
      h('div', {class: 'tp__h'}, h('div', {class: 'tp__hk'}, o.kick ? h('div', {class: 'tp__kick'}, o.kick) : null, h('div', {class: 'tp__t'}, o.title)), close),
      h('div', {class: 'tp__b'}, ...(o.body || [])),
      o.foot && o.foot.length ? h('div', {class: 'tp__f'}, ...o.foot) : null));
  const done = () => { wrap.remove(); if (o.onClose) o.onClose(); };
  close.addEventListener('click', done);
  wrap.querySelector('.tp__mask').addEventListener('click', () => { if (o.maskClose !== false) done(); });
  app.append(wrap);
  return {wrap, close: done, body: wrap.querySelector('.tp__b')};
}

/* ---------- stations ---------- */
const KIT_LABELS = {qa: '问答', photo: '拍照', branch: '分支剧情'};
function storyLead(n) {
  const first = s => (String(s || '').split(/\n/)[0].match(/^[^。！？!?]+[。！？!?]?/) || [''])[0];
  return [n.desc, first(n.story), n.kit.lead].map(s => String(s || '').trim()).find(s => s && s !== n.name && s !== n.kit.title) || '';
}
function openKitStart(id) {
  if (!S || S.done[id] || app.querySelector('.tp')) return;
  const n = S.game.nodes[id], ch = currentChapter();
  const block = ch.blocks.find(b => b.k === 'node' && b.id === id) || {};
  const needArrive = !block.free && !S.arrived[id];
  let mode = 'full';
  const img = h('img', {src: ch.img || S.game.cover, alt: ''});
  img.addEventListener('load', () => img.classList.add('is-in'));
  const segBtn = (m, label) => { const b = h('button', {class: 'ks__m' + (m === mode ? ' is-on' : ''), role: 'radio', 'aria-checked': String(m === mode)}, label);
    b.addEventListener('click', () => { mode = m; seg.querySelectorAll('.ks__m').forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', String(on)); }); }); return b; };
  const seg = h('div', {class: 'ks__seg', role: 'radiogroup', 'aria-label': '怎么玩'}, segBtn('embed', '嵌入故事流'), segBtn('full', '全屏'));
  const place = h('span', {class: 'ks__v'}, n.addr.replace(/（.*?）|\(.*?\)/g, '') + (needArrive ? '' : ' · 已到'));
  const go = h('button', {class: 'tp__btn'}, needArrive ? '我已到达' : '开始');
  const pop = themedPop({kick: `第 ${n.num} 站 · ${ch.name}`, title: n.name, body: [
    h('div', {class: 'ks__cov'}, img), h('div', {class: 'ks__tag'}, '模板 · ' + KIT_LABELS[n.kit.type]),
    storyLead(n) ? h('div', {class: 'ks__lede', style: 'margin-top:calc(16 * var(--rpx))'}, storyLead(n)) : null,
    h('div', {class: 'ks__row'}, h('span', null, '地点'), place), seg].filter(Boolean), foot: [go]});
  go.addEventListener('click', () => {
    if (!S.arrived[id] && !block.free) { S.arrived[id] = true; go.textContent = '开始'; place.textContent += ' · 已到'; toast('已到达 · 第' + n.num + '站'); return; }
    pop.wrap.remove();
    if (mode === 'embed') { S.embed[id] = true; renderParas(buildParas(ch)); updateHud(); measureChapter(); setTimeout(() => { const k = S.ui.flow.querySelector('#chapter-game-' + id); if (k) S.ui.scroll.scrollTo({top: k.offsetTop - 180, behavior: 'smooth'}); }, 160); }
    else openStage(id);
  });
}
function openStage(id) {
  const n = S.game.nodes[id], ch = currentChapter();
  const col = h('div', {class: 'g-col'});
  const lead = storyLead(n);
  const back = h('button', {class: 'st__back', 'aria-label': '退出这个玩法'}, icon('back', 20));
  const st = h('section', {class: 'st', role: 'dialog', 'aria-label': n.name},
    h('div', {class: 'st__tex', 'aria-hidden': 'true'}), back,
    h('div', {class: 'st__head'}, h('div', {class: 'st__head-k'}, h('span', {class: 'st__head-s'}, `第${n.num}站`), h('span', {class: 'st__head-c'}, ch.name)), lead ? h('div', {class: 'st__head-l'}, lead) : null),
    h('div', {class: 'st__body'}, col), h('div', {class: 'st__flash', 'aria-hidden': 'true'}));
  const stage = {el: st, col, flash() { st.classList.add('st--flash'); setTimeout(() => st.classList.remove('st--flash'), 60); },
    done(text) { showVerdict(st, text, () => closeStage(st, id, true)); }};
  back.addEventListener('click', () => closeStage(st, id, false));
  if (n.kit.type === 'qa') col.append(...qaKit(id, n, null, stage)); else col.append(...photoKit(id, n, null, stage));
  app.append(st);
  requestAnimationFrame(() => st.classList.add('is-in'));
}
function closeStage(st, id, passed) {
  st.classList.remove('is-in');
  setTimeout(() => st.remove(), 220);
  if (passed) { S.kitReady = id; continueStoryGame(); }
}
/* verdict: swipe to go on */
function showVerdict(host, text, onClose, neutral) {
  const body = h('div', {class: 'pv__body'}, neutral ? null : h('div', {class: 'pv__art'}, h('div', {class: 'pv__stamp'}, h('div', {class: 'pv__stamp-in'}, '通过'))), text ? h('div', {class: 'pv__text'}, text) : null);
  const pv = h('div', {class: 'pv ' + (neutral ? 'pv--neutral' : 'pv--win'), role: 'alert', tabindex: '0', 'aria-label': (neutral ? '' : '通过。') + (text || '') + '，向下滑动继续'},
    h('div', {class: 'pv__fill'}), body, h('div', {class: 'swipe-hint', style: 'color:rgba(255,255,255,.8)', 'aria-hidden': 'true'}, h('div', {class: 'chev', style: 'color:#fff'}, h('i'), h('i')), '下滑继续'));
  host.append(pv);
  setTimeout(() => { pv.classList.add('pv--on'); pv.focus({preventScroll: true}); }, 20);
  let left = false;
  swipeV(pv, {
    onMove: dy => { body.style.transition = 'none'; body.style.transform = `translateY(${dy * 0.5}px)`; },
    onCancel: () => { body.style.transition = 'transform .35s cubic-bezier(.2,.9,.3,1.3)'; body.style.transform = ''; },
    onCommit: dir => { if (left) return; left = true; body.style.transition = 'transform .3s ease'; body.style.transform = `translateY(${dir === 'down' ? 260 : -260}px)`; pv.classList.add('pv--leaving'); setTimeout(onClose, 220); },
  });
}
function kitFor(id) {
  const n = S.game.nodes[id];
  const wrap = h('div', {class: 'chfull__kit'});
  if (n.kit.type === 'qa') wrap.append(...qaKit(id, n, wrap));
  else if (n.kit.type === 'photo') wrap.append(...photoKit(id, n, wrap));
  else wrap.append(branchCard(id, n));
  return wrap;
}
/* an embedded station flows straight on into the story once it is done (no tap) */
function readyForBase(id, wrap) {
  S.kitReady = id; updateHud();
  setTimeout(() => { if (S && S.kitReady === id) continueStoryGame(); }, 1300);
}
function continueStoryGame() {
  const id = S.kitReady; if (!id) return;
  S.kitReady = null; S.done[id] = true;
  renderParas(buildParas(currentChapter()));
  updateHud(); measureChapter(); renderAI();
}
function flash() { const f = S.ui.el.querySelector('.st-flash'); f.classList.add('is-on'); setTimeout(() => f.classList.remove('is-on'), 60); }
