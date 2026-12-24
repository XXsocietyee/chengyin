/* 看得见的后果：掉一颗心、只剩一颗、一次答对得一颗星、掷出 20。哪种题都走这里，题自己不用管。
   四套主题是四种材料，不是四种颜色：星尘 = 一把尘，纸本 = 剪开的一张，末世 = 一条心跳线，城市 = 一根灯管。得到就是失去倒着放。 */
const FEEL = (() => {
  const HEART = 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z', STAR = 'M12 3l2.4 5.6 6.1.6-4.6 4 1.4 6-5.3-3.2L6.7 19.2l1.4-6-4.6-4 6.1-.6z';
  const PATH = {hp: HEART, luck: STAR, sta: 'M13.5 2.5 5 13.5h5.5L9.500 21.500 19 10h-6z'}, MID = {hp: 13.4, luck: 11.6, sta: 12}, RED = '#ff453a', SX = 230, SY = 142, BIG = 5, TAU = Math.PI * 2;
  const look = () => ph().dataset.look || 'stardust', ez = t => 1 - Math.pow(1 - t, 3), io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, rnd = (a, b) => a + Math.random() * (b - a);
  /* 形状的点：描边一圈、里面一把 */
  const SH = {}; const shape = k => { if (SH[k]) return SH[k]; const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', PATH[k]); const L = p.getTotalLength(), line = [], fill = [], P = new Path2D(PATH[k]), c = h('canvas').getContext('2d'); for (let i = 0; i <= 120; i++) { const q = p.getPointAtLength(L * i / 120); line.push([q.x - 12, q.y - MID[k]]); } let g = 0; while (fill.length < 240 && g++ < 4000) { const x = Math.random() * 24, y = Math.random() * 24; if (c.isPointInPath(P, x, y)) fill.push({x: x - 12, y: y - MID[k], a: rnd(0, TAU), v: rnd(30, 210), r: rnd(.7, 2.3), w: rnd(0, 9)}); } return SH[k] = {P, line, fill}; };
  const put = (c, k, x, y, s, r, sx) => { c.translate(x, y); c.rotate(r || 0); c.scale(s * (sx == null ? 1 : sx), s); c.translate(-12, -MID[k]); };

  /* t 从 0 到 1：0 是完整的，1 是没了 */
  const MAT = {
    stardust(c, k, t, X, Y, s, col, ink) { const S = shape(k), a = t < .14 ? 1 - .45 * io(t / .14) : 0, u = clamp((t - .14) / .86, 0, 1), e = ez(u); S.fill.forEach(q => { const n = a || .55 + e * .2, x = X + q.x * s * n + Math.cos(q.a + e * 1.4) * q.v * e, y = Y + q.y * s * n + Math.sin(q.a + e * 1.4) * q.v * e * .9 + 60 * u * u; c.globalAlpha = (1 - u * u) * (.65 + .35 * Math.sin(q.w + t * 22)); c.fillStyle = q.r > 1.7 ? ink : col; const r = q.r * (a ? 1.35 : 1.25 - .6 * u); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }); },
    paper(c, k, t, X, Y, s, col) { const P = shape(k).P, u = clamp((t - .16) / .84, 0, 1), gap = Math.min(1, t / .16); [-1, 1].forEach(d => { const sway = Math.sin(u * 6 + d) * 22 * u, x = X + d * (4.5 * gap + 74 * u) + sway, y = Y + 560 * u * u + (d > 0 ? 70 * u : 0), f = Math.cos(u * (d > 0 ? 6 : 4.8)); c.save(); put(c, k, x, y, s, d * (.1 * gap + .9 * u), Math.sign(f) * Math.max(.12, Math.abs(f))); c.beginPath(); const z = [[12, -2], [13.2, 6], [10.9, 9.2], [13.4, 12.6], [11, 16], [12.6, 26]]; c.moveTo(d < 0 ? -6 : 30, -2); z.forEach(q => c.lineTo(q[0], q[1])); c.lineTo(d < 0 ? -6 : 30, 26); c.closePath(); c.clip(); c.shadowColor = '#0006'; c.shadowBlur = 8; c.shadowOffsetY = 4; c.fillStyle = f < 0 ? '#a8322a' : col; c.fill(P); c.restore(); }); },
    survival(c, k, t, X, Y, s, col) { const L = shape(k).line, n = L.length - 1, u = io(clamp(t / .5, 0, 1)), flat = clamp((t - .5) / .22, 0, 1), beat = v => { const q = (v - .5) * 14; return Math.abs(q) > 1.6 ? 0 : (q < -.5 ? -.25 * (q + 1.6) : q < .2 ? 1.7 * (q + .5) - .28 : 1 - 1.4 * (q - .2)) * -46; }; c.globalAlpha = 1 - clamp((t - .8) / .2, 0, 1); c.strokeStyle = col; c.lineWidth = 4 - 1.6 * u; c.lineJoin = c.lineCap = 'round'; c.beginPath(); L.forEach((q, i) => { const v = i / n, x = (X + q[0] * s) * (1 - u) + 390 * v * u, y = (Y + q[1] * s) * (1 - u) + (Y + beat(v) * (1 - flat)) * u; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); if (u < .3) { c.save(); c.globalAlpha = 1 - u / .3; put(c, k, X, Y, s); c.fillStyle = col; c.fill(shape(k).P); c.restore(); } },
    cyber(c, k, t, X, Y, s, col) { const L = shape(k).line, F = [1, .15, 1, 1, .08, .7, .1, 1, 0], on = t < .4 ? F[Math.floor(t / .4 * 9)] : 0, u = clamp((t - .4) / .6, 0, 1); [[0, 41], [40, 82], [81, 120]].forEach((g, j) => { const m = L[Math.round((g[0] + g[1]) / 2)], d = j - 1; c.save(); c.translate(X + m[0] * s + d * 46 * u, Y + m[1] * s + 640 * u * u - (1 - Math.abs(d)) * 34 * u); c.rotate((d || .6) * 2.6 * u); c.beginPath(); for (let i = g[0]; i <= g[1]; i++) { const x = (L[i][0] - m[0]) * s, y = (L[i][1] - m[1]) * s; i > g[0] ? c.lineTo(x, y) : c.moveTo(x, y); } c.lineCap = c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#6f7480'; c.globalAlpha = 1 - clamp((u - .75) / .25, 0, 1); c.stroke(); if (on) { c.globalAlpha = on; c.shadowColor = col; c.shadowBlur = 26; c.strokeStyle = col; c.stroke(); c.shadowBlur = 0; c.lineWidth = 2.2; c.strokeStyle = '#fff'; c.stroke(); } c.restore(); }); if (u > 0 && u < .5) for (let i = 0; i < 16; i++) { const a = i * 2.4, v = 60 + i * 11 % 90; c.globalAlpha = 1 - u * 2; c.fillStyle = i % 3 ? '#ffd27a' : '#fff'; c.fillRect(X + Math.cos(a) * v * u * 2, Y + Math.sin(a) * v * u * 2 + 260 * u * u, 2.4, 2.4); } }
  };
  const DUR = {stardust: 1150, paper: 1500, survival: 1500, cyber: 1400};

  let cv = null, jobs = [], raf = 0;
  const run = (ms, draw, end) => { if (!cv || !cv.isConnected) { cv = h('canvas', {class: 'fl-c', width: 780, height: 1688, 'aria-hidden': 'true'}); ph().append(cv); } jobs.push({t0: performance.now(), ms: ms * API.slow, draw, end}); if (!raf) raf = requestAnimationFrame(tick); };
  function tick(n) { raf = 0; const c = cv.getContext('2d'); c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 390, 844); const done = []; jobs = jobs.filter(j => { const t = clamp((n - j.t0) / j.ms, 0, 1); if (t < 1) { c.save(); j.draw(c, t); c.restore(); return true; } done.push(j); return false; }); done.forEach(j => j.end && j.end()); if (jobs.length) { if (!raf) raf = requestAnimationFrame(tick); } else if (cv) { cv.remove(); cv = null; } }

  let row = null, rt = 0;
  const X = () => JN.X && JN.X(), tint = k => { const x = X(), c = x && /-dot$/.test(x.kind.id) ? getComputedStyle(x.root.querySelector('.jn-h')).color : ''; return c || (k === 'hp' ? RED : look() === 'cyber' ? '#5dffb0' : '#34c759'); };
  /* 一排心（或星）只在变的那一刻出来；剩一颗时留着，一直跳到这道题做完 */
  function strip(k, n) { clearTimeout(rt); row && row.remove(); const x = X(), r = row = h('div', {class: 'fl', role: 'status'}); r.style.color = tint(k); for (let i = 0; i < 5; i++) { const e = h('i', {class: i < n ? '' : 'off'}); e.innerHTML = STAT_IC[k]; r.append(e); } (x ? x.root : ph()).append(r); if (!DICE.still()) r.animate([{opacity: 0, transform: 'translateY(-10px)'}, {opacity: 1, transform: 'none'}], {duration: 200, easing: 'ease-out'}); return r; }
  const gone = (r, ms) => { rt = setTimeout(() => { r.classList.add('bye'); setTimeout(() => r.remove(), 320); if (row === r) row = null; }, ms); };
  const slot = (r, i) => { const q = JN.u.rect(r.children[i]); return [q.x + q.w / 2, q.y + q.h / 2]; };

  function hit(a, el) { const e = h('i', {class: 'fl-h'}); ph().append(e); setTimeout(() => e.remove(), 620); if (!el && X()) return; /* 题里答错只有红边，整屏不晃 */ el = el || SCR; if (DICE.still() || !el) return; el.animate([0, -1, .85, -.55, .3, 0].map((v, i) => ({translate: v * a + 'px ' + (i % 2 ? .3 : -.3) * v * a + 'px'})), {duration: 300, easing: 'ease-out'}); }

  function lose(v0, v1) {
    const x = X(), still = DICE.still(); hit(8); vibrate([30, 30, 60]); SFX.cue('no'); if (!x) return still || brk(195, 300, tint('hp'), null);
    const r = strip('hp', v0), i = v0 - 1, e = r.children[i]; r.setAttribute('aria-label', '生命还剩 ' + v1); const end = () => v1 === 1 ? r.classList.add('last') : gone(r, 900);
    if (still) { e.classList.add('off'); return end(); }
    const col = tint('hp'); setTimeout(() => { if (!r.isConnected) return; const [sx, sy] = slot(r, i); e.classList.add('off'); run(260, (c, t) => { const u = ez(t); put(c, 'hp', sx + (SX - sx) * u, sy + (SY - sy) * u, .71 + (BIG - .71) * u); c.fillStyle = col; c.fill(shape('hp').P); }, () => brk(SX, SY, col, end)); }, 330);
  }
  function brk(x, y, col, end) { const L = MAT[look()] ? look() : 'stardust', ink = X() ? X().C.ink : '#fff'; const q = X() && X().root; q && (q.classList.add('fl-q'), setTimeout(() => q.classList.remove('fl-q'), DUR[L] * .6 * API.slow)); SFX.cue('lose'); vibrate(40); run(DUR[L], (c, t) => MAT[L](c, 'hp', t, x, y, BIG, col, ink), end); }

  /* 得到：同一种材料倒着放，拼好了落回那一排 */
  function gain(k, v0, v1, at) {
    const r = strip(k, v0), i = v1 - 1, e = r.children[i], full = v0 === v1; r.setAttribute('aria-label', (k === 'hp' ? '生命 ' : '幸运 ') + v1); const end = () => { e.classList.remove('off'); vibrate(16); SFX.cue('gain'); if (!DICE.still()) e.animate([{transform: 'scale(1.7)'}, {transform: 'scale(.9)', offset: .6}, {transform: 'none'}], {duration: 340, easing: 'ease-out'}); if (v1 > 1 || k !== 'hp') gone(r, 1500); };
    if (DICE.still() || full) return end(); const L = MAT[look()] ? look() : 'stardust', col = tint(k), ink = X() ? X().C.ink : '#fff', [x, y] = at || [SX, SY];
    run(DUR[L] * .62, (c, t) => MAT[L](c, k, 1 - io(t), x, y, BIG, col, ink), () => { const [sx, sy] = slot(r, i); run(280, (c, t) => { const u = io(t); put(c, k, x + (sx - x) * u, y + (sy - y) * u, BIG + (.71 - BIG) * u); c.fillStyle = col; c.fill(shape(k).P); }, end); });
  }
  /* 掷出 20：二十道光，一面一道 */
  function nova(x, y, col) { if (DICE.still()) return; const L = look(); run(900, (c, t) => { const e = ez(t); c.strokeStyle = c.fillStyle = col; c.globalAlpha = 1 - t * t; c.lineCap = L === 'paper' ? 'butt' : 'round'; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU - Math.PI / 2, r0 = 70 + 250 * e * e, r1 = 70 + 330 * e, p = [Math.cos(a), Math.sin(a)]; if (L === 'stardust') { for (let j = 0; j < 5; j++) { const r = r0 + (r1 - r0) * j / 4; c.beginPath(); c.arc(x + p[0] * r, y + p[1] * r, 2.6 - j * .4, 0, TAU); c.fill(); } } else { c.lineWidth = L === 'paper' ? 7 : 3; if (L === 'cyber') { c.shadowColor = col; c.shadowBlur = 14; } c.beginPath(); c.moveTo(x + p[0] * r0, y + p[1] * r0); c.lineTo(x + p[0] * r1, y + p[1] * r1); c.stroke(); } } }); }

  /* slow 只给截图检查用：放慢几倍 */
  const API = {lose, gain, hit, nova, MAT, MID, shape, slow: 1};

  /* 接到规则上 */
  const _sa = statAdd; statAdd = function (k, d, why) { const v0 = ST()[k], q = _sa.apply(this, arguments); if (k === 'hp' && q < 0) lose(v0, v0 + q); else if (k === 'hp' && q > 0 && X() && !HEAL.on) gain('hp', v0, v0 + q); return q; };
    const _ow = JN.onwin; JN.onwin = () => { _ow && _ow(); const x = X(); if (!x || x.kind.id === 'story') return; if (row && row.classList.contains('last')) row.classList.remove('last'), gone(row, 200); if (x.st._missed) return SFX.cue('ok2'); SFX.cue('ok'); const v = ST().luck; setTimeout(() => X() === x && gain('luck', v, Math.min(5, v + 1)), DICE.still() ? 0 : 650); };
  return API;
})();
