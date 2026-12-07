/* ===== Depth + touch: tilt is gravity; floating things at many depths (some in front of the text);
   scrolling pushes them down, near ones faster; the finger attracts / ripples / inks / pulses by look ===== */
const GR = {x: 0, y: 0};
(function tickGrav() { GR.x = lerp(GR.x, TILT.x, .06); GR.y = lerp(GR.y, TILT.y, .06); requestAnimationFrame(tickGrav); })();
addEventListener('deviceorientation', e => { if (e.gamma == null) return; TILT.x = clamp(e.gamma / 25, -1, 1); TILT.y = clamp((e.beta - 50) / 25, -1, 1); });
addEventListener('pointerdown', () => { try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().catch(() => {}); } catch (e) {} }, {once: true});
const RIPPLES = [];   /* consumed by the glass shader: {x, y, t} in px / seconds */

function sprite(r, soft, col) { const s = Math.ceil(r * 2 + 4), c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'), g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, r);
  g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(soft, `rgba(${col},${soft > .5 ? .5 : .9})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, s, s); return c; }
function petal(col, r) { const s = Math.ceil(r * 2.6), c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); x.translate(s / 2, s / 2); x.fillStyle = col;
  for (let k = 0; k < 5; k++) { x.rotate(Math.PI * 2 / 5); x.beginPath(); x.ellipse(0, -r * .55, r * .42, r * .62, 0, 0, 6.29); x.fill(); } x.fillStyle = '#E9A53A'; x.beginPath(); x.arc(0, 0, r * .18, 0, 6.29); x.fill(); return c; }

/* Floating objects: the universe only. Crisp, few, falling like snow / slowly turning stars; scrolling carries them
   down (near ones faster), tilt gives them gravity. No touch effects anywhere. */
function starSprite(r, col) { const s = Math.ceil(r * 2 + 2), c = document.createElement('canvas'); c.width = c.height = s * 2; const x = c.getContext('2d'); x.scale(2, 2); x.translate(s / 2, s / 2);
  x.fillStyle = `rgb(${col})`; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * .22 : r; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); x.fill(); return c; }
function dotSprite(r, col) { const s = Math.ceil(r * 2 + 2), c = document.createElement('canvas'); c.width = c.height = s * 2; const x = c.getContext('2d'); x.scale(2, 2); x.fillStyle = `rgb(${col})`; x.beginPath(); x.arc(s / 2, s / 2, r, 0, 6.29); x.fill(); return c; }
function attachFX(scr) {
  const rd = scr.querySelector('.rd'), pager = scr.querySelector('.pager'), wcv = scr.querySelector('canvas.world'); if (!rd || !pager || !wcv) return;
  if (S.fam !== 'stardust') return;
  const W = 390, H = 844, dpr = Math.min(2, devicePixelRatio || 1);
  const mk = cls => { const c = h('canvas', {class: 'fxl ' + cls, width: W * dpr, height: H * dpr}); c.getContext('2d').scale(dpr, dpr); return c; };
  const back = mk('fxl--back'), front = mk('fxl--front'); wcv.after(back); pager.after(front);
  const bx = back.getContext('2d'), fx = front.getContext('2d');
  const light = getComputedStyle(ph()).getPropertyValue('--light').trim() === '1', col = light ? '70,72,96' : '255,248,232';
  /* owner rule (2026-12-05): the objects normally fall, like snow under gravity with air drag; when the words are
     scrolled, the moving text carries them upward like a gust of wind, which then dies away and they fall again. */
  const xmas = S.pal === 'xmas', r = rng(13), N = xmas ? 26 : 14;   /* 圣诞: a calm, sparse snowfall (owner 12-06: "the snow is a bit messy") */
  const flake = rad => { const s = Math.ceil(rad * 2 + 4), c = document.createElement('canvas'); c.width = c.height = s * 2; const x = c.getContext('2d'); x.scale(2, 2); const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, rad + 1); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.55, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); return c; };
  const P = Array.from({length: N}, () => { const z = .2 + r() * .8; return {x: r() * W, y: r() * H, z, vy: 12 + z * 22, vx: 0, ph: r() * 6.28, rot: r() * 6.28, vr: (r() < .5 ? -1 : 1) * (.2 + r() * .6), spr: xmas ? flake(.6 + z * 1.5) : dotSprite(.7 + z * 1.9, col)}; });
  let lastTop = rd.scrollTop, last = performance.now(), wind = 0;
  const loop = now => {
    if (!scr.isConnected) return;
    const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;
    const dTop = rd.scrollTop - lastTop; lastTop = rd.scrollTop;
    /* scrolling down moves the words up: that motion becomes an upward gust; it decays in about half a second */
    wind += -dTop * (xmas ? 3.5 : 9); wind *= Math.pow(.02, dt);
    bx.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H);
    for (const p of P) {
      const term = xmas ? 6 + p.z * 10 : 10 + p.z * 26, g = 40;                       /* terminal fall speed; nearer objects fall faster */
      p.vy += (g - (p.vy / term) * g) * dt + wind * (.35 + p.z * .8) * dt;   /* gravity against drag, plus the gust */
      p.vx += (Math.sin(t * (xmas ? .5 : .6) + p.ph) * (xmas ? 6 : 6) + GR.x * 14 - p.vx * .8) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y > H + 16) { p.y = -16; p.x = r() * W; p.vy = term * .6; } if (p.y < -40) { p.y = H + 14; p.x = r() * W; }
      if (p.x < -16) p.x = W + 16; if (p.x > W + 16) p.x = -16;
      const ctx = p.z > .8 && !xmas ? fx : bx; ctx.globalAlpha = xmas ? .22 + p.z * .38 : .35 + p.z * .5;   /* 圣诞: every flake behind the words */
      const w = p.spr.width / 2; ctx.drawImage(p.spr, p.x - w / 2, p.y - w / 2, w, w);
    }
    bx.globalAlpha = fx.globalAlpha = 1;
    requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
const _openChapterFX = openChapter;
openChapter = function () { _openChapterFX.apply(this, arguments); try { attachFX(SCR); } catch (e) { console.warn(e); } };

/* ===== cards: tilt toward the finger with a moving sheen, press in, spring back; drop in as they enter ===== */
const TILTABLE = '.nx,.opt,.pov__tab,.rcard,.clue2,.op__end,.endc,.pick__go,.gate__go,.sbtn2.pri';
let tiltEl = null;
/* (cursor tilt + sheen removed: no click / touch effects) */
function release(el) { el.classList.remove('tilting', 'pressing'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); }
document.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest(TILTABLE); if (el) el.classList.add('pressing'); }, true);
document.addEventListener('pointerup', () => document.querySelectorAll('.pressing').forEach(el => el.classList.remove('pressing')), true);
document.addEventListener('pointerleave', () => { if (tiltEl) release(tiltEl); tiltEl = null; });
/* cards in the story drop in with a short 3D flip as they enter the screen */
const cardIO = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); cardIO.unobserve(en.target); } }), {threshold: .2});
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; (n.matches && n.matches('.nx,.endc,.pov') ? [n] : []).concat([...(n.querySelectorAll ? n.querySelectorAll('.nx,.endc,.pov') : [])]).forEach(c => { c.classList.add('enter'); cardIO.observe(c); }); }))).observe(document.body, {childList: true, subtree: true});
/* a correct answer bursts small theme particles out of the option */
function burstFrom() {}   /* sparks removed: the SweetAlert2 mark is the only right/wrong feedback */

/* chapter pictures react to how the phone is held (reference L3): the frame tilts a little in 3D and the picture
   shifts inside it the other way, like looking through a window. Only pictures on screen are touched. */
(function heroTilt() { let on = false;
  const loop = () => { if (!SCR || !SCR.isConnected) { on = false; return; } const rd = SCR.querySelector('.rd'); if (!rd) { on = false; return; }
    if (!(typeof RM !== 'undefined' && RM.matches)) { const pr = rd.getBoundingClientRect();
      SCR.querySelectorAll('.rd .hero').forEach(hr => { const r = hr.getBoundingClientRect(); if (r.bottom < pr.top || r.top > pr.bottom) return; const k = clamp(((r.top + r.height / 2) - (pr.top + pr.height / 2)) / pr.height, -1, 1);
        const rx = (GR.y * -5 + k * -3).toFixed(2), ry = (GR.x * 6).toFixed(2), img = hr.querySelector('img'); hr.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`; if (img) img.style.transform = `scale(1.08) translate(${(GR.x * -10).toFixed(1)}px,${(GR.y * -8 + k * 10).toFixed(1)}px)`; }); }
    requestAnimationFrame(loop); };
  const _oc = openChapter; openChapter = function () { _oc.apply(this, arguments); if (!on) { on = true; requestAnimationFrame(loop); } }; })();
/* on a computer the pointer stands in for tilt, gently */
addEventListener('pointermove', e => { if (window.DeviceOrientationEvent && TILT.__fromDevice) return; const p = ph && ph(); if (!p) return; const r = p.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right) return; TILT.x = clamp(((e.clientX - r.left) / r.width - .5) * 1.2, -.6, .6); TILT.y = clamp(((e.clientY - r.top) / r.height - .5) * 1.2, -.6, .6); }, {passive: true});
addEventListener('deviceorientation', () => { TILT.__fromDevice = true; }, {once: true});
