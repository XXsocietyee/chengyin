/* ===== 末世 weather, rebuilt after Apple's own weather backgrounds (Weather app + Lock Screen "Weather" wallpaper;
   references saved in tools/refs/apple-weather). Apple's rules, followed here:
   - always a vertical gradient in one desaturated hue family (clear skies lighten toward the bottom; rain, snow and
     haze darken: pale cloud on top, dark below); never pure black;
   - soft volumetric cloud confined to the top 30–40 %, the lower half calm so text sits on plain colour;
   - precipitation thin and low-opacity, in depth layers (many small sharp, few large soft); it never hides text;
   - the sun is overexposed bloom with faint flare ghosts, never a drawn disc;
   - lightning is a brief whole-frame brightening plus one bolt, then dark again.
   Apple shows clear, cloudy, rain, thunderstorm, snow and haze — no sandstorm and no fog — so 沙尘暴 became 雨 and
   雾 is drawn as Apple's haze. The scene sits behind the glass (glass.js), which adds drops, frost and the pane. ===== */
WEATHER_OF.red = 'rain';
if (typeof PAL_LABELS !== 'undefined' && PAL_LABELS.survival) PAL_LABELS.survival.red = '雨';
const WX = {
  clear: {sky: ['#2D5A9C', '#4E7DBC', '#A6C0E2'], cloud: null, sun: true},
  snow: {sky: ['#AFC4DF', '#7D93AF', '#5C7390'], cloud: ['#EEF3FA', '#C9D4E3', .34], snow: 1},
  storm: {sky: ['#1A2233', '#10172A', '#090D18'], cloud: ['#4A5672', '#161D2E', .44], rain: 1, bolt: true},
  rain: {sky: ['#7C98B6', '#557290', '#3D566F'], cloud: ['#C3CFDC', '#7A8EA3', .3], rain: .32, light: true},
  fog: {sky: ['#BDB9AE', '#C1C5C4', '#7B8784'], cloud: null, haze: true},
};
/* soft volumetric cloud bank: hundreds of soft discs, lit from above, two layers for parallax; drawn once */
function wxCloudBank(W, H, top, base, cover, seed) { const c = document.createElement('canvas'); c.width = W * 2; c.height = Math.round(H * cover + 120); const x = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 260; i++) { const px = r() * c.width, py = Math.pow(r(), 1.6) * (c.height - 80) + 10, rad = 26 + r() * 90 * (1 - py / c.height * .5);
    const g = x.createRadialGradient(px, py - rad * .3, rad * .1, px, py, rad); const k = py / c.height; const mix = (a, b, t) => { const p = s => [1, 3, 5].map(j => parseInt(s.substr(j, 2), 16)); const A = p(a), B = p(b); return A.map((v, j) => Math.round(v + (B[j] - v) * t)); };
    const col = mix(top, base, Math.min(1, k * 1.25)); g.addColorStop(0, `rgba(${col},${.16 + r() * .14})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
  const fade = x.createLinearGradient(0, 0, 0, c.height); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(.72, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = fade; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; return c; }
function wxSkyBase(W, H, sky) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, sky[0]); g.addColorStop(.5, sky[1]); g.addColorStop(1, sky[2]); x.fillStyle = g; x.fillRect(0, 0, W, H); return c; }
function wxHaze(W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), r = rng(77);
  for (let i = 0; i < 90; i++) { const px = r() * W, py = r() * H, rad = 60 + r() * 160, g = x.createRadialGradient(px, py, 0, px, py, rad); const d = r() < .5; g.addColorStop(0, d ? 'rgba(120,124,116,.10)' : 'rgba(240,236,222,.12)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); } return c; }

World.prototype.d_survival = function (c0) {
  const W = this.W, H = this.H;
  if (!this.wxp) { this.gg = {ok: false};
    if (false) { const mk = () => { const c = document.createElement('canvas'); c.width = W / 2; c.height = H / 2; c.getContext('2d').scale(.5, .5); return c; }; this.sc = mk(); this.nc = mk(); this.gg = new GlassGL(W, H); this.gacc = 1; if (this.gg.ok) { try { this.gg.render(this.sc, .016, {wet: 1, frost: .12, reed: 0}, this.nc); } catch (e) {} } if (this.gg.ok) { this.gg.cv.className = this.cv.className + ' world--gl'; this.gg.cv.setAttribute('aria-hidden', 'true'); } }
    const P = WX[this.weather] || WX.storm, r = rng(31); this.wxp = P; this.wxBase = wxSkyBase(W, H, P.sky);
    if (P.cloud) { this.wxFar = wxCloudBank(W, H, P.cloud[0], P.cloud[1], P.cloud[2], 11); this.wxNear = wxCloudBank(W, H, P.cloud[0], P.cloud[1], P.cloud[2] * .8, 23); }
    if (P.cirrus) this.wxFar = wxCloudBank(W, H, '#FFFFFF', '#D8E6F5', .22, 41);
    if (P.haze) this.wxHz = wxHaze(W, H);
    /* precipitation in depth layers: z near 0 = far (small, sharp, faint), near 1 = close (large, soft, brighter) */
    this.wxDrops = Array.from({length: P.rain ? Math.round(170 * P.rain) : 0}, () => ({x: r() * W * 1.5, y: r() * H, z: Math.pow(r(), 2.2)}));
    this.wxFlakes = Array.from({length: P.snow ? 230 : 0}, () => ({x: r() * W, y: r() * H, z: Math.pow(r(), 1.8), ph: r() * 6.28}));
    this.leaves = Array.from({length: this.weather === 'clear' ? 7 : 0}, () => ({x: r() * W, y: r() * H, s: 4 + r() * 5, v: 70 + r() * 110, ph: r() * 6.28, rot: r() * 6.28}));
    this.motes = Array.from({length: this.weather === 'clear' ? 46 : 0}, () => ({x: r() * W, y: r() * H, z: r(), ph: r() * 6.28}));
    this.streams = Array.from({length: this.weather === 'clear' ? 6 : 0}, (_, i) => ({y: H * (.12 + r() * .7), x: -W * r() * 2, len: 160 + r() * 260, sp: 160 + r() * 200, a: .08 + r() * .08, wob: r() * 6.28}));
    this.flashAt = 1.2 + r() * 2; this.flashT = -9; this.glowAt = 0; }
  if (this.gg.ok) { if (!this.gg.cv.isConnected && this.cv.parentNode) this.cv.after(this.gg.cv); this.gacc += this.dt || .016; if (this.gacc < 1 / 31) return; }
  const c = this.gg.ok ? this.sc.getContext('2d') : c0, nx = this.gg.ok ? this.nc.getContext('2d') : c0; if (this.gg.ok) nx.clearRect(0, 0, W, H);
  const P = this.wxp, t = this.t, wx = this.weather, dt = this.gg.ok ? Math.min(.1, this.gacc) : (this.dt || .016), gx = GR.x * -10, gy = GR.y * -8;
  c.drawImage(this.wxBase, 0, 0, W, H);
  /* sun: overexposed bloom top-left with faint flare ghosts along a diagonal (clear) */
  /* sun (after the iOS Lock Screen sunny wallpaper): top right, overexposed bloom with soft rays slowly turning, a wide
     faint 22° halo ring with a chromatic edge, and one soft lens ghost toward the centre */
  if (P.sun) { const sx = W * .84 + gx, sy = H * .075 + gy;
    let g = c.createRadialGradient(sx, sy, 0, sx, sy, W * .75); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.07, 'rgba(255,253,246,.95)'); g.addColorStop(.16, 'rgba(236,242,255,.5)'); g.addColorStop(.45, 'rgba(200,220,255,.14)'); g.addColorStop(1, 'rgba(200,220,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.translate(sx, sy); c.rotate(t * .02); c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 10; k++) { const L = k % 2 ? 60 : 95, rg = c.createLinearGradient(0, 0, L, 0); rg.addColorStop(0, 'rgba(255,250,235,.055)'); rg.addColorStop(1, 'rgba(255,250,235,0)'); c.fillStyle = rg; c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(L * .5, -2, L, 0); c.quadraticCurveTo(L * .5, 2, 0, 14); c.fill(); c.rotate(Math.PI / 5); }
    c.restore();
    { const R0 = W * .58; const hg = c.createRadialGradient(sx, sy, R0 * .86, sx, sy, R0 * 1.06);
      hg.addColorStop(0, 'rgba(120,170,255,0)'); hg.addColorStop(.35, 'rgba(150,190,255,.10)'); hg.addColorStop(.55, 'rgba(170,230,200,.09)'); hg.addColorStop(.72, 'rgba(255,230,170,.11)'); hg.addColorStop(.86, 'rgba(255,190,160,.08)'); hg.addColorStop(1, 'rgba(255,190,160,0)');
      c.fillStyle = hg; c.fillRect(0, 0, W, H); }
    { const fx = sx + (W * .5 - sx) * .78, fy = sy + (H * .32 - sy) * .78, f = c.createRadialGradient(fx, fy, 0, fx, fy, 22); f.addColorStop(0, 'rgba(210,226,255,.16)'); f.addColorStop(.8, 'rgba(190,210,255,.12)'); f.addColorStop(1, 'rgba(190,210,255,0)'); c.fillStyle = f; c.beginPath(); c.arc(fx, fy, 22, 0, 6.29); c.fill();
      const fx2 = sx + (W * .5 - sx) * 1.25, fy2 = sy + (H * .32 - sy) * 1.25, f2 = c.createRadialGradient(fx2, fy2, 0, fx2, fy2, 9); f2.addColorStop(0, 'rgba(255,235,200,.14)'); f2.addColorStop(1, 'rgba(255,235,200,0)'); c.fillStyle = f2; c.beginPath(); c.arc(fx2, fy2, 9, 0, 6.29); c.fill(); } }
  /* haze: cream glow without rays, mottled smog drifting slowly */
  if (P.haze) { const sx = W * .55, sy = H * .16; const g = c.createRadialGradient(sx, sy, 0, sx, sy, W * .5); g.addColorStop(0, 'rgba(253,247,221,.9)'); g.addColorStop(.35, 'rgba(253,247,221,.35)'); g.addColorStop(1, 'rgba(253,247,221,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const o = (t * 6) % W; c.globalAlpha = .9; c.drawImage(this.wxHz, -o, 0); c.drawImage(this.wxHz, W - o, 0); c.globalAlpha = 1; }
  /* cloud bank: two layers drifting at different speeds = depth */
  if (this.wxFar) { const o1 = (t * (P.sun ? 16 * (this.wgust || 1) : 4) + GR.x * 12) % W, top = gy * .5; c.drawImage(this.wxFar, -o1, top); c.drawImage(this.wxFar, W * 2 - o1, top);
    if (this.wxNear) { const o2 = (t * 9 + GR.x * 22) % W; c.drawImage(this.wxNear, -o2, top + 14); c.drawImage(this.wxNear, W * 2 - o2, top + 14); } }
  /* the header and title sit on the top of the sky: a soft band keeps them readable over bright cloud and sun */
  { const g = c.createLinearGradient(0, 0, 0, H * .42), dark = wx !== 'fog'; g.addColorStop(0, dark ? 'rgba(14,22,34,.16)' : 'rgba(244,242,236,.2)'); g.addColorStop(1, dark ? 'rgba(14,22,34,0)' : 'rgba(244,242,236,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H * .42); }
  /* lightning: the whole frame lifts for about half a second, one forked bolt in the first part of it */
  if (P.bolt) { if (t > this.flashAt) { this.flashT = t; this.flashAt = t + 1.6 + Math.random() * 3.2; const r = Math.random; this.strobe = r() < .6 ? [0, .09 + r() * .06, .26 + r() * .1] : [0, .12]; let x = W * (.2 + r() * .65), y = 0; this.bolt = [[x, y]]; this.forks = []; while (y < H * .92) { y += 14 + r() * 24; x += (r() - .5) * 34; this.bolt.push([x, y]); if (r() < .3) { const f = [[x, y]]; let fx = x, fy = y; for (let j = 0; j < 4; j++) { fx += (r() < .5 ? -1 : 1) * (10 + r() * 22); fy += 16 + r() * 22; f.push([fx, fy]); } this.forks.push(f); } } this.boltX = x; }
    /* between strikes the cloud bank flickers from lightning far away */
    if (t > this.glowAt) { this.glowAt = t + .5 + Math.random() * 1.5; this.glowT = t; this.glowX = W * Math.random(); }
    const gl = t - (this.glowT || -9); if (gl < .22) { const a = .28 * (1 - gl / .22), g = c.createRadialGradient(this.glowX, H * .12, 0, this.glowX, H * .12, W * .7); g.addColorStop(0, `rgba(170,185,255,${a})`); g.addColorStop(1, 'rgba(170,185,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H * .5); }
    const fl = t - this.flashT; let k = 0; (this.strobe || []).forEach(s0 => { const d = fl - s0; if (d >= 0 && d < .2) k = Math.max(k, d < .03 ? 1 : 1 - (d - .03) / .17); });
    if (k > 0) { c.fillStyle = `rgba(205,214,255,${.62 * k})`; c.fillRect(0, 0, W, H);
      if (this.bolt) { c.save(); c.lineJoin = 'round'; c.lineCap = 'round'; c.shadowColor = 'rgba(190,205,255,1)'; c.shadowBlur = 34; c.strokeStyle = `rgba(255,255,255,${k})`;
        const line = (pts, w) => { c.lineWidth = w; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
        line(this.bolt, 4.2); c.shadowBlur = 0; line(this.bolt, 1.8); c.shadowBlur = 18; this.forks.forEach(f => line(f, 1.4)); c.restore(); } } }
  /* rain: wind-driven streaks; far ones short, thin and faint; a few near ones long and soft (on the near layer) */
  if (this.wxDrops.length) { const slant = wx === 'rain' ? .16 : .5; this.wxDrops.forEach(d => { const sp = (P.light ? 380 + d.z * 520 : 620 + d.z * 1000) * dt; d.y += sp; d.x -= sp * slant; if (d.y > H + 40) { d.y = -60; d.x = Math.random() * W * 1.5; }
      const L = P.light ? 9 + d.z * 22 : 18 + d.z * 60, ctx = d.z > .86 ? nx : c; ctx.strokeStyle = `rgba(225,233,242,${(.12 + d.z * .22).toFixed(3)})`; ctx.lineWidth = P.light ? .5 + d.z * .6 : .7 + d.z * 1.3; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + L * slant, d.y - L); ctx.stroke(); }); }
  /* snow: three size layers, round, no streaks; the closest few defocused on the near layer */
  if (this.wxFlakes.length) this.wxFlakes.forEach(f => { f.y += (18 + f.z * 60) * dt; f.x += Math.sin(t * .7 + f.ph) * (6 + f.z * 18) * dt; if (f.y > H + 12) { f.y = -12; f.x = Math.random() * W; }
    const rad = f.z < .55 ? 1 + f.z * 2.4 : f.z < .9 ? 2.6 + (f.z - .55) * 9 : 6 + (f.z - .9) * 70, ctx = f.z > .9 ? nx : c;
    if (f.z > .55) { const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad); g.addColorStop(0, `rgba(255,255,255,${f.z > .9 ? .55 : .8})`); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; } else ctx.fillStyle = `rgba(255,255,255,${.55 + f.z * .4})`;
    ctx.beginPath(); ctx.arc(f.x, f.y, rad, 0, 6.29); ctx.fill(); });
  /* the sense of wind: long faint streams of air sweep across, and sunlit motes drift on it; scrolling the words
     is a gust (this.v), so everything speeds up and then eases back */
  if (this.streams && this.streams.length) { const gust = 1 + Math.min(3, Math.abs(this.v || 0) / 18); this.wgust = lerp(this.wgust || 1, gust, Math.min(1, dt * 3)); const wg = this.wgust;
    this.streams.forEach(s0 => { s0.x += s0.sp * wg * dt; if (s0.x > W + 40) { s0.x = -s0.len - Math.random() * W; s0.y = H * (.1 + Math.random() * .72); }
      const y = s0.y + Math.sin(t * .8 + s0.wob) * 6, gr = c.createLinearGradient(s0.x, 0, s0.x + s0.len, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, `rgba(255,255,255,${s0.a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.strokeStyle = gr; c.lineWidth = 1.2; c.beginPath(); c.moveTo(s0.x, y); c.bezierCurveTo(s0.x + s0.len * .3, y - 8, s0.x + s0.len * .6, y + 8, s0.x + s0.len, y - 2); c.stroke(); });
    this.motes.forEach(m => { m.x += (24 + m.z * 50) * wg * dt; m.y += Math.sin(t * 1.3 + m.ph) * 8 * dt - 3 * dt; if (m.x > W + 6) { m.x = -6; m.y = Math.random() * H; } if (m.y < -6) m.y = H + 6;
      const a = (.25 + .45 * m.z) * (.6 + .4 * Math.sin(t * 3 + m.ph)); c.fillStyle = `rgba(255,252,236,${a.toFixed(3)})`; c.beginPath(); c.arc(m.x, m.y, .6 + m.z * 1.2, 0, 6.29); c.fill(); }); }
  /* a clear, windy day: a few leaves blowing past */
  if (this.leaves.length) { nx.fillStyle = 'rgba(214,170,92,.75)'; this.leaves.forEach(l => { l.x += l.v * (this.wgust || 1) * dt; l.y += Math.sin(t * 2.6 + l.ph) * 30 * dt + 14 * dt; l.rot += dt * 4; if (l.x > W + 30) { l.x = -30; l.y = Math.random() * H; }
    nx.save(); nx.translate(l.x, l.y); nx.rotate(l.rot); nx.scale(1, Math.abs(Math.cos(l.rot * .7)) * .6 + .2); nx.beginPath(); nx.ellipse(0, 0, l.s, l.s * .42, 0, 0, 6.29); nx.fill(); nx.restore(); }); }
  /* a veil keeps the story text readable over the sky (no glass any more, so it is drawn directly) */
  const veil = {clear: [13, 31, 66, .34], snow: [13, 23, 41, .42], storm: [4, 6, 14, .22], rain: [14, 26, 40, .3], fog: [240, 242, 240, .34]}[wx];
  /* the veil starts below the sky: the top third shows clouds and the colour gradient clearly */
  if (veil) { const g = c.createLinearGradient(0, 0, 0, H); const v = a => `rgba(${veil[0]},${veil[1]},${veil[2]},${a})`; g.addColorStop(0, v(0)); g.addColorStop(.2, v(veil[3] * .35)); g.addColorStop(.4, v(veil[3])); g.addColorStop(1, v(veil[3])); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  if (this.gg.ok) { this.gg.render(this.sc, this.gacc, {wet: wx === 'storm' ? 1.3 : 1.1, frost: .12, reed: 0, dy: this.sv || 0, scroll: this.top || 0, veil: [0, 0, 0, 0]}, this.nc); this.sv = 0; this.gacc = 0; }
};
