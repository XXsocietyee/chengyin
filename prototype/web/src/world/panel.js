/* ===== control panel beside the phone: theme · look · palette (4 × 5) · chapter · skip ===== */
const P_LOOKS = [['stardust', '星尘'], ['paper', '纸本'], ['survival', '末世'], ['cyber', '城市']];
const P_PALS = [['default', '黑'], ['blue', '松绿'], ['red', '红'], ['yellow', '黄'], ['white', '白'], ['xmas', '圣诞']];
function prepRun(g) {
  clearLayers(); SCR && SCR._cleanup && SCR._cleanup();
  const keep = S && S.g === g ? {voice: S.voice} : {};
  startGame(g, true); Object.assign(S, keep);
}
function jumpTo(target) {
  const g = S ? S.g : GAMES[PICK]; prepRun(g);
  const upto = target === 'end' || target === 'fin' ? S.route.length : target;
  S.stops.forEach(st => { if (st.ci < upto) { st.done = true; st.shown = true; st.result = '已跳过'; } });
  S.si = S.stops.filter(s => s.done).length; S.trace = Math.min(S.traceMax, S.si);
  if (target === 'fin') { S.ending = S.ending || g.chapters.find(c => c.end); S.inEnding = true; finale(); }
  else if (target === 'end') { S.ci = S.route.length - 1; S.ending = S.ending || g.chapters.find(c => c.end); S.inEnding = true; openChapter(); }
  else { S.ci = target; showRoute(); }
  panelPaint();
}
function skipStation() {
  if (!S) return toast('先选一个主题');
  const st = S.stops.find(s => s.ci === S.ci && !s.done); if (!st) return toast('这一章的站都过了');
  document.querySelectorAll('.shw,.gfull,.gpopw,.nx__play').forEach(n => n.remove()); document.querySelectorAll('.nx.playing').forEach(n => n.classList.remove('playing')); S._sheetOpen = false;
  const k = st.n.kit;
  if (k.type === 'branch' && !S.ending) { let sid = k.start, n = 0; while (sid && n++ < 10) { const x = k.steps[sid]; if (!x) break; if (x.end) { S.ending = S.g.chapters.find(c => c.end && c.name === x.title) || null; break; } sid = x.opts[0] && x.opts[0].next; } }
  st.done = true; st.shown = true; st.result = '已跳过'; S.si = Math.max(S.si, st.i + 1);
  S.resolve && S.resolve(st); toast('已跳过：' + st.n.name);
}
function restyle(fam, pal) {
  OVR = {style: fam || OVR.style, pal: pal || OVR.pal};
  if (OVR.pal === 'xmas' && (OVR.style || (S ? S.fam : famOf(GAMES[PICK].look))) !== 'stardust') OVR.pal = 'default';   /* 圣诞 exists for 星尘 only */
  if (!OVR.style) OVR.style = S ? S.fam : famOf(GAMES[PICK].look);
  if (!OVR.pal) OVR.pal = S ? S.pal : palOf(GAMES[PICK]);
  if (!S) { showHome(); return; }
  jumpTo(S.inEnding ? 'end' : S.ci);
}
function panelPaint() {
  const p = document.getElementById('cpanel'); if (!p) return;
  const g = S ? S.g : GAMES[PICK], fam = S ? S.fam : famOf(g.look), pal = S ? S.pal : palOf(g);
  p.querySelectorAll('[data-g]').forEach(b => b.classList.toggle('on', GAMES[+b.dataset.g] === g));
  p.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === fam));
  p.querySelector('.cp__palh').textContent = fam === 'survival' ? '天气' : fam === 'cyber' ? '时段' : fam === 'paper' ? '纸' : '配色';
  const pr = p.querySelector('.cp__pals'); pr.innerHTML = '';
  (PAL_ORDER[fam] || P_PALS.map(x => x[0])).forEach(k => pr.append(h('button', {'data-p': k, class: k === pal ? 'on' : '', onclick: () => restyle(null, k)}, PAL_LABELS[fam] ? null : h('i', {class: 'sw sw--' + k}), (PAL_LABELS[fam] || {})[k] || P_PALS.find(x => x[0] === k)[1])));
  const chs = p.querySelector('.cp__chs'); chs.innerHTML = '';
  g.chapters.filter(c => !c.end).forEach((c, i) => chs.append(h('button', {class: S && !S.inEnding && S.ci === i ? 'on' : '', title: c.name, onclick: () => jumpTo(i)}, '第' + chapterNo(i) + '章')));
  chs.append(h('button', {class: S && S.inEnding ? 'on' : '', onclick: () => jumpTo('end')}, '结局'), h('button', {onclick: () => jumpTo('fin')}, '通关'));
  p.querySelector('.cp__now').textContent = g.name + ' · ' + P_LOOKS.find(x => x[0] === fam)[1] + ' · ' + ((PAL_LABELS[fam] || {})[pal] || P_PALS.find(x => x[0] === pal)[1]);
}
function buildPanel() {
  const host = $('#side'); if (!host) return;
  const sec = (t, ...k) => h('div', {class: 'cp__sec'}, h('div', {class: 'cp__h', text: t}), ...k);
  const p = h('aside', {class: 'cpanel', id: 'cpanel'}, h('div', {class: 'cp__now'}),
    sec('主题', h('div', {class: 'cp__g'}, GAMES.map((g, i) => h('button', {'data-g': i, onclick: () => { PICK = i; OVR = {style: null, pal: null}; startGame(g); }}, g.name)))),
    sec('外观', h('div', {class: 'cp__row'}, P_LOOKS.map(([k, n]) => h('button', {'data-s': k, onclick: () => restyle(k, null)}, n)))),
    h('div', {class: 'cp__sec'}, h('div', {class: 'cp__h cp__palh', text: '配色'}), h('div', {class: 'cp__row cp__pals'})),
    sec('章节', h('div', {class: 'cp__row cp__chs'})),
    sec('游玩', h('div', {class: 'cp__row'}, h('button', {onclick: skipStation}, '跳过本站'), h('button', {onclick: () => { if (S) jumpTo(S.inEnding ? 'end' : S.ci); }}, '重播本章开场'), h('button', {onclick: () => { OVR = {style: null, pal: null}; showHome(); }}, '主题页'))),
    sec('玩法 · 小程序全部 ' + Object.keys(KIT_LABEL).length + ' 种', ...KIT_GROUPS.map(([gname, keys]) => h('div', {class: 'cp__kg'}, h('span', {text: gname}), h('div', {class: 'cp__row'}, keys.map(k => h('button', {title: {inline: '嵌在故事里', full: '卡片进入全屏', pop: '居中弹窗'}[modeOf(k)], onclick: () => tryGame(k)}, KIT_LABEL[k])))))));
  host.prepend(p); panelPaint();
}

/* small screens: the control panel opens as a drawer from a round button */
(function sideDrawer() { const mk = () => { const side = document.getElementById('side'); if (!side || document.querySelector('.sidebtn')) return;
    const b = h('button', {class: 'sidebtn', 'aria-label': '外观与章节', text: '◐', onclick: e => { e.stopPropagation(); side.classList.toggle('open'); }}); document.body.append(b);
    document.addEventListener('click', e => { if (side.classList.contains('open') && !side.contains(e.target) && e.target !== b) side.classList.remove('open'); }); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', mk); else setTimeout(mk, 0); })();
