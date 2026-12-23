/* 放图的骰子。接口和 run-die 的 makeDie、restDie 一样，换一行就能用；场景用 flat.js 的 createFlat。
   图只管骰子自己的样子；在哪、多大、转多少、压多扁、影子、弹跳都在这里算。
   松手就放 loop；点数到了，等 loop 转回第 0 帧那一刻换成 land-n，正好停稳时换成静止的一格。三段首尾相接，所以看不出接缝。
   没有图：代码画的那颗站着等，点数一到直接出结果。 */
const {clamp, ease, FC, NUMF, INR} = require('../../run-die/engine/geom');
const {field, launch} = require('../../run-die/engine/roll');
const {createPath} = require('./path'), {drawDie, drawLabel, rest: posed, front} = require('./plain'), {mix} = require('../../../skins/color.js');
const RAD = 2.05, MIN = .9, LATE = 1.6, FADE = .09;

const stay = new WeakMap(), others = S => { if (!stay.has(S)) stay.set(S, new Set()); return stay.get(S); };
const beside = n => FC.filter(f => f.v.filter(i => NUMF[n].v.includes(i)).length === 2).map(f => f.num).slice(0, 2).concat(n);

/* 样子：放哪一格、颜色、影子、压扁。place 归外面管 */
function sprite(S, R, n) {
  const V = S.view, A = S.art, T = S.tint, FL = INR * R, reduced = S.reduced;
  let film = null, cur = null, old = null, mix1 = 1, rate = 1, kick = 0, kt = 9, hot = 0, want = 0, glow = T.glow, lamp = 0, lampTo = 0, off = false;
  const B = {
    R, p: [0, FL, 0], angle: 0, visible: true, n, luck: 0, tone: null, text: null, burn: 0, drawn: null,
    screen() { const [x, y, z] = B.p, c = V.proj(x, y, z); return {x: c.x, y: c.y, r: R * V.f / Math.hypot(x - V.dx, y - 9.6, z + V.dz)}; },
    kick(v) { if (reduced) return; const k = Math.min(1, v); if (k > kick * Math.exp(-kt * 9)) { kick = k; kt = 0; } },
    heat(v) { want = v; }, light(v, c) { lampTo = v; if (c) glow = c; if (reduced) lamp = v; },
    /* 现在放片子的哪一帧；null 是静止 */
    film(f) { film = f; }, get filming() { return !!film; }, get blending() { return !!old; },
    /* 换样子时用多久化过去；不叫就是默认那一下 */
    fade(ms) { rate = 1 / Math.max(.001, (ms == null ? FADE * 1000 : ms) / 1000); },
    kind() { const t = B.tone; return t === 'ok' || t === 'no' || t === 'crit' ? t : t === 'luck' ? 'luck5' : B.luck ? 'luck' + B.luck : ''; },
    /* 把要用的那几格先取好 */
    ask(n2) { A.ask('', n2); const k = B.kind(); if (k) A.ask(k, n2); },
    step(dt) {
      kt += dt; hot += (want - hot) * (reduced ? 1 : 1 - Math.exp(-dt * 7)); lamp += (lampTo - lamp) * (reduced ? 1 : 1 - Math.exp(-dt * 8));
      const s = look(); if (!cur || s.id !== cur.id) { old = cur && !reduced && !s.seam && B.visible ? cur : null; mix1 = old ? 0 : 1; cur = s; } else cur = s;
      if (old && (mix1 += dt * rate) >= 1) { old = null; mix1 = 1; rate = 1 / FADE; }
    },
    /* 静止时画出来的是几：看手上这一格是从哪儿来的，不是把 n 抄一遍 */
    seen() { const s = look(); return s.num === 'cap' ? 'cap' : +s.num; },
    free() { if (off) return; off = true; film = cur = old = null; S.remove(body); S.remove(shade); }
  };
  const color = k => k === 'ok' ? T.ok : k === 'no' ? T.no : k === 'crit' ? T.crit : k === 'luck5' && B.tone === 'luck' ? T.lglow : /^luck/.test(k) ? T.luck[+k.slice(4) - 1] : null;
  /* 代码画的那颗：颜色跟着同一套规矩 */
  const palette = k => { const c = color(k), L = B.luck, whole = k && !/^luck\d/.test(k) || B.tone === 'luck'; return {base: whole ? mix(T.base, c, .4) : T.base, ink: T.ink, edge: whole ? c : T.edge, tone: L ? f => f <= L ? T.luck[L - 1] : null : null}; };
  function look() {
    if (film) return film;
    const k = B.kind(), n2 = B.n, tail = '|' + (B.text == null ? '' : B.text); let c = k ? A.have(k, n2) : null;
    if (c) return {id: k + n2 + tail, cv: c.cv, num: c.num, text: B.text, k};
    if ((c = A.have('', n2))) { const d = k && A.dye(n2, color(k)) || c; return {id: (k ? '~' + k : '') + n2 + tail, cv: d.cv, num: c.num, text: B.text, k}; }
    const q = posed(n2); return {id: '*' + k + n2 + tail, q, num: n2 === 'cap' ? n2 : front(q), text: B.text, k};
  }
  const paint = (g, s, r) => {
    if (s.img || s.cv) { const h = r / A.fill, c = A.cell; s.img ? g.drawImage(s.img, s.sx, s.sy, c, c, -h, -h, 2 * h, 2 * h) : g.drawImage(s.cv, 0, 0, c, c, -h, -h, 2 * h, 2 * h); if (s.text != null) { g.scale(r, r); drawLabel(g, posed(s.num), palette(s.k), s.text); } }
    else { g.scale(r, r); drawDie(g, s.q, palette(s.k), s.text); }
  };
  const body = {z: 0, far: () => B.p[2], draw2d(g) {
    if (!B.visible || !cur) return; const c = B.screen(), a = kick * Math.exp(-kt * 9) * Math.cos(kt * 24) * .15, foot = c.r * .86;
    g.save(); g.translate(c.x, c.y + foot); g.scale(1 + a * .6, 1 - a); g.translate(0, -foot); if (B.angle) g.rotate(B.angle);
    if (old) { g.save(); paint(g, old, c.r); g.restore(); g.globalAlpha = clamp(mix1, 0, 1); }
    paint(g, cur, c.r); g.restore(); B.drawn = cur;
  }};
  const shade = {z: -2, draw2d(g) {
    if (!B.visible) return; const [x, y, z] = B.p, c = V.proj(x, 0, z), r = B.screen().r, up = Math.max(0, y - FL) / R, w = r * (1.15 + up * .22), pool = (k, col, a) => {
      if (a < .01) return; const G = g.createRadialGradient(0, 0, 0, 0, 0, 1), q = S.rgb(col); G.addColorStop(0, `rgba(${q},${a})`); G.addColorStop(.5, `rgba(${q},${a * .55})`); G.addColorStop(1, `rgba(${q},0)`);
      g.save(); g.translate(c.x, c.y - r * .1); g.scale(w * k, w * k * .34); g.fillStyle = G; g.fillRect(-1, -1, 2, 2); g.restore(); };
    pool(1, '#000000', .5 / (1 + up * 1.4)); pool(1.9, glow, clamp(hot * .34 + lamp * .5, 0, .8) / (1 + up * .7));
  }};
  S.add(shade); S.add(body);
  return B;
}

function makeFilm(S, o) {
  o = o || {};
  const V = S.view, A = S.art, R = RAD, FL = INR * R, D = o.d || V.dist(V.Y(.93)), B = sprite(S, R, 20), fns = new Set(), home = {x: V.dx, y: FL, z: -V.dz - D}, rnd = o.random || Math.random;
  let mode = '', path = null, loop = A.loop(), land = null, at = 0, ph = 'loop', speed = 1, aim = null, hand = null, fed = false, vel = [0, 0, 0], w = 0, spun = 0, held = 0, hot = 0, ext = null, vy = 0, y = 0, tm = 0, ms = 0, since = 0, n = null, tense = 0, hi = 0, slow = false, rush = false, off = false, crit = false, called = null, res = null, turn = null, back = null, hint = null, waits = [], log = {};
  const emit = (k, d) => [...fns].forEach(f => f(k, d)), face0 = () => B.luck === 5 ? 'cap' : B.luck || 20;
  const show = k => { B.n = k; B.ask(k); };
  const frame = (c, i, id) => { const f = Math.min(c.frames - 1, Math.floor(i)); return {id, img: c.img, sx: f % c.cols * A.cell, sy: Math.floor(f / c.cols) * A.cell, f, seam: false}; };
  const local = () => ({x: B.p[0] - V.dx, y: B.p[1], d: -B.p[2] - V.dz}), put = p => { B.p = [p.x + V.dx, p.y, -p.d - V.dz]; };
  /* 过 t 毫秒叫一声；提前作废也叫，不让人干等 */
  const later = (t, v) => { if (S.reduced || !(t > 0)) return Promise.resolve(v); return new Promise(r => waits.push({t: t / 1000, r: () => r(v)})); };
  const flush = () => { const q = waits; waits = []; q.forEach(e => e.r()); };
  const still = () => { hint = null; if (turn) { const q = turn; turn = null; q.res(); } };
  const dropLand = () => { if (land) land.free(); land = null; };
  const plain = () => { B.tone = null; B.text = null; B.light(0, S.tint.glow); };
  /* 上一段 loop 没下来就再要一次 */
  const refill = () => { if (!loop || loop.bad) { if (loop) loop.free(); loop = A.loop(); } };

  put({x: 0, y: FL, d: D}); B.luck = clamp(Math.round(+o.luck || 0), 0, 5); show(face0());
  if (o.hidden) B.visible = false; else if (!S.reduced && !o.quiet) { y = 9; mode = 'drop'; }

  function pull(p, dt) {
    const m = (V.W / 2 - 45) * D / V.f, to = [V.dx + clamp((p.x - V.W / 2) * D / V.f, -m, m), clamp(9.6 - (p.y - V.hz) * D / V.f, FL, 9), -V.dz - D], N = Math.max(1, Math.ceil(dt / .008)), e = dt / N;
    for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { vel[j] += ((to[j] - B.p[j]) * 190 - vel[j] * 19) * e; B.p[j] += vel[j] * e; }
    if (B.p[1] < FL) { B.p[1] = FL; vel[1] = Math.max(0, vel[1]); }
    held += dt; hot += (clamp(.62 * (1 - Math.exp(-held / 1.1)) + clamp(Math.hypot(...vel) / 34, 0, 1) * .55, 0, 1) - hot) * (1 - Math.exp(-dt * 7));
  }
  const settle = () => {
    if (!path || mode !== 'roll') return; if (!path.over) { path.stop(); log.cut = true; }
    put(path.p); B.angle = 0; path = null; mode = 'rest'; crit = n === 20; B.film(null); show(n); if (S.reduced) B.fade(0);
    const face = B.seen(), r = {n, face}; log.ms = ms; B.light(.5, S.tint.glow); B.heat(.3); emit('settle', {n}); const f = res; res = null; f && f(r);
  };
  const bounce = q => { B.kick(.3 + q.v * .7); emit('bounce', {i: hi++, v: q.v, wall: q.wall}); };
  const ready = () => !!(loop && loop.img);

  const K = {
    body: B, home, film: true,
    get pos() { return {x: B.p[0], y: B.p[1], z: B.p[2]}; }, get r() { return FL; }, get state() { return mode || 'idle'; }, get log() { return log; },
    at: () => B.screen(),
    on(f) { fns.add(f); return () => fns.delete(f); },
    show() { B.visible = true; if (S.reduced) return; y = 1.3; vy = 0; if (mode === '' || mode === 'drop') mode = 'drop'; B.kick(.8); },
    hint() { if (path || turn || mode === 'held' || mode === 'drop' || mode === 'back') return false; if (S.reduced) { ext = .7; return true; } hint = {t: 0, p: B.p.slice()}; B.kick(.7); return true; },
    grab() { if (path || off) return; if (hint) B.p = hint.p; still(); back && back.res(); back = null; plain(); mode = 'held'; held = 0; vel = [0, 0, 0]; aim = null; w = spun = 0; refill(); },
    spin(dx, dy) { w = clamp(w + dx * .02, -5, 5); spun += Math.hypot(dx, dy); at += (Math.abs(dx) + Math.abs(dy)) * .12; if (mode === 'held' && spun > 30 && ready()) hand = loop; },
    carry(p, dt) { if (path) return; if (mode !== 'held') K.grab(); aim = p; if (dt) { fed = true; pull(p, dt); } },
    throw(v, q) {
      if (path || off) return; if (hint) B.p = hint.p; still(); back && back.res(); back = null; aim = null; flush(); plain(); B.fade(); refill();
      const l = launch(v, [B.p[0] - V.dx, Math.max(FL, B.p[1]), B.p[2] + V.dz], R, rnd, 20); mode = 'roll'; ph = 'loop'; crit = false; called = null; n = null; ms = q && q.late ? MIN : 0; since = 0; hi = 0; slow = rush = false; tense = q && q.tense || 0; log = {power: l.power, waits: 0}; if (hand) hand = null; held = 0;
      path = createPath({...local(), FL, R, field: field(V), avoid: [...others(S)].map(a => { const c = a.at(); return {x: c.x - V.W / 2, y: c.y - V.hz, r: c.r}; }), r: rnd});
      if (S.reduced) return; path.launch(l); if (!ready()) { path.stand(); ph = 'stand'; } B.kick(.3 + .4 * l.power); B.heat(.3 + hot * .5); hot = 0;
    },
    land(k, q) {
      if (called) return called; k = Math.round(+k); if (!(k >= 1 && k <= 20)) return Promise.reject(new Error('点数要在 1～20'));
      if (!path) K.throw(); n = k; since = 0; if (q && q.tense != null) tense = clamp(q.tense, 0, 1);
      called = new Promise(r => { res = r; }); const p = called;
      if (rush || S.reduced) settle(); else { if (ph === 'loop') land = A.land(n); else A.ask('', n); }
      return p;
    },
    abort() {
      if (off) return Promise.resolve(); if (path && n != null) return called; if (!path && mode !== 'held') return Promise.resolve();
      path = null; aim = null; still(); plain(); B.film(null); show(face0()); const to = [home.x, FL, home.z];
      if (S.reduced) { B.p = to; B.angle = 0; mode = ''; return Promise.resolve(); }
      return new Promise(r => { const a = B.p.slice(); mode = 'back'; back = {a, to, an: B.angle, a1: Math.round(B.angle / 2 / Math.PI) * 2 * Math.PI, t: 0, d: clamp(Math.hypot(a[0] - to[0], a[2] - to[2]) / 26, .34, .6), res: r}; });
    },
    skip() { if (!path) return; rush = true; if (n != null) { dropLand(); settle(); } },
    luck(k, q) {
      k = clamp(Math.round(+k || 0), 0, 5); const a = B.luck; if (a === k) return Promise.resolve(k); q = q || {}; const t = q.ms === 0 ? 0 : q.ms || (q.burn ? 700 : 260 + 130 * Math.abs(k - a));
      B.fade(t); if (q.burn && k < a) B.kick(1); B.luck = k; show(B.n); return later(t, k);
    },
    /* 1～4 那一面朝人，5 是五瓣那朵朝人，0 转回 20；6 以上就是那个数 */
    turn(k, q) {
      k = clamp(Math.round(+k || 0), 0, 20); if (path || mode === 'held' || mode === 'back') return Promise.resolve(k); if (hint) { B.p = hint.p; hint = null; } still();
      if (mode === 'rest') { plain(); mode = ''; } const to = k === 5 ? 'cap' : k || 20, t = S.reduced ? 0 : Math.max(80, q && q.ms || 320); B.text = null; B.ask(to);
      if (!t) { show(to); B.fade(0); return Promise.resolve(k); }
      return new Promise(r => { turn = {to, t: 0, d: t / 1000, res: () => { show(to); r(k); }}; });
    },
    face(s, q) { const t = s == null ? null : String(s), ms2 = q && q.ms != null ? q.ms : 240; if ((B.text == null ? String(B.n) : B.text) === (t == null ? String(B.n) : t)) return Promise.resolve(); B.text = t; B.fade(ms2); if (ms2) B.kick(.7); return later(ms2); },
    glow(k) {
      const T = S.tint; if (k === 'luck') { B.tone = 'luck'; B.fade(120); B.light(1, T.lglow); B.kick(1); B.heat(.5); show(B.n); return; }
      B.tone = k === 'crit' || k === true && crit ? 'crit' : k === true ? 'ok' : k === false ? 'no' : null; B.fade(k === false ? 340 : 220); show(B.n);
      B.light(k == null ? .5 : k ? 1 : .6, B.tone === 'crit' ? T.crit : k === true ? T.ok : k === false ? T.no : T.glow); if (k != null) { B.kick(k ? 1 : .35); B.heat(k ? .34 : .12); }
    },
    heat(k) { ext = k == null ? null : clamp(k, 0, 1); },
    reset() { if (path) return; plain(); crit = false; ext = null; called = null; mode = 'rest'; show(B.n); },
    free() { if (off) return; off = true; path = null; turn = back = hint = null; waits = []; fns.clear(); res = null; if (loop) loop.free(); loop = null; dropLand(); B.free(); S.remove(me); },
    /* 换渲染时接着上一颗：放到哪、已经停好的点数。都不出事件 */
    move(p) { B.p = [p.x, Math.max(FL, p.y), p.z]; y = vy = 0; if (mode === 'drop') mode = ''; },
    place(k, p) { if (p) K.move(p); B.p[1] = FL; mode = 'rest'; crit = k === 20; called = Promise.resolve({n: k, face: k}); show(k); B.fade(0); B.light(.5, S.tint.glow); return called; }
  };

  function rolling(dt) {
    ms += dt; if (n != null) since += dt;
    if (ph === 'loop' && !ready()) { ph = 'stand'; path.stand(); }
    if (ph === 'land') {
      at += dt * A.fps * land.k; const hit = path.step(dt); if (!slow && at >= land.frames * .42) { slow = true; emit('slow', {near: beside(n)}); }
      if (off) return; put(path.p); B.angle = path.angle; hit.forEach(q => off || bounce(q)); if (off || !path) return;
      B.film({...frame(land, at, 'land' + n), seam: true}); if (path.over) { settle(); } return;
    }
    const hit = path.step(dt); put(path.p); B.angle = path.angle;
    let ground = false; for (const q of hit) { bounce(q); if (off || !path) return; if (!q.wall) { ground = true; log.waits++; speed = .82 + rnd() * .42; } }
    if (ph === 'stand') {
      if (n != null && (rush || since > .12)) return settle();
      if (ground && n == null && ready()) { ph = 'loop'; at = 0; path.go(); }
      return;
    }
    /* 图没下来，或者等它太久：下一次磕地就直接出结果 */
    if (n != null && (land.bad || since > LATE && !land.img)) { if (ground || since > LATE + .7) { settle(); dropLand(); } else B.film(frame(loop, at, 'loop')); return; }
    const go = n != null && land.img && ms >= MIN; rate += ((go ? 1.32 : speed) - rate) * (1 - Math.exp(-dt * 5)); at += dt * A.fps * rate;
    if (at >= loop.frames) {
      at %= loop.frames;
      if (go) {
        const T = Math.max(land.frames / A.fps * (1 + .22 * tense), .7); land.k = land.frames / A.fps / T; at = Math.min(at, 1); ph = 'land'; log.seam = {waited: ms, at}; path.finish(T);
        B.film({...frame(land, at, 'land' + n), seam: true}); B.kick(.2); loop.free(); loop = null; A.ask('', n); return;
      }
    }
    B.film(frame(loop, at, 'loop'));
  }
  let rate = 1;
  const me = {z: 1, step(dt) {
    if (off) return; tm += dt;
    if (waits.length) { const q = waits.filter(e => (e.t -= dt) <= 0); waits = waits.filter(e => e.t > 0); q.forEach(e => e.r()); }
    if (path && !S.reduced) { rolling(dt); if (off) return; }
    if (mode !== 'roll' && land && !B.blending && !B.filming) dropLand();
    if (mode !== 'roll' && !loop && !land) loop = A.loop();
    if (turn) { turn.t += dt / turn.d; const u = clamp(turn.t, 0, 1); if (u > .4 && B.n !== turn.to) { B.fade(turn.d * 500); B.n = turn.to; } B.angle = Math.sin(u * Math.PI * 2) * .16 * (1 - u); if (u >= 1) { const q = turn; turn = null; B.angle = 0; q.res(); } }
    if (hint) { hint.t += dt / .95; const u = clamp(hint.t, 0, 1), a = Math.sin(Math.PI * u), b = Math.sin(Math.PI * Math.pow(u, 1.5)); B.p = [hint.p[0], hint.p[1] + 1.5 * a, hint.p[2] - 2.4 * b]; if (u >= 1) { B.p = hint.p; hint = null; B.kick(.3); } }
    if (back) { const b = back; b.t += dt / b.d; const u = ease(clamp(b.t, 0, 1)); B.p = [0, 1, 2].map(j => b.a[j] + (b.to[j] - b.a[j]) * u); B.p[1] += Math.sin(Math.PI * u) * 2.2; B.angle = b.an + (b.a1 - b.an) * u; if (u >= 1) { back = null; mode = ''; B.angle = 0; B.kick(.6); b.res(); } }
    if (mode === 'drop') { vy -= 62 * dt; y += vy * dt; if (y <= 0) { y = 0; if (vy < -5) { B.kick(clamp(-vy / 24, .2, 1)); vy *= -.34; } else { vy = 0; mode = ''; } } B.p[1] = FL + y; }
    if (mode === 'held') {
      if (aim && !fed) pull(aim, dt); fed = false; if (!S.reduced) B.angle += w * dt; w *= Math.exp(-dt * 2.4); B.heat(Math.max(ext || 0, hot));
      if (hand && loop && loop.img) { at = (at + Math.abs(w) * dt * 5) % loop.frames; B.film(frame(loop, at, 'loop')); }
    } else if (mode === '') { hand = null; B.heat(Math.max(ext || 0, S.reduced ? .12 : .10 + .05 * Math.sin(tm * 1.9))); } else if (mode === 'roll' && ext != null) B.heat(ext);
    B.step(dt);
  }};
  S.add(me); B.step(.001);
  return K;
}

/* 静止放在地上的一颗：宠物的那颗。roll(k) 原地颠几下，换成新的数；没有图可放，所以换数在离地最高的那一下 */
function restFilm(S, {n, x, d, scale, off: dark}) {
  const V = S.view, R = RAD * (scale || 1), FL = INR * R, B = sprite(S, R, 20), set = others(S), T = S.tint; let on = true, num = n, y = 0, vy = 0, act = null;
  const put = k => { const big = +k > 20 || !NUMF[+k]; B.n = big ? 20 : +k; B.text = big ? String(k) : null; B.ask(B.n); }, h = V.ground(d, x); B.p = [h[0], FL, h[2]]; put(n); if (!dark) { B.light(.5, T.glow); B.heat(.3); }
  const end = () => { const a = act; act = null; put(a.k); B.angle = 0; num = a.k; B.light(.5, T.glow); a.res(a.k); };
  const K = {
    get n() { return num; }, body: B, film: true, at: () => B.screen(),
    glow(s) { if (s === 'off') { B.tone = null; B.light(0); B.heat(.06); return; } B.tone = s === true ? 'ok' : s === false ? 'no' : s === 'crit' ? 'crit' : null; B.fade(220); B.ask(B.n); B.light(s == null ? .5 : 1, s === true ? T.ok : s === false ? T.no : s === 'crit' ? T.crit : T.glow); if (s != null) B.kick(.8); },
    heat(k) { B.heat(clamp(k || 0, 0, 1)); },
    hop(v) { B.kick(.35); if (S.reduced) return; vy = v || 9; y = Math.max(y, .001); },
    roll(k) { if (act) end(); B.tone = null; B.light(0, T.glow); return new Promise(res => { act = {k, res, i: 0, a: 0}; A(k); if (S.reduced) return end(); vy = 17; y = Math.max(y, .001); }); },
    free() { if (!on) return; on = false; act = null; set.delete(K); B.free(); S.remove(me); }
  };
  const A = k => S.art.ask('', +k > 20 ? 20 : +k);
  const me = {z: 1, step(dt) {
    if (!on) return;
    if (y > 0 || vy > 0) {
      const up = vy > 0; vy -= 62 * dt; y += vy * dt; if (act) { act.a += dt; B.angle = act.a < .55 ? 2 * Math.PI * ease(act.a / .55) : 0; if (up && vy <= 0 && !act.i) { act.i = 1; B.fade(60); put(act.k); } }
      if (y <= 0) { y = 0; B.kick(clamp(-vy / 20, .1, .8)); vy = vy < -5 ? vy * -.34 : 0; if (!vy && act) end(); }
      B.p[1] = FL + y;
    }
    B.step(dt);
  }};
  set.add(K); S.add(me); B.step(.001);
  return K;
}
module.exports = {makeFilm, restFilm, makeDie: makeFilm, restDie: restFilm, MIN, LATE};
