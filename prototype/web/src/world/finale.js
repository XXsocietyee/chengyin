/* the final reward is an object from the story itself, not the app's own stamp */
const THEME_REWARD = {
  '9914601': {take: '收下白袜团长的小鱼干签', mark: '猫爪印'},
  '9913301': {take: '收下这封终于送到的信', mark: '邮戳'},
  '9913601': {take: '收下第七张明信片', mark: '外滩'},
  '9914001': {take: '收下爷爷那半幅画', mark: '画押'},
  '9914301': {take: '收下修好的怀表', mark: '维修单'},
};
/* ===== Chapter end: the words dissolve into the theme's particles before the next chapter =====
   ===== Finale: a holographic souvenir card — drops in, foil follows tilt / finger, flips, spins with momentum ===== */
/* chapter end: the entrance in reverse — lines lift away in a short stagger and go out of focus, then the screen
   settles to the look's own ground. No particles. */
function dissolveText(done) {
  const scr = SCR, rd = scr && scr.querySelector('.rd'); if (!rd) return done();
  if (typeof RM !== 'undefined' && RM.matches) return done();
  const b = scr.getBoundingClientRect(); const vis = [...scr.querySelectorAll('.rd .chh,.rd .ln,.rd .nx,.rd .endc,.rd .hero,.rd .nx__play')].filter(el => { const r = el.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom; });
  vis.forEach((el, i) => { el.style.transition = `opacity .55s ${i * 45}ms cubic-bezier(.4,0,.6,1), transform .7s ${i * 45}ms cubic-bezier(.5,0,.75,0), filter .55s ${i * 45}ms`; });
  requestAnimationFrame(() => vis.forEach(el => { el.style.opacity = 0; el.style.transform = 'translateY(-18px)'; el.style.filter = 'blur(5px)'; }));
  const veil = h('div', {class: 'chveil'}); scr.append(veil); requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('on')));
  vibrate([8, 30, 8]); setTimeout(done, 650 + Math.min(vis.length, 10) * 45 + 250);
}
const _leaveChapter = leaveChapter;
leaveChapter = function () { if (S._leaving) return; S._leaving = true; dissolveText(() => { S._leaving = false; _leaveChapter(); }); };

finale = function () {
  DI.set(S.g.name, '完成');
  const el = screen('fin2'); const cv = h('canvas', {class: 'world'}); el.append(cv);
  const w = new World(cv, S.fam, {img: S.g.cover, mode: 'final', chapter: 2}); w.start(); el._cleanup = () => w.stop();
  const end = S.ending || S.g.chapters.find(c => c.end);
  const mins = Math.max(1, Math.round((Date.now() - S.t0) / 60000));
  const today = new Date(); const date = today.getFullYear() + '.' + String(today.getMonth() + 1).padStart(2, '0') + '.' + String(today.getDate()).padStart(2, '0');
  /* front */
  const front = h('div', {class: 'sc__face sc__front'},
    h('div', {class: 'sc__img'}, h('img', {src: S.g.card || S.g.cover, alt: ''})),
    h('div', {class: 'sc__body'}, h('div', {class: 'sc__k', text: S.g.city + ' · ' + date}), h('div', {class: 'sc__t', text: S.g.name}), h('div', {class: 'sc__e', text: end ? end.name.replace(/^结局 · /, '') : '完成'}),
      h('div', {class: 'sc__stats'}, h('div', {}, h('b', {text: S.stops.length}), '站'), h('div', {}, h('b', {text: S.g.km}), '公里'), h('div', {}, h('b', {text: mins}), '分钟'), (S.g.xmas ? h('div', {}, h('b', {text: S.stops.filter(x => x.done).length}), '棵树') : h('div', {}, h('b', {text: S.right}), '一次答对')))),
    h('div', {class: 'sc__no', text: ((THEME_REWARD[S.g.id] || {}).mark || 'No.') + ' ' + String(1000 + ((parseInt(String(S.g.id).replace(/\D/g, ''), 10) || 1224) % 8999)).slice(-4)}), h('div', {class: 'sc__foil'}), h('div', {class: 'sc__glare'}));
  /* back: the whole route lit, chapters, then-and-now */
  const L = cityLayout(S.g); const map = flatCanvas(272, 190, (ctx, W, H) => drawFlat(ctx, W, H, L, kindForLook(), overviewView(L, W, H), {full: true, all: true, lit: 1e9, unlocked: L.stopPts.length, glow: getComputedStyle(ph()).getPropertyValue('--acc').trim()}));
  const back = h('div', {class: 'sc__face sc__back'}, h('div', {class: 'sc__map'}, map),
    h('div', {class: 'sc__chs'}, S.route.map((c, i) => h('div', {}, h('i', {text: chapterNo(i)}), c.name))),
    S.photos.length ? h('div', {class: 'sc__ph'}, S.photos.slice(0, 3).map(p => h('img', {src: p.src, alt: p.name}))) : h('div', {class: 'sc__note', text: '“' + (S.notes[0] || S.ex.char.open.slice(0, 26)) + '”'}),
    h('div', {class: 'sc__foil'}), h('div', {class: 'sc__glare'}));
  const card = h('div', {class: 'sc__card'}, front, back); const wrap = h('div', {class: 'sc'}, card);
  const hint = h('div', {class: 'sc__hint', text: '左右拖动转一转 · 轻点翻面'});
  const acts = h('div', {class: 'fin__acts sc__acts'}, P.mp ? h('button', {text: '生成分享卡 · 发朋友圈', onclick: shareCard}) : h('button', {text: '存到相册', onclick: () => toast('（演示）已存到“照片”')}), h('button', {class: 's', text: '再走一条线', onclick: () => showHome()}));
  el.append(h('div', {class: 'sc__top'}, h('div', {class: 'sc__tk', text: '通关'}), h('div', {class: 'sc__tt', text: (THEME_REWARD[S.g.id] || {}).take || ('收下《' + S.g.name + '》的纪念')})), wrap, hint, acts);
  /* physics: rotY with spring + inertia; rotX/foil from tilt or finger */
  const st = {ry: -540, vy: 0, target: 0, rx: 0, drag: false, lx: 0, lt: 0, mx: .5, my: .5, entered: false};
  setTimeout(() => wrap.classList.add('in'), 60);
  const t0 = performance.now(); let last = t0;
  const loop = now => { if (!el.isConnected) return; const dt = Math.min(.032, (now - last) / 1000); last = now;
    if (!st.drag) { const a = -90 * (st.ry - st.target) - 13 * st.vy; st.vy += a * dt; st.ry += st.vy * dt; }
    const hx = st.drag ? st.mx : .5 + GR.x * .5, hy = st.drag ? st.my : .5 + GR.y * .5;
    st.rx = lerp(st.rx, (hy - .5) * -14, .1);
    card.style.transform = `rotateX(${st.rx.toFixed(2)}deg) rotateY(${st.ry.toFixed(2)}deg)`;
    const fx = ((st.ry % 360) + 360) % 360; card.style.setProperty('--fx', (hx * 100 + fx / 3.6).toFixed(1) + '%'); card.style.setProperty('--fy', (hy * 100).toFixed(1) + '%');
    requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const k = () => wrap.getBoundingClientRect().width / 300;
  wrap.addEventListener('pointerdown', e => { st.drag = true; st.moved = 0; st.lx = e.clientX; st.lt = performance.now(); st.vy = 0; wrap.setPointerCapture && wrap.setPointerCapture(e.pointerId); });
  wrap.addEventListener('pointermove', e => { const r = wrap.getBoundingClientRect(); st.mx = clamp((e.clientX - r.left) / r.width, 0, 1); st.my = clamp((e.clientY - r.top) / r.height, 0, 1); if (!st.drag) return;
    const dx = (e.clientX - st.lx) / k(), now = performance.now(); st.ry += dx * .6; st.vy = dx * .6 / Math.max(.008, (now - st.lt) / 1000); st.moved += Math.abs(dx); st.lx = e.clientX; st.lt = now; });
  const up = () => { if (!st.drag) return; st.drag = false;
    if (st.moved < 6) { st.target += 180; vibrate(8); return; }
    const proj = st.ry + st.vy * .35; st.target = Math.round(proj / 180) * 180; vibrate(6); };
  wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up);
  setTimeout(() => { chime(true); vibrate([10, 40, 20]); }, 900);
};
