/* ===== World: the look is a place you move through; swipe = travel ===== */
const TILT = {x: 0, y: 0};
addEventListener('pointermove', e => { TILT.x = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); TILT.y = clamp(e.clientY / innerHeight * 2 - 1, -1, 1); });
addEventListener('deviceorientation', e => { if (e.gamma == null) return; TILT.x = clamp(e.gamma / 30, -1, 1); TILT.y = clamp((e.beta - 45) / 30, -1, 1); });
const IMGS = {};
function loadImg(src) { if (!src) return Promise.resolve(null); if (IMGS[src]) return IMGS[src]; IMGS[src] = new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; }); return IMGS[src]; }
function cover(ctx, img, W, H, s) { const k = Math.max(W / img.width, H / img.height) * (s || 1); const w = img.width * k, hh = img.height * k; ctx.drawImage(img, (W - w) / 2, (H - hh) / 2, w, hh); }

const CAT = [[.40, .17], [.43, .09], [.47, .155], [.53, .155], [.57, .09], [.60, .17], [.585, .245], [.50, .275], [.415, .245], [.36, .33], [.30, .37], [.27, .43]];

class World {
  constructor(cv, fam, o) {
    this.cv = cv; this.fam = fam; this.o = o || {}; this.p = 0; this.v = 0; this.t = 0; this.tr = 0; this.trMax = 1; this.trShow = 0; this.run = false;
    this.dpr = Math.min(1.5, devicePixelRatio || 1); this.W = 390; this.H = 844; this.r = rng(7);
    this.ctx = cv.getContext('2d'); this.resize();
    this.init();
    loadImg(this.o.img).then(i => { this.img = i; this.prep(); });
  }
  resize() { const b = this.cv.getBoundingClientRect(); const fit = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fit')) || 1;
    this.W = Math.round(b.width / fit) || 390; this.H = Math.round(b.height / fit) || 844;
    this.cv.width = this.W * this.dpr; this.cv.height = this.H * this.dpr; this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }
  set(p, v) { this.p = p; this.v = clamp(v || 0, -80, 80); }
  trace(n, max) { this.tr = n; this.trMax = Math.max(1, max); }
  start() { if (this.run) return; this.run = true; const loop = ts => { if (!this.run) return; if (!this.cv.isConnected) { this.run = false; return; } this.t = ts / 1000; this.trShow = lerp(this.trShow, this.tr, .04); this.draw(); this.v *= .92; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  stop() { this.run = false; }
  init() {
    const r = this.r, W = this.W, H = this.H;
    if (this.fam === 'stardust') {
      this.stars = Array.from({length: 280}, () => ({x: r() * 2 - 1, y: r() * 2 - 1, z: r() * .95 + .05}));
      this.blobs = Array.from({length: 4}, (_, i) => ({x: r(), y: r(), s: .5 + r() * .5, h: i * 40}));
    } else if (this.fam === 'survival') {
      this.rain = Array.from({length: 150}, () => ({x: r() * W * 1.3, y: r() * H, l: 10 + r() * 22, s: 9 + r() * 9}));
      this.beads = Array.from({length: 70}, () => ({x: r() * W, y: r() * H, rr: 1 + r() * 3.5, s: r() < .12 ? .2 + r() * .8 : 0}));
      this.flowers = Array.from({length: 46}, (_, i) => ({x: (i / 46) * W + r() * 14 - 7, h: 30 + r() * 120, c: ['#f3b0b8', '#f6d27a', '#e7eef0', '#c9a7e8', '#f28c6b'][i % 5], g: 0, sw: r() * 6.28, k: r()}));
    } else if (this.fam === 'cyber') {
      this.layers = [.18, .45, 1].map((f, li) => { const bs = []; let x = 0; while (x < 2600) { const w = 30 + r() * (li === 2 ? 90 : 60); bs.push({x, w, h: (li === 0 ? 260 : li === 1 ? 200 : 140) + r() * (li === 0 ? 280 : 220), seed: Math.floor(r() * 1e6), sign: li === 2 && r() < .35 ? ['罢工', '电表', '飞乐', '武夷', '168', '1984', '营业', '调解'][Math.floor(r() * 8)] : null, sc: r() < .5 ? '#ff3df2' : '#19f0ff'}); x += w + 4 + r() * 16; } return {f, bs, li}; });
      this.drops = Array.from({length: 90}, () => ({x: r() * W, y: r() * H, s: 8 + r() * 10}));
    } else {
      this.blobs = Array.from({length: 5}, () => ({x: r(), y: r(), s: .4 + r() * .6}));
    }
  }
  prep() {
    const W = this.W, H = this.H;
    if (this.fam === 'survival' && this.img) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.filter = 'blur(7px)'; cover(x, this.img, W, H, 1.06); this.bg = c; }
    if (this.fam === 'paper') { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const col = getComputedStyle(this.cv).getPropertyValue('--bg').trim() || '#ece5d3'; x.fillStyle = col; x.fillRect(0, 0, W, H);
      const r = rng(3); x.globalAlpha = .07; for (let i = 0; i < 900; i++) { x.strokeStyle = r() < .5 ? '#6b4f35' : '#fff'; x.lineWidth = .6; x.beginPath(); const a = r() * 6.28, l = 3 + r() * 10, px = r() * W, py = r() * H; x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
      x.globalAlpha = 1; const g = x.createRadialGradient(W / 2, H / 2, H * .2, W / 2, H / 2, H * .75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(80,50,20,.22)'); x.fillStyle = g; x.fillRect(0, 0, W, H); this.bg = c; }
  }
  draw() { const c = this.ctx; c.save(); this['d_' + this.fam](c); c.restore(); }

  d_stardust(c) {
    const W = this.W, H = this.H, t = this.t, p = this.p, mode = this.o.mode;
    c.fillStyle = '#05060f'; c.fillRect(0, 0, W, H);
    if (this.img && mode !== 'read') { c.globalAlpha = mode === 'final' ? .3 : .42; cover(c, this.img, W, H, 1.1 + p * .1); c.globalAlpha = 1; const dg = c.createLinearGradient(0, 0, 0, H); dg.addColorStop(0, 'rgba(5,6,15,.82)'); dg.addColorStop(.5, 'rgba(5,6,15,.55)'); dg.addColorStop(1, 'rgba(5,6,15,.9)'); c.fillStyle = dg; c.fillRect(0, 0, W, H); }
    const hue = 228 + p * 95 + Math.sin(t * .1) * 8;
    c.globalCompositeOperation = 'lighter';
    this.blobs.forEach((b, i) => { const x = (b.x + Math.sin(t * .05 + i) * .06 - TILT.x * .03) * W, y = ((b.y + p * .35 * (i % 2 ? 1 : -1) + 1) % 1.2 - .1) * H; const R = b.s * W * .9;
      const g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `hsla(${hue + b.h},75%,58%,.20)`); g.addColorStop(1, 'hsla(0,0%,0%,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); });
    const sp = .0016 + Math.abs(this.v) * .00035 + (mode === 'final' ? .0035 : 0);
    const cx = W / 2 + TILT.x * 18, cy = H * .46 + TILT.y * 14;
    this.stars.forEach(s => { const z0 = s.z; s.z -= sp; if (s.z < .03) { s.z = 1; s.x = this.r() * 2 - 1; s.y = this.r() * 2 - 1; return; }
      const x = cx + s.x / s.z * W * .5, y = cy + s.y / s.z * H * .5; if (x < -10 || x > W + 10 || y < -10 || y > H + 10) return;
      const a = clamp(1 - s.z, 0, 1), sz = a * 2.2 + .3;
      if (sp > .004) { const x0 = cx + s.x / z0 * W * .5, y0 = cy + s.y / z0 * H * .5; c.strokeStyle = `rgba(230,230,255,${a})`; c.lineWidth = sz * .6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke(); }
      c.fillStyle = `rgba(${240},${236},${255},${a})`; c.fillRect(x - sz / 2, y - sz / 2, sz, sz); });
    /* trace: a constellation that becomes the cat */
    const lit = Math.round(this.trShow / this.trMax * CAT.length * 100) / 100; const k = mode === 'final' ? 1 : .8;
    const pts = CAT.map(([x, y]) => [x * W + TILT.x * 6, (mode === 'read' ? y : y + .05) * H * k]);
    c.lineWidth = 1; for (let i = 1; i < pts.length; i++) { const on = i < lit; c.strokeStyle = on ? 'rgba(255,207,122,.75)' : 'rgba(255,255,255,.06)'; c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke(); }
    if (lit >= 8) { c.strokeStyle = 'rgba(255,207,122,.75)'; c.beginPath(); c.moveTo(...pts[8]); c.lineTo(...pts[0]); c.stroke(); }
    pts.forEach(([x, y], i) => { const on = i < lit; const tw = .7 + Math.sin(t * 2 + i) * .3; c.fillStyle = on ? `rgba(255,214,140,${tw})` : 'rgba(255,255,255,.18)'; c.beginPath(); c.arc(x, y, on ? 2.6 : 1.4, 0, 6.28); c.fill();
      if (on) { const g = c.createRadialGradient(x, y, 0, x, y, 14); g.addColorStop(0, 'rgba(255,207,122,.45)'); g.addColorStop(1, 'rgba(255,207,122,0)'); c.fillStyle = g; c.fillRect(x - 14, y - 14, 28, 28); } });
    c.globalCompositeOperation = 'source-over';
  }

  d_survival(c) {
    const W = this.W, H = this.H, t = this.t, mode = this.o.mode;
    c.fillStyle = '#0c1317'; c.fillRect(0, 0, W, H);
    if (this.bg) { c.save(); c.translate(TILT.x * -8, TILT.y * -6 - this.p * 30); c.drawImage(this.bg, -10, -10, W + 20, H + 50); c.restore(); }
    const colr = clamp(this.trShow / this.trMax, 0, 1);
    c.globalCompositeOperation = 'saturation'; c.fillStyle = `rgba(128,128,128,${(1 - colr) * .85})`; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
    const tod = (S && (S.g.look.times || [])[this.o.chapter || 0]) || 'noon';
    c.fillStyle = tod === 'night' ? 'rgba(6,12,24,.62)' : tod === 'dusk' ? 'rgba(70,30,8,.45)' : 'rgba(8,16,20,.46)'; c.fillRect(0, 0, W, H);
    /* garden behind the glass grows with your answers */
    const n = Math.round(colr * this.flowers.length) || (mode === 'final' ? this.flowers.length : 0);
    const mg = c.createLinearGradient(0, H * .78, 0, H); mg.addColorStop(0, 'rgba(60,110,70,0)'); mg.addColorStop(1, `rgba(60,110,70,${.15 + colr * .5})`); c.fillStyle = mg; c.fillRect(0, H * .7, W, H * .3);
    this.flowers.forEach((f, i) => { const on = i < n; f.g = lerp(f.g, on ? 1 : 0, .02); if (f.g < .02) return; const base = H + 4, top = base - f.h * f.g, sw = Math.sin(t * 1.2 + f.sw) * 4 * f.g;
      c.strokeStyle = 'rgba(70,120,80,.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(f.x, base); c.quadraticCurveTo(f.x + sw, (base + top) / 2, f.x + sw * 1.5, top); c.stroke();
      if (f.g > .6) { const a = (f.g - .6) / .4, R = 5 + f.k * 5; c.fillStyle = f.c; c.globalAlpha = a; for (let k = 0; k < 5; k++) { const an = k * 1.256 + t * .2; c.beginPath(); c.ellipse(f.x + sw * 1.5 + Math.cos(an) * R * .7, top + Math.sin(an) * R * .7, R * .55, R * .32, an, 0, 6.28); c.fill(); } c.fillStyle = '#f6c453'; c.beginPath(); c.arc(f.x + sw * 1.5, top, R * .3, 0, 6.28); c.fill(); c.globalAlpha = 1; } });
    /* rain outside */
    const sp = 1 + Math.abs(this.v) * .05; c.strokeStyle = 'rgba(200,220,230,.28)'; c.lineWidth = 1; c.beginPath();
    this.rain.forEach(d => { d.y += d.s * sp; d.x -= d.s * .25 * sp; if (d.y > H) { d.y = -20; d.x = Math.random() * W * 1.3; } c.moveTo(d.x, d.y); c.lineTo(d.x + d.l * .25, d.y - d.l); }); c.stroke();
    /* fog on the glass, thicker at the edges */
    const fg = c.createRadialGradient(W / 2, H * .5, H * .15, W / 2, H * .5, H * .7); fg.addColorStop(0, 'rgba(200,215,215,.02)'); fg.addColorStop(1, 'rgba(200,215,215,.16)'); c.fillStyle = fg; c.fillRect(0, 0, W, H);
    /* beads on the glass; some slide */
    this.beads.forEach(b => { if (b.s) { b.y += b.s; if (b.y > H + 10) { b.y = -10; b.x = Math.random() * W; } }
      c.fillStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.arc(b.x, b.y, b.rr, 0, 6.28); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(b.x - b.rr * .3, b.y - b.rr * .35, b.rr * .3, 0, 6.28); c.fill();
      if (b.s) { c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = b.rr * .8; c.beginPath(); c.moveTo(b.x, b.y - 4); c.lineTo(b.x, b.y - 40); c.stroke(); } });
  }

  d_cyber(c) {
    const W = this.W, H = this.H, t = this.t, p = this.p;
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#07040f'); g.addColorStop(.55, '#170a2c'); g.addColorStop(1, '#05050a'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const hz = c.createRadialGradient(W * .5, H * .62, 10, W * .5, H * .62, W * .9); hz.addColorStop(0, 'rgba(255,61,242,.22)'); hz.addColorStop(1, 'rgba(255,61,242,0)'); c.fillStyle = hz; c.fillRect(0, 0, W, H);
    const lit = .1 + clamp(this.trShow / this.trMax, 0, 1) * .62 + (this.o.mode === 'final' ? .25 : 0);
    const travel = p * 1400 + t * 14 + this.vAcc();
    this.layers.forEach(L => { const off = (travel * L.f) % 2200; const ground = H * (L.li === 0 ? .62 : L.li === 1 ? .7 : .8);
      L.bs.forEach(b => { const x = b.x - off; if (x > W + 10 || x + b.w < -10) return;
        const y = ground - b.h; c.fillStyle = L.li === 0 ? '#0d0a1e' : L.li === 1 ? '#0a0818' : '#06060f'; c.fillRect(x, y, b.w, b.h + H);
        const rr = rng(b.seed); const ww = L.li === 2 ? 5 : 3, gap = L.li === 2 ? 9 : 6;
        for (let yy = y + 8; yy < ground + 60; yy += gap) for (let xx = x + 5; xx < x + b.w - 5; xx += gap) { const v = rr(); if (v < lit) { c.fillStyle = v < lit * .3 ? 'rgba(25,240,255,.8)' : v < lit * .5 ? 'rgba(255,61,242,.65)' : 'rgba(255,225,77,.7)'; c.fillRect(xx, yy, ww, ww * .8); } }
        if (b.sign) { c.save(); c.font = '700 18px "ZCOOL QingKe HuangYou",sans-serif'; c.textAlign = 'center'; const on = Math.sin(t * 9 + b.seed) > -.85;
          c.shadowColor = b.sc; c.shadowBlur = on ? 14 : 0; c.fillStyle = on ? b.sc : 'rgba(80,80,90,.6)'; [...b.sign].forEach((ch, i) => c.fillText(ch, x + b.w / 2, y + 30 + i * 22)); c.restore(); } }); });
    c.strokeStyle = 'rgba(25,240,255,.25)'; c.lineWidth = 1; c.beginPath(); this.drops.forEach(d => { d.y += d.s; d.x -= 2; if (d.y > H) { d.y = -10; d.x = Math.random() * W + 40; } c.moveTo(d.x, d.y); c.lineTo(d.x + 3, d.y - 14); }); c.stroke();
    if (Math.abs(this.v) > 6) { const x = (t * 2400) % (W + 300) - 150; c.fillStyle = 'rgba(0,0,0,.85)'; c.fillRect(W - x, 0, 26, H); }
    const fl = c.createLinearGradient(0, H * .82, 0, H); fl.addColorStop(0, 'rgba(25,240,255,0)'); fl.addColorStop(1, 'rgba(25,240,255,.12)'); c.fillStyle = fl; c.fillRect(0, H * .82, W, H * .18);
  }
  vAcc() { this._va = (this._va || 0) + this.v * 3; return this._va; }

  d_paper(c) {
    const W = this.W, H = this.H, t = this.t, p = this.p;
    if (this.bg) c.drawImage(this.bg, 0, 0); else { c.fillStyle = '#ece5d3'; c.fillRect(0, 0, W, H); }
    const ink = this.ink || (this.ink = getComputedStyle(this.cv).getPropertyValue('--acc2').trim() || '#2e4a70');
    c.globalCompositeOperation = 'multiply';
    this.blobs.forEach((b, i) => { const x = (b.x + Math.sin(t * .07 + i) * .05) * W, y = ((b.y - p * .6 + 2) % 1.3 - .15) * H, R = b.s * W * .55; const g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, ink + '22'); g.addColorStop(1, ink + '00'); c.fillStyle = g; c.fillRect(0, 0, W, H); });
    if (this.img && this.o.mode !== 'read') { c.globalAlpha = .28; c.filter = 'grayscale(1) sepia(.6) contrast(1.2)'; cover(c, this.img, W, H); c.filter = 'none'; c.globalAlpha = 1; }
    c.globalCompositeOperation = 'source-over';
    /* trace: the route inked down the margin as you read */
    const L = H * .82 * (this.o.mode === 'final' ? 1 : clamp(p * 1.05 + .04, 0, 1));
    c.strokeStyle = ink; c.globalAlpha = .55; c.lineWidth = 1.6; c.beginPath();
    for (let y = H * .09; y < H * .09 + L; y += 4) { const x = 14 + Math.sin(y * .03) * 3 + Math.sin(y * .011) * 4; y === H * .09 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke();
    c.globalAlpha = 1;
  }
}
