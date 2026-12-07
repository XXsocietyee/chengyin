/* ===== The one "correct" moment, for every game (reference: "dither waves" by @_crisjav via inspora.design).
   1. the content shivers with colour fringes and a soft liquid wobble;
   2. a multicoloured wave of dots (ordered dither, orange → red → magenta → violet → blue) sweeps out from the control
      that was pressed;
   3. a green check resolves out of pixels; a faint multicolour outline stays on what was answered. ===== */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
/* bad = the wrong answer: the same language, but quicker and all red — it floods the whole block, shakes it sideways once, and is gone */
function ditherWave(el, from, bad) {
  if (!el || !el.isConnected || (typeof RM !== 'undefined' && RM.matches)) return;
  const r = el.getBoundingClientRect(), W = el.offsetWidth, H = el.offsetHeight; if (!W || !H) return; const fit = r.width / W || 1;
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  const cell = 5, cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.className = 'dwave'; cv.setAttribute('aria-hidden', 'true'); el.append(cv);
  const ring = document.createElement('div'); ring.className = 'dring' + (bad ? ' dring--bad' : ''); el.append(ring);
  const x = cv.getContext('2d');
  let ox = W / 2, oy = H - 24; if (from && from.width) { ox = clamp((from.left + from.width / 2 - r.left) / fit, 0, W); oy = clamp((from.top + from.height / 2 - r.top) / fit, 0, H); }
  const maxR = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy)), bw = bad ? Math.max(160, maxR * .95) : Math.max(90, maxR * .5);
  /* liquid: colour fringes on the text and a soft wobble of the whole block */
  el.classList.add(bad ? 'dchroma-bad' : 'dchroma'); setTimeout(() => el.classList.remove('dchroma', 'dchroma-bad'), 620);
  if (typeof SPR !== 'undefined') { SPR.set(el, bad ? {x: 1.03, y: .985, vx: -3, vy: 0} : {x: .985, y: 1.02, vx: 0, vy: 0}); springTo(el, 1, 1, bad ? 420 : 200, bad ? 13 : 9); }
  const t0 = performance.now(), DUR = (bad ? 520 : 1050) * (window.__dwSlow || 1), cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
  const step = now => { if (!cv.isConnected) return; const t = clamp((now - t0) / DUR, 0, 1), e = 1 - Math.pow(1 - t, 2.2), R = e * (maxR + bw);
    x.clearRect(0, 0, W, H);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const cx = i * cell + cell / 2, cy = j * cell + cell / 2, d = Math.hypot(cx - ox, cy - oy), u = (R - d) / bw; if (u <= 0 || u >= 1) continue;
      const k = Math.pow(Math.sin(u * Math.PI), .7) * (1 - t * .35); if (k <= BAYER4[(i & 3) + (j & 3) * 4]) continue;
      const hue = bad ? ((356 + u * 16 + Math.sin(cy * .03) * 5) % 360) : ((38 - u * 190 + Math.sin(cx * .01 + t * 3) * 14) % 360 + 360) % 360;
      x.fillStyle = u < .06 ? (bad ? '#ffd9d6' : '#fff') : bad ? `hsl(${hue.toFixed(0)},92%,${(36 + (1 - u) * 26).toFixed(0)}%)` : `hsl(${hue.toFixed(0)},96%,${(58 + (1 - u) * 10).toFixed(0)}%)`; x.fillRect(i * cell, j * cell, cell - 1, cell - 1); }
    if (t < 1) requestAnimationFrame(step); else { cv.remove(); setTimeout(() => ring.remove(), bad ? 350 : 900); } };
  requestAnimationFrame(step);
}
/* the green check: resolves out of pixels, then sits crisp */
function ditherCheck(size) {
  size = size || 56; const s = Math.round(size * 3), cv = document.createElement('canvas'); cv.width = cv.height = s; cv.style.width = cv.style.height = size + 'px'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '正确');
  const src = document.createElement('canvas'); src.width = src.height = s; const g = src.getContext('2d');
  g.fillStyle = '#34C759'; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 1, 0, 6.29); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = s * .095; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(s * .29, s * .52); g.lineTo(s * .44, s * .67); g.lineTo(s * .72, s * .36); g.stroke();
  const x = cv.getContext('2d'); if (typeof RM !== 'undefined' && RM.matches) { x.drawImage(src, 0, 0); return cv; }
  const cell = Math.max(3, Math.round(s / 18)), n = Math.ceil(s / cell), t0 = performance.now();
  const step = now => { const t = clamp((now - t0 - 180) / 520, 0, 1); x.clearRect(0, 0, s, s); if (t >= 1) { x.drawImage(src, 0, 0); return; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (t * 1.25 <= BAYER4[(i & 3) + (j & 3) * 4] * .9 + (1 - (j / n)) * .25) continue; x.drawImage(src, i * cell, j * cell, cell - 1, cell - 1, i * cell, j * cell, cell - 1, cell - 1); }
    requestAnimationFrame(step); };
  requestAnimationFrame(step); return cv;
}
/* the red cross: same pixel resolve, twice as fast */
function ditherCross(size) {
  size = size || 56; const s = Math.round(size * 3), cv = document.createElement('canvas'); cv.width = cv.height = s; cv.style.width = cv.style.height = size + 'px'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '不对');
  const src = document.createElement('canvas'); src.width = src.height = s; const g = src.getContext('2d');
  g.fillStyle = '#FF3B30'; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 1, 0, 6.29); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = s * .095; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * .34, s * .34); g.lineTo(s * .66, s * .66); g.moveTo(s * .66, s * .34); g.lineTo(s * .34, s * .66); g.stroke();
  const x = cv.getContext('2d'); if (typeof RM !== 'undefined' && RM.matches) { x.drawImage(src, 0, 0); return cv; }
  const cell = Math.max(3, Math.round(s / 18)), n = Math.ceil(s / cell), t0 = performance.now();
  const step = now => { const t = clamp((now - t0 - 60) / 240, 0, 1); x.clearRect(0, 0, s, s); if (t >= 1) { x.drawImage(src, 0, 0); return; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (t * 1.2 <= BAYER4[(i & 3) + (j & 3) * 4]) continue; x.drawImage(src, i * cell, j * cell, cell - 1, cell - 1, i * cell, j * cell, cell - 1, cell - 1); }
    requestAnimationFrame(step); };
  requestAnimationFrame(step); return cv;
}
/* "checking / generating" wait (reference: 0lgaKo, AI character swap): a green liquid wash rises from the pressed
   button over the whole screen, the picture goes soft under a dotted texture with a small spinner, then the result
   arrives through an expanding ripple ring */
function liquidWash(host, from, label, ms) {
  return new Promise(res => { if (typeof RM !== 'undefined' && RM.matches) return setTimeout(res, 400);
    const r = host.getBoundingClientRect(), fit = r.width / host.offsetWidth || 1; let ox = 50, oy = 88;
    if (from && from.width) { ox = clamp((from.left + from.width / 2 - r.left) / r.width * 100, 0, 100); oy = clamp((from.top + from.height / 2 - r.top) / r.height * 100, 0, 100); }
    const w = h('div', {class: 'gwash', 'aria-live': 'polite'}, h('i', {class: 'gwash__fill'}), h('i', {class: 'gwash__dots'}), h('div', {class: 'gwash__c'}, h('i', {class: 'gwash__spin'}), h('span', {text: label || '审核中'})));
    w.style.setProperty('--ox', ox + '%'); w.style.setProperty('--oy', oy + '%'); host.append(w); host.classList.add('washing');
    requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('on')));
    setTimeout(() => { w.classList.add('out'); host.classList.remove('washing'); host.classList.add('washed'); const ring = h('i', {class: 'gwash__ring'}); host.append(ring); setTimeout(() => { w.remove(); ring.remove(); host.classList.remove('washed'); }, 900); setTimeout(res, 420); }, ms || 2300); });
}
