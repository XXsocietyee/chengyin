/* ===== World: the background is the main thing on screen; text sits on it =====
   stardust · a 3D universe: you travel through depth; few colours, real parallax and depth of field
   paper    · the page itself; paper colour follows the palette
   survival · a weather system (晴 / 雨 / 雷暴 / 沙尘暴 / 雾) seen through textured frosted glass; the chapter photo far behind
   cyber    · a city at a time of day (白天 / 阴天 / 黎明 / 黄昏 / 夜晚), layered with atmospheric depth */
const TILT = {x: 0, y: 0};
addEventListener('pointermove', e => { TILT.x = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); TILT.y = clamp(e.clientY / innerHeight * 2 - 1, -1, 1); });
const IMGS = {};
function loadImg(src) { if (!src) return Promise.resolve(null); if (IMGS[src]) return IMGS[src]; IMGS[src] = new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; }); return IMGS[src]; }
function cover(ctx, img, W, H, s, ox, oy) { const k = Math.max(W / img.width, H / img.height) * (s || 1); const w = img.width * k, hh = img.height * k; ctx.drawImage(img, (W - w) / 2 + (ox || 0), (H - hh) / 2 + (oy || 0), w, hh); }
function rgbOf(v, fb) { v = String(v || '').trim(); if (v.startsWith('#')) { const s = v.slice(1); const n = parseInt(s.length === 3 ? s.replace(/./g, c => c + c) : s, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; } const m = v.match(/\d+/g); return m ? m.slice(0, 3).map(Number) : fb || [10, 10, 10]; }
const WEATHER_OF = {yellow: 'clear', blue: 'snow', default: 'storm', red: 'sand', white: 'fog'};
const TIME_OF = {white: 'day', blue: 'cloudy', red: 'dawn', yellow: 'dusk', default: 'night'};
const SKY = {
  day: {top: [92, 150, 214], mid: [160, 196, 230], hor: [226, 232, 236], far: [150, 172, 196], mid2: [104, 124, 148], near: [60, 72, 88], win: 0, sun: [255, 250, 230, .6]},
  cloudy: {top: [128, 138, 150], mid: [160, 168, 176], hor: [196, 200, 204], far: [146, 152, 160], mid2: [108, 114, 122], near: [70, 74, 82], win: .05, sun: null},
  dawn: {top: [44, 52, 98], mid: [168, 120, 150], hor: [255, 186, 150], far: [120, 98, 128], mid2: [70, 60, 92], near: [34, 30, 52], win: .25, sun: [255, 200, 160, .9]},
  dusk: {top: [36, 30, 64], mid: [190, 92, 84], hor: [255, 166, 92], far: [118, 70, 76], mid2: [66, 40, 52], near: [30, 20, 28], win: .55, sun: [255, 170, 90, 1]},
  night: {top: [6, 8, 18], mid: [16, 18, 36], hor: [44, 38, 70], far: [24, 26, 44], mid2: [14, 15, 28], near: [7, 7, 14], win: .9, sun: null},
};

class World {
  constructor(cv, fam, o) {
    this.cv = cv; this.fam = fam; this.o = o || {}; this.p = 0; this.v = 0; this.t = 0; this.tr = 0; this.trMax = 1; this.trShow = 0; this.run = false; this.z = 0;
    this.dpr = Math.min(1.5, devicePixelRatio || 1); this.W = this.o.w || 390; this.H = this.o.h || 844; this.r = rng(7);
    this.ctx = cv.getContext('2d'); this.cv.width = this.W * this.dpr; this.cv.height = this.H * this.dpr; this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const host = this.o.host || ph(), cs = getComputedStyle(host);
    this.pal = host.dataset.pal || 'default';
    this.C = {bg: rgbOf(cs.getPropertyValue('--bg')), ink: rgbOf(cs.getPropertyValue('--ink')), acc: rgbOf(cs.getPropertyValue('--acc')), acc2: rgbOf(cs.getPropertyValue('--acc2')), light: cs.getPropertyValue('--light').trim() === '1'};
    this.weather = this.o.weather || WEATHER_OF[this.pal] || 'rain';
    this.time = TIME_OF[this.pal] || 'night';
    this.init(); this.prep();
    if (this.o.img && (fam === 'survival' || fam === 'cyber')) loadImg(this.o.img).then(i => { this.img = i; fam === 'cyber' ? this.prepCity() : this.prepImg(); });
  }
  set(p, v) { this.p = p; this.v = clamp(v || 0, -80, 80); }
  trace(n, max) { this.tr = n; this.trMax = Math.max(1, max); }
  start() { if (this.run) return; this.run = true; let last = 0; const loop = ts => { if (!this.run) return; if (!this.cv.isConnected && this._seen) { this.run = false; return; } if (this.cv.isConnected) this._seen = true; const dt = last ? Math.min(.05, (ts - last) / 1000) : .016; last = ts; this.t = ts / 1000; this.dt = dt; this.trShow = lerp(this.trShow, this.tr, .04); this.draw(); this.v *= .9; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  stop() { this.run = false; }
  rgba(c, a) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
  init() {
    const r = this.r, W = this.W, H = this.H;
    if (this.fam === 'stardust') {
      /* stars live in a 3D box; the camera flies forward */
      this.stars = Array.from({length: 220}, () => ({x: (r() - .5) * 3200, y: (r() - .5) * 3200, z: r() * 3000, b: Math.pow(r(), 3), tw: r() * 6.28, warm: r() < .08}));
      this.dust = Array.from({length: 26}, () => ({x: (r() - .5) * 900, y: (r() - .5) * 900, z: 40 + r() * 400}));
      this.shoot = null; this.nextShoot = 5;
    } else if (this.fam === 'survival') {
      this.rain = Array.from({length: 220}, () => ({x: r() * W * 1.4, y: r() * H, l: 14 + r() * 28, s: 14 + r() * 12, z: .3 + r() * .7}));
      this.drops = Array.from({length: 70}, () => ({x: r() * W, y: r() * H, rr: 1.4 + Math.pow(r(), 2) * 6, run: r() < .15, v: 0}));
      this.sand = Array.from({length: 260}, () => ({x: r() * W, y: r() * H, s: 2 + r() * 5, z: r()}));
      this.fog = Array.from({length: 8}, () => ({x: r() * W, y: H * (.2 + r() * .7), r: 160 + r() * 240, v: .1 + r() * .25}));
      this.flashAt = 3 + r() * 4; this.flashT = -9;
    } else if (this.fam === 'cyber') {
      this.layers = [.15, .35, .7].map((f, li) => { const bs = []; let x = -40; while (x < W + 900) { const w = (li === 2 ? 50 : li === 1 ? 34 : 22) + r() * (li === 2 ? 70 : 40); bs.push({x, w, h: H * (li === 0 ? .18 + r() * .22 : li === 1 ? .22 + r() * .26 : .16 + r() * .3), seed: Math.floor(r() * 1e6), roof: r()}); x += w + (li === 2 ? 6 : 3) + r() * 10; } return {f, li, bs}; });
      this.clouds = Array.from({length: 9}, () => ({x: r() * W * 1.6, y: H * (.04 + r() * .3), w: 160 + r() * 260, h: 30 + r() * 50, v: .04 + r() * .1}));
      this.lights = Array.from({length: 40}, () => ({x: r() * W, y: H * (.86 + r() * .12), v: (r() < .5 ? -1 : 1) * (.4 + r()), c: r() < .5}));
      this.birds = [];
    }
  }
  prep() {
    const W = this.W, H = this.H, C = this.C, r = rng(3);
    if (this.fam === 'stardust') {
      /* one desaturated, low-contrast nebula far away */
      const c = document.createElement('canvas'); c.width = W * 1.4; c.height = H * 1.4; const x = c.getContext('2d');
      const base = C.light ? [60, 66, 80] : [150, 160, 190];
      x.globalCompositeOperation = C.light ? 'multiply' : 'lighter';
      for (let i = 0; i < 40; i++) { const px = c.width * (.2 + r() * .6 + Math.sin(i) * .12), py = c.height * (.15 + r() * .7), rad = c.width * (.08 + r() * .3), al = .02 + r() * .03;
        const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, this.rgba(i % 5 ? base : C.acc, al)); g.addColorStop(1, this.rgba(base, 0)); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); }
      x.globalCompositeOperation = 'source-over'; this.neb = c;
    } else if (this.fam === 'paper') {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      x.fillStyle = this.rgba(C.bg, 1); x.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { const px = r() * W, py = r() * H, rad = 60 + r() * 180, g = x.createRadialGradient(px, py, 0, px, py, rad), d = (r() - .5) * .07; g.addColorStop(0, d > 0 ? `rgba(255,255,255,${d})` : `rgba(60,40,20,${-d})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
      for (let i = 0; i < 1400; i++) { const a = r() * 6.28, l = 3 + r() * 14, px = r() * W, py = r() * H; x.strokeStyle = r() < .5 ? `rgba(${C.light ? '90,70,40' : '255,255,255'},${.05 + r() * .06})` : `rgba(0,0,0,${.03 + r() * .04})`; x.lineWidth = .5 + r() * .5; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * .5 + r() * 2, py + Math.sin(a) * l * .5, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
      const id = x.getImageData(0, 0, W, H), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - .5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(id, 0, 0);
      const v = x.createRadialGradient(W / 2, H / 2, H * .25, W / 2, H / 2, H * .8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, C.light ? 'rgba(90,60,20,.2)' : 'rgba(0,0,0,.4)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
      this.bgc = c;
    } else if (this.fam === 'survival') {
      /* the glass itself: a fine reeded / dotted texture with a frosted edge, like the reference */
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      for (let yy = 0; yy < H; yy += 3) for (let xx = 0; xx < W; xx += 3) { const n = r(); x.fillStyle = `rgba(255,255,255,${.02 + n * .035})`; x.fillRect(xx, yy, 2, 2); x.fillStyle = `rgba(0,0,0,${.015 + n * .02})`; x.fillRect(xx + 2, yy + 2, 1, 1); }
      const fr = x.createRadialGradient(W / 2, H * .45, H * .18, W / 2, H * .45, H * .78); fr.addColorStop(0, 'rgba(235,242,245,0)'); fr.addColorStop(1, 'rgba(235,242,245,.22)'); x.fillStyle = fr; x.fillRect(0, 0, W, H);
      const sp = x.createLinearGradient(0, 0, W, H); sp.addColorStop(0, 'rgba(255,255,255,.10)'); sp.addColorStop(.35, 'rgba(255,255,255,0)'); sp.addColorStop(.7, 'rgba(255,255,255,0)'); sp.addColorStop(1, 'rgba(255,255,255,.06)'); x.fillStyle = sp; x.fillRect(0, 0, W, H);
      this.glass = c;
    } else if (this.fam === 'cyber') {
      this.sky = SKY[this.time];
      /* each skyline layer painted once with windows; the far ones hazed toward the horizon colour */
      this.layerCv = this.layers.map(L => { const c = document.createElement('canvas'); c.width = W + 900; c.height = H; const x = c.getContext('2d'); const col = [this.sky.far, this.sky.mid2, this.sky.near][L.li], ground = H * (L.li === 0 ? .64 : L.li === 1 ? .72 : .84);
        L.bs.forEach(b => { const rr = rng(b.seed), top = ground - b.h, X = b.x + 40; x.fillStyle = this.rgba(col, 1); x.fillRect(X, top, b.w, H - top);
          if (b.roof > .7) x.fillRect(X + b.w * .4, top - 14 - b.roof * 20, b.w * .08 + 1, 14 + b.roof * 20);
          if (b.roof < .2) { x.beginPath(); x.moveTo(X, top); x.lineTo(X + b.w / 2, top - b.w * .25); x.lineTo(X + b.w, top); x.fill(); }
          const step = L.li === 2 ? 7 : L.li === 1 ? 5 : 4; for (let yy = top + 6; yy < ground + 4; yy += step) for (let xx = X + 3; xx < X + b.w - 3; xx += step) { const on = rr(); if (on < this.sky.win * .55) { x.fillStyle = on < this.sky.win * .1 ? 'rgba(255,236,190,.95)' : 'rgba(255,214,150,.7)'; x.fillRect(xx, yy, step * .5, step * .45); } else if (this.time === 'day' || this.time === 'cloudy') { if (on > .7) { x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(xx, yy, step * .5, step * .45); } } } });
        return c; });
    }
  }
  prepImg() { const W = this.W, H = this.H; const far = document.createElement('canvas'); far.width = W + 60; far.height = H + 80; const x = far.getContext('2d'); x.filter = 'blur(7px) saturate(.9)'; cover(x, this.img, W + 60, H + 80, 1.05); this.far = far;
    const near = document.createElement('canvas'); near.width = W + 60; near.height = H + 80; const y = near.getContext('2d'); y.filter = 'blur(2px) saturate(1.05) contrast(1.05)'; cover(y, this.img, W + 60, H + 80, 1.1); this.near = near; }
  draw() { const c = this.ctx; c.save(); this['d_' + this.fam](c); c.restore(); }

  d_stardust(c) {
    const W = this.W, H = this.H, t = this.t, C = this.C, dt = this.dt || .016;
    c.fillStyle = this.rgba(C.bg, 1); c.fillRect(0, 0, W, H);
    /* camera: slow forward drift; reading pushes you deeper; tilt looks around */
    const speed = 60 + Math.abs(this.v) * 40 + (this.o.mode === 'final' ? 220 : 0);
    this.z += speed * dt; const camX = GR.x * 150, camY = GR.y * 100 - this.p * 120, F = 300;
    if (this.neb) { c.save(); c.globalAlpha = .9; c.translate(W / 2 - camX * .05, H / 2 - camY * .05); c.rotate(t * .004); c.drawImage(this.neb, -W * .7, -H * .7, W * 1.4, H * 1.4); c.restore(); }
    const star = C.light ? [30, 34, 48] : [235, 240, 255], warm = C.light ? [80, 60, 30] : [255, 228, 196];
    if (!this._sc) { this._sc = Array.from({length: 16}, (_, i) => this.rgba(star, (i / 15).toFixed(2))); this._wc = Array.from({length: 16}, (_, i) => this.rgba(warm, (i / 15).toFixed(2))); }
    for (const s of this.stars) {
      let z = (s.z - this.z) % 3000; if (z < 0) z += 3000; z += 1;
      const x = (s.x - camX) / z * F + W / 2, y = (s.y - camY) / z * F + H / 2; if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      const near = 1 - z / 3000, size = .35 + near * near * 3.2 + s.b * 1.1, a = clamp(.18 + near * 1.2, 0, 1) * (.6 + .4 * Math.sin(t * 1.3 + s.tw)) * (.6 + s.b * .4);
      c.fillStyle = (s.warm ? this._wc : this._sc)[Math.min(15, Math.round(a * 15))];
      if (size > 1.6) { const sz = Math.min(size, 2.4); c.fillStyle = this.rgba(s.warm ? warm : star, a); c.beginPath(); c.arc(x, y, sz * .55, 0, 6.29); c.fill(); }
      else { c.beginPath(); c.arc(x, y, size, 0, 6.29); c.fill(); }
    }
    if (!this.shoot && t > this.nextShoot) { this.shoot = {x: W * (.3 + Math.random() * .7), y: H * Math.random() * .45, t0: t}; this.nextShoot = t + 8 + Math.random() * 10; }
    if (this.shoot) { const s = this.shoot, k = (t - s.t0) / 1.1; if (k > 1 || k < 0) this.shoot = null; else { const x = s.x - k * 260, y = s.y + k * 130, g = c.createLinearGradient(x, y, x + 120, y - 60); g.addColorStop(0, this.rgba(star, .85 * (1 - k))); g.addColorStop(1, this.rgba(star, 0)); c.strokeStyle = g; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 120, y - 60); c.stroke(); } }
  }

  d_paper(c) { const W = this.W, H = this.H; if (this.bgc) { c.fillStyle = this.rgba(this.C.bg, 1); c.fillRect(0, 0, W, H); c.drawImage(this.bgc, GR.x * -5, GR.y * -5); c.fillStyle = `rgba(0,0,0,${.05 + Math.abs(GR.x) * .05})`; c.fillRect(GR.x > 0 ? 0 : W - 6, 0, 6, H); } else { c.fillStyle = this.rgba(this.C.bg, 1); c.fillRect(0, 0, W, H); } }

  d_survival(c0) {
    /* what is behind the glass is drawn at half size into CPU-backed canvases (cheap to upload as textures);
       the glass itself is a WebGL canvas shown directly on top of this one, redrawn at most 30 times a second */
    if (!this.sc) { const mk = () => { const c = document.createElement('canvas'); c.width = this.W / 2; c.height = this.H / 2; c.getContext('2d', {willReadFrequently: true}).scale(.5, .5); return c; };
      this.sc = mk(); this.nc = mk(); this.gg = new GlassGL(this.W, this.H); this.gacc = 1;
      if (this.gg.ok) { this.gg.cv.className = this.cv.className + ' world--gl'; this.gg.cv.setAttribute('aria-hidden', 'true'); }
      const r = rng(31); this.leaves = Array.from({length: 26}, () => ({x: r() * this.W, y: r() * this.H, s: 6 + r() * 13, v: 90 + r() * 160, ph: r() * 6.28, rot: r() * 6.28}));
      this.flakes = Array.from({length: 220}, () => ({x: r() * this.W, y: r() * this.H, z: r(), ph: r() * 6.28})); }
    if (this.gg.ok) { if (!this.gg.cv.isConnected && this.cv.parentNode) this.cv.after(this.gg.cv);
      this.gacc += this.dt || .016; if (this.gacc < 1 / 31) return; }
    const c = this.gg.ok ? this.sc.getContext('2d') : c0; const nx = this.gg.ok ? this.nc.getContext('2d') : c0; if (this.gg.ok) nx.clearRect(0, 0, this.W, this.H);
    const W = this.W, H = this.H, t = this.t, wx = this.weather, dt = this.gg.ok ? Math.min(.1, this.gacc) : (this.dt || .016);
    c.fillStyle = '#20262a'; c.fillRect(0, 0, W, H);
    /* behind the glass: the place. Wind sways it on a clear day */
    const sway = wx === 'clear' ? Math.sin(t * .7) * 6 + Math.sin(t * 1.9) * 2 : wx === 'sand' ? Math.sin(t * 1.3) * 4 : 0;
    const ox = GR.x * -28 - 30 + sway, oy = GR.y * -22 - 40 - this.p * 40;
    if (this.near) c.drawImage(this.gg.ok ? this.near : this.far, ox, oy);
    /* light of the weather */
    const tone = {clear: 'rgba(255,214,150,.14)', snow: 'rgba(160,185,215,.22)', storm: 'rgba(3,6,18,.82)', sand: 'rgba(150,96,40,.45)', fog: 'rgba(210,218,222,.42)'}[wx];
    c.fillStyle = tone; c.fillRect(0, 0, W, H);
    /* a reading bed: light text needs the scene behind the glass held down (fog, with dark text, is lifted instead) */
    c.fillStyle = {clear: 'rgba(18,12,4,.4)', snow: 'rgba(12,22,40,.48)', sand: 'rgba(30,16,6,.36)', fog: 'rgba(236,240,243,.46)'}[wx] || 'rgba(0,0,0,0)'; c.fillRect(0, 0, W, H);
    if (wx === 'clear') { const g = c.createRadialGradient(W * .82, H * .08, 0, W * .82, H * .08, W * .9); g.addColorStop(0, 'rgba(255,240,200,.55)'); g.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      /* wind: leaf shadows and blown leaves race past behind the glass, dappled light breathing */
      for (let i = 0; i < 5; i++) { const x = (i * 97 + t * 40) % (W + 200) - 100, y = H * (.15 + (i * .17) % .7); const g2 = c.createRadialGradient(x, y, 0, x, y, 90); g2.addColorStop(0, `rgba(255,236,190,${.08 + .06 * Math.sin(t * 2 + i)})`); g2.addColorStop(1, 'rgba(255,236,190,0)'); c.fillStyle = g2; c.fillRect(x - 90, y - 90, 180, 180); }
      nx.fillStyle = 'rgba(46,58,30,.92)'; this.leaves.forEach(l => { const c = nx; l.x += l.v * dt; l.y += Math.sin(t * 3 + l.ph) * 40 * dt + 18 * dt; l.rot += dt * 6; if (l.x > W + 20) { l.x = -20; l.y = Math.random() * H; } if (l.y > H + 10) l.y = -10;
        c.save(); c.translate(l.x, l.y); c.rotate(l.rot); c.scale(1, Math.abs(Math.cos(l.rot * .7)) * .6 + .2); c.beginPath(); c.ellipse(0, 0, l.s, l.s * .45, 0, 0, 6.29); c.fill(); c.restore(); }); }
    if (wx === 'snow') this.flakes.forEach(f => { f.y += (14 + f.z * 50) * dt; f.x += Math.sin(t * .8 + f.ph) * 14 * dt * (.4 + f.z); if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
      const cc = f.z > .82 ? nx : c; cc.fillStyle = `rgba(255,255,255,${.35 + f.z * .55})`; cc.beginPath(); cc.arc(f.x, f.y, f.z > .82 ? 2.5 + (f.z - .82) * 22 : .6 + f.z * 2.6, 0, 6.29); cc.fill(); });
    /* thunderstorm at night: heavy slanted rain, lightning with a real bolt */
    if (wx === 'storm') {
      if (t > this.flashAt) { this.flashT = t; this.flashAt = t + 3 + Math.random() * 5; const r = Math.random; let x = W * (.2 + r() * .6), y = 0; this.bolt = [[x, y]]; while (y < H * .7) { y += 18 + r() * 30; x += (r() - .5) * 46; this.bolt.push([x, y]); } }
      const fl = t - this.flashT;
      if (fl < .55) { const k = fl < .06 ? 1 : fl < .12 ? .25 : fl < .2 ? .85 : .7 * (1 - fl / .55); c.fillStyle = `rgba(200,214,255,${.5 * k})`; c.fillRect(0, 0, W, H);
        if (this.bolt && fl < .25) { c.save(); c.strokeStyle = `rgba(240,245,255,${k})`; c.shadowColor = 'rgba(180,200,255,1)'; c.shadowBlur = 24; c.lineWidth = 2.2; c.beginPath(); this.bolt.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); c.restore(); } }
      this.rain.forEach(d => { d.y += d.s * d.z * 90 * dt; d.x -= d.s * .4 * d.z * 90 * dt; if (d.y > H + 20) { d.y = -30; d.x = Math.random() * W * 1.4; }
        c.strokeStyle = `rgba(200,215,235,${.14 + d.z * .22})`; c.lineWidth = d.z * 1.3; c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(d.x + d.l * .4, d.y - d.l * d.z * 1.3); c.stroke(); });
    }
    if (wx === 'sand') this.sand.forEach(p => { p.x += (3 + p.z * 6) * 60 * dt * .4; p.y += Math.sin(t * 2 + p.x * .02) * .4; if (p.x > W + 10) { p.x = -10; p.y = Math.random() * H; } c.fillStyle = `rgba(214,170,110,${.15 + p.z * .35})`; c.fillRect(p.x, p.y, p.s * (1 + p.z * 3), 1 + p.z); });
    if (wx === 'fog' || wx === 'sand') this.fog.forEach(f => { f.x += f.v * 60 * dt * (wx === 'sand' ? 3 : 1); if (f.x - f.r > W) f.x = -f.r; const col = wx === 'sand' ? '200,150,90' : '220,228,232'; const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r); g.addColorStop(0, `rgba(${col},.35)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); });
    if (this.gg.ok) {
      /* each weather has its own glass */
      const G = {clear: {wet: 0, frost: .25, reed: 0}, snow: {wet: 0, frost: .7, crys: 1, reed: .1}, storm: {wet: 1.4, frost: .45, reed: .08, dark: .18}, sand: {wet: 0, frost: .6, dust: 1, reed: .22}, fog: {wet: .4, frost: 1.3, reed: .28}}[wx] || {};
      /* frost whitens the scene; a veil in the shader holds it down again so light text stays readable */
      const veil = {clear: [.055, .04, .024, .42], snow: [.03, .063, .118, .44], sand: [.094, .047, .016, .47], storm: [.016, .024, .047, .26], fog: [.94, .953, .965, .3]}[wx];
      this.gg.render(this.sc, this.gacc, {...G, dy: this.sv || 0, veil, scroll: this.top || 0}, this.nc); this.sv = 0; this.gacc = 0;
      return;
    }
  }

  /* 城市: the chapter's real street photo, graded to the time of day; night adds lens bokeh of the city lights */
  prepCity() { const W = this.W, H = this.H, tm = this.time; const c = document.createElement('canvas'); c.width = W + 80; c.height = H + 100; const x = c.getContext('2d');
    x.filter = {day: 'saturate(1.05) brightness(1.04) contrast(1.02)', cloudy: 'saturate(.55) brightness(.9) contrast(.92)', dawn: 'saturate(.85) brightness(.92) hue-rotate(-8deg)', dusk: 'saturate(1.15) brightness(.82) sepia(.25)', night: 'saturate(.8) brightness(.38) contrast(1.15)'}[tm];
    cover(x, this.img, W + 80, H + 100, 1.06); x.filter = 'none';
    const g = x.createLinearGradient(0, 0, 0, c.height); const G = {day: [[150, 190, 235, .18], [255, 255, 255, 0]], cloudy: [[150, 158, 168, .35], [120, 126, 134, .2]], dawn: [[60, 70, 140, .35], [255, 170, 150, .3]], dusk: [[70, 40, 90, .35], [255, 140, 60, .35]], night: [[8, 14, 40, .45], [20, 24, 60, .25]]}[tm];
    g.addColorStop(0, `rgba(${G[0]})`); g.addColorStop(1, `rgba(${G[1]})`); x.globalCompositeOperation = tm === 'day' ? 'soft-light' : 'source-over'; x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over';
    this.city = c;
    const r = rng(41); this.bokeh = Array.from({length: 0}, () => ({x: r() * W, y: H * (.35 + r() * .6), r: 8 + Math.pow(r(), 2) * 34, c: [[255, 196, 120], [255, 120, 90], [140, 190, 255], [255, 236, 200]][(r() * 4) | 0], ph: r() * 6.28, v: (r() - .5) * 8}));
  }
  d_cyber(c) {
    const W = this.W, H = this.H, t = this.t, dt = this.dt || .016, tm = this.time;
    c.fillStyle = '#0b0d14'; c.fillRect(0, 0, W, H);
    if (!this.city) return;
    /* slow push-in as you read; tilt is parallax */
    const k = 1 + this.p * .06 + Math.sin(t * .05) * .01; c.save(); c.translate(W / 2, H / 2); c.scale(k, k); scrollSurface(c, this.city, -W / 2 - 40 - GR.x * 22, -H / 2 - 50 - GR.y * 18, (this.top || 0) * .92, H / 2 + 60); c.restore();
    /* atmosphere: drifting haze band, and the city's lights out of focus */
    const hz = c.createLinearGradient(0, H * .45, 0, H); hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(1, tm === 'night' ? 'rgba(30,40,80,.25)' : tm === 'cloudy' ? 'rgba(200,205,210,.28)' : 'rgba(255,240,220,.12)'); c.fillStyle = hz; c.fillRect(0, H * .45, W, H * .55);
    if (this.bokeh.length) { c.save(); c.globalCompositeOperation = 'lighter';
      this.bokeh.forEach(b => { b.x += b.v * dt; if (b.x < -40) b.x = W + 40; if (b.x > W + 40) b.x = -40; const a = (.08 + .06 * Math.sin(t * .9 + b.ph)) * (tm === 'night' ? 1 : .6); const x = b.x - GR.x * 30, y = b.y - GR.y * 20;
        const g = c.createRadialGradient(x, y, b.r * .6, x, y, b.r); g.addColorStop(0, `rgba(${b.c},${a})`); g.addColorStop(.85, `rgba(${b.c},${a * 1.4})`); g.addColorStop(1, `rgba(${b.c},0)`); c.fillStyle = g; c.beginPath(); c.arc(x, y, b.r, 0, 6.29); c.fill(); });
      c.restore(); }
    /* a vignette like a real lens */
    const v = c.createRadialGradient(W / 2, H * .45, H * .2, W / 2, H * .5, H * .75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
    /* text needs a calm bed: darken behind the reading column */
    c.fillStyle = tm === 'day' || tm === 'cloudy' ? 'rgba(4,6,12,.5)' : 'rgba(4,6,12,.36)'; c.fillRect(0, 0, W, H);
  }
}
