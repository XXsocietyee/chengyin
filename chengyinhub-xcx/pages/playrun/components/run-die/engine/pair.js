/* 优势、劣势：两颗一起掷、一起落地、互相真的会碰。每颗还是 sim.js 那一套物理，这里只多一条：两颗之间按两个球来撞（冲量、一点摩擦、互相带着转）。
   两颗从松手到停死一起往后算一遍再放，放的就是算过的那一份，所以碰过以后停在哪、哪一面朝人早就知道，编号照旧在转得最快时换好。
   pair(S, 主, 副)：主是留下的那颗，外面照旧只跟它说话；副的跟着做。立体的共用一块画布、一份网格和贴图。放图的、平面的不走物理，照主的那条路左右各让一点，一碰一碰地走。 */
const {clamp, ease, crs, dot, qm, qi, qn, qa, qv, frm, facing, NUMF, INR} = require('./geom');
const {launch, judge, body0, run, serve, PLAN} = require('./sim');
const N = 17, HZ = 240, MS = 2.6, BALL = .92, HOLD = .27, GROW = .7;
/* 两颗挨着了没有；挨着就弹开。D 现在算多近。回撞得多快 */
function bump(A, B, D) {
  const a = A.x, b = B.x, d = [0, 1, 2].map(i => a[i] - b[i]), l = Math.hypot(...d); if (l >= D || !l) return 0;
  const n = d.map(v => v / l), v = [3, 4, 5].map(i => a[i] - b[i]), u = dot(v, n), c = Math.min(.02, (D - l) / 2) + 1e-4, R = A.o.R; [0, 2].forEach(i => { a[i] += n[i] * c; b[i] -= n[i] * c; });
  A.ai = B.ai = A.calm = B.calm = 0; A.over = B.over = false; if (u >= 0) return 0;
  const j = -u * (u < -1.5 ? .75 : .5), s = crs([6, 7, 8].map(i => a[i] + b[i]), n), t = v.map((q, i) => q - u * n[i] - R * s[i]), m = Math.hypot(...t) || 1, f = -Math.min(.25 * j, m / 8.9) / m, w = crs(n, t);
  for (let i = 0; i < 3; i++) { const p = n[i] * j + t[i] * f, k = -w[i] * f / (.2894 * R); a[3 + i] += p; b[3 + i] -= p; a[6 + i] += k; b[6 + i] += k; }
  return -u;
}
function twin(size) {
  let Q = [], L, X, W, left, live, plan, P, next, face, S0, num, s0, acc, done, told, slow, hi, j0, j1; const copy = () => X.map(x => x.slice()), over = c => c.i > 1440 || c.s[0].over && c.s[1].over;
  /* 从 x0 开始的一份。z：不是从手里出去的，一开始就是原来那么大 */
  const both = (x0, z) => ({x0, z, i: 0, hit: 0, fast: [0, 0], s: x0.map((x, i) => body0({...Q[i].spec, p: x.slice(0, 3), v: x.slice(3, 6), w: x.slice(6, 9), q: x.slice(9)}))});
  const go = c => {
    c.i++; c.s.forEach((S, i) => { run(S, 1); if (Math.hypot(...S.x.slice(6, 9)) > 7) c.fast[i] = c.i; });
    const k = c.z ? 0 : ease(clamp(1 - (N + c.i) / HZ / GROW, 0, 1)), v = bump(...c.s, Q[0].R * BALL * (2 - (2 - s0[0] - s0[1]) * k)); if (v > 2.4) c.hit++; return v;
  };
  const plot = (xs, z) => { const l = Q.map((o, i) => z ? launch(null, xs[i], o.R, o.r, o.F, 1, o.avoid, o.used) : L[i]); return {l, z, tried: 0, base: xs.map((x, i) => { const y = x.slice(); for (let k = N; k; k--) serve(y, l[i], k); l[i].z = null; return y; })}; };
  /* 第一把是原样，后面的在松手那一下差一点点、多少往中间靠。要碰得上，又停得好。慢手机上也至少算到有一把碰得上的（最多多算四把） */
  const seek = (p, ms) => {
    const {now, r} = Q[0], z = now(), e = k => (r() - .5) * k; do {
      const c = p.c = p.c || both(p.base.map((x, i) => { const y = x.slice(), w = Math.hypot(...x.slice(6, 9)) / 2; if (p.tried) { for (let k = 6; k < 9; k++) y[k] += e(w); y[3] += e(2.4) + Math.sign(p.base[1 - i][0] - x[0]) * r() * 3; y[5] += e(2.4); } return y; }), p.z);
      for (let k = 0; k < 40 && !over(c); k++) go(c); if (!over(c)) continue; if (p.tried > 29 && !p.best) c.s.forEach(S => { S.over = true; });   // 三十把都没停好：就用这一把，不能一直算下去
      const J = c.s.map((S, i) => judge(S, Q[i].spec, .07)), v = J[0] && J[1] && J[0].score + J[1].score + (c.hit ? 0 : 9); p.tried++; p.c = null; if (v !== null && (!p.best || v < p.best.v)) p.best = {...c, v, J, end: c.i, fast: Math.min(...c.fast)};
    } while (p.tried < 60 && now() - z <= ms);
  };
  const begin = p => { P = p; L = p.l; left = N; live = plan = next = null; face = told = slow = false; j0 = 0; j1 = 1; };
  const label = () => { face = true; S0 = plan.J.map((p, i) => { const f = NUMF[p.face], up = q => qv(qm(p.q, q), [0, 1, 0])[1]; return qm([0, 1, 2].map(z => qm(qa(f.n, z * Math.PI * 2 / 3), frm(f))).sort((a, b) => up(b) - up(a))[0], qi(frm(NUMF[num[i]]))); }); };
  const one = () => {
    W = copy(); if (left) { X.forEach((x, i) => serve(x, L[i], left)); if (--left) return; while (P.tried < 5 ? !P.best || !P.best.hit : !P.best) seek(P, 0); plan = P.best; P = null; live = both(plan.x0, plan.z); X = live.s.map(S => S.x); return; }
    const v = go(live), to = plan.end - live.i, [A, B] = Q, hit = (o, k, h) => o.beat('hit', {i: hi++, k, ...h});
    live.s.forEach((S, i) => S.hit.splice(0).forEach(h => { if (!h.c) { j0 = j0 || h.j; j1 = Math.min(j1, h.j / j0); } hit(Q[i], h.c ? .5 : j1, {wall: !!h.c, x: h.x, z: h.z}); }));
    if (v > 2.4) [B, A].forEach(o => hit(o, Math.min(1, v / 24), {wall: true, both: true}));
    if (!face && num[0] && num[1] && live.i <= plan.fast) label();
    if (face) { if (!slow && to < 130) { slow = true; A.beat('slow', {near: facing(qm(plan.J[0].q, S0[0]), plan.J[0].eye).slice(0, 2)}); } } else if (!told && to < 90) { told = true; A.beat('reach', {ms: to / HZ * 1000}); }
    if (to > 0) return; if (face) { done = true; W = X; acc = 0; } else { A.beat('flick', {}); X = copy(); begin(next || plot(X, 1)); }
  };
  /* 给 createRoll 的那一份，方法和 heft 一样。两颗都来报到了才算一把 */
  return i => o => {
    if (Q[0] && Q[1]) Q = []; const mate = Q[1 - i], x = Float64Array.from(o.x), l = launch(o.v, x, o.R, o.r, o.F, 0, o.avoid, o.used); Q[i] = {...o, spec: {...PLAN, ...o.F, R: o.R, avoid: o.avoid}};
    if (!mate) { L = []; X = []; num = []; S0 = [[0, 0, 0, 1], [0, 0, 0, 1]]; acc = hi = 0; done = false; } L[i] = l; X[i] = x; if (mate) { s0 = size(); W = copy(); begin(plot(X)); }
    return {
      log: {}, l, get done() { return done; }, get face() { return face && num[i]; }, get left() { return face ? Math.max(0, (plan.end - live.i - acc) / HZ) : 9; }, rem() { return this.left; }, num(k) { num[i] = num[i] || k; },
      step(dt) { if (i || done) return; if (P) seek(P, MS); else if (!face) { if (next) seek(next, MS); else next = plot(plan.s.map(S => S.x), 1); } acc += dt * HZ; while (acc >= 1 && !done) { acc--; one(); } },
      skip() { if (!num[0] || !num[1]) return false; while (left) one(); if (!face) label(); while (live.i < plan.end) go(live); W = X; acc = 0; return done = true; },
      pose() { const a = W[i], b = X[i], s = dot(a.slice(9), b.slice(9)) + a[12] * b[12] < 0 ? -1 : 1, m = Array.from(a, (v, k) => v + (b[k] * (k > 8 ? s : 1) - v) * acc); return [m.slice(0, 3), qm(qn(m.slice(9)), S0[i])]; }
    };
  };
}
/* 停稳以后，从镜头平时站的地方算 [横, 远]：留下的往前，另一颗退到左后边。再往右，两颗之间那条光就没地方走，会绕到左边从退下的那颗后面穿 */
const TIDY = .34, FRONT = .4, BESIDE = -3.8;
/* 掷之前两颗一起靠左这么多（占屏宽几成），和停稳以后站的地方差不多；右边空出来写加成那几条 */
const LEAN = .155;
function pair(S, A, B) {
  const W = S.view.W, two = [A, B], bods = two.map(K => K.body), [a, b] = bods, gl = !!a.U, flat = B.flat || b, Y = INR * a.R, gap = W * HOLD + 10, lean = W * LEAN, rolling = A.state === 'roll'; let to = null, from, t = 1, tm = 0, sway = 0, was, called, turn, over; const az = p => Math.atan2(-p[0], -p[2]);
  two.forEach((K, i) => { (K.flat || K.body).hold = HOLD; if (gl) K.home.x += ((i ? 1 : -1) * gap / 2 + lean) * A.home.z / S.view.f; });
  if (rolling) B.throw([0, -1]);   // 已经在滚了才知道是两颗：这一把各滚各的
  if (gl) { const T = twin(() => bods.map(q => q.size)); two.forEach((K, i) => { K.heft = T(i); if (!/roll|rest/.test(K.state)) K.body.p[0] = K.home.x; }); Object.defineProperty(A, 'pos', {get() { const [x, y, z] = to ? to[0] : a.p; return {x, y, z}; }}); }
  else { const base = a.screen || A.at; two.forEach((K, i) => { const f = y => { const c = base(y), r = c.r, u = to ? ease(t) : 0, w = r * (1.04 + sway * .4) * (1 - u); c.x += (i ? -w - r * 2.12 * u : w) - lean * (1 - u) + u * Math.max(0, r * 3.1 + 8 - c.x); if (i) { c.y -= r * .34 * u; c.r *= 1 - .12 * u; } return c; }; if (a.screen) K.body.screen = f; else K.at = f; }); }   // 不走物理的：都照主的那条路，左右各让半颗，一碰一碰
  const move = () => { const u = ease(t); bods.forEach((q, i) => { q.p = from[i].map((v, j) => v + (to[i][j] - v) * u + (j === 1 ? Math.sin(Math.PI * u) * (i ? over : .5) : 0)); q.q = qm(qa([0, 1, 0], turn[i][1] * u), turn[i][0]); }); };   // 跟着转一点，那一面一直对着人；挨得近、要换边，就让副的跳着让开
  /* 主的亮着，副的暗下去，点数还看得清 */
  const seat = () => {
    to = 1; t = S.reduced ? 1 : 0;
    if (gl) { const d = clamp(-a.p[2] - 1.2, 2.2 - A.home.z, 3 - A.home.z); from = bods.map(q => q.p); to = [[FRONT, Y, -d], [BESIDE, Y, -d - 4]]; turn = bods.map((q, i) => [q.q, az(to[i]) - az(q.p)]); over = a.p[0] - b.p[0] < 4 ? 7 : .5; move(); B.dusk(.36, .35); } else if (B.flat) flat.tone = 'off'; else b.off(.4);
  };
  ['show', 'hint', 'grab', 'spin', 'throw', 'abort', 'skip', 'luck', 'turn', 'reset', 'breathe', 'seen', 'heat'].forEach(m => { const f = A[m]; A[m] = (...q) => { if (/^(gr|th|re)/.test(m)) { to = null; flat.visible = true; if (b.off) b.off(0); } if (m !== 'heat' || !to) B[m](...q); return f(...q); }; });
  const {land, carry, on, free} = A;
  A.land = (n, q) => { const p = land(n, q), k = q && q.other; if (p !== was) { was = p; flat.visible = !!k; called = Promise.all([p, B.land(k || n, q)]).then(r => { if (k) seat(); return r[0]; }); } return called; };
  A.carry = (p, dt) => { const {y} = p, x = clamp(p.x, 45 + gap, W - 45); carry({x: gl ? x : x - gap / 2, y}, dt); B.carry({x: x - gap, y}, dt); };   // 手指在主的那颗上，副的在左边跟着
  A.on = f => { const x = on(f), y = B.on((n, d) => n === 'hit' && !d.both && f(n, d)); return () => { x(); y(); }; };
  const L = S.add({z: .1, step(dt) { tm += dt; const n = A.state === 'roll' && !S.reduced ? Math.abs(Math.sin(tm * 5)) : 0; if (!gl && n < .1 && sway >= .1) bods.forEach(q => q.kick && q.kick(.6)); sway = n; if (to && t < 1) { t = Math.min(1, t + dt / TIDY); if (gl) move(); } }, draw() {}, free() {}});
  A.mate = B; A.free = () => { S.remove(L); B.free(); free(); };
}
module.exports = {pair, bump};
