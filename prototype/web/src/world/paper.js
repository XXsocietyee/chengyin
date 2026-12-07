/* ===== 纸本: five real papers instead of five colours, a carved stone seal, and a brush-written chapter gate =====
   default 乌金笺 (black paper, gold flecks) · blue 牛皮纸 (kraft) · red 红格信笺 (ruled letter paper)
   yellow 旧纸 (aged, foxed) · white 宣纸 (rice paper, long fibres)
   Looked at before tuning (colours / grain scale only; nothing copied, no image files — every texture is procedural):
   e-reader paper themes — Apple Books Sepia #F8F1E3, Kindle Sepia #FBF0D9 on #5F4B32: a flat warm ground, texture
   barely there; 熟宣 / 半熟宣 close-ups — warm off-white, long fine bast fibres, cloudy formation against the light;
   红八行 / 朱丝栏 信笺 — cream sheet, thin vermilion rules; aged book paper — foxing and browning gather at the edges,
   the text block stays clean; kraft — tan, dense short darker fibres, bark specks; 乌金笺 / 洒金笺 — near-black dyed
   sheet with sparse gold leaf. Rule kept throughout: story text vs paper >= 7:1. */
const PAPER = {
  /* base = the paper's own colour; cloud = how strong the formation (light/dark flocs) is; grain = per-pixel tooth;
     fib* = fibre count per phone screen, length range (px), alpha range, dark and light fibre colours */
  default: {name: '乌金笺', base: [28, 26, 24], light: false, cloud: .035, grain: 3, fibN: 240, fibL: [6, 26], fibA: [.05, .10], fibC: [86, 74, 58], fibW: [120, 108, 86], gold: 70},
  blue: {name: '牛皮纸', base: [210, 178, 134], light: true, cloud: .03, grain: 2.5, fibN: 3000, fibL: [2, 10], fibA: [.10, .20], fibC: [140, 104, 64], fibW: [236, 212, 176], speck: 90},
  red: {name: '红格信笺', base: [242, 234, 216], light: true, cloud: .025, grain: 1.6, fibN: 700, fibL: [8, 34], fibA: [.07, .14], fibC: [190, 174, 144], fibW: [255, 252, 244], ruled: true},
  yellow: {name: '旧纸', base: [228, 208, 166], light: true, cloud: .045, grain: 2, fibN: 900, fibL: [4, 18], fibA: [.08, .15], fibC: [170, 140, 96], fibW: [244, 232, 204], fox: true},
  white: {name: '宣纸', base: [244, 240, 230], light: true, cloud: .055, grain: 1.2, fibN: 800, fibL: [24, 96], fibA: [.06, .12], fibC: [180, 170, 150], fibW: [255, 255, 255], xuan: true},
};
/* `fib` (the dark fibre colour) is the name other files (popskin.js) read */
for (const k in PAPER) PAPER[k].fib = PAPER[k].fibC;
const PAPER_TEX = {};
/* smooth value noise layer: random small canvas scaled up with smoothing */
function noiseLayer(x, W, H, cell, alpha, r, dark) {
  const w = Math.max(2, Math.ceil(W / cell)), h2 = Math.max(2, Math.ceil(H / cell)); const n = document.createElement('canvas'); n.width = w; n.height = h2; const nx = n.getContext('2d'); const id = nx.createImageData(w, h2);
  for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = dark ? 0 : 255; id.data[i + 3] = v; } nx.putImageData(id, 0, 0);
  x.save(); x.globalAlpha = alpha; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(n, 0, 0, W, H); x.restore();
}
/* one quiet sheet: flat colour, faint formation clouds, faint fibres, a fine tooth. `tile` = a small card tile (no edge
   foxing, which would repeat as stripes) */
function paperTexture(kind, W, H, tile) {
  const key = kind + W + 'x' + H + (tile ? 't' : ''); if (PAPER_TEX[key]) return PAPER_TEX[key];
  const P = PAPER[kind] || PAPER.white, r = rng(kind.length * 31 + 7), area = W * H / (390 * 844);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = `rgb(${P.base})`; x.fillRect(0, 0, W, H);
  /* formation: rice paper held to the light is cloudy (thicker and thinner flocs); everything else only faintly */
  [[150, 1], [52, .6], [18, .35]].forEach(([cell, a]) => { noiseLayer(x, W, H, cell, P.cloud * a, r, false); noiseLayer(x, W, H, cell, P.cloud * a * (P.light ? .8 : 1.2), r, true); });
  /* fibres: thin, low alpha; half a shade darker, half a shade lighter than the sheet (xuan: long bast fibres of 青檀 bark) */
  for (let i = 0; i < P.fibN * area; i++) {
    const px = r() * W, py = r() * H, L = P.fibL[0] + Math.pow(r(), 1.6) * (P.fibL[1] - P.fibL[0]), a0 = r() * 6.28, bend = (r() - .5) * (P.xuan ? .5 : .7);
    const al = P.fibA[0] + r() * (P.fibA[1] - P.fibA[0]);
    x.strokeStyle = `rgba(${r() < .55 ? P.fibC : P.fibW},${al.toFixed(3)})`;
    x.lineWidth = P.xuan ? .5 + r() * .5 : .5 + r() * .6; x.beginPath(); x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(a0 + bend) * L * .5, py + Math.sin(a0 + bend) * L * .5, px + Math.cos(a0) * L, py + Math.sin(a0) * L); x.stroke();
  }
  /* kraft: a few tiny dark specks of bark */
  if (P.speck) for (let i = 0; i < P.speck * area; i++) { x.fillStyle = `rgba(78,52,26,${(.12 + r() * .2).toFixed(3)})`; const s = .4 + r() * .9; x.fillRect(r() * W, r() * H, s, s * (.5 + r())); }
  /* old paper: foxing and a darker, sun-browned margin at the left and right edges only — the writing area stays clean
     (top / bottom edges are not used: the sheet scrolls vertically) */
  if (P.fox && !tile) {
    [[0, 1], [W, -1]].forEach(([x0, s]) => { const g = x.createLinearGradient(x0, 0, x0 + s * 34, 0); g.addColorStop(0, 'rgba(150,104,48,.20)'); g.addColorStop(.45, 'rgba(160,114,56,.07)'); g.addColorStop(1, 'rgba(160,114,56,0)'); x.fillStyle = g; x.fillRect(Math.min(x0, x0 + s * 34), 0, 34, H); });
    for (let i = 0; i < 46 * area; i++) { const side = r() < .5, d = Math.pow(r(), 1.8) * 26, px = side ? d : W - d, py = r() * H, rad = 1.2 + Math.pow(r(), 3) * 10;
      const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(146,92,40,${(.10 + r() * .14).toFixed(3)})`); g.addColorStop(.55, 'rgba(156,104,48,.05)'); g.addColorStop(1, 'rgba(156,104,48,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
  }
  /* 乌金笺: sparse gold-leaf flecks, mostly tiny, a rare larger flake */
  if (P.gold) for (let i = 0; i < P.gold * area; i++) { const px = r() * W, py = r() * H, s = .5 + Math.pow(r(), 5) * 4.5; x.fillStyle = `rgba(${206 + r() * 30 | 0},${164 + r() * 30 | 0},${80 + r() * 30 | 0},${(.35 + r() * .45).toFixed(2)})`;
    x.beginPath(); const k = 3 + (r() * 3 | 0); for (let j = 0; j < k; j++) { const a = j / k * 6.28 + r(), rr = s * (.4 + r() * .8); x.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr); } x.fill(); }
  /* tooth: a gentle emboss of a smoothed height field plus a little per-pixel noise */
  const id = x.getImageData(0, 0, W, H), d = id.data, hgt = new Float32Array(W * H);
  for (let i = 0; i < hgt.length; i++) hgt[i] = r();
  for (let yy = 1; yy < H - 1; yy++) for (let xx = 1; xx < W - 1; xx++) { const i = yy * W + xx; hgt[i] = (hgt[i] * 2 + hgt[i - 1] + hgt[i + 1] + hgt[i - W] + hgt[i + W]) / 6; }
  for (let yy = 1; yy < H - 1; yy++) for (let xx = 1; xx < W - 1; xx++) { const i = yy * W + xx, sh = (hgt[i - W - 1] - hgt[i + W + 1]) * P.grain * 4 + (r() - .5) * P.grain, j = i * 4; d[j] += sh; d[j + 1] += sh; d[j + 2] += sh; }
  x.putImageData(id, 0, 0);
  PAPER_TEX[key] = c; return c;
}
/* 红格信笺: the printed vermilion 朱丝栏 frame — a double rule down each side (it repeats seamlessly as the sheet scrolls);
   the writing rows themselves are ruled under each line of text in paperlook.css, so they always sit under the words */
function drawRules(x, W, H) { x.save(); x.strokeStyle = 'rgba(178,46,36,.50)';
  [[24, 1.3], [W - 24, 1.3]].forEach(([xx, lw]) => { x.lineWidth = lw; x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx, H); x.stroke(); });
  x.lineWidth = .6; x.strokeStyle = 'rgba(178,46,36,.38)'; [28, W - 28].forEach(xx => { x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx, H); x.stroke(); }); x.restore(); }

/* a carved stone seal: red paste, white carved characters (朱文 / 白文), uneven ink pickup and chipped edges */
function sealCanvas(text, size, white) {
  const s = size || 120, c = document.createElement('canvas'); c.width = c.height = s * 2; const x = c.getContext('2d'); x.scale(2, 2); const r = rng(text.charCodeAt(0) + s);
  const red = 'rgb(186,38,30)';
  x.fillStyle = red; x.beginPath(); const pad = s * .06; for (let k = 0; k < 40; k++) { const t = k / 40, side = Math.floor(t * 4), u = (t * 4) % 1; const j = (r() - .5) * s * .025;
    const pts = [[pad + u * (s - 2 * pad), pad + j], [s - pad + j, pad + u * (s - 2 * pad)], [s - pad - u * (s - 2 * pad), s - pad + j], [pad + j, s - pad - u * (s - 2 * pad)]][side]; k ? x.lineTo(...pts) : x.moveTo(...pts); } x.closePath(); x.fill();
  /* characters: carved out (white) on the red block, set in two columns, right to left */
  const chars = [...text].slice(0, 4); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';
  const cols = chars.length > 2 ? 2 : 1, rows = Math.ceil(chars.length / cols), cw = (s - pad * 4) / cols, rh = (s - pad * 4) / rows;
  x.font = `900 ${Math.min(cw, rh) * .92}px "STKaiti","Kaiti SC","KaiTi","Songti SC",serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  chars.forEach((ch, i) => { const col = cols - 1 - Math.floor(i / rows), row = i % rows; x.fillText(ch, pad * 2 + cw * (col + .5), pad * 2 + rh * (row + .5) + 2); });
  /* inner border line */
  x.lineWidth = s * .025; x.strokeRect(pad * 1.9, pad * 1.9, s - pad * 3.8, s - pad * 3.8);
  /* uneven pickup: speckled gaps and a worn corner */
  for (let i = 0; i < 200; i++) { const rr = Math.pow(r(), 3) * s * .02; x.beginPath(); x.arc(r() * s, r() * s, rr, 0, 6.29); x.fill(); }
  const g = x.createRadialGradient(s * .9, s * .9, 0, s * .9, s * .9, s * .5); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s);
  x.globalCompositeOperation = 'source-over';
  return c;
}

/* ---- the paper world draws the chosen paper ---- */
World.prototype.d_paper = function (c) {
  const W = this.W, H = this.H; const kind = this.pal in PAPER ? this.pal : 'white';
  if (!this.ptex) { this.ptex = paperTexture(kind, W + 20, H + 20); if (PAPER[kind].ruled) { const k = document.createElement('canvas'); k.width = W + 20; k.height = H + 20; const kx = k.getContext('2d'); kx.drawImage(this.ptex, 0, 0); drawRules(kx, W + 20, H + 20); this.ptex = k; } }
  scrollSurface(c, this.ptex, -10 + GR.x * -4, -10 + GR.y * -4, this.top || 0, H);
  /* a soft raking light that moves with tilt: the page has a surface */
  const g = c.createLinearGradient(0, 0, W, H); const k = .5 + GR.x * .25; g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(clamp(k, .05, .95), PAPER[kind].light ? 'rgba(255,255,255,.05)' : 'rgba(255,240,200,.03)'); g.addColorStop(1, 'rgba(0,0,0,.04)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
};
/* the same paper under every card, sheet, backpack and pop-up */
function paperTile(kind) { const t = paperTexture(kind, 300, 300, true); return t.toDataURL('image/jpeg', .82); }
const _setLookPaper = setLook;
setLook = function (fam, pal) { _setLookPaper(fam, pal); const el = ph();
  if (fam === 'paper') { const k = (pal || 'default') in PAPER ? (pal || 'default') : 'white'; if (el._paperK !== k) { el._paperK = k; el.style.setProperty('--paper-tile', `url(${paperTile(k)})`); }
    if (!el._sealImg) { el._sealImg = 1; el.style.setProperty('--seal-img', `url(${sealCanvas('城印', 40).toDataURL()})`); } }
};

/* ---- 纸本 gate: the chapter number written by brush on the page, then the seal pressed beside it ---- */
gatePaper = function (ci, onGo) {
  const {el, w} = gateShell('paper2');
  const num = '第' + chapterNo(ci) + '章';
  const stage = h('div', {class: 'gp'});
  const brush = h('div', {class: 'gp__n'}, ...[...num].map((ch, i) => h('span', {text: ch, style: {animationDelay: (300 + i * 520) + 'ms'}})));
  const seal = sealCanvas(S.g.name.slice(0, 4), 92); seal.className = 'gp__seal';
  stage.append(brush, seal); el.append(h('div', {class: 'gate__stage gate__stage--paper2'}, stage));
  setTimeout(() => { seal.classList.add('press'); vibrate([6, 30, 14]); }, 300 + num.length * 520 + 200);
  const cap = gateCaption(el, ci, onGo, w); setTimeout(() => cap.classList.add('on'), 300 + num.length * 520 + 900);
};

/* a surface that the text is written on moves with the text: draw `tex` scrolled by `top`, alternating mirrored
   copies so it can scroll for ever without a seam */
function scrollSurface(c, tex, x, y0, top, H) { const th = tex.height, period = th * 2, o = ((top % period) + period) % period;
  for (let k = -1; k < 4; k++) { const y = k * th - o; if (y > H + 20 || y + th < -20) continue;
    if (((k % 2) + 2) % 2 === 0) c.drawImage(tex, x, y0 + y); else { c.save(); c.translate(0, y0 + y + th); c.scale(1, -1); c.drawImage(tex, x, 0); c.restore(); } } }

/* the handwriting face is fetched up front, so a 纸本 chapter never re-wraps its lines when the font arrives */
try { document.fonts && document.fonts.load('400 18px "CY WenKai"', '天地人').catch(() => {}); } catch (e) {}

/* ===== writing: the story is written in, character by character, by a pen that keeps a hand's rhythm =====
   Each wrapped line is one clip (cheap in Safari); its keyframes step from character to character with a little
   irregularity, an ease inside each character (the stroke speeds up, then lands), a breath after ，、；： and a longer
   one after 。！？. Each character's ink starts wet — a touch heavier, bleeding a hair into the fibres — and settles.
   A tap anywhere finishes what is being written; Reduce Motion writes nothing. Afterwards the paragraph is plain text. */
const PAPER_WRITING = new Set(); let PEN_FREE = 0;   /* one pen: a paragraph that comes into view waits for the one being written */
function paperInkColours(el) {
  const ink = getComputedStyle(el).color, m = ink.match(/[\d.]+/g) || [30, 30, 30], [R, G, B] = m.map(Number);
  const dark = (R * .3 + G * .59 + B * .11) > 128;   /* light ink on dark paper (乌金笺) */
  const wet = dark ? `rgb(${Math.min(255, R + 14)},${Math.min(255, G + 6)},${Math.max(0, B - 30)})` : `rgb(${R * .55 | 0},${G * .55 | 0},${B * .55 | 0})`;
  const bleed = `0 0 .5px rgba(${R},${G},${B},.9), 0 0 2.5px rgba(${R},${G},${B},${dark ? .35 : .28})`;
  return {ink, wet, bleed, dry: `0 0 0 rgba(${R},${G},${B},0), 0 0 0 rgba(${R},${G},${B},0)`};
}
function paperFinish(el) { const w = el._pw; if (!w) return; el._pw = null; PAPER_WRITING.delete(el); clearTimeout(w.to);
  w.anims.forEach(a => { try { a.finish(); } catch (e) {} }); settleText(el, -80); }
function paperWrite(el, speed) {
  if (el._revealed) return 0; el._revealed = true;
  el.setAttribute('aria-label', el.textContent);
  const cs = splitChars(el); if (!cs.length) return 0;
  const lines = splitLines(cs), per = 50 / Math.sqrt(Math.max(.5, speed || 1)), col = paperInkColours(el), anims = [];
  const rnd = rng((el.textContent.length * 131 + el.textContent.charCodeAt(0)) | 0);
  const now = performance.now(), t0 = PAPER_WRITING.size ? Math.min(2500, Math.max(0, PEN_FREE - now) + 120) : 0;
  let t = t0;
  lines.forEach(l => {
    const lr = l.getBoundingClientRect(), lw = lr.width || 1, kids = [...l.childNodes];
    const pts = [[0, 0]]; let lt = 0;
    kids.forEach(ch => {
      const tx = ch.textContent, f = Math.min(1, (ch.getBoundingClientRect().right - lr.left) / lw);
      const punct = /[，、；：。！？…,.;:!?”」』）]/.test(tx), stop = /[。！？…!?]/.test(tx);
      const d = per * (punct ? .45 : .78 + rnd() * .5);
      if (ch.animate) anims.push(ch.animate([{color: col.wet, textShadow: col.bleed}, {color: col.ink, textShadow: col.dry}],
        {duration: 700, delay: Math.round(t + lt), easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'backwards'}));
      lt += d; pts.push([lt, f]);
      if (punct) { lt += (stop ? 230 : 120) / Math.sqrt(Math.max(.5, speed || 1)); pts.push([lt, f]); }
    });
    if (l.animate && lt > 0) {
      const frames = pts.map(([tt, f], i) => ({offset: tt / lt, clipPath: `inset(-30% ${((1 - f) * 100).toFixed(2)}% -30% -4px)`, easing: 'cubic-bezier(.35,.05,.45,1)'}));
      for (let i = 1; i < frames.length; i++) if (frames[i].offset <= frames[i - 1].offset) frames[i].offset = Math.min(1, frames[i - 1].offset + 1e-4);
      frames[0].offset = 0; frames[frames.length - 1].offset = 1;
      anims.push(l.animate(frames, {duration: Math.round(lt), delay: Math.round(t), fill: 'both'}));
    }
    t += lt + 60 + rnd() * 50;   /* the pen lifts and moves to the next line */
  });
  PEN_FREE = now + t;
  el._pw = {anims, to: setTimeout(() => paperFinish(el), t + 760)};
  PAPER_WRITING.add(el);
  return t + 200;
}
/* tap anywhere: finish the paragraph(s) being written (a click, so a swipe to scroll does not count) */
document.addEventListener('click', () => { if (PAPER_WRITING.size) [...PAPER_WRITING].forEach(paperFinish); }, true);

/* ===== the sheet: while the story is swiped the paper lifts a little off the desk and its leading edge bends —
   a soft curl shading at the bottom edge when pulling up, at the top when pulling down — scaled by the swipe speed,
   settling when still. Transforms / opacity only; the scroll handler reads nothing but scrollTop. ===== */
function paperSheet(scr) {
  const rd = scr && scr.querySelector('.rd'); if (!rd || rd._sheet || !rd.parentNode) return; rd._sheet = 1;
  const host = rd.parentNode, top = h('div', {class: 'pcurl pcurl--t'}), bot = h('div', {class: 'pcurl pcurl--b'}), lift = h('div', {class: 'plift'});
  [lift, top, bot].forEach(e => e.setAttribute('aria-hidden', 'true')); rd.after(lift, top, bot);
  let last = rd.scrollTop, lt = 0, v = 0, lb = 0, ltp = 0, run = false;
  const tick = now => {
    if (!rd.isConnected) { run = false; return; }
    const st = rd.scrollTop, dt = Math.min(64, Math.max(8, now - lt)), inst = (st - last) / dt; last = st; lt = now;
    v += (inst - v) * .3;
    const amt = Math.min(1, Math.abs(v) / 2.4), tb = v > .02 ? amt : 0, tt = v < -.02 ? amt : 0;
    lb += (tb - lb) * (tb > lb ? .35 : .09); ltp += (tt - ltp) * (tt > ltp ? .35 : .09);
    const lf = Math.max(lb, ltp);
    bot.style.opacity = lb.toFixed(3); bot.style.transform = `scaleY(${(.35 + .65 * lb).toFixed(3)})`;
    top.style.opacity = ltp.toFixed(3); top.style.transform = `scaleY(${(.35 + .65 * ltp).toFixed(3)})`;
    lift.style.opacity = (lf * .9).toFixed(3);
    if (Math.abs(inst) < .001 && lf < .004) { run = false; bot.style.opacity = top.style.opacity = lift.style.opacity = 0; return; }
    requestAnimationFrame(tick);
  };
  rd.addEventListener('scroll', () => { if (run || (typeof RM !== 'undefined' && RM.matches)) return; run = true; lt = performance.now() - 16; requestAnimationFrame(tick); }, {passive: true});
}
/* installed after every script has loaded, so these are the outermost wrappers */
setTimeout(() => {
  const _rt = revealText;
  revealText = function (el, fam, sp) {
    if (fam !== 'paper') return _rt.apply(this, arguments);
    if (typeof RM !== 'undefined' && RM.matches) { el._revealed = true; return 0; }
    return paperWrite(el, sp);
  };
  const _oc = openChapter;
  openChapter = function () { _oc.apply(this, arguments); try { if (S && S.fam === 'paper' && SCR) paperSheet(SCR); } catch (e) { console.warn(e); } };
}, 0);
