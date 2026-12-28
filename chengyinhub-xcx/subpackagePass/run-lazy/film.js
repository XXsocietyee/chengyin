/* 放图的骰子。接口和 run-die 的 makeDie、restDie 一样；场景用 flat.js 的 createFlat。
   先画地面那格，再画骰子那格，同一个位置同样大小。骰子怎么转、怎么跳、影子多浓都在图里，这里只管整张图左右前后挪到哪。
   松手先照真的抛物线抛起来（图里那一跳减掉，只借它转），落地接着放 loop，一下比一下低；结果没到、快不动了，宠物拨一下再抛。点数到了，放完这一圈接 land-n（两边是同一个姿势）；最后一格停稳、灯没亮，淡 LIT 毫秒到静止的一格，灯就亮了。
   没有图：代码画的那颗站着等，点数一到直接出结果。 */
module.exports = function bindFilm({geom, roll, hand, die, body, sim, art, plain, color, MIN, LATE}) {
  const {clamp, ease, FC, NUMF, INR} = geom;
  const {field, launch, PLAN} = roll;
  const {avoid, reel, warm, nudge, arc} = hand;
  const {hand: nearer} = die;
  const {sink} = body;
  const {createPath} = require('./path')(geom, sim), {waitNum} = art, {drawDie, drawLabel, rest: posed, front} = plain, {mix, BLACK} = color;
  const TALL = .12;   // 图是照场景的镜头画的，竖着长了这么多；在手里时压回去
  const RAD = 2.05, FADE = .09, LIT = 250;

  const stay = new WeakMap(), others = S => { if (!stay.has(S)) stay.set(S, new Set()); return stay.get(S); };
  const beside = n => FC.filter(f => f.v.filter(i => NUMF[n].v.includes(i)).length === 2).map(f => f.num).slice(0, 2).concat(n);

  /* 样子：放哪一格、颜色、影子、压扁。place 归外面管 */
  function sprite(S, R, n) {
    const V = S.view, A = S.art, T = S.tint, FL = INR * R, reduced = S.reduced;
    let film = null, cur = null, old = null, mix1 = 1, rate = 1 / FADE, kick = 0, kt = 9, hot = 0, want = 0, dim = 0, dimTo = 0, out = 0, glow = T.glow, lamp = 0, lampTo = 0, off = false;
    const B = {
      R, p: [0, FL, 0], angle: 0, visible: true, n, luck: 0, wait: false, tone: null, text: null, burn: 0, drawn: null,
      near: 0, small: () => 1, get size() { return 1 - (1 - B.small()) * B.near; },   // 手里那颗画多大，见 run-die/engine/die.js 的 hand
      screen(y) { const [x, , z] = B.p, k = B.size; if (y == null) y = B.p[1]; y -= sink(R, k, y); const c = V.proj(x, y, z); return {x: c.x, y: c.y, r: R * k * V.f / Math.hypot(x - V.dx, y - 9.6, z + V.dz)}; },
      /* 灭下去几成：off 慢慢收，dark 说多少就多少 */
      off(v) { dimTo = v; if (reduced) dim = v; }, dark(v) { out = v; },
      kick(v) { if (reduced) return; const k = Math.min(1, v); if (k > kick * Math.exp(-kt * 9)) { kick = k; kt = 0; } },
      heat(v) { want = v; }, light(v, c) { lampTo = v; if (c) glow = c; if (reduced) lamp = v; },
      /* 现在放片子的哪一帧；null 是静止 */
      film(f) { film = f; }, get filming() { return !!film; }, get blending() { return !!old; },
      /* 换样子时用多久化过去；不叫就是默认那一下 */
      fade(ms) { rate = 1 / Math.max(.001, (ms == null ? FADE * 1000 : ms) / 1000); },
      kind() { const t = B.tone; return t === 'luck' ? 'luck' + (B.luck || 5) : t || (B.wait && String(B.n) === String(waitNum(B.luck)) ? 'wait' + B.luck : ''); },
      /* 合计不到 20 就直接放那个数的图；20 的图是金的、更大的没有图，都盖住朝人那面重写 */
      pic() { const t = B.text; return t != null && /^1?\d$/.test(t) && +t > 0 ? {n: +t, text: null} : {n: B.n, text: t}; },
      /* 把要用的那几格先取好 */
      ask(n2) { const k = B.kind(), q = n2 === B.n ? B.pic().n : n2; if (k) A.ask(k, q); A.ask('', q); },
      step(dt) {
        kt += dt; hot += (want - hot) * (reduced ? 1 : 1 - Math.exp(-dt * 7)); lamp += (lampTo - lamp) * (reduced ? 1 : 1 - Math.exp(-dt * 8)); dim += (dimTo - dim) * (reduced ? 1 : 1 - Math.exp(-dt * 6));
        const s = look(); if (!cur || s.id !== cur.id) { old = cur && !reduced && !s.seam && B.visible ? cur : null; mix1 = old ? 0 : 1; cur = s; } else cur = s;
        if (old && (mix1 += dt * rate) >= 1) { old = null; mix1 = 1; rate = 1 / FADE; }
      },
      /* 静止时画出来的是几：看手上这一格是从哪儿来的，不是把 n 抄一遍 */
      seen() { const s = look(); return s.num === 'cap' ? 'cap' : +s.num; },
      free() { if (off) return; off = true; film = cur = old = null; S.remove(body); S.remove(shade); }
    };
    const color = k => k === 'ok' ? T.ok : k === 'no' ? T.no : k === 'crit' ? T.crit : /^luck/.test(k) ? T.lglow : null;
    /* 重写的数字是亮着的那种颜色 */
    const lit = k => color(k) || T.glow;
    /* 代码画的那颗：颜色跟着同一套规矩 */
    const palette = k => { const c = color(k), L = B.luck, z = Math.max(dim, out) * (S.look === 'stardust' ? .35 : .7), d = q => z > .01 ? mix(q, BLACK, z) : q; return {base: d(c ? mix(T.base, c, .4) : T.base), ink: d(T.ink), edge: d(c || T.edge), tone: L ? f => f <= L ? d(T.luck[L - 1]) : null : null}; };
    function look() {
      if (film) return film;
      const k = B.kind(), {n: n2, text} = B.pic(), tail = '|' + (text == null ? '' : text), g = /^wait/.test(k) ? 'wait' : k === 'crit' ? 'crit' : /^luck/.test(k) ? 'luck' : k ? 'face-' + k : 'face'; let c = k ? A.have(k, n2) : null;
      if (c) return {id: k + n2 + tail, cv: c.cv, num: c.num, text, k, g};
      if ((c = A.have('', n2))) { const col = k && color(k), d = col && A.dye(n2, col) || c; return {id: (k ? '~' + k : '') + n2 + tail, cv: d.cv, num: c.num, text, k, g}; }
      const q = posed(n2); return {id: '*' + k + n2 + tail, q, num: n2 === 'cap' ? n2 : front(q), text, k, g};
    }
    /* 格子正中横着是骰子中心，竖着在 cy；fill 是骰子半径占半格几成 */
    const put = (g, img, sx, sy, r) => { const h = r / A.fill, c = A.cell; g.drawImage(img, sx, sy, c, c, -h, -2 * h * A.cy, 2 * h, 2 * h); };
    /* 换字那一面离镜头近，比骰子中心低一点、大一点 */
    const paint = (g, s, r) => {
      if (s.img || s.cv) {
        put(g, s.img || s.cv, s.sx || 0, s.sy || 0, r); const z = Math.max(dim, out) * (S.look === 'stardust' ? .35 : .7);
        if (s.text != null) { g.save(); g.scale(r, r); g.translate(0, .045); g.scale(1.09, 1.09); drawLabel(g, posed(s.num), s.text, A.plate(s.id.split('|')[0], s.cv, posed(s.num)), z > .01 ? mix(lit(s.k), '#000000', z) : lit(s.k)); g.restore(); }
        if (s.cv && z > .01) { const m = A.dark(s.id.split('|')[0], s.cv); if (m) { const a = g.globalAlpha; g.globalAlpha = (a == null ? 1 : a) * z; put(g, m, 0, 0, r); g.globalAlpha = a == null ? 1 : a; } }
      } else { g.scale(r, r); drawDie(g, s.q, palette(s.k), s.text); }
    };
    const body = {z: 0, far: () => B.p[2], draw2d(g) {
      if (!B.visible || !cur) return; const c = B.screen(), a = kick * Math.exp(-kt * 9) * Math.cos(kt * 24) * .15, foot = c.r * .86;
      if (cur.sub) c.y = B.screen(B.p[1] - cur.sub).y;   // 图里那一跳减掉几成，只往下挪，大小不变
      g.save(); g.translate(c.x, c.y + foot); g.scale(1 + a * .6, (1 - a) * (1 - B.near * TALL)); g.translate(0, -foot); if (B.angle) g.rotate(B.angle);
      if (old) { g.save(); paint(g, old, c.r); g.restore(); g.globalAlpha = clamp(mix1, 0, 1); }
      paint(g, cur, c.r); g.restore(); B.drawn = cur;
    }};
    /* 地面：骰子离地越高越淡；滚的时候照清单一格一格给。地面图没来才用代码画的那摊 */
    const shade = {z: -2, draw2d(g) {
      if (!B.visible || !cur) return; const up = Math.max(0, B.p[1] - FL) / R, c = B.screen(FL), F = A.ground, m = old ? clamp(mix1, 0, 1) : 1, thin = Math.pow(1 + up / 2, -2) * (1 - Math.max(dim, out) * .5);
      if (F && F.img) { g.save(); g.translate(c.x, c.y); [[old, 1 - m], [cur, m]].forEach(([s, a]) => { if (!s || a < .01) return; const q = F.at(s.g); g.globalAlpha = thin * a * (s.ga == null ? 1 : s.ga); put(g, F.img, q.sx, q.sy, c.r); }); g.restore(); return; }
      const p = V.proj(B.p[0], 0, B.p[2]), w = c.r * (1.15 + up * .22), pool = (k, col, a) => {
        if (a < .01) return; const G = g.createRadialGradient(0, 0, 0, 0, 0, 1), q = S.rgb(col); G.addColorStop(0, `rgba(${q},${a})`); G.addColorStop(.5, `rgba(${q},${a * .55})`); G.addColorStop(1, `rgba(${q},0)`);
        g.save(); g.translate(p.x, p.y - c.r * .1); g.scale(w * k, w * k * .34); g.fillStyle = G; g.fillRect(-1, -1, 2, 2); g.restore(); };
      pool(1, '#000000', .5 / (1 + up * 1.4)); pool(1.9, glow, clamp(hot * .34 + lamp * .5, 0, .8) / (1 + up * .7) * (1 - Math.max(dim, out)));
    }};
    S.add(shade); S.add(body);
    return B;
  }

  function makeFilm(S, o) {
    o = o || {};
    const V = S.view, A = S.art, R = RAD, FL = INR * R, D = o.d || V.dist(V.Y(.93)), B = sprite(S, R, 20), fns = new Set(), home = {x: V.dx, y: FL, z: -V.dz - D}, rnd = o.random || Math.random;
    let mode = '', path = null, loop = A.loop(), land = null, at = 0, ph = 'loop', aim = null, hand = null, fed = false, vel = [0, 0, 0], w = 0, spun = 0, spun0 = 0, held = 0, hot = 0, ext = null, vy = 0, y = 0, lift = 0, fall = 0, hop = 0, k0 = 0, pace = 1, tm = 0, ms = 0, since = 0, n = null, tense = 0, hi = 0, slow = false, rush = false, off = false, crit = false, called = null, res = null, turn = null, back = null, hint = null, tip = null, waits = [], log = {};
    const near = nearer(S, B, () => hint ? hint[2] : B.p[2]), emit = (k, d) => [...fns].forEach(f => f(k, d)), face0 = () => waitNum(B.luck);
    const show = k => { B.n = k; B.ask(k); };
    const frame = (c, i, part) => { const f = Math.min(c.frames - 1, Math.floor(i)), ga = A.shadow[part][f]; return {id: part === 'loop' ? part : 'land' + n, img: c.img, sx: f % c.cols * A.cell, sy: Math.floor(f / c.cols) * A.cell, f, g: 'roll', ga: ga == null ? 1 : ga, seam: part === 'land'}; };
    /* 拎在手里转：图里那一下跳减掉，手在哪骰子就在哪。跳多高从影子多浓反推 */
    const inHand = () => { const s = frame(loop, at, 'loop'); s.sub = (Math.pow(s.ga, -.5) - 1) * 2 * R; s.ga = 1; return s; };
    /* 图里那一跳只留几成：f 是 0 就贴着地，1 是原样。跳多高从影子多浓反推 */
    const jump = ga => (Math.pow(ga, -.5) - 1) * 2 * R, peak = part => (A.shadow[part] || []).reduce((m, ga) => Math.max(m, ga == null ? 0 : jump(ga)), .01), damp = (s, f) => { const h = jump(s.ga); s.sub = h * (1 - f); s.ga = Math.pow(1 + h * f / 2 / R, -2); return s; };
    const HOPS = [.45, .16, .07, .03], share = (part, i) => Math.min(1, (HOPS[i] || 0) * 2 * R / peak(part)); let air = null, hops = 0, called2 = false;
    /* 抛：up 往上的速度，y0 从多高出去。落地那一刻图正好放完一圈，姿势接得上 */
    const toss = (l, up, y0) => { const T = (up + Math.sqrt(up * up + 2 * PLAN.g * y0)) / PLAN.g; let k = loop.frames - at; if (k < T * A.fps * .5) k += loop.frames; air = {up, y0, t: 0, T, k, a: at, top: false}; ph = 'toss'; hops = 0; hi = 0; called2 = false; path.launch(l, T); };
    const local = () => ({x: B.p[0], d: -B.p[2]}), put = p => { B.p = [p.x, FL + lift + (p.y || 0), -p.d]; };   // 以镜头平时站的地方为原点，镜头退开时骰子不跟着走
    /* 一圈里第几格磕地，头尾都算 */
    const marks = () => { const q = A.touch.loop; return [0, ...(q.length ? q : [loop.frames / 3, loop.frames * 2 / 3]), loop.frames]; };
    const leg = go => { const m = marks(); hop = 0; while (at >= m[hop + 1]) hop++; const a = m[hop], b = m[hop + 1]; k0 = (at - a) / (b - a); go((b - at) / A.fps); };
    const roam = () => { const m = marks(), k = (at - m[hop]) / (m[hop + 1] - m[hop]); if (path.to((k - k0) / (1 - k0))) bounce({v: .35, wall: true}); };
    /* 过 t 毫秒叫一声；提前作废也叫，不让人干等 */
    const later = (t, v) => { if (S.reduced || !(t > 0)) return Promise.resolve(v); return new Promise(r => waits.push({t: t / 1000, r: () => r(v)})); };
    const flush = () => { const q = waits; waits = []; q.forEach(e => e.r()); };
    const still = () => { hint = tip = null; if (turn) { const q = turn; turn = null; q.res(); } };
    const dropLand = () => { if (land) land.free(); land = null; };
    /* 歪着的扶正 */
    const upright = () => { if (tip) { tip = null; B.angle = 0; } };
    const plain = () => { B.tone = null; B.text = null; B.off(0); B.light(0, S.tint.glow); };
    /* 上一段 loop 没下来就再要一次 */
    const refill = () => { if (!loop || loop.bad) { if (loop) loop.free(); loop = A.loop(); } };

    put({x: 0, d: D}); B.wait = true; B.luck = clamp(Math.round(+o.luck || 0), 0, 5); show(face0());
    if (o.hidden) B.visible = false; else if (!S.reduced && !o.quiet) { y = 9; mode = 'drop'; }

    function pull(p, dt) {
      reel(B, V, D, FL, vel, p, dt);
      held += dt; hot = warm(hot, held, vel, dt);
    }
    const settle = () => {
      if (!path || mode !== 'roll') return; const whole = ph === 'land' && at >= land.frames - 1; if (!whole) { path.stop(); log.cut = true; }
      lift = 0; put(path.p); B.angle = 0; path = null; mode = 'rest'; near(0, true, true); B.wait = false; crit = n === 20; B.film(null); show(n); B.fade(S.reduced ? 0 : whole ? LIT : null);
      const face = B.seen(), r = {n, face}; log.ms = ms; B.light(.5, S.tint.glow); B.heat(.3); emit('settle', {n}); const f = res; res = null; f && f(r);
    };
    const bounce = q => { B.kick(.3 + q.v * .7); emit('hit', {i: hi++, k: q.v, wall: q.wall, x: B.p[0], z: B.p[2], v: q.v * 45}); };
    const ready = () => !!(loop && loop.img);

    const K = {
      body: B, home, film: true,
      get pos() { return {x: B.p[0], y: B.p[1], z: B.p[2]}; }, get r() { return FL; }, get size() { return B.size; }, get state() { return mode || 'idle'; }, get log() { return log; },
      at: () => B.screen(), lift: () => lift / 2 / R,
      on(f) { fns.add(f); return () => fns.delete(f); },
      show() { B.visible = true; if (S.reduced) return; y = 1.3; vy = 0; if (mode === '' || mode === 'drop') mode = 'drop'; B.kick(.8); },
      /* 示范：自己抬一下、往前送一下。p 从 0 到 1 是走到哪了，由 core/nudge.js 数；0 是原位 */
      hint(p) {
        if (path || turn || mode === 'held' || mode === 'drop' || mode === 'back') return false; const r = nudge(B, hint, p); hint = r[1]; return r[0];
      },
      wait(on) { ext = on ? .7 : null; }, seen() {},
      grab() { if (path || off) return; if (hint) B.p = hint; still(); back && back.res(); back = null; plain(); B.wait = true; show(face0()); mode = 'held'; held = 0; vel = [0, 0, 0]; aim = null; w = spun = spun0 = 0; hand = null; refill(); },
      spin(dx, dy) { spun0 = Math.min(A.fps, spun0 + Math.hypot(dx, dy) * .9); w = clamp(w + dx * .02, -5, 5); spun += Math.hypot(dx, dy); if (hand) w = 0; if (mode === 'held' && spun > 30 && ready()) { hand = loop; w = 0; } },
      carry(p, dt) { if (path) return; if (mode !== 'held') K.grab(); aim = p; if (dt) { fed = true; pull(p, dt); } },
      throw(v, q) {
        if (path || off) return; if (hint) B.p = hint; still(); back && back.res(); back = null; aim = null; flush(); plain(); B.fade(); refill();
        const F1 = field(V, {D}), l = launch(v, [B.p[0], Math.max(FL, B.p[1]), B.p[2], ...(mode === 'held' ? vel : [0, 0, 0]), 0, 0, 0, 0, 0, 0, 1], R, rnd, F1); mode = 'roll'; ph = 'loop'; crit = false; called = null; n = null; ms = q && q.late ? MIN : 0; since = 0; hi = 0; slow = rush = false; tense = q && q.tense || 0; log = {power: l.power, waits: 0}; held = 0;
        const sub = hand && ready() ? inHand().sub : 0; lift = B.p[1] - FL - sub; fall = 0; if (!hand || !ready()) at = 0; else at %= loop.frames; hand = null;
        path = createPath({...local(), FL, R, field: F1, avoid: avoid(V, others(S)), r: rnd});
        if (S.reduced) return; emit('throw', {power: l.power, up: l.v[1]}); if (ready()) toss(l, q && q.late ? 27 : l.v[1], Math.max(0, lift)); else { path.stand(); ph = 'stand'; } B.kick(.3 + .4 * l.power); B.heat(.3 + hot * .5); hot = 0;
      },
      land(k, q) {
        if (called) return called; k = Math.round(+k); if (!(k >= 1 && k <= 20)) return Promise.reject(new Error('点数要在 1～20'));
        if (!path) K.throw(); n = k; since = 0; if (q && q.tense != null) tense = clamp(q.tense, 0, 1);
        called = new Promise(r => { res = r; }); const p = called;
        if (rush || S.reduced) settle(); else { if (ph === 'loop' || ph === 'toss') land = A.land(n); else A.ask('', n); }
        return p;
      },
      abort() {
        if (off) return Promise.resolve(); if (path && n != null) return called; if (!path && mode !== 'held') return Promise.resolve();
        path = null; aim = null; still(); plain(); lift = 0; B.wait = true; B.film(null); show(face0()); const to = [home.x, FL, home.z];
        if (S.reduced) { B.p = to; B.angle = 0; mode = ''; return Promise.resolve(); }
        return new Promise(r => { const a = B.p.slice(); mode = 'back'; back = {a, to, an: B.angle, a1: Math.round(B.angle / 2 / Math.PI) * 2 * Math.PI, t: 0, d: clamp(Math.hypot(a[0] - to[0], a[2] - to[2]) / 26, .34, .6), res: r}; });
      },
      skip() { if (!path) return; rush = true; if (n != null) { dropLand(); settle(); } },
      luck(k, q) {
        k = clamp(Math.round(+k || 0), 0, 5); upright(); const a = B.luck; if (a === k) return Promise.resolve(k); q = q || {}; const t = q.ms === 0 ? 0 : q.ms || (q.burn ? 700 : 260 + 130 * Math.abs(k - a));
        B.fade(t); if (q.burn && k < a) B.kick(1); B.luck = k; show(B.n === 'cap' && k < 5 ? k || 20 : B.n); return later(t, k);
      },
      /* 1～4 那一面朝人，5 是五瓣那朵朝人，0 转回 20；6 以上就是那个数 */
      turn(k, q) {
        k = clamp(Math.round(+k || 0), 0, 20); if (path || mode === 'held' || mode === 'back') return Promise.resolve(k); if (hint) { B.p = hint; hint = null; } upright(); still();
        if (mode === 'rest') { plain(); mode = ''; } B.wait = true; const to = k === 5 ? 'cap' : k || 20, t = S.reduced ? 0 : Math.max(80, q && q.ms || 320); B.text = null; B.ask(to);
        if (!t) { show(to); B.fade(0); return Promise.resolve(k); }
        return new Promise(r => { turn = {to, t: 0, d: t / 1000, res: () => { show(to); r(k); }}; });
      },
      face(s, q) { const t = s == null ? null : String(s), ms2 = q && q.ms != null ? q.ms : 240; if ((B.text == null ? String(B.n) : B.text) === (t == null ? String(B.n) : t)) return Promise.resolve(); B.text = t; B.ask(B.n); B.fade(ms2); if (ms2) B.kick(.7); return later(ms2); },
      glow(k) {
        const T = S.tint; B.off(0); if (k === 'luck') { B.tone = 'luck'; B.fade(120); B.light(1, T.lglow); B.kick(1); B.heat(.5); show(B.n); return; }
        B.tone = k === 'crit' || k === true && crit ? 'crit' : k === true ? 'ok' : k === false ? 'no' : null; B.fade(k === false ? 340 : 220); show(B.n);
        B.light(k == null ? .5 : k ? 1 : .6, B.tone === 'crit' ? T.crit : k === true ? T.ok : k === false ? T.no : T.glow); if (k != null) { B.kick(k ? 1 : .35); B.heat(k ? .34 : .12); }
      },
      heat(k) { ext = k == null ? null : clamp(k, 0, 1); }, breathe(k) { B.dark(k == null ? 0 : .3 * (1 - k)); },
      /* 掷出 1：磕一下，往旁边一歪，光暗下去。歪着不扶，拿起来、再掷才正。歪多少、晃多久和 run-die 一样 */
      tip() { if (path || off) return; tip = {t: S.reduced ? 9 : 0}; K.dusk(.3, .5); B.kick(.6); },
      dusk(lit, ash) { B.light(lit); B.heat(0); B.off(ash); },
      reset() { if (path) return; upright(); plain(); crit = false; ext = null; called = null; mode = 'rest'; B.wait = false; show(B.n); },
      free() { if (off) return; off = true; path = null; turn = back = hint = tip = null; waits = []; fns.clear(); res = null; if (loop) loop.free(); loop = null; dropLand(); B.free(); S.remove(me); },
      /* 换渲染时接着上一颗：放到哪、已经停好的点数。都不出事件 */
      move(p) { B.p = [p.x, Math.max(FL, p.y), p.z]; y = vy = 0; if (mode === 'drop') mode = ''; },
      place(k, p) { upright(); if (p) K.move(p); B.p[1] = FL; mode = 'rest'; near(0, true, true); B.wait = false; crit = k === 20; called = Promise.resolve({n: k, face: k}); show(k); B.fade(0); B.light(.5, S.tint.glow); return called; }
    };

    /* 从手里的高度落到地上；之后的跳都在图里 */
    const sinkLift = dt => { if (lift > 0) { fall += 50 * dt; lift = Math.max(0, lift - fall * dt); } else lift *= Math.exp(-dt * 14); };
    const finale = () => { at %= loop.frames; pace = 1 / (1 + .22 * tense); ph = 'land'; log.seam = {waited: ms, at}; path.finish((land.frames - 1) / A.fps / pace); path.ending(at / (land.frames - 1)); put(path.p); B.film(damp(frame(land, at, 'land'), share('land', hops))); loop.free(); loop = null; A.ask('', n); };
    function rolling(dt) {
      ms += dt; if (n != null) since += dt; B.angle *= Math.exp(-dt * 12);
      if (ph === 'toss') {
        if (!ready()) { ph = 'stand'; air = null; lift = 0; path.stand(); return; }
        const a = air; a.t += dt; const t = Math.min(a.t, a.T), u = t / a.T; lift = Math.max(0, a.y0 + a.up * t - PLAN.g * t * t / 2); at = (a.a + a.k * u) % loop.frames; path.to(u); put(path.p); B.film(damp(frame(loop, at, 'loop'), 0));
        if (!a.top && a.t * PLAN.g >= a.up) { a.top = true; emit('top', {}); if (off || !path) return; }
        if (a.t < a.T) return; at = 0; lift = 0; air = null; bounce({v: 1, wall: false}); if (off || !path) return;
        if (n != null && land && land.img) return finale(); ph = 'loop'; leg(T => path.next(T)); return;
      }
      sinkLift(dt); if (ph === 'loop' && !ready()) { ph = 'stand'; path.stand(); }
      if (ph === 'land') {
        const was = at; at += dt * A.fps * pace; const end = land.frames - 1; path.ending(Math.min(1, at / end)); put(path.p); { const T = A.touch.land; let i = 0; while (i < T.length && at >= T[i]) i++; B.film(damp(frame(land, at, 'land'), share('land', hops + i))); }
        for (const [i, t] of A.touch.land.entries()) if (was < t && at >= t) { bounce({v: [.4, .2][i] || .1, wall: false}); if (off || !path) return; }
        if (!slow && at >= end * .42) { slow = true; emit('slow', {near: beside(n)}); if (off || !path) return; }
        if (at >= end) settle(); return;
      }
      if (ph === 'stand') {
        const ground = path.wait(dt); put(path.p); if (ground) { bounce({v: .2, wall: false}); if (off || !path) return; }
        if (n != null && (rush || since > .12)) return settle();
        if (ground && n == null) { if (ready()) { ph = 'loop'; at = 0; hops = 1; leg(T => path.next(T)); } else path.stand(true); }
        return;
      }
      at += dt * A.fps; const m = marks(), ground = at >= m[hop + 1];
      if (ground) {
        roam(); if (off || !path) return; bounce({v: HOPS[hops] || .03, wall: false}); hops++; log.waits++; if (off || !path) return;
        if (at >= loop.frames) { at %= loop.frames; if (n != null && land.img && ms >= MIN) return finale(); }
        /* 结果没到、也快不动了：宠物伸手，下一次着地时拨它一下 */
        if (n == null && hops >= HOPS.length - 1) {
          if (!called2) { called2 = true; const m = marks(); let h = 0; while (at >= m[h + 1]) h++; emit('reach', {ms: (m[h + 1] - at) / A.fps * 1000}); }
          else { emit('flick', {}); if (off || !path) return; B.kick(.8); const f = field(V, {D}), T = .72; toss({v: [-B.p[0] / T * .5, 0, (-f.aim - B.p[2]) / T * .7]}, 30 + 4 * rnd(), 0); return; }
          if (off || !path) return;
        }
        leg(T => path.next(T));
      }
      roam(); if (off || !path) return; put(path.p); B.film(damp(frame(loop, at, 'loop'), share('loop', hops)));
      /* 图没下来，或者等它太久：下一次磕地就直接出结果 */
      if (n != null && (land.bad || since > LATE && !land.img) && (ground || since > LATE + .7)) { settle(); dropLand(); }
    }
    const me = {z: 1, step(dt) {
      if (off) return; tm += dt; near(dt, mode === 'roll' && !S.reduced || mode === 'rest');
      if (waits.length) { const q = waits.filter(e => (e.t -= dt) <= 0); waits = waits.filter(e => e.t > 0); q.forEach(e => e.r()); }
      if (path && !S.reduced) { rolling(dt); if (off) return; }
      if (mode !== 'roll' && land && !B.blending && !B.filming) dropLand();
      if (mode !== 'roll' && !loop && !land) loop = A.loop();
      if (tip) { tip.t += dt; B.angle = .36 * (1 - Math.exp(-tip.t * 6) * Math.cos(tip.t * 13)); }
      if (turn) { turn.t += dt / turn.d; const u = clamp(turn.t, 0, 1); if (u > .4 && B.n !== turn.to) { B.fade(turn.d * 500); B.n = turn.to; } B.angle = Math.sin(u * Math.PI * 2) * .16 * (1 - u); if (u >= 1) { const q = turn; turn = null; B.angle = 0; q.res(); } }
      if (back) { const b = back; b.t += dt / b.d; const u = ease(clamp(b.t, 0, 1)); arc(B, b.a, b.to, u); B.angle = b.an + (b.a1 - b.an) * u; if (u >= 1) { back = null; mode = ''; B.angle = 0; B.kick(.6); b.res(); } }
      if (mode === 'drop') { vy -= 62 * dt; y += vy * dt; if (y <= 0) { y = 0; if (vy < -5) { B.kick(clamp(-vy / 24, .2, 1)); vy *= -.34; } else { vy = 0; mode = ''; } } B.p[1] = FL + y; }
      if (mode === 'held') {
        if (aim && !fed) pull(aim, dt); fed = false; if (!S.reduced) B.angle += w * dt; w *= Math.exp(-dt * 2.4); B.heat(Math.max(ext || 0, hot));
        if (hand && loop && loop.img) { B.angle *= Math.exp(-dt * 12); at = (at + spun0 * dt) % loop.frames; spun0 *= Math.exp(-dt * 2.4); B.film(inHand()); }
      } else if (mode === '') { hand = null; B.heat(Math.max(ext || 0, S.reduced ? .12 : .10 + .05 * Math.sin(tm * 1.9))); } else if (mode === 'roll' && ext != null) B.heat(ext);
      B.step(dt);
    }};
    S.add(me); B.step(.001);
    return K;
  }

  /* 静止放在地上的一颗：宠物的那颗。roll(k) 原地颠几下，换成新的数；没有图可放，所以换数在离地最高的那一下 */
  function restFilm(S, {n, x, d, scale, off: dark}) {
    const V = S.view, R = RAD * (scale || 1), FL = INR * R, B = sprite(S, R, 20), set = others(S), T = S.tint; let on = true, num = n, y = 0, vy = 0, act = null;
    const put = k => { const big = +k > 20 || !NUMF[+k]; B.n = big ? 20 : +k; B.text = big ? String(k) : null; B.ask(B.n); }, h = V.ground(d, x); B.p = [h[0], FL, h[2]]; put(n); if (dark) B.off(.45); else { B.light(.5, T.glow); B.heat(.3); }
    const end = () => { const a = act; act = null; put(a.k); B.angle = 0; num = a.k; B.light(.5, T.glow); a.res(a.k); };
    const K = {
      get n() { return num; }, body: B, film: true, at: () => B.screen(),
      glow(s) { B.off(s === 'off' ? .45 : 0); if (s === 'off') { B.tone = null; B.light(0); B.heat(.06); return; } B.tone = s === true ? 'ok' : s === false ? 'no' : s === 'crit' ? 'crit' : null; B.fade(220); B.ask(B.n); B.light(s == null ? .5 : 1, s === true ? T.ok : s === false ? T.no : s === 'crit' ? T.crit : T.glow); if (s != null) B.kick(.8); },
      heat(k) { B.heat(clamp(k || 0, 0, 1)); },
      /* 压灭几成，0 还原；挪到地上另一处，世界坐标，d 是 -z */
      dark(k) { B.dark(clamp(k || 0, 0, 1)); }, place(q) { if (act) return; B.p[0] = q.x; B.p[2] = -q.d; },
      hop(v) { B.kick(.35); if (S.reduced) return; vy = v || 9; y = Math.max(y, .001); },
      roll(k) { if (act) end(); B.off(0); B.tone = null; B.light(0, T.glow); return new Promise(res => { act = {k, res, i: 0, a: 0}; A(k); if (S.reduced) return end(); vy = 17; y = Math.max(y, .001); }); },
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
  return {makeFilm, restFilm};
};
