/* ===== Liquid springs (after bilalgursen/liquid-glass: "No keyframes. F = −kx − cv").
   Press: the control squeezes (x and y on different springs, so it wobbles like a drop). Release: it springs back a
   touch past its size and settles. Pop-ups grow out of the control you pressed — a small pill stretching into the
   panel, overshooting, settling — and shrink back into it when they close. Uses the individual `scale`/`translate`
   properties, so it composes with every existing transform. ===== */
const SPR = new Map();   /* el -> {x, y, vx, vy, tx, ty, k, c} for the press springs */
/* springs run on real elapsed time (fixed 1/240 s sub-steps), so they take the same time at 60 fps and at 15 fps */
let sprLast = 0;
function springStep(now) {
  let live = false; const dt = 1 / 240, n = Math.max(1, Math.min(24, Math.round(((now - sprLast) || 16) / 1000 / dt))); sprLast = now;
  SPR.forEach((s, el) => { for (let i = 0; i < n; i++) { const ax = -s.k * (s.x - s.tx) - s.c * s.vx, ay = -s.k * .82 * (s.y - s.ty) - s.c * .9 * s.vy; s.vx += ax * dt; s.vy += ay * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
    const rest = Math.abs(s.x - s.tx) + Math.abs(s.y - s.ty) + Math.abs(s.vx) + Math.abs(s.vy) < .0015;
    if (rest) { el.style.scale = s.tx === 1 && s.ty === 1 ? '' : `${s.tx} ${s.ty}`; if (s.tx === 1) SPR.delete(el); } else { el.style.scale = `${s.x.toFixed(4)} ${s.y.toFixed(4)}`; live = true; } });
  if (live) requestAnimationFrame(springStep); else springOn = false;
}
let springOn = false;
function springTo(el, tx, ty, k, c) { const s = SPR.get(el) || {x: 1, y: 1, vx: 0, vy: 0}; Object.assign(s, {tx, ty, k, c}); SPR.set(el, s); if (!springOn) { springOn = true; sprLast = performance.now(); requestAnimationFrame(springStep); } }
const LIQ_PRESS = '.b,.sbtn2,.opt,.cb,.pill,.gentry,.op2__go,.pop__go,.gate__go,.pick__go,.pyr__go,.nx,.pov__tab,.rcard .b,.gk button,.ai__sugs button,.chip,.tab';
const reduceMotion = () => typeof RM !== 'undefined' && RM.matches;
let LAST_PRESS = null;
document.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest(LIQ_PRESS); if (!el || el.disabled) return; LAST_PRESS = el.getBoundingClientRect(); if (reduceMotion()) return;
  const big = el.offsetWidth > 200; springTo(el, big ? .975 : .93, big ? .96 : .9, 520, 30); }, true);
const liqRelease = () => SPR.forEach((s, el) => { if (s.tx !== 1) springTo(el, 1, 1, 300, 11); });
document.addEventListener('pointerup', liqRelease, true); document.addEventListener('pointercancel', liqRelease, true);

/* a spring run as a promise: x from a to b; y on a slightly softer spring so the shape stretches as it goes */
function spring2(a, b, k, c, onUpd) { return new Promise(res => { let x = {...a}, v = {x: 0, y: 0}, last = performance.now(); const dt = 1 / 240, t0 = last;
  const step = now => { const n = Math.max(1, Math.min(24, Math.round((now - last) / 1000 / dt))); last = now; if (now - t0 > 2500) { onUpd(b); return res(); }
    for (let i = 0; i < n; i++) { v.x += (-k * (x.x - b.x) - c * v.x) * dt; v.y += (-k * .78 * (x.y - b.y) - c * .88 * v.y) * dt; x.x += v.x * dt; x.y += v.y * dt; }
    onUpd(x); if (Math.abs(x.x - b.x) + Math.abs(x.y - b.y) + Math.abs(v.x) + Math.abs(v.y) < .002) { onUpd(b); res(); } else requestAnimationFrame(step); }; requestAnimationFrame(step); }); }
const LIQ_POP = '.pop,.op2__pop,.gk--pop,.gpopw .gk';
function liquidOpen(el) {
  if (el._liq || reduceMotion()) return; el._liq = true; const src = LAST_PRESS; el.classList.add('liq');
  requestAnimationFrame(() => { const r = el.getBoundingClientRect(); if (!r.width) return; const fit = r.width / el.offsetWidth || 1;
    const from = src && src.width ? src : {left: r.left + r.width / 2 - 40, top: r.top + r.height / 2 - 22, width: 80, height: 44};
    const dx = (from.left + from.width / 2 - (r.left + r.width / 2)) / fit, dy = (from.top + from.height / 2 - (r.top + r.height / 2)) / fit;
    const sx = Math.max(.12, from.width / r.width), sy = Math.max(.06, from.height / r.height);
    el.style.opacity = '0'; el.style.translate = `${dx}px ${dy}px`; el.style.scale = `${sx} ${sy}`;
    /* the content fades in once the shape has mostly formed */
    setTimeout(() => { el.style.transition = 'opacity .18s'; el.style.opacity = ''; }, 40);
    const p0 = {x: 0, y: 0}; spring2(p0, {x: 1, y: 1}, 260, 19, q => { el.style.translate = `${(dx * (1 - q.x)).toFixed(1)}px ${(dy * (1 - q.y)).toFixed(1)}px`;
      el.style.scale = `${(sx + (1 - sx) * q.x).toFixed(4)} ${(sy + (1 - sy) * q.y).toFixed(4)}`; }).then(() => { el.style.translate = el.style.scale = ''; el._liqFrom = {dx, dy, sx, sy}; }); });
}
function liquidClose(el) { if (!el._liqFrom || el._liqOut || reduceMotion()) return; el._liqOut = true; const {dx, dy, sx, sy} = el._liqFrom;
  el.style.transition = 'opacity .16s .06s'; el.style.opacity = '0';
  spring2({x: 0, y: 0}, {x: 1, y: 1}, 700, 52, q => { el.style.translate = `${(dx * q.x).toFixed(1)}px ${(dy * q.y).toFixed(1)}px`; el.style.scale = `${(1 + (sx - 1) * q.x).toFixed(4)} ${(1 + (sy - 1) * q.y).toFixed(4)}`; }); }
new MutationObserver(ms => ms.forEach(m => {
  if (m.type === 'childList') m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; (n.matches(LIQ_POP) ? [n] : [...n.querySelectorAll(LIQ_POP)]).forEach(liquidOpen); });
  else if (m.target.classList && m.target.classList.contains('out')) [...m.target.querySelectorAll(LIQ_POP)].forEach(liquidClose);
})).observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['class']});

/* sheets (backpack, 更多, settings, stop sheets) grow out of the control you tapped: only the container morphs — its
   visible area opens from the button's rectangle to the full sheet on a spring (clip-path), the content is never
   scaled and clears from a blur. Closing runs it back into the button. */
function sheetMorph(sh) {
  if (sh._morph || reduceMotion()) return; sh._morph = true; const src = LAST_PRESS;
  if (!src || !src.width) return; sh.classList.add('shm'); sh.style.transition = 'none'; sh.style.transform = 'none'; void sh.offsetWidth;
  { const r = sh.getBoundingClientRect(); if (!r.width) return; const fit = r.width / sh.offsetWidth || 1;
    const t0 = Math.max(0, (src.top - r.top) / fit), l0 = Math.max(0, (src.left - r.left) / fit), r0 = Math.max(0, (r.right - src.right) / fit), b0 = Math.max(0, (r.bottom - src.bottom) / fit);
    const rad = parseFloat(getComputedStyle(sh).borderTopLeftRadius) || 28; sh.classList.add('shm'); sh.style.transition = 'none'; sh.style.transform = 'none';
    const set = q => { sh.style.clipPath = `inset(${(t0 * (1 - q.y)).toFixed(1)}px ${(r0 * (1 - q.x)).toFixed(1)}px ${(b0 * (1 - q.y)).toFixed(1)}px ${(l0 * (1 - q.x)).toFixed(1)}px round ${(Math.min(22, src.height / fit / 2) + (rad - Math.min(22, src.height / fit / 2)) * q.x).toFixed(1)}px)`; };
    set({x: 0, y: 0}); sh._from = {t0, l0, r0, b0, rad, h: src.height / fit};
    spring2({x: 0, y: 0}, {x: 1, y: 1}, 230, 21, set).then(() => { sh.style.clipPath = ''; sh.classList.add('shm-on'); }); setTimeout(() => sh.classList.add('shm-in'), 120); }
}
function sheetUnmorph(sh) { const f = sh._from; if (!f || reduceMotion() || sh._unm) return; sh._unm = true; sh.classList.remove('shm-in');
  spring2({x: 0, y: 0}, {x: 1, y: 1}, 520, 46, q => { sh.style.clipPath = `inset(${(f.t0 * q.y).toFixed(1)}px ${(f.r0 * q.x).toFixed(1)}px ${(f.b0 * q.y).toFixed(1)}px ${(f.l0 * q.x).toFixed(1)}px round ${(f.rad + (Math.min(22, f.h / 2) - f.rad) * q.x).toFixed(1)}px)`; }); }
new MutationObserver(ms => ms.forEach(m => {
  if (m.type === 'childList') m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; (n.matches('.sh') ? [n] : [...n.querySelectorAll('.sh')]).forEach(sheetMorph); });
  else if (m.target.classList && m.target.classList.contains('out')) [...m.target.querySelectorAll('.sh')].forEach(sheetUnmorph);
})).observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['class']});
