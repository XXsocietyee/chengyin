/* 归零：HP 没了，或者走不动了。字先退下去，页面还是那一页；句号掉下来变成球，摇手机，把还没亮的心（或闪电）撞满，回来接着走。
   没有时间、没有输。球停在地上会滚到阿蓬那儿，它一脚踢回去，所以摇不动的人也过得去。
   RUNS[路线].ball = {hp: HP 没了撞回几点, sta: 没体力了撞回几格, hits: 每一格撞几下}
   手机里用的是加速度；这一页拿不到传感器，按住屏幕来回晃是同一件事。 */
const HEAL = (() => {
  const DEF = {hp: 2, sta: 3, hits: 3}, X0 = 16, Y0 = 172, R = 15, G = 620, TAU = Math.PI * 2;
  const POS = [[], [[190, 350]], [[112, 310], [272, 455]], [[94, 290], [292, 350], [128, 505]], [[90, 280], [292, 292], [104, 480], [282, 500]], [[82, 270], [306, 280], [194, 385], [84, 515], [300, 520]]], NOTE = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568];
  const SAY = {get hp() { return [HPX.on() ? '没 HP 了。甩球，撞回来！' : '没心了。甩球，撞回来！', '活过来了！']; }, sta: ['走不动了。甩球，撞回来！', '有劲了，走！'], hand: '抓住球，甩出去！'};
  const cfg = () => ({...DEF, ...((S && RUNS[S.g.id] || {}).ball || {})}), still = () => DICE.still(), look = () => ph().dataset.look || 'stardust', seed = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5; return v - Math.floor(v); }, ez = t => 1 - Math.pow(1 - t, 3);
  /* 末世黄、红、蓝的天顶偏亮，返回和上面那颗心背后压一层暗。小程序 run-ball/engine/tone.js 是同一张表 */
  const HIGH = {survival: {yellow: .22, red: .34, blue: .46}};
  let cur = null, sensor = 0;

  /* 地上的一颗：整块实心。还没撞够的那截压暗，撞一下亮起一截；撞到的那一刻整颗白一下 */
  const orb = (c, q, k, s, lt) => { const z = SOLIDM.BOX * s, H = SOLIDM.LONG * s; if (q.u < .995) HPX.draw(c, k, 0, 0, s, lt, 'dim'); if (q.u > .005) { c.save(); if (q.u < .995) { c.beginPath(); c.rect(-z / 2, H / 2 - H * q.u, z, z); c.clip(); } HPX.draw(c, k, 0, 0, s, lt); c.restore(); } if (q.k > .02) { const a = c.globalAlpha; c.globalAlpha = a * Math.min(.85, q.k); HPX.draw(c, k, 0, 0, s, lt, 'lit'); c.globalAlpha = a; } };
  /* 球拖的尾巴：一整条，越往后越细越淡 */
  const tail = (c, q, ink) => { const n = q.length; if (n < 3) return; const L = [], R1 = []; for (let i = 0; i < n; i++) { const a = q[Math.max(0, i - 1)], b = q[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1, w = R * .8 * i / n; L.push([q[i][0] - dy / m * w, q[i][1] + dx / m * w]); R1.unshift([q[i][0] + dy / m * w, q[i][1] - dx / m * w]); } const G1 = c.createLinearGradient(q[0][0], q[0][1], q[n - 1][0], q[n - 1][1]); G1.addColorStop(0, 'transparent'); G1.addColorStop(1, ink); c.globalAlpha = .26; c.fillStyle = Math.hypot(q[0][0] - q[n - 1][0], q[0][1] - q[n - 1][1]) < 2 ? 'transparent' : G1; c.beginPath(); L.concat(R1).forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };

  function open(k, o = {}) {
    if (cur) return cur.p; const c0 = cfg(), max = ST()[STAT_META[k].max], n = clamp(o.n || c0[k], 1, 5), HITS = clamp(c0.hits, 1, 6);
    if (JN.fast || HEAL.auto) { HEAL.on = 1; statAdd(k, n, '撞回来的'); HEAL.on = 0; return Promise.resolve(); }
    /* 场地按 390 宽的样子铺：k 是一个单位等于多少像素。和小程序 run-ball/engine/layout.js 同一条 */
    const PW = ph().offsetWidth, PH = ph().offsetHeight, U = Math.min(PW / 390, PH / 720), w = PW / U, hh = PH / U, X1 = w - 16, Y1 = hh - 28, kp = o.keep;
    const me = cur = {k}, unback = BACK(() => fold()); HEAL.on = 1; stopReading && stopReading(); JN.a.hush();
    const cv = h('canvas', {class: 'bb__c', width: Math.round(PW * 2), height: Math.round(PH * 2), 'aria-hidden': 'true'}), g = cv.getContext('2d'), row = h('div', {class: 'bb__r'}), pet = DICE.actor(), bub = h('div', {class: 'pm__bub off', role: 'status'}), pw = h('div', {class: 'bb__p'}, bub, pet.cv), el = h('section', {class: 'bb', tabindex: '0', role: 'application', 'aria-label': (k !== 'hp' ? '把体力' : HPX.on() ? '把 HP ' : '把心') + '撞满。用手指甩球，摇手机、按方向键也行'}, cv, row, pw);
    pw.style.width = 160 * U + 'px'; bub.style.bottom = 158 * U + 'px'; row.style.zoom = U; el.style.setProperty('--high', (HIGH[look()] || {})[ph().dataset.pal] || 0); ph().append(el); ph().classList.add('bb-on'); requestAnimationFrame(() => { el.classList.add('on'); el.focus({preventScroll: true}); });
    const say = t => { if (!t) { TALK.stop(bub); return bub.classList.add('off'); } TALK(bub, t, {ms: 1900 + t.length * 120, put: () => bub.classList.remove('off'), hide: () => bub.classList.add('off')}); };
    const s = n < 3 ? 5.1 : n < 4 ? 4.4 : 3.6, ink = (getComputedStyle(SCR && SCR.querySelector('.rd') || ph()).getPropertyValue('--ink') || '#fff').trim(), lt = HPX.light(ink), chip = HPX.chip({k, n: ST()[k], max, ink}), face = DOT.face(R), T = POS[n].map((p, i) => ({x: p[0] + (w - 390) / 2, y: Y0 + (p[1] - Y0) * (Y1 - Y0) / 644, n: 0, u: 0, k: 0, t: i, hit: 0, a: 0, born: 260 + i * 160, ...(kp && kp[i])}));
    row.append(chip.el);
    const b = {x: o.x || 230, y: o.y || 190, vx: 60, vy: 0, sq: 0, sa: 0, r: 0}, tr = [], rings = [], P = {x: w - 88, y: hh - 92, r: 54, at: 0}; let last = performance.now(), t0 = last, id = 0, idle = 0, total = T.reduce((a, q) => a + q.n, 0), left = T.filter(q => q.n < HITS).length, hand = null, O = [0, 0], OT = [0, 0], moved = 0, over = 0, wall = 0, hd = 0, told = 0;
    pet.set('talk', 1700); setTimeout(() => cur === me && say(SAY[k][0]), 500); SFX.play('whoosh');

    const push = (x, y) => { b.vx += x; b.vy += y; const m = Math.hypot(b.vx, b.vy); if (m > 1650) { b.vx *= 1650 / m; b.vy *= 1650 / m; } };
    const boom = (x, y, v, nx, ny) => { b.sq = Math.min(.42, v / 2600); b.sa = Math.atan2(ny, nx); tr.length = 0; if (v > 260) rings.push({x, y, t: 0, v: v / 1650}); };
    function kick(now) { P.at = now; pet.set('poke', 700); SFX.play('hop', {v: .8}); vibrate(14); const a = T.filter(q => q.n < HITS), q = a[Math.floor(Math.random() * a.length)]; if (!q) return; const f = .46, tx = q.x + (Math.random() - .5) * 40; b.vx = (tx - b.x) / f; b.vy = (q.y + 26 - b.y) / f - .5 * G * f; boom(b.x, b.y, 700, b.vx, b.vy); if (!still()) pet.cv.animate([{transform: 'none'}, {transform: 'scale(1.08,.9)', offset: .2}, {transform: 'translateY(-16px) scale(.96,1.05)', offset: .5}, {transform: 'none'}], {duration: 380, easing: 'ease-out'}); }
    function score(q, v, now) {
      if (now - q.hit < 190 || v < 150) return; q.hit = now; q.n = Math.min(HITS, q.n + (!moved && now - P.at < 900 ? 2 : 1)); q.k = 1; total++; SFX.play('knock', {v: clamp(v / 900, .35, .9), pan: (q.x - 195) / 220}); SFX.bell(NOTE[Math.min(NOTE.length - 1, total - 1 + (9 - Math.min(9, n * HITS)))], 0, .1); vibrate(q.n < HITS ? 16 : [20, 30, 40]); if (!still()) [cv, pw].forEach(e => e.animate([0, 1, -.7, .35, 0].map(d => ({translate: d * 5 + 'px ' + d * 3 + 'px'})), {duration: 220, composite: 'add'}));
      if (q.n < HITS) return; left--; q.full = now + 260; if (left) return; over = 1; }
    function land(q) { q.gone = 1; statAdd(k, 1, '撞回来的'); chip.to(ST()[k]); SFX.cue('full', T.filter(x => x.gone).length); vibrate(16); if (!T.every(x => x.gone)) return; pet.set('cheer', 1800); say(SAY[k][1]); SFX.play('hop', {at: .1}); setTimeout(close, still() ? 700 : 1500); }
    function close() { if (me.dead) return; me.dead = 1; unback(); el.classList.remove('on'); ph().classList.remove('bb-on'); lean(0, 0); off(); setTimeout(() => { el.remove(); PET.actors.delete(pet); }, 420); setTimeout(() => { if (cur === me) cur = null; HEAL.on = 0; paintStats(); me.res(); }, 260); }

    /* 场景跟着手歪：球场、阿蓬、底图。时间、返回、胶囊、上面那颗心不动。底图歪多少就放大多少，边不露出来 */
    function lean(x, y) { const on = x || y, t = on ? x.toFixed(1) + 'px ' + y.toFixed(1) + 'px' : ''; cv.style.translate = t; pw.style.translate = on ? Math.min(6, x).toFixed(1) + 'px ' + y.toFixed(1) + 'px' : ''; const W = SCR && SCR.querySelector('canvas.world'); if (W) { W.style.translate = t; W.style.scale = on ? (1 + 2 * Math.max(Math.abs(x) / PW, Math.abs(y) / PH)).toFixed(4) : ''; } }
    /* 没撞满就回故事：撞了几下都记着，下次碰到要走要答的，从这儿接着撞 */
    function fold() { HEAL.owe = {k, n, keep: T.map(q => ({n: q.n, u: q.n / HITS, gone: q.gone || (q.full ? 1 : 0)}))}; T.forEach(q => { if (q.full && !q.gone) land(q); }); if (ST()[k] > 0 && left < 1) HEAL.owe = null; close(); }
    function step(dt, now) {
      if (hand && hand.on && !over) { const p = hand.p, u = .55 / Math.max(dt, .02); b.vx = (clamp(p[0], X0 + R, X1 - R) - b.x) * u; b.vy = (clamp(p[1] - 26, Y0 + R, Y1 - R) - b.y) * u;   // 浮在指尖上面，不被手指盖住
      const m = Math.hypot(b.vx, b.vy); if (m > 1650) { b.vx *= 1650 / m; b.vy *= 1650 / m; } idle = 0; } const held = hand && hand.on && !over, live = now - t0 > 520, tl = typeof TILT !== 'undefined' && TILT.__fromDevice, ground = b.y > Y1 - R - 2; if (!held) { b.vx += (tl ? TILT.x * 900 : ground ? clamp(P.x - 30 - b.x, -1, 1) * 420 : 0) * dt; b.vy += G * (tl ? clamp(.55 + TILT.y * .6, -.6, 1) : 1) * dt; } const fr = Math.exp(-dt * (ground ? .5 : .16)); b.vx *= fr; b.vy *= Math.exp(-dt * .16);
      const N = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 9)); for (let i = 0; i < N; i++) { b.x += b.vx * dt / N; b.y += b.vy * dt / N; let v = 0, nx = 0, ny = 0; if (b.x < X0 + R) { b.x = X0 + R; v = -b.vx; b.vx = Math.abs(b.vx) * .76; nx = 1; } else if (b.x > X1 - R) { b.x = X1 - R; v = b.vx; b.vx = -Math.abs(b.vx) * .76; nx = -1; } if (b.y < Y0 + R) { b.y = Y0 + R; v = Math.max(v, -b.vy); b.vy = Math.abs(b.vy) * .76; ny = 1; } else if (b.y > Y1 - R) { b.y = Y1 - R; v = Math.max(v, b.vy); b.vy = Math.abs(b.vy) < 46 ? 0 : -Math.abs(b.vy) * .6; ny = -1; } if (v > 90) { if (now - wall > 60) { SFX.play('knock', {v: clamp(v / 1500, .06, .6), rate: .85, pan: (b.x - 195) / 220}); if (v > 420) vibrate(6); } wall = now; boom(b.x, b.y, v, nx, ny); }
        if (!live) continue;
        for (const q of T) { if (q.full) continue; const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy) || 1, r = s * 9 + R; if (d >= r) { if (d > r + 16) q.near = 0; continue; } const ux = dx / d, uy = dy / d, w = -(b.vx * ux + b.vy * uy); b.x = q.x + ux * r; b.y = q.y + uy * r; if (w <= 0) continue; if (held && q.near) { b.vx += w * ux; b.vy += w * uy; continue; } b.vx += (1.86 * w) * ux; b.vy += (1.86 * w) * uy; boom(b.x - ux * R, b.y - uy * R, w, ux, uy); score(q, w, now); q.near = 1; }
        const dx = b.x - P.x, dy = b.y - P.y, d = Math.hypot(dx, dy) || 1; if (d < P.r + R && !over && !held && now - P.at > 420) { const ux = dx / d, uy = dy / d, w = -(b.vx * ux + b.vy * uy); b.x = P.x + ux * (P.r + R); b.y = P.y + uy * (P.r + R); if (w > 0) { b.vx += 1.5 * w * ux; b.vy += 1.5 * w * uy; } if (now - P.at > (moved ? 900 : 700)) { if (!P.w) P.w = now; if (w > 240 || now - P.w > 340) { P.w = 0; kick(now); } } } }
      b.r += b.vx * dt / R; b.sq *= Math.exp(-dt * 11); if (Math.hypot(b.vx, b.vy) < 30 && !over) { idle += dt; if (idle > 2.4) { idle = 0; kick(now); } } else idle = 0;
      if (!told && !moved && !sensor && now - t0 > 4600) { told = 1; say(SAY.hand); pet.set('talk', 1200); }
      T.forEach(q => { q.t += dt; q.u += (q.n / HITS - q.u) * (1 - Math.exp(-dt * 10)); q.k *= Math.exp(-dt * 5); if (q.full && now > q.full && !q.gone) { q.f = Math.min(1, (q.f || 0) + dt / .46); if (q.f >= 1) land(q); } });
      for (let i = 0; i < 2; i++) { OT[i] *= Math.exp(-dt * 14); O[i] += (OT[i] - O[i]) * (1 - Math.exp(-dt * 26)); } if (!still() && (hand || Math.abs(O[0]) + Math.abs(O[1]) > .2)) lean(O[0], O[1]); else if (cv.style.translate) lean(0, 0);
      tr.push([b.x, b.y, id++ % 997]); if (tr.length > 16) tr.shift(); rings.forEach(r => { r.t += dt / .36; }); while (rings[0] && rings[0].t >= 1) rings.shift();
    }
    function draw(now) {
      g.setTransform(2 * U, 0, 0, 2 * U, 0, 0); g.clearRect(0, 0, w, hh);
      T.forEach((q, i) => { if (q.gone) return; const e = ez(clamp((now - t0 - q.born) / 420, 0, 1)); if (e <= 0) return; g.save(); let x = q.x, y = q.y, z = s; if (q.f) { const u = q.f * q.f * (3 - 2 * q.f), r = JN.u.rect(chip.heart); x += ((r.x + r.w / 2 - O[0]) / U - x) * u; y += ((r.y + r.h / 2 - O[1]) / U - y) * u; z += (34 / SOLIDM.BOX - z) * u; } g.translate(x, y); const kk = 1 + q.k * .12; g.scale(kk * (.6 + .4 * e), kk * (.6 + .4 * e)); g.globalAlpha = e; orb(g, q, k, z, lt); g.restore(); });
      g.save(); tail(g, tr, ink); g.restore(); rings.forEach(r => { g.save(); g.globalAlpha = (1 - r.t) * .7 * Math.min(1, .4 + r.v); g.strokeStyle = ink; g.lineWidth = 2.4 * (1 - r.t); g.beginPath(); g.arc(r.x, r.y, 8 + (22 + 46 * r.v) * ez(r.t), 0, TAU); g.stroke(); g.restore(); });
      const v = Math.hypot(b.vx, b.vy), st = Math.min(.22, v / 6500), z = face._z; g.save(); g.translate(b.x, b.y); if (b.sq > .02) { g.rotate(b.sa); g.scale(1 - b.sq, 1 + b.sq * .7); g.rotate(-b.sa); } else if (st > .03) { const a = Math.atan2(b.vy, b.vx); g.rotate(a); g.scale(1 + st, 1 - st * .7); g.rotate(-a); } g.rotate(b.r); g.drawImage(face, -z / 2, -z / 2, z, z); g.restore();
    }
    function tick(now) { if (me.dead) return; const dt = clamp((now - last) / 1000, .001, .034); last = now; step(dt, now); draw(now); requestAnimationFrame(tick); }

    /* 手指直接玩球：按在球上就抓住，拖着走、甩出去；从别处划过来碰到球，就把它拨走；点一下别处，球朝那儿跳。摇手机也行 */
    const at = e => { const r = ph().getBoundingClientRect(), q = r.width / PW * U; return [(e.clientX - r.left) / q - O[0] / U, (e.clientY - r.top) / q - O[1] / U, performance.now(), e.clientX / q, e.clientY / q]; };
    const ask = () => { try { const D = window.DeviceMotionEvent; if (D && D.requestPermission && !me.asked) { me.asked = 1; D.requestPermission().catch(() => {}); } } catch (_) {} };
    const REACH = R + 26, grab = p => { hand.on = 1; hand.p = p; hand.h = [p]; b.sq = .12; tr.length = 0; vibrate(10); SFX.cue('grab'); if (!moved) say(''); moved = 1; };
    const dn = e => { e.preventDefault(); e.stopPropagation(); ask(); const p = at(e); hand = {s: p, p, far: 0, h: [p]}; try { el.setPointerCapture(e.pointerId); } catch (_) {} if (Math.hypot(p[0] - b.x, p[1] - b.y) < REACH && !over) grab(p); };
    const speed = q => { const a = q[0], z = q[q.length - 1], t = Math.max(.016, (z[2] - a[2]) / 1000); return [(z[0] - a[0]) / t, (z[1] - a[1]) / t]; };
    const mv = e => { if (!hand) return; const p = at(e), o = hand.p; hand.far = Math.max(hand.far, Math.hypot(p[0] - hand.s[0], p[1] - hand.s[1])); hand.h.push(p); while (hand.h.length > 2 && p[2] - hand.h[0][2] > 90) hand.h.shift(); hand.p = p;
      if (hand.on || over) return; const dx = p[0] - o[0], dy = p[1] - o[1], L = dx * dx + dy * dy, u = L ? clamp(((b.x - o[0]) * dx + (b.y - o[1]) * dy) / L, 0, 1) : 0; if (Math.hypot(o[0] + dx * u - b.x, o[1] + dy * u - b.y) < R + 12 && p[2] - hd > 160) { hd = p[2]; const v = speed(hand.h); b.vx = b.vy = 0; push(v[0], v[1]); boom(b.x, b.y, Math.min(900, Math.hypot(v[0], v[1])), v[0], v[1]); vibrate(10); SFX.play('tick', {v: .35}); if (!moved) say(''); moved = 1; } };
    const up = e => { if (!hand) return; const q = hand, p = at(e); hand = null; if (over || e.type === 'pointercancel') return; if (q.on) { q.h.push(p); while (q.h.length > 2 && p[2] - q.h[0][2] > 90) q.h.shift(); const v = p[2] - q.h[0][2] > 160 ? [0, 0] : speed(q.h), m = Math.hypot(v[0], v[1]); if (m > 200) { b.vx = b.vy = 0; push(v[0] * 1.1, v[1] * 1.1); SFX.play('whoosh', {v: Math.min(.5, m / 3000)}); vibrate(8); return; } if (q.far > 9) return; } if (q.far < 9) { const c = q.s, d = Math.hypot(c[0] - b.x, c[1] - b.y); q.on || d < R ? push(0, -620) : push((c[0] - b.x) / d * 560, (c[1] - b.y) / d * 560 - 120); vibrate(8); moved = 1; } };
    const mo = e => { const a = e.acceleration && e.acceleration.x != null ? e.acceleration : null; if (!a) return; const m = Math.hypot(a.x, a.y); if (m > 1.5) { sensor = 1; const w = (e.interval || 16) / 1000; push(-a.x * w * 210, a.y * w * 210); } if (m > 9) moved = 1; };
    const key = e => { const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1.3], ArrowDown: [0, 1]}[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); push(d[0] * 680, d[1] * 680); moved = 1; } };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointermove', mv); ['pointerup', 'pointercancel'].forEach(q => el.addEventListener(q, up)); el.addEventListener('keydown', key); el.addEventListener('click', e => e.stopPropagation()); addEventListener('devicemotion', mo); const off = () => removeEventListener('devicemotion', mo);
    Object.assign(me, {el, b, T, push, tick, step, kill() { me.dead = 1; unback(); lean(0, 0); off(); el.remove(); PET.actors.delete(pet); ph().classList.remove('bb-on'); cur = null; HEAL.on = 0; me.res(); }, p: new Promise(r => { me.res = r; })}); requestAnimationFrame(tick); return me.p;
  }

  /* 什么时候来：心归零，等碎完那一下；体力归零，等这一站做完、东西收好，回到故事里再来 */
  let dt = 0; function due(k) { clearTimeout(dt); const g = S, t0 = performance.now(), f = () => { if (S !== g || !S || ST()[k] > 0 || cur) return; const busy = k === 'hp' ? 0 : JN.X() || !SCR || !SCR.querySelector('.rd') || DICE.cur || document.querySelector('.rwd,.popw'); if (busy && performance.now() - t0 < 60000) { dt = setTimeout(f, 300); return; } open(k); }; dt = setTimeout(f, HEAL.auto || JN.fast ? 0 : k === 'hp' ? (JN.X() && !still() ? 1900 : 500) : 1700); }
  const _hz = hpZero; hpZero = function () { if (!S || S.g.xmas) return _hz(); if (ST().hp > 0) return; due('hp'); };
  /* 上次没撞满：要走下一站、要翻下一章，先接着撞满 */
  const first = go => { const w = HEAL.owe, g = S; if (!w || !g || ST()[w.k] > 0) { HEAL.owe = null; return go(); } HEAL.owe = null; open(w.k, w).then(() => { if (S === g && ST()[w.k] > 0) go(); else if (S) S._sheetOpen = false; }); };
  const _play = playStop; playStop = function (s, cb) { first(() => _play(s, cb)); }; const _next = leaveChapter; leaveChapter = function () { first(_next); };
  const HEAL = {open, due, owe: null, DEF, cfg, on: 0, auto: 0, get cur() { return cur; }, stop() { clearTimeout(dt); HEAL.owe = null; cur && cur.kill(); }};
  return HEAL;
})();
