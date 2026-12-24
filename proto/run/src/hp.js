/* HP：一颗实心的心配「HP 4/5」，掉、加、归零、背包、加成那一排都用这一份。和小程序 run-hp 同一组数。
   图形只从 GEM（小程序 run-points/engine/solid.js 原样）取，四套材质整块填满，不描边、不拼点。没开掷骰的路线，字照原来的。 */
const HPX = (() => {
  const TAU = Math.PI * 2, BOX = GEM.BOX, mem = {}, on = () => { try { return !!S && !S.g.xmas && STEPS.rolls(); } catch (_) { return false; } }, look = () => { const l = ph().dataset.look; return ['paper', 'survival', 'cyber'].includes(l) ? l : 'stardust'; }, mk = (w, hh) => h('canvas', {width: w, height: hh, 'aria-hidden': 'true'});
  /* 字是深的，底就是亮的 */
  const light = c => { const q = mk(1, 1).getContext('2d'); q.fillStyle = c; q.fillRect(0, 0, 1, 1); const d = q.getImageData(0, 0, 1, 1).data; return d[0] * .3 + d[1] * .59 + d[2] * .11 < 128; }, inkOf = e => { const v = getComputedStyle(e || ph()); return v.getPropertyValue('--ink').trim() || v.color; };
  /* 裂口：从上到下折几折，左右两半各沿着它剪 */
  const CUT = [[12, -4], [13.2, 6], [10.9, 9.2], [13.4, 12.6], [11, 16], [12.6, 28]];
  const outline = (c, k, px) => { const q = GEM.SHAPE[k], z = px / BOX * GEM.LONG / q.s; c.setTransform(z, 0, 0, z, px / 2 - q.x * z, px / 2 - q.y * z); };
  /* what：'' 整颗；dim 还没亮的；lit 亮的那一下；l、r 裂开的两半。px 是边长 */
  function pic(k, lt, px, what) {
    px = Math.round(px); const id = [look(), k, +!!lt, px, what || ''].join(); if (mem[id]) return mem[id]; if (Object.keys(mem).length > 160) Object.keys(mem).forEach(i => delete mem[i]);
    const c = mk(px, px), g = c.getContext('2d');
    /* 星尘那圈同色的光，小图上是光，放到大图上就成了一圈红边：大图只留图形本身 */
    if (!what) { const q = GEM.stamp(mk, k, look(), lt, px); if (look() !== 'stardust' || px < 200) return mem[id] = q; outline(g, k, px); GEM.trace(g, GEM.SHAPE[k].d); g.clip(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(q, 0, 0); return mem[id] = c; }
    if (what === 'lit') { outline(g, k, px); GEM.trace(g, GEM.SHAPE[k].d); g.fillStyle = '#fff4ef'; g.fill(); return mem[id] = c; }
    if (what === 'dim') { g.drawImage(pic(k, lt, px), 0, 0); outline(g, k, px); g.globalCompositeOperation = 'source-atop'; if (lt) { GEM.trace(g, GEM.SHAPE[k].d); g.fillStyle = 'rgba(250,246,238,.62)'; g.fill(); } else { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .74; g.fillStyle = {hp: '#4a101b', sta: '#4a3308', luck: '#0a4227'}[k]; g.fillRect(0, 0, px, px); } return mem[id] = c; }
    const s = what === 'l' ? -9 : 33; outline(g, k, px); g.beginPath(); g.moveTo(s, -4); CUT.forEach(q => g.lineTo(q[0], q[1])); g.lineTo(s, 28); g.closePath(); g.clip(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(pic(k, lt, px), 0, 0); return mem[id] = c;
  }
  const el = (k, size, lt, what, cls) => { const p = pic(k, lt, size * 3, what), c = mk(p.width, p.height); c.className = cls || 'hpx__g'; c.style.width = c.style.height = size + 'px'; c.getContext('2d').drawImage(p, 0, 0); return c; };
  /* 画在大画布上：s 是 24 格里一格多大 */
  const draw = (c, k, x, y, s, lt, what) => { const z = BOX * s; c.drawImage(pic(k, lt, s > 2 ? 320 : 102, what), x - z / 2, y - z / 2, z, z); };

  /* 大的那颗怎么没的。t：0 完整，1 没了；得到就是倒着放。四套分量不一样：石头滑开、纸打着转飘、铁直着砸下去、灯先闪几下 */
  const FLICK = [1, .25, 1, 1, .2, .8, .2, 1, .35];
  function crack(c, k, t, x, y, s, lt) {
    const L = look(), a = L === 'cyber' ? .4 : .16, gap = Math.min(1, t / .16), u = clamp((t - a) / (1 - a), 0, 1), e = 1 - Math.pow(1 - u, 3), out = 1 - clamp((u - .72) / .28, 0, 1), m = c.globalAlpha;
    [-1, 1].forEach(d => { let X = d * 4.5 * gap, Y = 0, r = d * .07 * gap, z = 1, f = 1, o = out;
      if (L === 'stardust') { X += d * 46 * e; Y = 70 * u * u; r += d * .3 * e; z = 1 - .4 * u; o = 1 - u * u; }
      else if (L === 'paper') { f = Math.cos(u * (d > 0 ? 6 : 4.8)); f = Math.sign(f) * Math.max(.12, Math.abs(f)); X += d * 74 * u + Math.sin(u * 6 + d) * 22 * u; Y = 560 * u * u + (d > 0 ? 70 * u : 0); r += d * .85 * u; }
      else if (L === 'survival') { X += d * 40 * u; Y = 640 * u * u; r += d * .75 * u; }
      else { if (t < a) o = FLICK[Math.min(8, Math.floor(t / a * 9))]; else o *= .55; X += d * 52 * u; Y = 620 * u * u - 26 * u; r += d * 1.4 * u; }
      c.save(); c.globalAlpha = m * o; c.translate(x + X, y + Y); c.rotate(r); c.scale(f * z, z); draw(c, k, 0, 0, s, lt, d < 0 ? 'l' : 'r'); c.restore(); });
  }

  /* 一颗图形加「HP 4/5」。o = {k, n, max, ink}；to(n) 换数，自己演；满了再 to 同一个数，只胀一下 */
  const NAME = {hp: () => on() ? 'HP' : '', sta: () => '体力', luck: () => '幸运'};
  function chip(o) {
    const k = o.k || 'hp', lt = light(o.ink), name = NAME[k](), G = w => el(k, 34, lt, w, 'hpx__i'), all = G(''), l = G('l'), r = G('r'), lit = G('lit'), beat = h('span', {class: 'hpx__beat'}, all, l, r, lit), at = h('span', {class: 'hpx__at'}, beat), d = [h('b'), h('b')], roll = h('span', {class: 'hpx__roll'}, ...d), e = h('div', {class: 'hpx is-' + k, role: 'status'}, at, name ? h('span', {class: 'hpx__k', text: name}) : null, h('span', {class: 'hpx__n'}, roll), h('span', {class: 'hpx__m', text: '/' + o.max}));
    e.style.color = o.ink; let n = o.n; [l, r, lit].forEach(q => { q.style.opacity = 0; });
    const paint = () => { d[0].textContent = n; d[1].textContent = ''; e.classList.toggle('is-last', k === 'hp' && n === 1); e.classList.toggle('is-out', !n); e.setAttribute('aria-label', (name ? name + ' ' : '还剩 ') + n + '/' + o.max); };
    const to = v => { const p = n; n = v; paint(); if (DICE.still()) return; const ease = 'cubic-bezier(.3,.7,.3,1)';
      if (v < p) { d[1].textContent = p; roll.animate([{transform: 'translateY(-22px)'}, {transform: 'none'}], {duration: 320, easing: ease}); at.animate([{transform: 'none'}, {transform: 'scale(.76)', offset: .28}, {transform: 'scale(.82)', offset: .58}, {transform: 'none'}], {duration: 500, easing: 'ease-out'});
        all.animate([{opacity: 0}, {opacity: 0}], 620); [[l, -1], [r, 1]].forEach(([q, s]) => q.animate([{opacity: 1, transform: 'none'}, {opacity: 1, transform: `translateX(${s * 2.6}px) rotate(${s * 7}deg)`, offset: .24}, {opacity: 1, transform: `translateX(${s * 2.6}px) rotate(${s * 7}deg)`, offset: .55}, {opacity: 1, transform: 'none'}], {duration: 620, easing: 'ease-in-out'})); }
      else { if (v > p) { d[0].textContent = p; d[1].textContent = v; roll.animate([{transform: 'none'}, {transform: 'translateY(-22px)'}], {duration: 320, easing: ease}).finished.then(() => { if (n === v) paint(); }, () => {}); setTimeout(() => n === v && paint(), 330); } at.animate([{transform: 'none'}, {transform: 'scale(1.22)', offset: .4}, {transform: 'none'}], {duration: 420, easing: 'ease-out'}); lit.animate([{opacity: 0}, {opacity: .85, offset: .35}, {opacity: 0}], {duration: 500, easing: 'ease-out'}); } };
    paint(); return {el: e, to, heart: at, light: lt, get n() { return n; }};
  }

  /* 背包和「我的状态」：三样换成同一份实心图形，心自己跳 */
  const swap = (box, sel) => { if (!box || !on()) return; const lt = light(inkOf(SCR)); ['hp', 'sta', 'luck'].forEach(k => box.querySelectorAll(sel + k + ' svg').forEach(s => { const c = el(k, 26, lt); if (k === 'hp') c.classList.add(ST().hp === 1 ? 'hpx--last' : ST().hp ? 'hpx--beat' : 'hpx--out'); s.replaceWith(c); })); };
  const _ss = statsStrip; statsStrip = function () { const e = _ss.apply(this, arguments); swap(e, '.stats__c--'); return e; };
  const _cc = charCard; charCard = function () { const r = _cc.apply(this, arguments); document.querySelectorAll('#ph .cc').forEach(e => swap(e, '.cc__row--')); return r; };
  /* 加成那一排的掌印：一整块，跟着字的颜色 */
  const PAW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 11.200c-3 0-6.300 3.500-6.300 6.300 0 1.900 1.400 2.900 3.100 2.900 1.300 0 2-.6 3.200-.6s1.900.6 3.200.6c1.700 0 3.100-1 3.100-2.900 0-2.800-3.300-6.300-6.300-6.300Z"/><ellipse cx="9" cy="6.500" rx="2.100" ry="2.900" transform="rotate(-8 9 6.500)"/><ellipse cx="15" cy="6.500" rx="2.100" ry="2.900" transform="rotate(8 15 6.500)"/><ellipse cx="4.600" cy="11.200" rx="1.900" ry="2.500" transform="rotate(-24 4.600 11.200)"/><ellipse cx="19.400" cy="11.200" rx="1.900" ry="2.500" transform="rotate(24 19.400 11.200)"/></svg>';
  return {on, look, light, inkOf, pic, el, draw, crack, chip, PAW};
})();
