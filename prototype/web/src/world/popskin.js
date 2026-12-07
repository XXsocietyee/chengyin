/* ===== popskin: one pop-up material per look (CSS in popskin.css)
   星尘 clear liquid glass · 纸本 a torn sheet of the palette's paper · 末世 frosted weather glass · 城市 a transit card.
   JS is only needed for 纸本: every paper pop-up / sheet gets its own deckled edge (a jittered SVG path used as a mask
   on its ::before, regenerated when the surface resizes), and every button inside it a slightly uneven ink edge. ===== */
const PS_SURF = '.pop,.op2__pop,.gk--pop,.sh:not(.neutral)';
const PS_BTN = '.pop__go,.op2__go,.sh .sbtn2,.gk--pop .sbtn2';
/* the deckle: a subtle, natural edge like 宣纸 or an old letter, never a jagged tear (legibility first). Walk round
   the sheet; the edge sits 0.4–3 px inside the box (slow wobble + fine fibre noise), corners very slightly softened.
   Two paths: the translucent fibre fringe and the body of the sheet. */
function tearEdge(w, h, r) {
  const inner = [], outer = [];
  const side = (len, map) => {
    const a = .35 + r() * .45, f = .01 + r() * .02, p = r() * 6.28, a2 = .15 + r() * .25, f2 = .05 + r() * .06, p2 = r() * 6.28;
    const n = Math.max(6, Math.round(len / 3)), c0 = 1 + r() * 1.5, c1 = 1 + r() * 1.5;
    for (let k = 0; k <= n; k++) {
      const t = c0 + (len - c0 - c1) * k / n; let d = 1.3 + a * Math.sin(t * f + p) + a2 * Math.sin(t * f2 + p2) + r() * .7;
      d = Math.max(.4, Math.min(3, d)); inner.push(map(t, d)); outer.push(map(t, Math.max(0, d - .5 - r() * .9)));
    }
  };
  side(w, (t, d) => [t, d]); side(h, (t, d) => [w - d, t]); side(w, (t, d) => [w - t, h - d]); side(h, (t, d) => [d, h - t]);
  const P = a => 'M' + a.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'Z';
  return {i: P(inner), o: P(outer)};
}
/* the pop-up's own sheet of paper: real paper rather than a noise texture — soft cloudiness, fibres (long in 宣纸,
   short in kraft), soft foxing on 旧纸, the printed red columns of 红格信笺, sparse gold flecks on 乌金笺. Everything
   is drawn wrapped, so the tile repeats without a seam. */
const POP_PAPER = {};
function popPaperTile(kind) {
  if (POP_PAPER[kind]) return POP_PAPER[kind];
  const P = (typeof PAPER !== 'undefined' && PAPER[kind]) || {base: [244, 240, 230], fib: [214, 206, 188], light: true};
  const lift = {white: .45, red: .45, yellow: .3, blue: .2, default: 0}[kind] || 0, T = 360, r = rng(kind.length * 977 + 13);
  const base = P.base.map(v => Math.round(v + (255 - v) * lift + (kind === 'default' ? 6 : 0)));
  const c = document.createElement('canvas'); c.width = c.height = T; const x = c.getContext('2d');
  x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, T, T);
  const wrap = fn => { for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) fn(dx, dy); };
  /* cloudiness: large soft light and dark patches */
  for (let i = 0; i < 46; i++) { const px = r() * T, py = r() * T, rad = 30 + r() * 90, lightP = r() < .5, a = (P.light ? .045 : .05) * (kind === 'white' ? 1.6 : 1) * (.4 + r());
    wrap((dx, dy) => { const g = x.createRadialGradient(px + dx, py + dy, 0, px + dx, py + dy, rad); g.addColorStop(0, lightP ? `rgba(255,255,255,${a})` : `rgba(${P.fib},${a * 1.4})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px + dx - rad, py + dy - rad, rad * 2, rad * 2); }); }
  /* fibres */
  const fl = kind === 'white' ? [16, 48] : kind === 'blue' ? [3, 9] : [5, 15], fn = kind === 'white' ? 520 : kind === 'blue' ? 900 : kind === 'default' ? 260 : 380;
  for (let i = 0; i < fn; i++) { const px = r() * T, py = r() * T, L = fl[0] + r() * (fl[1] - fl[0]), a0 = r() * 6.28, bend = (r() - .5) * .9, lw = .25 + r() * (kind === 'white' ? .45 : .6);
    const col = r() < .6 ? `rgba(${P.fib},${.1 + r() * .18})` : (P.light ? `rgba(255,255,255,${.25 + r() * .3})` : `rgba(150,135,110,${.06 + r() * .1})`);
    wrap((dx, dy) => { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.moveTo(px + dx, py + dy); x.quadraticCurveTo(px + dx + Math.cos(a0 + bend) * L * .5, py + dy + Math.sin(a0 + bend) * L * .5, px + dx + Math.cos(a0) * L, py + dy + Math.sin(a0) * L); x.stroke(); }); }
  /* kraft specks, soft foxing, gold flecks */
  if (kind === 'blue') for (let i = 0; i < 160; i++) { const px = r() * T, py = r() * T, s = .4 + r() * 1.1, a = .12 + r() * .25; wrap((dx, dy) => { x.fillStyle = `rgba(80,52,24,${a})`; x.fillRect(px + dx, py + dy, s, s * (.5 + r())); }); }
  if (kind === 'yellow') for (let i = 0; i < 9; i++) { const px = r() * T, py = r() * T, rad = 4 + Math.pow(r(), 2) * 22, a = .06 + r() * .08;
    wrap((dx, dy) => { const g = x.createRadialGradient(px + dx, py + dy, 0, px + dx, py + dy, rad); g.addColorStop(0, `rgba(160,104,44,${a})`); g.addColorStop(.7, `rgba(165,112,52,${a * .4})`); g.addColorStop(1, 'rgba(165,112,52,0)'); x.fillStyle = g; x.fillRect(px + dx - rad, py + dy - rad, rad * 2, rad * 2); }); }
  if (kind === 'default') for (let i = 0; i < 26; i++) { const px = r() * T, py = r() * T, sz = .6 + Math.pow(r(), 3) * 4.5, k = 3 + (r() * 3 | 0), pts = [], col = `rgba(${200 + r() * 40 | 0},${160 + r() * 40 | 0},${70 + r() * 40 | 0},${.35 + r() * .45})`;
    for (let j = 0; j < k; j++) { const a = j / k * 6.28 + r(), rr = sz * (.4 + r() * .8); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    wrap((dx, dy) => { x.fillStyle = col; x.beginPath(); pts.forEach((q, j) => j ? x.lineTo(px + dx + q[0], py + dy + q[1]) : x.moveTo(px + dx + q[0], py + dy + q[1])); x.fill(); }); }
  /* 红格信笺: printed red columns, the ink slightly uneven */
  if (kind === 'red') for (let k = 0; k < 12; k++) { const xx = k * 30 + 15; x.fillStyle = `rgba(176,44,36,${.16 + r() * .06})`; x.fillRect(xx, 0, .8, T); }
  return (POP_PAPER[kind] = c.toDataURL('image/jpeg', .86));
}
function psTear(el) {
  if (!el.isConnected || ph().dataset.look !== 'paper') return;
  const w = Math.round(el.offsetWidth), hh = Math.round(el.offsetHeight); if (!w || !hh) return;
  if (el._tw && Math.abs(el._tw - w) < 3 && Math.abs(el._th - hh) < 3) return; el._tw = w; el._th = hh;
  const {i, o} = tearEdge(w, hh, rng(el._ts || (el._ts = 1 + (Math.random() * 1e9 | 0))));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}"><path d="${o}" fill-opacity=".72"/><path d="${i}"/></svg>`;
  el.style.setProperty('--tear', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
/* an ink label is never cut clean: a polygon with sub-pixel wobble on every side */
function psRough(b) {
  if (b._rough) return; b._rough = 1; const r = rng(1 + (Math.random() * 1e9 | 0)), j = () => (r() * 1.7).toFixed(2), pts = [];
  for (let k = 0; k <= 10; k++) pts.push(`${k * 10}% ${j()}px`);
  for (let k = 1; k <= 4; k++) pts.push(`calc(100% - ${j()}px) ${k * 25}%`);
  for (let k = 1; k <= 10; k++) pts.push(`${100 - k * 10}% calc(100% - ${j()}px)`);
  for (let k = 1; k <= 3; k++) pts.push(`${j()}px ${100 - k * 25}%`);
  b.style.setProperty('--rough', `polygon(${pts.join(',')})`);
}
const psRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(es => es.forEach(e => { if (!e.target.isConnected) psRO.unobserve(e.target); else psTear(e.target); })) : null;
function psScan(n) {
  if (ph().dataset.look !== 'paper') return;
  const surf = n.matches(PS_SURF) ? [n] : []; n.querySelectorAll(PS_SURF).forEach(x => surf.push(x));
  surf.forEach(el => { psTear(el); psRO && psRO.observe(el); });
  (n.matches(PS_BTN) ? [n] : []).concat([...n.querySelectorAll(PS_BTN)]).forEach(psRough);
}
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) psScan(n); }))).observe(document.body, {childList: true, subtree: true});
/* switching to 纸本 while something is open: give what is already there its edge */
const _setLookPop = setLook;
setLook = function (fam, pal) { _setLookPop(fam, pal); const el = ph(); if (fam !== 'paper' || !el) return;
  const k = (pal || 'default') in {default: 1, blue: 1, red: 1, yellow: 1, white: 1} ? (pal || 'default') : 'white';
  if (el._popPaperK !== k) { el._popPaperK = k; el.style.setProperty('--pop-paper', `url(${popPaperTile(k)})`); }
  requestAnimationFrame(() => psScan(el)); };
