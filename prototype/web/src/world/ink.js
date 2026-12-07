/* ===== Auto ink: any text sitting on a solid colour (buttons, chips, pills, badges, cards) gets black or white —
   whichever contrasts more — whenever its own colour falls under 4.5:1 against that fill. Runs on every new screen,
   palette and look change, so no palette can produce light-on-light or dark-on-dark text. ===== */
const inkLum = (r, g, b) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const inkRGBA = s => { const m = (s || '').match(/[\d.]+/g); return m ? {r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1} : null; };
const inkCR = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
function autoInk(root) {
  (root || ph()).querySelectorAll('button,.b,.pill,.chip,.tab,i,b,span:not(.lc):not(.lcs),div:not(.ln)').forEach(el => {
    if (el.closest('svg,canvas,[data-noink]') || el._inkSkip) return;
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
    /* nearest solid fill behind this text */
    let p = el, bg = null; while (p && p !== document.body) { if (p.classList && (p.classList.contains('scr') || p.classList.contains('phone')) && p.querySelector(':scope > canvas.world, :scope canvas.world')) break; const c = inkRGBA(getComputedStyle(p).backgroundColor); if (c && c.a > .6 && !getComputedStyle(p).backgroundImage.includes('url')) { bg = c; break; } if (p.classList && (p.classList.contains('scr') || p.classList.contains('phone'))) break; p = p.parentElement; }
    if (!bg) return;
    if (el.style.getPropertyValue('color') && el.dataset.ink) el.style.removeProperty('color');
    const fg = inkRGBA(getComputedStyle(el).color); if (!fg) return;
    const lb = inkLum(bg.r, bg.g, bg.b), lf = inkLum(fg.r, fg.g, fg.b);
    if (inkCR(lb, lf) >= 4.5) { delete el.dataset.ink; return; }
    const black = inkCR(lb, 0), white = inkCR(lb, 1);
    el.style.setProperty('color', black >= white ? '#0b0b0c' : '#ffffff', 'important'); el.dataset.ink = '1';
  });
}
let inkT = 0; const inkSoon = () => { clearTimeout(inkT); inkT = setTimeout(() => { try { autoInk(); } catch (e) {} }, 120); };
new MutationObserver(ms => { if (ms.some(m => m.type === 'attributes' ? m.target === ph() : [...m.addedNodes].some(n => n.nodeType === 1 && !n.matches('canvas,.lc,.lcs,.tcaret')))) inkSoon(); })
  .observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['data-look', 'data-pal']});
