/* 分点（四套同一份）：三样各一颗会动的实心图形配一个数字，下面一根分三段的实心条，两根把手竖在交界。整块填满，不描边、不拼点。
   图形和条的材质就是小程序 run-points/engine 的 solid.js、glyph.js，原样抄在 src/solid，一个字节不改 */
const SOLID = (() => {
  const {TINT, mix} = SOLIDM, G = 1.9, PAD = 4, mem = {}, mk = (w, hh) => h('canvas', {width: w, height: hh}), look = () => ph().dataset.look || 'stardust';
  /* 画到一块方画布上，px 是边长 */
  const icon = (c, k, light, px) => { c.width = c.height = px; c.getContext('2d').drawImage(SOLIDM.stamp(mk, k, look(), light, px), 0, 0); return c; };
  /* 条里的一格，和小程序 run-points/engine/dust.js 的 cell 同一套：只要填的那几层，外面的光和影子不要，不然细缝会糊上；星尘、城市里面的亮压淡，不然看着像镶了边 */
  const tile = (k, light, w, hh, z) => { const L = look(), id = [k, light, w.toFixed(1), hh, z, L].join(); if (mem[id]) return mem[id];
    const list = SOLIDM.stack(k, L, light).filter(l => !l.w && l.d !== 'dot').map(l => /cyber|stardust/.test(L) && l.z && l.a ? {...l, a: l.a * .22} : l);
    return mem[id] = SOLIDM.print(mk, SOLIDM.block(w / G, hh / G, Math.min(1.8, w / G * .3)), list, Math.round((w + 2 * PAD) * z), Math.round((hh + 2 * PAD) * z), G * z); };
  /* w、hh 是一格多大，low 是顶到头那一下压扁多少，lit 亮多少 */
  const cell = (q, k, light, x, y, w, hh, z, low, lit) => { const c = tile(k, light, w, hh, z), s = (hh - low) / hh; q.drawImage(c, x - PAD, y + low / 2 - PAD * s, w + 2 * PAD, (hh + 2 * PAD) * s); if (lit > .02) { const a = q.globalAlpha; q.globalAlpha = a * lit; q.fillStyle = TINT[light ? 'light' : 'dark'][k][1]; q.beginPath(); q.roundRect(x, y + low / 2, w, hh - low, 3); q.fill(); q.globalAlpha = a; } };
  return {TINT, icon, cell, mix};
})();
/* 该你挑了：它跳一下、拍手，再看着你开口。举手和说话错开，气泡不压着手 */
const GLAD = (x, quick, on) => { const talk = () => { if (!on()) return; x.raw('talk', 1800); x.say(PETSAY.t('deal'), 0); }; if (DICE.still() || x.bare) { x.raw('idle'); return x.say(PETSAY.t('deal'), 0); } setTimeout(() => { if (!on() || x.me.cut) return; x.raw('cheer', 930); x.X.hop(2); x.X.squash(-2); setTimeout(talk, 930); }, quick ? 120 : 300); };

function SPLIT(r, x, v, quick) {
  const KS = ['hp', 'sta', 'luck'], NAME = {hp: 'HP', sta: '体力', luck: '幸运'}, MAX = {hp: 5, sta: 10, luck: 5}, N = r.base, X = x.X, pm = x.pm, still = DICE.still() || !!x.bare, light = pm.dataset.tone === 'light', T = SOLID.TINT[light ? 'light' : 'dark'], dpr = Math.min(3, window.devicePixelRatio || 1);
  /* 毫秒，从这一屏开始算：骰子鼓一下、碎开、三颗依次到、条长出来、把手到位能拖、晃一次、出发。整段 1600 */
  const AT = {smash: 130, gem: [560, 700, 840], count: 260, bar: [820, 1120], live: 1140, nudge: 1200, go: 1300}, NUDGE = 420, AGAIN = 4000;
  const W0 = pm.offsetWidth - 48, GAP = 30, BH = 60, CH = 30, Y0 = (BH - CH) / 2, u = (W0 - 2 * GAP) / N, SEAM = 2;
  const bar = h('div', {class: 'dz__bar'}), cv = h('canvas', {class: 'dz__cells', width: W0 * dpr, height: BH * dpr, 'aria-hidden': 'true'}), q = cv.getContext('2d'), nums = h('div', {class: 'dz__nums'}), box = h('div', {class: 'dz__pts gem'}, nums, bar), col = {}, out = {}, ic = {}; bar.append(cv);
  KS.forEach(k => { ic[k] = SOLID.icon(h('canvas', {class: 'k-' + k, 'aria-hidden': 'true'}), k, light, 58 * dpr); out[k] = h('b', {text: still || quick ? v[k] : 0}); out[k].style.color = light ? T[k][0] : T[k][1]; nums.append(col[k] = h('div', {onclick: () => plus(k)}, h('p', {}, ic[k], out[k]), h('span', {text: NAME[k]}))); });
  const H = [0, 1].map(j => { const b = h('button', {role: 'slider', 'aria-label': j ? '体力和幸运之间' : 'HP 和体力之间', 'aria-valuemin': 0, 'aria-valuemax': N, onkeydown: e => { const d = /^Arrow(Right|Up)$/.test(e.key) ? 1 : /^Arrow(Left|Down)$/.test(e.key) ? -1 : 0; if (d && live) { e.preventDefault(); e.stopPropagation(); touch(); b.classList.add('kb'); mv(j, cut(j) + d); } }}); b.innerHTML = '<svg viewBox="0 0 44 60" aria-hidden="true"><rect x="9.500" y="4" width="25" height="52" rx="12.500"/><path class="l" d="M19.500 23.500v13L13 30Z"/><path class="r" d="M24.500 23.500v13L31 30Z"/></svg>'; bar.append(b); return b; });
  let live = still || quick, touched = 0, hold = null, shown = 0, last = 0, grow = live ? 1 : 0, sway = 0, gone = 0, stuck = 0;
  const cut = j => j ? v.hp + v.sta : v.hp, touch = () => { if (!touched) x.say(''); touched = 1; sway = 0; H.forEach(b => { b.style.transform = ''; }); };
  /* 把第 j 根拨到第 p 格之后，三样各是多少（上限 5、10、5） */
  const at = (j, p) => { let a = v.hp, b = v.hp + v.sta; if (j === 0) { a = clamp(p, Math.max(0, N - 15), Math.min(5, N)); b = clamp(b, a, a + 10); } else { b = clamp(p, N - 5, Math.min(N, 15)); a = clamp(a, Math.max(0, b - 10), Math.min(5, b)); } b = clamp(b, Math.max(a, N - 5), Math.min(N, a + 10)); a = clamp(a, b - 10, Math.min(5, b)); return {hp: a, sta: b - a, luck: N - b}; }, cutOf = (j, o) => j ? o.hp + o.sta : o.hp, can = (j, d) => cutOf(j, at(j, cut(j) + d)) !== cut(j);
  const cells = Array.from({length: N}, (_, i) => ({i, k: '', x: null, f: 0})), puff = {hp: 0, sta: 0, luck: 0};
  const kindOf = i => i < v.hp ? 'hp' : i < v.hp + v.sta ? 'sta' : 'luck', left = i => i * u + (i >= v.hp ? GAP : 0) + (i >= v.hp + v.sta ? GAP : 0), HX = j => cut(j) * u + GAP * (j + .5);
  /* 数字往上翻、往下翻；涨的那颗胀一下，少的那颗缩一下 */
  const flip = (k, n, d) => { out[k].textContent = n; if (still) return; out[k].animate([{transform: `translateY(${d * 42}%)`, opacity: 0}, {transform: 'none', opacity: 1}], {duration: 180, easing: 'cubic-bezier(.2,.8,.3,1)'}); if (live) ic[k].animate([{scale: 1}, {scale: d > 0 ? 1.16 : .86, offset: .35}, {scale: 1}], {duration: 260, easing: 'ease-out'}); };
  const set = o => { const p = {...v}; Object.assign(v, o); let ch = 0; KS.forEach(k => { if (p[k] !== v[k]) { ch = 1; flip(k, v[k], v[k] > p[k] ? 1 : -1); } }); if (ch) { r.v = {...v}; STEPS.save(); X.tone(330 + cut(0) * 22, .03, .07); vibrate(5); } draw(); return ch; };
  const mv = (j, p) => { const o = at(j, p), hit = cutOf(j, o) !== p; set(o); if (hit && !stuck) { stuck = 1; vibrate(12); KS.forEach(k => { if (v[k] === MAX[k]) puff[k] = 1; }); } if (!hit) stuck = 0; };
  /* 点数字加一：从最多的那一样里拿 */
  const plus = k => { if (!live) return; touch(); if (v[k] >= MAX[k]) { stuck = 0; puff[k] = 1; return vibrate(12); } const f = KS.filter(z => z !== k && v[z] > 0).sort((a, b) => v[b] - v[a])[0]; if (f) set({...v, [k]: v[k] + 1, [f]: v[f] - 1}); };
  const draw = () => { const a = HX(0), b = HX(1), hw = col.hp.offsetWidth / 2 || 52, G = Math.min(hw * 2 + 6, (W0 - 2 * hw) / 2), c = [(a - GAP / 2) / 2, (a + b) / 2, (b + GAP / 2 + W0) / 2]; c[0] = clamp(c[0], hw, W0 - hw - 2 * G); c[2] = clamp(c[2], hw + 2 * G, W0 - hw); c[1] = clamp(c[1], c[0] + G, c[2] - G);
    KS.forEach((k, i) => { col[k].style.transform = `translateX(${c[i]}px)`; col[k].setAttribute('aria-label', NAME[k] + ' ' + v[k]); ic[k].classList.toggle('zero', !v[k]); }); H.forEach((e, j) => { e.setAttribute('aria-valuenow', cut(j)); e.setAttribute('aria-valuetext', 'HP ' + v.hp + '，体力 ' + v.sta + '，幸运 ' + v.luck); if (hold !== j) e.style.left = HX(j) + 'px'; e.querySelector('.l').classList.toggle('no', !can(j, -1)); e.querySelector('.r').classList.toggle('no', !can(j, 1)); }); cells.forEach(m => { const k = kindOf(m.i); if (m.k && m.k !== k) m.f = 1; m.k = k; }); if (still) paint(0); };
  const paint = dt => { q.setTransform(dpr, 0, 0, dpr, 0, 0); q.clearRect(0, 0, W0, BH); q.globalAlpha = 1 - gone; q.save(); q.beginPath(); q.rect(0, 0, W0 * grow, BH); q.clip(); cells.forEach(m => { const t = left(m.i); m.x = m.x == null || still ? t : Math.abs(t - m.x) < .3 ? t : m.x + (t - m.x) * (1 - Math.exp(-dt * 24)); m.f = m.f < .02 ? 0 : m.f * Math.exp(-dt * 9); const p = puff[m.k], y = p > 0 ? 4 * Math.sin(p * Math.PI) : 0; SOLID.cell(q, m.k, light, m.x + SEAM / 2, Y0, u - SEAM, CH, dpr, y, Math.max(m.f, p > 0 ? .35 * Math.sin(p * Math.PI) : 0)); }); q.restore(); KS.forEach(k => { puff[k] = Math.max(0, puff[k] - dt / .22); }); };

  x.foot.insertBefore(box, x.act); x.act.replaceChildren(); x.mid = 1; x.say(''); draw(); GLAD(x, quick, () => box.isConnected && !touched);
  const p1 = x.ground(x.HOME[0] - .4, 0), kb = x.K.body, rb = x.rival && x.rival.body, hide = b => { if (b) b.m.visible = b.gr.visible = false; }, from = x.K.at ? x.K.at() : {x: pm.offsetWidth / 2, y: 520, r: 60}; x.cam(1.2, 0);
  const go = () => { if (!box.isConnected || x.me.cut) return; const e = x.btn('出发', () => { const s = ST(); KS.forEach(k => { s[k] = v[k]; }); r.v = {...v}; touch(); live = 0; x.act.replaceChildren(); x.raw('poke', 900); X.hop(1); H.forEach(b => { b.style.opacity = 0; }); if (!still) x.tween(220, t => { gone = t; nums.style.opacity = 1 - t; }); x.later(260, () => x.close(r)); }, 'pri'); if (!still) e.classList.add('up'); x.act.replaceChildren(e); };
  nums.classList.add('set'); requestAnimationFrame(() => requestAnimationFrame(() => nums.classList.remove('set')));   // 一上来就在自己的位置，不从左边滑过来
  if (still || quick) { hide(kb); hide(rb); X.pos[0] = p1[0]; X.pos[1] = p1[1]; x.heat(0); KS.forEach(k => ic[k].classList.add('on')); if (still) { paint(0); return hands(), go(); } box.animate([{opacity: 0}, {opacity: 1}], {duration: 320, easing: 'ease-out'}); go(); last = performance.now() - AT.nudge; }
  else { H.forEach(b => { b.style.opacity = 0; }); KS.forEach(k => { col[k].style.opacity = 0; }); kb && kb.kick(1); x.heat(1); rb && ['lit', 'sm', 'fill', 'heat'].forEach(k => rb.want(k, 0, 10)); }
  /* 碎光只活到飞进图形为止，这块画布跟着就撤 */
  const dc = still || quick ? null : h('canvas', {class: 'dz__dust', width: pm.offsetWidth * 2, height: pm.offsetHeight * 2, 'aria-hidden': 'true'}), g2 = dc && dc.getContext('2d'); let bits = []; if (dc) pm.append(dc);
  const smash = () => { hide(kb); const P = pm.getBoundingClientRect(), z = P.width / pm.offsetWidth; KS.forEach((k, i) => { const b = ic[k].getBoundingClientRect(), tx = (b.left + b.width / 2 - P.left) / z, ty = (b.top + b.height / 2 - P.top) / z; for (let n = 0; n < 46; n++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * from.r * .9, sp = 60 + 240 * Math.random(); bits.push({k, tx: tx + (Math.random() - .5) * 14, ty: ty + (Math.random() - .5) * 14, x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .8 - 110, at: AT.gem[i] - 300 - Math.random() * 70, s: .9 + Math.random() * 1.3}); } }); SFX.play('crack', {v: .7}); vibrate(24); X.puff(x.K.pos.x, x.K.pos.z, 4); X.squash(-3); };
  const fly = (t, dt) => { g2.setTransform(2, 0, 0, 2, 0, 0); g2.clearRect(0, 0, pm.offsetWidth, pm.offsetHeight); bits = bits.filter(b => { let X1, Y1, a = 1; if (t < b.at) { b.vx *= Math.exp(-dt * 4.4); b.vy = b.vy * Math.exp(-dt * 4.4) + 60 * dt; X1 = b.x += b.vx * dt; Y1 = b.y += b.vy * dt; } else { const m = (t - b.at) / 300; if (m >= 1) return false; X1 = b.x + (b.tx - b.x) * m * (2 - m); Y1 = b.y + (b.ty - b.y) * m * m; a = 1 - m * m * .5; } g2.globalAlpha = a; g2.fillStyle = T[b.k][light ? 0 : 1]; g2.beginPath(); g2.arc(X1, Y1, b.s, 0, 7); g2.fill(); return true; }); };
  const born = k => { col[k].style.opacity = 1; const e = ic[k]; e.classList.add('on'); e.animate([{scale: .2, opacity: 0, filter: 'brightness(2.2)'}, {scale: 1, opacity: 1, filter: 'brightness(1.8)', offset: .45}, {scale: 1, filter: 'brightness(1)'}], {duration: 340, easing: 'cubic-bezier(.2,.8,.3,1)'}); X.tone(392 + KS.indexOf(k) * 98, .06, .06); vibrate(6); };
  let l = performance.now(), t = 0, broke = 0, up = 0, cnt = 0, ended = 0; if (quick) { broke = up = 3; ended = 1; last = l - AGAIN + 500; }
  const step = () => { if (!box.isConnected) return dc && dc.remove(); const n = performance.now(), dt = Math.min(.05, (n - l) / 1000); l = n; t += dt * 1000;
    { const k = 1 - Math.exp(-dt * 5); if (t < 1500 && !quick) { X.pos[0] += (p1[0] - X.pos[0]) * k; X.pos[1] += (p1[1] - X.pos[1]) * k; } } if (rb && rb.m.visible && !quick) { const k = 1 - clamp((t - 50) / 300, 0, 1); rb.m.scale.setScalar(Math.max(.001, rb.R * k * k * (3 - 2 * k))); if (k <= .01) hide(rb); }
    if (!ended) { if (!broke && t >= AT.smash) { broke = 1; smash(); } if (broke) fly(t, dt); while (up < 3 && t >= AT.gem[up]) born(KS[up++]);
      KS.forEach((k, i) => { const m = Math.round(v[k] * clamp((t - AT.gem[i]) / AT.count, 0, 1)); if (+out[k].textContent !== m && !touched) flip(k, m, 1); }); { const p = clamp((t - AT.bar[0]) / (AT.bar[1] - AT.bar[0]), 0, 1); grow = 1 - Math.pow(1 - p, 2.2); }
      if (!live && t >= AT.live) { live = 1; H.forEach(b => { b.style.opacity = 1; }); last = n - AGAIN + AT.nudge - AT.live; } if (t >= AT.go) { ended = 1; grow = 1; bits = []; dc.remove(); KS.forEach(k => { out[k].textContent = v[k]; }); go(); } }
    /* 两根把手一起晃一下给你看：进来一次，4 秒没碰再一次，就这两次 */
    if (live && !touched && shown < 2 && n - last >= AGAIN) { const m = (n - last - AGAIN) / NUDGE; if (m >= 1) { sway = 0; shown++; last = n; } else sway = Math.sin(m * Math.PI * 2) * 7 * Math.sin(m * Math.PI); H.forEach(b => { b.style.transform = sway ? `translateX(${sway.toFixed(1)}px)` : ''; }); }
    paint(dt); requestAnimationFrame(step); }; requestAnimationFrame(step); hands();

  /* ---------- 手 ---------- */
  function hands() {
    const px = e => { const b = bar.getBoundingClientRect(); return (e.clientX - b.left) / b.width * W0; }; let off = 0;
    const pull = p => { const j = hold, w = clamp(p - off, 0, W0); mv(j, Math.round((w - GAP * (j + .5)) / u)); const m = HX(j), d = w - m, lim = can(j, Math.sign(d)) ? u * .62 : 5; H[j].style.left = m + clamp(d, -lim, lim) + 'px'; };   // 到头了只让 5 个像素
    bar.addEventListener('pointerdown', e => { if (!live) return; e.preventDefault(); e.stopPropagation(); touch(); const p = px(e), a = HX(0), b = HX(1); hold = Math.abs(p - a) <= Math.abs(p - b) ? 0 : 1; off = Math.abs(p - HX(hold)) < 26 ? p - HX(hold) : 0; H.forEach(b => b.classList.remove('kb')); H[hold].classList.add('held'); H[hold].focus({preventScroll: true}); try { bar.setPointerCapture(e.pointerId); } catch (_) {} pull(p); });
    bar.addEventListener('pointermove', e => { if (hold != null) pull(px(e)); }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => bar.addEventListener(n, () => { if (hold == null) return; H[hold].classList.remove('held'); hold = null; stuck = 0; draw(); }));
  }
}
