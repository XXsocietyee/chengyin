/* ===== 圣诞 — the fifth look, for December (owner, 12-05: "it should be a fifth theme, not just a colour scheme of the
   universe"; "the background shouldn't be red or green"). It borrows the 星尘 card system (glass cards, pop-ups,
   stamps), so internally it runs as stardust with pal 'xmas'; everything the player sees is its own:
   - a knitted Christmas-sweater surface (see below), stitch by stitch;
   - snow falling in depth (fx.js), carried upward by scrolling like wind, then falling again.
   Navy wool with ivory and berry-red Fair Isle bands, a little gold. One look, one palette — no wider system. ===== */
P_LOOKS.push(['xmas', '圣诞']);
LOOK_NAME.xmas = '圣诞';

/* the panel: 圣诞 is a look of its own; choosing it switches to stardust + xmas, and it has no 配色 row */
const _restyleX = restyle;
restyle = function (fam, pal) {
  if (fam === 'xmas') return _restyleX('stardust', 'xmas');
  if (fam && fam !== 'xmas' && OVR.pal === 'xmas') return _restyleX(fam, 'default');
  return _restyleX(fam, pal);
};
const _panelPaintX = panelPaint;
panelPaint = function () {
  _panelPaintX(); const p = document.getElementById('cpanel'); if (!p) return;
  const g = S ? S.g : GAMES[PICK], fam = S ? S.fam : famOf(g.look), pal = S ? S.pal : palOf(g), x = fam === 'stardust' && pal === 'xmas';
  p.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', x ? b.dataset.s === 'xmas' : b.dataset.s === fam));
  const row = p.querySelector('.cp__pals'); if (row) row.parentElement.hidden = x;
  if (x) p.querySelector('.cp__now').textContent = g.name + ' · 圣诞';
};

/* the surface: a knitted Christmas sweater (owner's Pinterest references, 12-05: Fair Isle bands, knitted lettering,
   a cross-stitch tree). Not a drawn scene — a real material, like 纸本's paper: every stitch is a V of two lit loops
   with its own fibre shading; a navy body with one ivory/red Fair Isle yoke (stripes, dots, snowflakes) at the top. Knitted once into a tall canvas that scrolls with the text. */
const KNIT = {S: 9, R: 8};   /* stitch width / row height in CSS px */
const KNIT_COL = {n: '#1F2B5E', N: '#18234D', w: '#EFE7D6', r: '#B8333A', g: '#E2B65A'};
const FLAKE = ['...w...', '.w.w.w.', '..www..', 'wwwwwww', '..www..', '.w.w.w.', '...w...'];
const KSTAR = ['..w..', '.www.', 'wwwww', '.www.', '..w..'];
/* owner (12-06): "the text is illegible and the background design is poor" — the Fair Isle band used to repeat down the
   page and run straight through the words. Now the reading area is plain navy knit (stitches only, low contrast), and the
   one Fair Isle band is the yoke at the very top of the chapter, above the first line; it scrolls away 1:1 with the text. */
function knitChart(cols, rows, yoke) {   /* colour letter per stitch */
  const ch = Array.from({length: rows}, () => Array(cols).fill('n'));
  if (!yoke) return ch;
  const put = (r, f) => { if (r >= 0 && r < rows) for (let c = 0; c < cols; c++) ch[r][c] = f(c); };
  put(0, () => 'r'); put(1, c => c % 4 === 1 ? 'w' : 'r'); put(2, () => 'r');
  put(4, c => (c % 6 === 0 || c % 6 === 3) ? 'w' : 'n');
  for (let k = 0; k < 7; k++) put(6 + k, c => FLAKE[k][(c % 10) - 1] === 'w' && (c % 10) >= 1 && (c % 10) <= 7 ? 'w' : 'n');
  put(14, c => (c % 6 === 0 || c % 6 === 3) ? 'w' : 'n');
  put(16, () => 'r'); put(17, c => c % 4 === 3 ? 'w' : 'r'); put(18, () => 'r');
  return ch;
}
function knitFabric(W, Hc, yoke) {
  const S = KNIT.S, R = KNIT.R, cols = Math.ceil(W / S) + 1, rows = Math.round(Hc / R), ch = knitChart(cols, rows, yoke), sc = 2;
  const c = document.createElement('canvas'); c.width = W * sc; c.height = Hc * sc; const x = c.getContext('2d'); x.scale(sc, sc); const rnd = rng(yoke ? 78 : 77);
  x.fillStyle = '#0D1430'; x.fillRect(0, 0, W, Hc);   /* the dark gaps between loops */
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16)), shade = (a, k) => `rgb(${a.map(v => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')})`;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const k = ch[r][q], base = rgb(KNIT_COL[k]), plain = k === 'n', hi = plain ? 1.14 : 1.28, lo = plain ? .8 : .62;
    const cx = q * S + S / 2 + (r % 2 ? .4 : -.4), cy = r * R + R / 2, j = .94 + rnd() * (plain ? .08 : .16);
    [-1, 1].forEach(side => { x.save(); x.translate(cx + side * S * .23, cy); x.rotate(side * -.5);
      const g = x.createLinearGradient(0, -R * .75, 0, R * .75); g.addColorStop(0, shade(base, hi * j)); g.addColorStop(.45, shade(base, 1.0 * j)); g.addColorStop(1, shade(base, lo * j));
      x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, S * .27, R * .78, 0, 0, 6.29); x.fill();
      x.strokeStyle = shade(base, 1.35); x.globalAlpha = plain ? .1 : .18; x.lineWidth = .35; for (let f = 0; f < 3; f++) { const o = (f - 1) * S * .08; x.beginPath(); x.moveTo(o, -R * .6); x.quadraticCurveTo(o + S * .06, 0, o, R * .6); x.stroke(); } x.globalAlpha = 1;
      x.restore(); }); }
  for (let i = 0; i < W * Hc / 160; i++) { x.fillStyle = `rgba(255,255,255,${(rnd() * .035).toFixed(3)})`; x.fillRect(rnd() * W, rnd() * Hc, .6, .6 + rnd() * 1.6); }
  return c;
}
World.prototype.d_xmas = function (c) {
  const W = this.W, H = this.H, Hc = KNIT.R * 2 * Math.round(H * 1.2 / (KNIT.R * 2)), YH = KNIT.R * 20;
  if (!this.knit) { this.knit = knitFabric(W, Hc); this.yoke = knitFabric(W, YH, true); }
  /* the sweater is the page: it scrolls 1:1 with the text (owner: the background moves in sync with the words) */
  const top = this.top || 0, off = (top % Hc + Hc) % Hc, gx = GR.x * -3;
  c.drawImage(this.knit, gx, -off, W, Hc); c.drawImage(this.knit, gx, Hc - off, W, Hc);
  /* the yoke: the Fair Isle band at the top of the chapter (behind the header), gone once you read on */
  const yy = this.o && this.o.mode === 'brief' ? 0 : 52;
  if (top < YH + yy) { c.globalAlpha = .55; c.drawImage(this.yoke, gx, yy - top, W, YH); c.globalAlpha = 1;
    /* the header (title, next stop, buttons) sits over it: a dark wash from the top keeps those legible */
    const hg = c.createLinearGradient(0, 0, 0, yy + YH - top); hg.addColorStop(0, 'rgba(8,12,30,.62)'); hg.addColorStop(.7, 'rgba(8,12,30,.3)'); hg.addColorStop(1, 'rgba(8,12,30,0)');
    c.fillStyle = hg; c.fillRect(0, 0, W, Math.max(0, yy + YH - top)); }
  /* owner 12-06: the background varies as you swipe — the wool drifts through navy, pine and wine, and a faint Fair Isle
     band passes every ~1.6 screens, moving 1:1 with the words (all under the reading wash) */
  { const k = top / (H * 4), tints = [[24, 44, 120], [14, 92, 62], [140, 30, 46]], i0 = Math.floor(k) % 3, f = k - Math.floor(k), e = f * f * (3 - 2 * f);
    const a = tints[(i0 + 3) % 3], b = tints[(i0 + 1) % 3], c0 = a.map((v, j) => Math.round(v + (b[j] - v) * e));
    c.globalCompositeOperation = 'color'; c.fillStyle = `rgba(${c0.join(',')},.7)`; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
    const gap = H * 1.6, first = Math.floor((top - YH) / gap) + 1;
  }
  /* light: a soft warm lamp from the top left, the fabric falling into shadow at the bottom right */
  const g = c.createRadialGradient(W * .2, H * .1, 0, W * .2, H * .1, H * 1.05); g.addColorStop(0, 'rgba(255,236,200,.08)'); g.addColorStop(.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,6,18,.4)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  /* the reading column: a calm dark wash so white text holds well over 4.5:1 on any stitch */
  const v = c.createLinearGradient(0, 0, W, 0); v.addColorStop(0, 'rgba(8,12,30,.2)'); v.addColorStop(.12, 'rgba(8,12,30,.46)'); v.addColorStop(.88, 'rgba(8,12,30,.46)'); v.addColorStop(1, 'rgba(8,12,30,.2)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
};
const _dStardustX = World.prototype.d_stardust;
World.prototype.d_stardust = function (c) { return this.pal === 'xmas' ? this.d_xmas(c) : _dStardustX.call(this, c); };
