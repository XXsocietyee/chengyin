/* 看得见的后果：扣一点 HP、只剩 1、一次答对得一颗星、掷出 20。哪种题都走这里，题自己不用管。
   图形和怎么裂都在 hp.js：四套是四种材质，整块实心，裂成两半。得到就是失去倒着放。 */
const FEEL = (() => {
  const SX = 230, SY = 142, BIG = 5, SMALL = {hp: 34 / GEM.BOX, luck: 24 / GEM.BOX, sta: 24 / GEM.BOX}, TAU = Math.PI * 2;
  const look = HPX.look, ez = t => 1 - Math.pow(1 - t, 3), io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const DUR = {stardust: 1150, paper: 1500, survival: 1500, cyber: 1400};

  let cv = null, jobs = [], raf = 0;
  const run = (ms, draw, end) => { if (!cv || !cv.isConnected) { cv = h('canvas', {class: 'fl-c', width: 780, height: 1688, 'aria-hidden': 'true'}); ph().append(cv); } jobs.push({t0: performance.now(), ms: ms * API.slow, draw, end}); if (!raf) raf = requestAnimationFrame(tick); };
  function tick(n) { raf = 0; const c = cv.getContext('2d'); c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 390, 844); const done = []; jobs = jobs.filter(j => { const t = clamp((n - j.t0) / j.ms, 0, 1); if (t < 1) { c.save(); j.draw(c, t); c.restore(); return true; } done.push(j); return false; }); done.forEach(j => j.end && j.end()); if (jobs.length) { if (!raf) raf = requestAnimationFrame(tick); } else if (cv) { cv.remove(); cv = null; } }

  let row = null, rt = 0;
  const X = () => JN.X && JN.X(), inkOf = () => { const x = X(); return !x ? HPX.inkOf(SCR) : /-dot$/.test(x.kind.id) ? getComputedStyle(x.root.querySelector('.jn-h')).color : x.C.ink; };
  /* 只在变的那一刻出来：HP 是一颗心配「HP 4/5」，幸运是一排实心的星。HP 只剩 1 时留着，一直跳到这道题做完 */
  function strip(k, n) { clearTimeout(rt); row && row.remove(); const x = X(), r = row = h('div', {class: 'fl is-' + k, role: 'status'}), ink = inkOf(), lt = r._lt = HPX.light(ink); if (k === 'hp') { r._c = HPX.chip({k, n, max: ST().hpMax, ink}); r.append(r._c.el); } else for (let i = 0; i < 5; i++) r.append(h('i', {class: i < n ? '' : 'off'}, HPX.el(k, 24, lt, '', 'on'), HPX.el(k, 24, lt, 'dim', 'no'))); (x ? x.root : ph()).append(r); if (!DICE.still()) r.animate([{opacity: 0, transform: 'translateY(-10px)'}, {opacity: 1, transform: 'none'}], {duration: 200, easing: 'ease-out'}); return r; }
  const gone = (r, ms) => { rt = setTimeout(() => { r.classList.add('bye'); setTimeout(() => r.remove(), 320); if (row === r) row = null; }, ms); };
  const slot = (r, i) => { const q = JN.u.rect(r._c ? r._c.heart : r.children[i]); return [q.x + q.w / 2, q.y + q.h / 2]; };

  function hit(a, el) { const e = h('i', {class: 'fl-h'}); ph().append(e); setTimeout(() => e.remove(), 620); if (!el && X()) return; /* 题里答错只有红边，整屏不晃 */ el = el || SCR; if (DICE.still() || !el) return; el.animate([0, -1, .85, -.55, .3, 0].map((v, i) => ({translate: v * a + 'px ' + (i % 2 ? .3 : -.3) * v * a + 'px'})), {duration: 300, easing: 'ease-out'}); }

  function lose(v0, v1) {
    const x = X(), still = DICE.still(); hit(8); vibrate([30, 30, 60]); SFX.cue('no'); if (!x) return still || brk(195, 300, false, null);
    const r = strip('hp', v0); const end = () => v1 === 1 ? r.classList.add('last') : gone(r, 900);
    if (still) { r._c.to(v1); return end(); }
    const S = SMALL.hp; setTimeout(() => { if (!r.isConnected) return; const [sx, sy] = slot(r); r._c.to(v1); run(260, (c, t) => { const u = ez(t); HPX.draw(c, 'hp', sx + (SX - sx) * u, sy + (SY - sy) * u, S + (BIG - S) * u, r._lt); }, () => brk(SX, SY, r._lt, end)); }, 330);
  }
  function brk(x, y, lt, end) { const L = look(), q = X() && X().root; q && (q.classList.add('fl-q'), setTimeout(() => q.classList.remove('fl-q'), DUR[L] * .6 * API.slow)); SFX.cue('lose'); vibrate(40); run(DUR[L], (c, t) => HPX.crack(c, 'hp', t, x, y, BIG, lt), end); }

  /* 得到：同一种材料倒着放，拼好了落回那一排 */
  function gain(k, v0, v1, at) {
    const r = strip(k, v0), i = v1 - 1, e = r.children[i], full = v0 === v1, S = SMALL[k]; if (!r._c) r.setAttribute('aria-label', '幸运 ' + v1); const end = () => { if (r._c) r._c.to(v1); else e.classList.remove('off'); vibrate(16); SFX.cue('gain'); if (!r._c && !DICE.still()) e.animate([{transform: 'scale(1.7)'}, {transform: 'scale(.9)', offset: .6}, {transform: 'none'}], {duration: 340, easing: 'ease-out'}); if (v1 > 1 || k !== 'hp') gone(r, 1500); };
    if (DICE.still() || full) return end(); const L = look(), [x, y] = at || [SX, SY];
    run(DUR[L] * .62, (c, t) => HPX.crack(c, k, 1 - io(t), x, y, BIG, r._lt), () => { const [sx, sy] = slot(r, i); run(280, (c, t) => { const u = io(t); HPX.draw(c, k, x + (sx - x) * u, y + (sy - y) * u, BIG + (S - BIG) * u, r._lt); }, end); });
  }
  /* 掷出 20：二十道光，一面一道 */
  function nova(x, y, col) { if (DICE.still()) return; const L = look(); run(900, (c, t) => { const e = ez(t); c.strokeStyle = c.fillStyle = col; c.globalAlpha = 1 - t * t; c.lineCap = L === 'paper' ? 'butt' : 'round'; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU - Math.PI / 2, r0 = 70 + 250 * e * e, r1 = 70 + 330 * e, p = [Math.cos(a), Math.sin(a)]; if (L === 'stardust') { for (let j = 0; j < 5; j++) { const r = r0 + (r1 - r0) * j / 4; c.beginPath(); c.arc(x + p[0] * r, y + p[1] * r, 2.6 - j * .4, 0, TAU); c.fill(); } } else { c.lineWidth = L === 'paper' ? 7 : 3; if (L === 'cyber') { c.shadowColor = col; c.shadowBlur = 14; } c.beginPath(); c.moveTo(x + p[0] * r0, y + p[1] * r0); c.lineTo(x + p[0] * r1, y + p[1] * r1); c.stroke(); } } }); }

  /* slow 只给截图检查用：放慢几倍 */
  const API = {lose, gain, hit, nova, slow: 1};

  /* 接到规则上 */
  const _sa = statAdd; statAdd = function (k, d, why) { const v0 = ST()[k], q = _sa.apply(this, arguments); if (k === 'hp' && q < 0) lose(v0, v0 + q); else if (k === 'hp' && q > 0 && X() && !HEAL.on) gain('hp', v0, v0 + q); return q; };
    const _ow = JN.onwin; JN.onwin = () => { _ow && _ow(); const x = X(); if (!x || x.kind.id === 'story') return; if (row && row.classList.contains('last')) row.classList.remove('last'), gone(row, 200); if (x.st._missed) return SFX.cue('ok2'); SFX.cue('ok'); const v = ST().luck; setTimeout(() => X() === x && gain('luck', v, Math.min(5, v + 1)), DICE.still() ? 0 : 650); };
  return API;
})();
