/* ===== Triangular pyramid (as in the Themes reference): three triangular faces, each a live window ===== */
function pyramid(a, opt) {
  const o = opt || {}, r = a / (2 * Math.sqrt(3)), Hh = a * (o.tall || 1.02), s = Math.hypot(Hh, r), tilt = Math.atan(r / Hh) * 180 / Math.PI;
  const el = h('div', {class: 'pyr', style: {width: a + 'px', height: Hh + 'px'}});
  const rotor = h('div', {class: 'pyr__rot'}); el.append(rotor);
  const faces = [0, 1, 2].map(i => {
    const f = h('div', {class: 'pyr__f', style: {width: a + 'px', height: s + 'px', left: -a / 2 + 'px', top: -s + 'px', transform: `rotateY(${i * 120}deg) translateZ(${r}px) rotateX(${tilt}deg)`}});
    const win = h('div', {class: 'pyr__win'}); const shade = h('div', {class: 'pyr__sh'});
    f.append(win, shade); f.insertAdjacentHTML('beforeend', '<svg class="pyr__ln" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="50,9 92,94 8,94" fill="none" stroke="rgba(255,255,255,.55)" stroke-width=".6" vector-effect="non-scaling-stroke"/></svg>');
    rotor.append(f); return {f, win, shade};
  });
  const st = {rot: 0, from: 0, to: 0, t0: 0, ms: 1, sway: o.sway !== false, x: o.tiltX == null ? -8 : o.tiltX};
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const tick = () => { if (!el.isConnected && el._seen) return; if (el.isConnected) el._seen = true;
    const now = performance.now(), k = clamp((now - st.t0) / st.ms, 0, 1); st.rot = lerp(st.from, st.to, ease(k));
    const sway = st.sway && k >= 1 ? Math.sin(now / 1800) * 7 + TILT.x * 8 : 0, rot = st.rot + sway;
    rotor.style.transform = `translateY(${Hh}px) rotateX(${st.x}deg) rotateY(${-rot}deg)`;
    faces.forEach((F, i) => { let rel = ((i * 120 - rot) % 360 + 540) % 360 - 180; F.shade.style.opacity = clamp(Math.abs(rel) / 80, 0, .85).toFixed(3); F.f.style.zIndex = 10 - Math.round(Math.abs(rel) / 30); });
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return {el, faces,
    set(i, node) { const w = faces[i % 3].win; w.innerHTML = ''; if (node) w.append(node); },
    face: i => faces[i % 3],
    size: {w: a, h: s},
    turnTo(i, ms, dir) { st.from = st.rot; let target = i * 120; if (dir < 0) { while (target > st.rot + 1) target -= 360; } else while (target < st.rot - 1) target += 360; st.to = target; st.t0 = performance.now(); st.ms = ms || 1400; return new Promise(res => setTimeout(res, st.ms)); },
    jump(i) { st.rot = st.from = st.to = i * 120; st.t0 = 0; },
    spinIn(i, turns, ms) { st.from = i * 120 - 360 * (turns || 1); st.to = i * 120; st.rot = st.from; st.t0 = performance.now(); st.ms = ms || 2400; return new Promise(res => setTimeout(res, st.ms)); },
  };
}
/* a face window that shows a living world of a given look */
function faceWorld(p, i, fam, pal, img, chapter) {
  const host = p.faces[i % 3].f; host.dataset.look = fam; host.dataset.pal = pal;
  const cv = h('canvas', {class: 'world'}); p.set(i, cv);
  const w = new World(cv, fam, {img, mode: 'brief', chapter, host, w: Math.round(p.size.w), h: Math.round(p.size.h), constellation: false}); w.start();
  return w;
}

