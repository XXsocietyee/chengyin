/* ===== Chapter entrance (rybinandy timing): black (or the paper colour) → the title and the FIRST paragraph appear centred,
   revealed the look's own way → the block glides up into place → the background un-blurs in → the rest of the story,
   then the HUD. Paper text is written in as you read; weather text slides across the glass; city text decodes. ===== */
function splitChars(el) {
  const out = [];
  [...el.childNodes].forEach(n => { if (n.nodeType !== 3) return; const wrap = document.createElement('span'); wrap.className = 'lcs';
    [...n.textContent].forEach(c => { const s = document.createElement('span'); s.className = 'lc'; s.textContent = c; wrap.append(s); out.push(s); }); n.replaceWith(wrap); });
  return out;
}
const GLYPHS = '░▒▓<>/\\|=+*#01ABCDEFXZ';
/* group the characters into the lines they actually wrap to, so a reveal animates a handful of line boxes instead of
   hundreds of characters (per-character clip/blur animations ran at 8-12 fps in Safari) */
function splitLines(cs) {
  const tops = cs.map(c => c.offsetTop), lines = []; let cur = null, top = null;
  cs.forEach((c, i) => { if (!cur || Math.abs(tops[i] - top) > 4 || c.parentNode !== cur.parentNode) { cur = document.createElement('span'); cur.className = 'll'; c.before(cur); lines.push(cur); top = tops[i]; } cur.append(c); });
  return lines;
}
/* when a reveal is over the paragraph goes back to plain text: no leftover spans, and VoiceOver reads whole sentences */
function settleText(el, ms) { setTimeout(() => { if (!el.isConnected) return; el.querySelectorAll('.lcs').forEach(w => w.replaceWith(document.createTextNode(w.textContent))); el.normalize(); el.classList.remove('mist'); }, ms + 80); }
/* returns ms the reveal takes */
function revealText(el, fam, speed) {
  speed = speed || 1;
  if (el._revealed) return 0; el._revealed = true;
  el.setAttribute('aria-label', el.textContent);
  const cs = splitChars(el); const n = cs.length; if (!n) return 0;
  if (fam === 'paper') {            /* handwritten: the pen runs along each line, left to right, one line after another */
    let t = 0; splitLines(cs).forEach(l => { const d = l.childNodes.length * 46 / speed; l.style.animation = `chWrite ${Math.round(d)}ms linear ${Math.round(t)}ms both`; t += d; }); settleText(el, t); return t + 200;
  }
  if (fam === 'stardust') {         /* focus: each line pulls into focus, in reading order */
    let t = 0; splitLines(cs).forEach(l => { l.style.animation = `chFocus .9s cubic-bezier(.2,.8,.2,1) ${Math.round(t)}ms both`; t += Math.max(140, l.childNodes.length * 14 / speed); }); settleText(el, t + 900); return t + 900;
  }
  if (fam === 'survival') {         /* condensation: characters bead up in scattered order while the whole paragraph clears from a blur */
    const span = Math.min(1400, 500 + n * 9) / speed; el.classList.add('mist'); el.style.setProperty('--mist', Math.round(span + 500) + 'ms');
    cs.forEach((c, i) => { const d = (i / n) * span * .45 + Math.random() * span * .55; c.style.animation = `chBead .7s ease-out ${d.toFixed(0)}ms both`; }); settleText(el, span + 800); return span + 800;
  }
  /* city: typed — an uneven typing rhythm, no caret (owner, round 3). Driven by CSS delays, not timers, so a
     throttled or backgrounded tab can never leave a paragraph half typed. */
  let total = 0; cs.forEach(c => { c.style.animation = `chType 1ms steps(1,end) ${Math.round(total)}ms both`; total += (/[，。、；：！？]/.test(c.textContent) ? 120 : 18 + Math.random() * 34) / speed; });
  settleText(el, total + 100); return total + 200;
}

const _openChapterIntro = openChapter;
openChapter = function () {
  _openChapterIntro.apply(this, arguments);
  const el = SCR, rd = el && el.querySelector('.rd'), inn = rd && rd.querySelector('.rd__in'); if (!inn) return;
  const fam = S.fam, light = getComputedStyle(ph()).getPropertyValue('--light').trim() === '1';
  /* the chapter opens with its first paragraph; the stop list follows it */
  const chh = inn.querySelector('.chh'), first = inn.querySelector('.grp .ln'), cr = inn.querySelector('.cr');
  if (cr && first) first.after(cr);
  /* everything except title + first paragraph waits */
  const hide = []; inn.querySelectorAll('.rd__in > *, .grp > *').forEach(x => { if (x === chh || x === first || x.classList.contains('grp') || x.classList.contains('rd__end')) return; x.classList.add('cin-h'); hide.push(x); });
  el.classList.add('cin', light ? 'cin--light' : 'cin--dark');
  const keep = [chh, first].filter(Boolean);
  /* centre the kept block */
  const pr = rd.getBoundingClientRect(), fit = pr.height / rd.clientHeight;
  const top = Math.min(...keep.map(k => k.getBoundingClientRect().top)), bot = Math.max(...keep.map(k => k.getBoundingClientRect().bottom));
  const dy = ((pr.top + pr.height / 2) - (top + bot) / 2) / fit;
  inn.style.transform = `translateY(${dy.toFixed(1)}px)`;
  chh && chh.classList.add('cin-t');
  if (first) { first.style.opacity = 1; first.style.transform = 'none'; first.classList.add('cin-f'); }
  let gone = false; const release = () => { if (gone) return; gone = true;
    inn.classList.add('cin-go'); inn.style.transform = '';
    el.classList.add('cin-bg');
    hide.forEach((x, i) => setTimeout(() => x.classList.remove('cin-h'), 160 + Math.min(i, 8) * 40));
    setTimeout(() => { el.classList.add('cin-hud'); rd.dispatchEvent(new Event('scroll')); }, 450);
    setTimeout(() => { el.classList.remove('cin', 'cin-bg', 'cin-hud', 'cin--light', 'cin--dark'); inn.classList.remove('cin-go'); rd.dispatchEvent(new Event('scroll')); }, 1100);
  };
  el.addEventListener('pointerdown', release, {once: true});
  setTimeout(() => {
    chh && chh.classList.add('on');
    const d = first ? revealText(first, fam, first.textContent.length > 90 ? 1.8 : 1) : 0;
    setTimeout(release, RM.matches ? 0 : 300 + Math.min(d, 900));
  }, RM.matches ? 0 : light ? 260 : 200);
};

/* paper: every later line is written in the first time it comes into view */
const inkIO = new IntersectionObserver(es => es.forEach(en => { if (!en.isIntersecting) return; inkIO.unobserve(en.target); if (!S) return; revealText(en.target, S.fam, {paper: 2.4, survival: 1.4, stardust: 1.6, cyber: 1.8}[S.fam] || 1.6); }), {threshold: .4});
const _openChapterInk = openChapter;
openChapter = function () { _openChapterInk.apply(this, arguments); if (!SCR) return; const scr = SCR; setTimeout(() => scr.isConnected && scr.querySelectorAll('.rd__in .ln').forEach(l => { if (!l._revealed) inkIO.observe(l); }), 2700); };

/* Reduce Motion: no character reveals, no glide, no confetti; the camera cuts instead of flying */
const RM_MQ = matchMedia('(prefers-reduced-motion: reduce)'); const RM = {get matches() { return RM_MQ.matches || document.documentElement.dataset.rm === '1' || !!document.querySelector('#ph.reduced'); }};   /* the in-app 动态效果 switch counts too (review r3-6) */
const _revealText = revealText; revealText = function (el, fam, sp) { if (RM.matches) { el._revealed = true; return 0; } return _revealText(el, fam, sp); };
const _celebrate = celebrate; celebrate = function (a, b) { if (!RM.matches) _celebrate(a, b); };
/* VoiceOver: decorative canvases are hidden; the story text and controls are what it reads */
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; (n.tagName === 'CANVAS' ? [n] : [...n.querySelectorAll('canvas')]).forEach(c => { if (!c.closest('.gk,.pet3d')) c.setAttribute('aria-hidden', 'true'); }); }))).observe(document.body, {childList: true, subtree: true});
