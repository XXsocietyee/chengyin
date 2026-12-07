/* ===== Home: a ticket holder (owner, round 3: "the opening ticket holder shouldn't be a triangular pyramid, otherwise
   it looks like a chapter"). After Apple Wallet: every theme is a ticket in one stack. The chosen ticket stands open
   — cover, name, the route's numbers, a perforated stub with the 选择 button; the others sit above and below it as
   strips showing their cover and name. Tapping a strip slides it open on a spring and the open one folds back into
   the stack. Buttons only, no swipes. ===== */
showHome = function () {
  clearLayers(); S = null; DI.off(); document.body.classList.remove('xmas-on');
  setLook('home', 'default');
  const el = screen('pick tkh');
  el.append(h('div', {class: 'tophd'}, h('div', {class: 'tophd__t', text: '主题'}), h('button', {class: 'tkh__lib', onclick: showGallery, text: '组件库'})));
  const stack = h('div', {class: 'tkh__stack', role: 'list'}); el.append(stack);
  /* seasonal tickets (e.g. 圣诞寻树) sit on top of the stack; they carry their own go() and look name */
  const extra = typeof homeExtras === 'function' ? homeExtras() : [], ALL = extra.concat(GAMES), off = extra.length;
  const STRIP = ALL.length > 5 ? 44 : 50, GAP = 6, TOP = 100, FULL = 468;
  const tix = ALL.map((g, i) => {
    const n = 3 + ((parseInt(String(g.id).replace(/\D/g, ''), 10) || 7) % 13), live = g.live || (P.app ? n + ' 人正在玩这条线' : '今天 ' + (n * 3 + 8) + ' 人走过');
    const go = h('button', {class: 'tkh__go', onclick: e => { e.stopPropagation(); g.go ? g.go() : startGame(g); }, text: g.goLabel || '选择'});
    const t = h('div', {class: 'tkh__t' + (g.tkCls ? ' ' + g.tkCls : ''), role: 'listitem', style: {'--i': i}},
      h('button', {class: 'tkh__head', 'aria-label': '打开主题 ' + g.name, onclick: () => open(i)},
        h('img', {class: 'tkh__img', src: g.cover, alt: ''}), h('span', {class: 'tkh__shade'}),
        h('span', {class: 'tkh__no', text: g.no || 'No.' + String(i + 1 - off).padStart(3, '0')}), h('b', {class: 'tkh__n', text: g.name}), h('span', {class: 'tkh__c', text: g.city + ' · ' + (g.lookName || LOOK_NAME[famOf(g.look)])})),
      h('div', {class: 'tkh__body'},
        h('p', {class: 'tkh__d', text: g.subtitle}),
        h('div', {class: 'tkh__m'}, ...(g.stats || [[g.mins, '分钟'], [g.km, '公里'], [g.chapters.filter(c => !c.end).length, '章'], [LOOK_NAME[famOf(g.look)], '外观']]).map(([v, k]) => h('div', {}, h('b', {text: String(v)}), h('span', {text: k})))),
        h('div', {class: 'tkh__perf', 'aria-hidden': 'true'}),
        h('div', {class: 'tkh__stub'}, h('div', {}, h('span', {class: 'tkh__live', text: '● ' + live}), h('span', {class: 'tkh__route', text: g.routeLine || ('一条步行路线 · ' + g.city)})), go)));
    stack.append(t); return t; });
  let OPEN = off ? 0 : PICK + off; const open = i => { OPEN = i; if (i >= off) PICK = i - off; layout(); panelPaint(); };
  function layout() {
    let y = TOP; tix.forEach((t, i) => {
      const on = i === OPEN; t.classList.toggle('on', on); t.style.setProperty('--y', y + 'px'); t.style.zIndex = on ? 20 : 10 + i;
      t.querySelector('.tkh__head').setAttribute('aria-expanded', on ? 'true' : 'false'); t.querySelector('.tkh__go').tabIndex = on ? 0 : -1;
      y += on ? FULL + GAP : STRIP + GAP; });
  }
  layout(); requestAnimationFrame(() => el.classList.add('in'));
};
