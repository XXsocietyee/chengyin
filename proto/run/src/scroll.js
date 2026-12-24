/* 故事里的图跟着手指走。
   ① 图先被盖着，滑到它时从下往上揭开；揭开过就不再盖回去，也不再逐帧重画，所以来回滑不会闪；
   ② 图在框里走得比页面慢一点。能用滚动时间线就交给它（和页面同一拍），不能用就直接按滚动位置算，不追、不缓动，所以不会跳。
   框本身一动不动：原页面有两段代码轮流改同一个框的位置（按进度缩放、跟着手机歪），在 run.css 里都停了。
   没滑动以前整张不露；滑到一半停下来，它自己在 0.6 秒里合完，不会停成半张。
   揭开的边按主题换：星尘渐显、纸本平推、末世化霜、城市百叶。 */
const LENS = (() => {
  const EDGE = {stardust: 'soft', paper: 'flat', survival: 'melt', cyber: 'slat'}, pc = v => (v * 100).toFixed(2) + '%', AUTO = !!(window.CSS && CSS.supports('(animation-timeline:view()) and (view-timeline-name:--a)'));
  const WAVE = Array.from({length: 61}, (_, i) => { const x = i / 60 * 6.283; return .5 + .3 * Math.sin(x * 1.5 + .6) + .2 * Math.sin(x * 3.2 + 2); });
  const cut = {
    soft: p => [`linear-gradient(to top,#000 ${pc(p * 1.35 - .35)},transparent ${pc(p * 1.35)})`, ''],
    flat: p => [`linear-gradient(to top,#000 ${pc(p)},transparent ${pc(p)})`, ''],
    melt: p => ['', 'polygon(' + WAVE.map((w, i) => pc(i / 60) + ' ' + pc(1 - clamp(p * 1.6 - w * .6, 0, 1))).join(',') + ',100% 100%,0 100%)'],
    slat: p => { const n = 9, a = []; for (let i = 0; i < n; i++) { const b = i / n, e = b + clamp(p * 1.8 - b * .8, 0, 1) / n; a.push(`#000 ${pc(b)},#000 ${pc(e)},transparent ${pc(e)},transparent ${pc((i + 1) / n)}`); } return [`linear-gradient(to top,${a.join(',')})`, '']; }
  };
  const _hero = hero; hero = function () { const el = _hero.apply(this, arguments), im = el.querySelector('img'), s = h('span', {class: 'lens'}), c = h('span', {class: 'lens__c'}); im.replaceWith(s); c.append(im); s.append(c); return el; };
  let raf = 0, idle = 0; const seen = new Set();
  const topOf = (e, rd) => { let y = 0; while (e && e !== rd) { y += e.offsetTop; e = e.offsetParent; } return e ? y : null; };
  function tick() {
    raf = 0; const rd = SCR && SCR.querySelector('.rd'); if (!rd) return; const H = rd.clientHeight; let more = 0;
    rd.querySelectorAll('.hero .lens').forEach(s => {
      const el = s.parentNode, y0 = topOf(el, rd), hh = el.offsetHeight; if (y0 == null || !hh) return; const y = y0 - rd.scrollTop, c = s.firstChild; if (y > H + 80 || y + hh < -80) return;
      if (!AUTO && !DICE.still()) c.firstChild.style.translate = '0 ' + (clamp((y + hh / 2 - H / 2) / ((H + hh) / 2), -1, 1) * 11).toFixed(2) + '%';
      if (s._p >= 1) return; const key = S.g.id + '/' + S.ci; if (DICE.still() || seen.has(key + S.t0)) s._p = 1; else { const t = rd._mv ? clamp((.84 - y / H) / .36, 0, 1) : 0, now = performance.now(), dt = Math.min(50, now - (s._at || now)); s._at = now; if (rd._mv && t > 0 && now - rd._mv > 160) { s._to = 1; s._p = Math.min(1, (s._p || 0) + dt / 600); more = s._p < 1 ? 1 : more; } else { s._to = Math.max(s._to || 0, t); s._p = (s._p || 0) + (s._to - (s._p || 0)) * .2; } if (s._to >= 1 && s._p > .992) s._p = 1; else if (Math.abs(s._to - s._p) > .002) more = 1; }
      if (s._p >= 1) { seen.add(key + S.t0); s.style.webkitMaskImage = s.style.maskImage = s.style.clipPath = 'none'; s.classList.add('lens--on'); return; }
      const [g, k] = cut[EDGE[ph().dataset.look] || 'soft'](s._p); s.style.webkitMaskImage = s.style.maskImage = g || 'none'; s.style.clipPath = k || 'none';
    });
    if (more) kick();
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
  document.addEventListener('scroll', e => { const rd = e.target; if (rd && rd.classList && rd.classList.contains('rd') && e.isTrusted && (rd._mv || rd.scrollTop > 2)) { rd._mv = performance.now(); clearTimeout(idle); idle = setTimeout(kick, 180); } kick(); }, {capture: true, passive: true}); addEventListener('resize', kick);
  const _oc = openChapter; openChapter = function () { const r = _oc.apply(this, arguments); tick(); kick(); setTimeout(kick, 400); return r; };
  return {kick, AUTO};
})();
