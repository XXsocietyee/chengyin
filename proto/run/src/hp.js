/* HP：一颗实心的心配「HP 4/5」，掉、加、归零、背包、加成那一排都用这一份。和小程序 run-hp 同一组数。
   图形只从 SOLIDM（小程序 run-points/engine/solid.js 原样）取，四套材质整块填满，不描边、不拼点。没开掷骰的路线，字照原来的。 */
const HPX = (() => {
  const BOX = SOLIDM.BOX, mem = {}, on = () => { try { return !!S && !S.g.xmas && STEPS.rolls(); } catch (_) { return false; } }, look = () => { const l = ph().dataset.look; return ['paper', 'survival', 'cyber'].includes(l) ? l : 'stardust'; }, mk = (w, hh) => h('canvas', {width: w, height: hh, 'aria-hidden': 'true'});
  /* 字是深的，底就是亮的 */
  const light = c => { const q = mk(1, 1).getContext('2d'); q.fillStyle = c; q.fillRect(0, 0, 1, 1); const d = q.getImageData(0, 0, 1, 1).data; return d[0] * .3 + d[1] * .59 + d[2] * .11 < 128; }, inkOf = e => { const v = getComputedStyle(e || ph()); return v.getPropertyValue('--ink').trim() || v.color; };
  /* 裂口：从上到下折几折，左右两半各沿着它剪 */
  const CUT = [[12, -4], [13.2, 6], [10.9, 9.2], [13.4, 12.6], [11, 16], [12.6, 28]];
  const outline = (c, k, px) => { const q = SOLIDM.SHAPE[k], z = px / BOX * SOLIDM.LONG / q.s; c.setTransform(z, 0, 0, z, px / 2 - q.x * z, px / 2 - q.y * z); };
  /* what：'' 整颗；dim 还没亮的；lit 亮的那一下；l、r 裂开的两半。px 是边长 */
  function pic(k, lt, px, what) {
    px = Math.round(px); const id = [look(), k, +!!lt, px, what || ''].join(); if (mem[id]) return mem[id]; if (Object.keys(mem).length > 160) Object.keys(mem).forEach(i => delete mem[i]);
    const c = mk(px, px), g = c.getContext('2d');
    /* 星尘那圈同色的光，小图上是光，放到大图上就成了一圈红边：大图只留图形本身 */
    if (!what) { const q = SOLIDM.stamp(mk, k, look(), lt, px); if (look() !== 'stardust' || px < 150) return mem[id] = q; outline(g, k, px); SOLIDM.trace(g, SOLIDM.SHAPE[k].d); g.clip(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(q, 0, 0); return mem[id] = c; }
    if (what === 'lit') { outline(g, k, px); SOLIDM.trace(g, SOLIDM.SHAPE[k].d); g.fillStyle = '#fff4ef'; g.fill(); return mem[id] = c; }
    if (what === 'dim') { g.drawImage(pic(k, lt, px), 0, 0); outline(g, k, px); g.globalCompositeOperation = 'source-atop'; if (lt) { SOLIDM.trace(g, SOLIDM.SHAPE[k].d); g.fillStyle = 'rgba(250,246,238,.62)'; g.fill(); } else { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .74; g.fillStyle = {hp: '#4a101b', sta: '#4a3308', luck: '#0a4227'}[k]; g.fillRect(0, 0, px, px); } return mem[id] = c; }
    const s = what === 'l' ? -9 : 33; outline(g, k, px); g.beginPath(); g.moveTo(s, -4); CUT.forEach(q => g.lineTo(q[0], q[1])); g.lineTo(s, 28); g.closePath(); g.clip(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(pic(k, lt, px), 0, 0); return mem[id] = c;
  }
  const el = (k, size, lt, what, cls) => { const p = pic(k, lt, size * 3, what), c = mk(p.width, p.height); c.className = cls || 'hpx__g'; c.style.width = c.style.height = size + 'px'; c.getContext('2d').drawImage(p, 0, 0); return c; };
  /* 画在大画布上：s 是 24 格里一格多大 */
  const draw = (c, k, x, y, s, lt, what) => { const z = BOX * s; c.drawImage(pic(k, lt, s > 2 ? 320 : 102, what), x - z / 2, y - z / 2, z, z); };

  /* 一颗图形加「HP 4/5」。o = {k, n, max, ink, big}；to(n) 换数，自己演；满了再 to 同一个数，只胀一下。
     big：先放大到约 44，往左、往下长，演完缩回来。少了：裂开、合上、数字翻下去；多了：亮一下、数字翻上去。毫秒都在 T 里 */
  const LONG = 1080, T = {grow: 200, open: [200, 360], shut: [520, 660], roll: [640, 960], back: 820, lit: [200, 700], up: [300, 620]};
  const NAME = {hp: () => on() ? 'HP' : '', sta: () => '体力', luck: () => '幸运'};
  function chip(o) {
    const k = o.k || 'hp', lt = light(o.ink), name = NAME[k](), G = w => { const c = el(k, 62, lt, w, 'hpx__i'); c.style.width = c.style.height = '34px'; return c; }, all = G(''), l = G('l'), r = G('r'), lit = G('lit'), beat = h('span', {class: 'hpx__beat'}, all, l, r, lit), at = h('span', {class: 'hpx__at'}, beat), d = [h('b'), h('b')], roll = h('span', {class: 'hpx__roll'}, ...d), e = h('div', {class: 'hpx is-' + k, role: 'status'}, at, name ? h('span', {class: 'hpx__k', text: name}) : null, h('span', {class: 'hpx__n'}, roll), h('span', {class: 'hpx__m', text: '/' + o.max}));
    e.style.color = o.ink; let n = o.n; [l, r, lit].forEach(q => { q.style.opacity = 0; });
    const paint = () => { roll.getAnimations().forEach(a => a.cancel()); d[0].textContent = n; d[1].textContent = ''; e.classList.toggle('is-last', k === 'hp' && n === 1); e.classList.toggle('is-out', !n); e.setAttribute('aria-label', (name ? name + ' ' : '还剩 ') + n + '/' + o.max); };
    const to = v => { const p = n; n = v; paint(); if (DICE.still()) return; const ease = 'cubic-bezier(.3,.7,.3,1)';
      if (o.big) { const u = m => m / LONG, B = `scale(${k !== 'hp' && ph().offsetWidth < 360 ? 1.8 : 2.05})`/* 窄屏「幸运」两个字更长，让开「提示」 */; e.getAnimations({subtree: true}).forEach(a => a instanceof CSSAnimation || a.cancel());
        at.animate([{transform: 'none', easing: 'cubic-bezier(.2,.8,.3,1)'}, {transform: B, offset: u(T.grow)}, {transform: B, offset: u(T.back), easing: 'cubic-bezier(.4,0,.3,1)'}, {transform: 'none'}], LONG);
        const less = v < p, [r0, r1] = less ? T.roll : T.up; if (v !== p) { d[0].textContent = less ? v : p; d[1].textContent = less ? p : v; const q = [{transform: 'translateY(-22px)'}, {transform: 'none'}]; roll.animate(less ? q : q.reverse(), {delay: r0, duration: r1 - r0, easing: ease, fill: 'both'}); setTimeout(() => n === v && paint(), LONG); }
        if (less) { all.animate([{opacity: 0}, {opacity: 0}], {delay: T.open[0], duration: T.shut[1] - T.open[0]}); const D = T.shut[1] - T.open[0], f = m => (m - T.open[0]) / D; /* 右边挨着字，主要往左裂 */ [[l, -3.8, -9], [r, .3, 3]].forEach(([q, X, d]) => { const g = {opacity: 1, transform: `translateX(${X}px) rotate(${d}deg)`}; q.animate([{opacity: 1, transform: 'none', easing: ease}, {...g, offset: f(T.open[1])}, {...g, offset: f(T.shut[0]), easing: 'ease-in'}, {opacity: 1, transform: 'none'}], {delay: T.open[0], duration: D}); }); }
        else lit.animate([{opacity: 0}, {opacity: .85, offset: .3}, {opacity: 0}], {delay: T.lit[0], duration: T.lit[1] - T.lit[0], easing: 'ease-out'}); return; }
      if (v > p) { d[0].textContent = p; d[1].textContent = v; roll.animate([{transform: 'none'}, {transform: 'translateY(-22px)'}], {duration: 320, easing: ease}).finished.then(() => { if (n === v) paint(); }, () => {}); setTimeout(() => n === v && paint(), 330); } at.animate([{transform: 'none'}, {transform: 'scale(1.22)', offset: .4}, {transform: 'none'}], {duration: 420, easing: 'ease-out'}); lit.animate([{opacity: 0}, {opacity: .85, offset: .35}, {opacity: 0}], {duration: 500, easing: 'ease-out'}); };
    paint(); return {el: e, to, heart: at, light: lt, get n() { return n; }};
  }

  /* 背包和「我的状态」：三样换成同一份实心图形，心自己跳 */
  const swap = (box, sel) => { if (!box || !on()) return; const lt = light(inkOf(SCR)); ['hp', 'sta', 'luck'].forEach(k => box.querySelectorAll(sel + k + ' svg').forEach(s => { const c = el(k, 26, lt); if (k === 'hp') c.classList.add(ST().hp === 1 ? 'hpx--last' : ST().hp ? 'hpx--beat' : 'hpx--out'); s.replaceWith(c); })); };
  const _ss = statsStrip; statsStrip = function () { const e = _ss.apply(this, arguments); swap(e, '.stats__c--'); return e; };
  const _cc = charCard; charCard = function () { const r = _cc.apply(this, arguments); document.querySelectorAll('#ph .cc').forEach(e => swap(e, '.cc__row--')); return r; };
  /* 开了掷骰，「幸运值」写「幸运」 */
  [[STAT_META.luck, 'n', ''], [ITEMS.charm, 'fx', ' +1']].forEach(([o, k, t]) => Object.defineProperty(o, k, {enumerable: true, get: () => (on() ? '幸运' : '幸运值') + t}));
  /* 加成那一排的掌印：一整块，跟着字的颜色 */
  const PAW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 11.200c-3 0-6.300 3.500-6.300 6.300 0 1.900 1.400 2.900 3.100 2.900 1.300 0 2-.6 3.200-.6s1.900.6 3.200.6c1.700 0 3.100-1 3.100-2.900 0-2.800-3.300-6.300-6.300-6.300Z"/><ellipse cx="9" cy="6.500" rx="2.100" ry="2.900" transform="rotate(-8 9 6.500)"/><ellipse cx="15" cy="6.500" rx="2.100" ry="2.900" transform="rotate(8 15 6.500)"/><ellipse cx="4.600" cy="11.200" rx="1.900" ry="2.500" transform="rotate(-24 4.600 11.200)"/><ellipse cx="19.400" cy="11.200" rx="1.900" ry="2.500" transform="rotate(24 19.400 11.200)"/></svg>';
  return {on, look, light, inkOf, pic, el, draw, chip, PAW, LONG};
})();
