/* ===== Black triangular prism: the theme window and the chapter gate ===== */
function prism(size, inner, cls) {
  const el = h('div', {class: 'prism ' + (cls || ''), style: {width: size + 'px', height: Math.round(size * .88) + 'px'}});
  const rot = h('div', {class: 'prism__rot'});
  for (let i = 10; i >= 1; i--) rot.append(h('i', {class: 'prism__layer', style: {transform: `translateZ(${-i * 2.6}px)`, filter: `brightness(${.55 + (10 - i) * .05})`}}));
  const face = h('div', {class: 'prism__face'}); if (inner) face.append(inner);
  rot.append(face);
  rot.insertAdjacentHTML('beforeend', '<svg class="prism__rim" viewBox="0 0 100 88" preserveAspectRatio="none"><defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient></defs><polygon points="50,1 99,87 1,87" fill="none" stroke="url(#pg)" stroke-width="1" vector-effect="non-scaling-stroke"/><polygon points="50,7 93,83.5 7,83.5" fill="none" stroke="#000" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>');
  el.append(rot);
  /* follow the pointer / phone tilt a little */
  const tick = () => { if (!el.isConnected) return; if (!el._spin) rot.style.transform = `rotateY(${TILT.x * 16}deg) rotateX(${-TILT.y * 9}deg)`; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  el.spin = async (mid) => { el._spin = true; rot.style.transition = 'transform .45s cubic-bezier(.5,0,.75,0)'; rot.style.transform = 'rotateY(90deg)'; await sleep(450); mid && mid(); rot.style.transition = 'none'; rot.style.transform = 'rotateY(-90deg)'; void rot.offsetWidth; rot.style.transition = 'transform .6s cubic-bezier(.2,.9,.25,1.15)'; rot.style.transform = 'rotateY(0deg)'; await sleep(620); rot.style.transition = ''; el._spin = false; };
  el.face = face;
  return el;
}

/* chapter gate: the black prism spins in with the chapter number in the theme's own type */
function prismGate(host, ci, name) {
  const num = h('div', {class: 'pg__num', text: S.fam === 'cyber' ? String(ci + 1).padStart(2, '0') : chapterNo(ci)});
  const cv = h('canvas', {class: 'world'});
  const face = h('div', {class: 'pg__face'}, cv, num);
  const p = prism(250, face, 'pg');
  const wrap = h('div', {class: 'pgw'}, p, h('div', {class: 'pg__cap'}, h('small', {text: '第' + chapterNo(ci) + '章'}), name));
  host.append(wrap);
  requestAnimationFrame(() => { const w = new World(cv, S.fam, {img: (S.route[ci] && S.route[ci].img) || S.g.cover, mode: 'brief'}); w.start(); wrap._w = w; });
  return {el: wrap, out: async () => { wrap.classList.add('out'); await sleep(600); wrap._w && wrap._w.stop(); wrap.remove(); }};
}
