/* ===== Chapter gates, one per look (same caption + button, different moment) ===== */
function gateShell(cls, fam) {
  const el = h('section', {class: 'gate gate--' + cls}); ph().insertBefore(el, $('.sb', ph()));
  const cv = h('canvas', {class: 'world'}); el.append(cv);
  const w = new World(cv, fam || S.fam, {img: (S.route[S.ci] && S.route[S.ci].img) || S.g.cover, chapter: S.ci, mode: 'brief'}); w.start();
  setTimeout(() => el.classList.add('on'), 30);
  return {el, w};
}
function gateCaption(el, ci, onGo, w, extraOut) {
  const rt = S.route, n = S.stops.filter(s => s.ci === ci).length;
  const cap = h('div', {class: 'gate__c'}, h('div', {class: 'gate__k', text: '第' + chapterNo(ci) + '章 · ' + n + ' 站'}), h('div', {class: 'gate__t', text: rt[ci].name}), rt[ci].desc ? h('div', {class: 'gate__d', text: rt[ci].desc}) : null,
    h('button', {class: 'gate__go', text: '开始阅读', onclick: () => { el.classList.add('out'); extraOut && extraOut(); setTimeout(() => { w && w.stop(); el.remove(); }, 900); onGo(); }}));
  el.append(cap); return cap;
}
function chapterGate(ci, onGo) {
  if (document.querySelector('.gate:not(.out)')) return;
  ({stardust: gatePyramid, cyber: gateDots, paper: gatePaper, survival: gateFog}[S.fam] || gatePyramid)(ci, onGo);
}

/* 星尘 · the triangular pyramid; its faces are the chapter images. Chapter 1 does not turn; each later chapter turns exactly one face. */
function gatePyramid(ci, onGo) {
  const {el, w} = gateShell('pyr');
  const p = pyramid(250, {tiltX: -10});
  const rt = S.route, img = k => (rt[k] && rt[k].img) || S.g.cover;
  [ci - 1, ci, ci + 1].forEach(k => { if (k < 0) k = rt.length - 1; const face = h('img', {src: img(k % rt.length), alt: ''}); p.set(((k % 3) + 3) % 3, face); });
  const dust = h('canvas', {class: 'gate__dust', width: 780, height: 1688, 'aria-hidden': 'true'}); el.append(dust, h('div', {class: 'gate__stage'}, p.el)); gateDust(dust, ci === 0 ? 1600 : 2300);
  const cap = gateCaption(el, ci, onGo, w);
  if (ci === 0) { p.jump(0); p.el.classList.add('rise'); setTimeout(() => cap.classList.add('on'), 1100); }
  else { p.jump((ci - 1) % 3); setTimeout(() => { p.turnTo(ci % 3, 650); setTimeout(() => cap.classList.add('on'), 260); }, 380); }
}

/* 城市 · the chapter number assembles from dots (the mini-program's dot-matrix numbers) */
function gateDots(ci, onGo) {
  const {el, w} = gateShell('dots'); el.append(h('div', {class: 'gate__scrim'}));
  const W = 390, H = 380, dpr = Math.min(2, devicePixelRatio || 1); const cv = h('canvas', {class: 'gate__dots', width: W * dpr, height: H * dpr, style: {width: W + 'px', height: H + 'px'}}); el.append(cv);
  const x = cv.getContext('2d'); x.scale(dpr, dpr);
  /* a real 5×7 dot-matrix face, big cells: legible at a glance like a station board */
  const FONT = {0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11111000100010000010000011000101110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100'};
  const txt = String(ci + 1).padStart(2, '0'), cell = 21, gw = 5 * cell, gap = cell, tw = txt.length * gw + (txt.length - 1) * gap, x0 = (W - tw) / 2 + cell / 2, y0 = (H - 7 * cell) / 2 + cell / 2, pts = [], ghost = [];
  [...txt].forEach((dch, k) => { const bits = FONT[dch]; for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) { const tx = x0 + k * (gw + gap) + q * cell, ty = y0 + r * cell; if (bits[r * 5 + q] === '1') pts.push({tx, ty, x: tx + (Math.random() - .5) * 60, y: ty + 260 + Math.random() * 200, d: Math.random() * .35 + (k * 5 + q) * .03}); else ghost.push({tx, ty}); } });
  const acc = getComputedStyle(ph()).getPropertyValue('--acc').trim() || '#F3E600', light = getComputedStyle(ph()).getPropertyValue('--light').trim() === '1';
  const t0 = performance.now(); let cap = null;
  const loop = now => { if (!cv.isConnected) return; const t = (now - t0) / 1000; x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,.07)'; ghost.forEach(p => { x.beginPath(); x.arc(p.tx, p.ty, cell * .36, 0, 6.29); x.fill(); });
    pts.forEach((p, i) => { const k = clamp((t - p.d) / 1.0, 0, 1), e = 1 - Math.pow(1 - k, 3); const px = lerp(p.x, p.tx, e), py = lerp(p.y, p.ty, e);
      x.fillStyle = acc; x.globalAlpha = k; x.shadowColor = acc; x.shadowBlur = k >= 1 ? 10 : 0; x.beginPath(); x.arc(px, py, cell * .38, 0, 6.29); x.fill(); });
    x.globalAlpha = 1; x.shadowBlur = 0;
    if (t > 1.7 && !cap) { cap = gateCaption(el, ci, onGo, w); setTimeout(() => cap.classList.add('on'), 30); }
    requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}

/* 纸本 · a folded letter opens; the chapter is printed on it and sealed */
function gatePaper(ci, onGo) {
  const {el, w} = gateShell('paper');
  const card = h('div', {class: 'lt'},
    h('div', {class: 'lt__p lt__p--a'}, h('div', {class: 'lt__k', text: S.g.name})),
    h('div', {class: 'lt__p lt__p--b'}, h('div', {class: 'lt__n', text: '第' + chapterNo(ci) + '章'})),
    h('div', {class: 'lt__p lt__p--c'}, h('div', {class: 'lt__l'})),
    h('div', {class: 'lt__seal', text: S.g.name.slice(0, 2)}));
  el.append(h('div', {class: 'gate__stage gate__stage--paper'}, card));
  setTimeout(() => card.classList.add('open'), 300);
  setTimeout(() => card.classList.add('sealed'), 1500);
  const cap = gateCaption(el, ci, onGo, w); setTimeout(() => cap.classList.add('on'), 1800);
}

/* 末世 · the glass is fogged; a finger writes the chapter number into the fog, then the view clears */
function gateFog(ci, onGo) {
  const {el, w} = gateShell('fog'); el.append(h('div', {class: 'gate__under'}));
  const W = 390, H = 844; const cv = h('canvas', {class: 'gate__fog', width: W, height: H}); el.append(cv); const x = cv.getContext('2d');
  /* no frosted pane (owner, round 3): a layer of this weather's own sky colour, the number wiped out of it */
  { const sky = ((typeof WX !== 'undefined' && WX[WEATHER_OF[S.pal]]) || {sky: ['#1A2233', '#10172A', '#090D18']}).sky, g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, sky[0]); g.addColorStop(.5, sky[1]); g.addColorStop(1, sky[2]); x.globalAlpha = .9; x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
  /* the number is written in light, like a flash lighting the sky */
  x.fillStyle = 'rgba(226,232,255,.92)';
  const off = document.createElement('canvas'); off.width = W; off.height = H; const o = off.getContext('2d'); o.font = '700 230px "PingFang SC",-apple-system,sans-serif'; o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillText(String(ci + 1), W / 2, H * .34);
  const d = o.getImageData(0, 0, W, H).data, pts = []; for (let yy = 0; yy < H; yy += 6) for (let xx = 0; xx < W; xx += 6) if (d[(yy * W + xx) * 4 + 3] > 128) pts.push([xx, yy]);
  pts.sort((a, b) => (a[1] - b[1]) * .6 + (a[0] - b[0]) * .4);
  let i = 0; const write = () => { if (!cv.isConnected) return; for (let k = 0; k < 14 && i < pts.length; k++, i++) { x.beginPath(); x.arc(pts[i][0], pts[i][1], 9, 0, 6.29); x.fill(); } if (i < pts.length) requestAnimationFrame(write); else setTimeout(clear, 500); };
  setTimeout(write, 500);
  let cap = null; const clear = () => { cv.style.transition = 'opacity 1.6s ease'; cv.style.opacity = .5; cap = gateCaption(el, ci, onGo, w); setTimeout(() => cap.classList.add('on'), 400); };
}

/* dust pulled into the prism by gravity while it forms, then a slow orbit of what is left */
function gateDust(cv, ms) { if (typeof RM !== 'undefined' && RM.matches) return; const x = cv.getContext('2d'); x.scale(2, 2); const W = 390, H = 844, cx = W / 2, cy = H * .4, r = rng(5);
  const P = Array.from({length: 150}, () => { const a = r() * 6.283, d = 160 + r() * 340; return {x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * .8, vx: -Math.sin(a) * (40 + r() * 50), vy: Math.cos(a) * (40 + r() * 50), s: 1 + r() * 1.8, a: .45 + r() * .5, in: false}; });
  const t0 = performance.now(); let last = t0;
  const step = now => { if (!cv.isConnected) return; const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now - t0, pull = t < ms ? 1 : .12;
    x.clearRect(0, 0, W, H);
    for (const p of P) { const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) + 20, g = 160000 * pull / (d * d);
      p.vx += dx / d * g * dt; p.vy += dy / d * g * dt; p.vx *= .985; p.vy *= .985; p.x += p.vx * dt; p.y += p.vy * dt;
      if (d < 46 && t < ms) { p.in = true; } const al = p.in ? Math.max(0, p.a - .04) : p.a; if (p.in) p.a = al;
      if (al <= 0) continue; x.fillStyle = `rgba(255,248,232,${al.toFixed(2)})`; x.beginPath(); x.arc(p.x, p.y, p.s, 0, 6.283); x.fill(); }
    if (t < ms + 6000) requestAnimationFrame(step); };
  requestAnimationFrame(step); }
