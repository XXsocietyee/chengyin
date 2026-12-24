/* 骰子：怎么被拎起来、怎么滚、停下以后怎么亮。照搬原型 die.js 212～256 行；不同的是松手时还不知道点数，见 roll.js。
   用法见 API.md。 */
const {clamp, ease, VX, qm, qn, qv, qa, nrm, pose, capPose} = require('./geom');
const {body, RAD, FLAT, mixc} = require('./body');
const {createRoll, field} = require('./roll');

const stay = new WeakMap();   // 每个场景里放着的别的骰子：别停到人家身上
const others = S => { if (!stay.has(S)) stay.set(S, new Set()); return stay.get(S); };
const slerp = (a, b, u) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return qn(a.map((v, i) => v + (b[i] * s - v) * u)); };
/* 掷之前的暗刻字：末世、纸本提亮一成，站在路上也看得见；一掷出去就回 .85，滚和停稳都不变。脚下那摊光要先量一次骰子多亮，量完叫 seen() 才提。照网页 die.js 的 WAITN */
const WAITN = {1: .45, 2: .60};
/* 手里那颗：占屏宽 HAND 成，镜头是自己那套平的（view.js 的 level）；本来就没这么大的小屏不放大。WIDE：正着看，骰子有几个半径宽。
   扔出去 OUT 秒里换成场景的镜头和大小，回到手里 IN 秒换回来。只管画，滚和碰都不知道。z() 是骰子多远；away：在滚、停着；snap：马上换。放图的、平面的两种也用它 */
const HAND = .33, WIDE = 1.9, OUT = .7, IN = .45;
function hand(S, B, z) {
  const V = S.view; let n = B.near = 1; B.small = () => Math.min(1, HAND * V.W * Math.max(4, -z() - V.dz) / (WIDE * RAD * V.f));
  return (dt, away, snap) => { const to = away ? 0 : 1; n = snap || S.reduced ? to : clamp(to, n - dt / OUT, n + dt / IN); B.near = ease(n); };
}
const low = (q, R) => { let m = 0; for (const v of VX) m = Math.min(m, qv(q, v)[1]); return -m * R; };

function makeDie(S, o) {
  o = o || {};
  const V = S.view, R = RAD, FL = FLAT(R), D = o.d || V.dist(V.Y(.93)), B = body(S, R, 20), fns = new Set(), home = {x: V.dx, y: FL, z: -V.dz - D};
  let mode = '', act = null, vel = [0, 0, 0], w = [0, 0, 0], held = 0, hot = 0, ext = null, y = 0, vy = 0, tm = 0, crit = false, off = false, turn = null, back = null, hint = null, aim = null, fed = false, called = null, lift = false; const near = hand(S, B, () => hint ? hint[2] : B.p[2]), wn = WAITN[B.k.kind];
  const az = () => Math.atan2(V.dx - B.p[0], -V.dz - B.p[2]), rest0 = () => B.luck === 5 ? capPose(az()) : pose(B.luck || 20, az());
  const emit = (k, d) => [...fns].forEach(f => f(k, d));
  const still = () => { hint = null; if (turn) { const q = turn; turn = null; q.res(); } };
  B.U.own = 1; B.p = [home.x, FL, home.z]; B.q = pose(20, 0);   // own：你那颗，从等着扔到停稳都是同一套暗刻字
  if (o.luck) { B.setLuck(o.luck, {ms: 0}); B.q = rest0(); }
  if (o.hidden) B.visible = false; else if (!S.reduced) { y = 9; mode = 'drop'; }

  function pull(p, dt) {
    const s = clamp((p.x - V.W / 2) * D / V.f, -(V.W / 2 - 45) * D / V.f, (V.W / 2 - 45) * D / V.f), h = clamp(9.6 - (p.y - V.hz) * D / V.f, FL, 9), to = [V.dx + s, h, -V.dz - D], K = 190, C = 19, N = Math.max(1, Math.ceil(dt / .008)), e = dt / N, a = vel.slice();
    for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { vel[j] += ((to[j] - B.p[j]) * K - vel[j] * C) * e; B.p[j] += vel[j] * e; }
    if (B.p[1] < FL) { B.p[1] = FL; vel[1] = Math.max(0, vel[1]); }
    w[2] -= (vel[0] - a[0]) * .35; w[0] -= (vel[1] - a[1]) * .22; held += dt; hot += (clamp(.62 * (1 - Math.exp(-held / 1.1)) + clamp(Math.hypot(...vel) / 34, 0, 1) * .55, 0, 1) - hot) * (1 - Math.exp(-dt * 7));
  }
  function settle(q) { mode = 'rest'; near(0, true, true); ext = null; act = null; crit = q.n === 20; B.light(true, S.reduced); if (crit) B.want('cr', 1, 60); return q; }

  const K = {
    body: B, home,
    get pos() { return {x: B.p[0], y: B.p[1], z: B.p[2]}; }, get r() { return FL; }, get size() { return B.size; }, get state() { return mode || 'idle'; }, get log() { return act && act.log || K.last; },
    at: () => B.screen(),
    on(f) { fns.add(f); return () => fns.delete(f); },
    /* 从故事里飞进来，落地 */
    show() { B.visible = true; if (S.reduced) return; y = 1.3; vy = 0; mode = 'drop'; B.kick(.8); },
    /* 轮到你了：自己抬一下、往前送一下，再回来。p 从 0 到 1 是走到哪了，什么时候走由 core/nudge.js 数；0 就是原位。glow 给减弱动态用：不动，亮着等 */
    hint(p) {
      if (act || mode === 'held' || mode === 'drop' || mode === 'back' || turn) return false; if (!(p > 0)) { if (hint) { B.p = hint; hint = null; B.kick(.3); } return true; } if (!hint) { if (p > .15) return false; hint = B.p.slice(); B.kick(.7); }
      B.p = [hint[0], hint[1] + 1.5 * Math.sin(Math.PI * p), hint[2] - 2.4 * Math.sin(Math.PI * Math.pow(p, 1.5))]; return true;
    },
    wait(on) { ext = on ? .7 : null; }, seen() { lift = true; },
    grab() { if (act || off) return; still(); back = null; if (mode === 'rest') { B.light(false); B.tint(null); B.tex(null); } mode = 'held'; held = 0; vel = [0, 0, 0]; aim = null; },
    spin(dx, dy) { w[1] += dx * .3; w[0] += dy * .3; const l = Math.hypot(...w); if (l > 13) w = w.map(q => q * 13 / l); },
    /* 拎着：像用一根有劲的皮筋吊着，手先走、骰子后到，停手还会晃两下。p 是手指在屏幕上的位置；不给 dt 就由场景自己每帧拉 */
    carry(p, dt) { if (act) return; if (mode !== 'held') K.grab(); aim = p; if (dt) { fed = true; pull(p, dt); } },
    /* 松手就滚，这时还不知道点数。v = [横, 竖] 像素/毫秒，没有就是点了一下 */
    throw(v, q) {
      if (act || off) return; still(); back = null; aim = null; held = 0; mode = 'roll'; crit = false; called = null;
      B.light(false); if (wn && B.k.kind === 1) B.U.dimN = .85; B.tint(null); B.tex(null); B.want('heat', .78, 22); B.kick(1); hot = 0; ext = null;
      act = createRoll(S, B, {v, field: field(V), still: S.reduced, crown: true, avoid: [...others(S)].map(a => { const c = a.at(); return {x: c.x - V.W / 2, y: c.y - V.hz, r: c.r}; }), random: o.random, beat: (k, d) => { if (k === 'slow') B.want('heat', .5, 3); if (k !== 'settle') emit(k, d); }});
      act.tense = q && q.tense; K.last = act.log;
    },
    /* 服务器的点数到了。没扔过就先替它扔一下；同一把叫两次，回同一个结果 */
    land(n, q) {
      if (called) return called;
      n = Math.round(+n); if (!(n >= 1 && n <= 20)) return Promise.reject(new Error('点数要在 1～20'));
      if (!act) K.throw();
      const a = act;
      return called = a.land(n, {tense: q && q.tense != null ? q.tense : a.tense}).then(r => { if (off) return r; settle(r); emit('settle', {n: r.n}); return r; });
    },
    /* 太久没回来：弹回手里，能再扔。点数已经到了就不收，让它停完 */
    abort() {
      if (off) return Promise.resolve(); if (act && act.n != null) return called;
      if (!act && mode !== 'held') return Promise.resolve();
      act = null; aim = null; still(); B.light(false); const to = [home.x, FL, home.z];
      if (S.reduced) { B.p = to; B.q = pose(20, 0); B.q = rest0(); mode = ''; return Promise.resolve(); }
      return new Promise(res => { const a = B.p.slice(); mode = 'back'; B.p = to; const b = rest0(); B.p = a.slice(); back = {a, to, qa: B.q, qb: b, t: 0, d: clamp(Math.hypot(a[0] - to[0], a[2] - to[2]) / 26, .34, .6), res}; });
    },
    skip() { if (act) act.skip(); },
    luck: (n, q) => B.setLuck(n, q),
    /* 原地转身：1～4 把那一面朝人，5 是五瓣围成的那朵朝人，0 转回 20。转到一半再叫，就从那儿接着转 */
    turn(n, q) {
      n = clamp(Math.round(+n || 0), 0, 5); if (act || mode === 'held' || mode === 'back') return Promise.resolve(n);
      const b = n === 5 ? capPose(az()) : pose(n || 20, az()); if (hint) { B.p = hint; hint = null; }
      if (mode === 'rest') { B.light(false); B.tint(null); B.tex(null); mode = ''; } B.face(n || 20); if (turn) turn.res(); turn = null;
      if (S.reduced) { B.q = b; return Promise.resolve(n); }
      return new Promise(res => { turn = {a: B.q, b, t: 0, d: Math.max(.08, (q && q.ms || 320) / 1000), res: () => res(n)}; });
    },
    face: (a, q) => B.morph(a == null ? String(B.num) : a, q && q.ms),
    glow(k) {
      const c = B.k, W = B.want;
      if (k === 'luck') {   // 翻盘那一刻：灰不超过 150 毫秒，金和地上的光一起亮
        const up = () => { W('ash', 0, 18); B.tint(c.lglow, 340); W('gold', 1, 14); W('lw', 1, 12); W('gild', 1, 12); W('lit', 1, 14); W('fill', 1, 12); W('heat', .5, 12); W('sm', .85, 12); B.kick(1); B.at(900, () => { W('heat', .32, 2); W('sm', .6, 2); }); };
        B.clear(); if (S.reduced) return up(); W('ash', .9, 26); W('lit', .5, 20); W('fill', 0, 24); W('heat', 0, 24); W('sm', 0, 24); B.at(120, up); return;
      }
      W('ash', 0, 16); W('lw', 0, 8); W('gild', k === 'crit' || k == null ? 1 : .1, 7);
      const t = k === 'crit' || k === true && crit ? c.crit : k === true ? c.ok : k === false ? c.no : null; B.tint(t, k === false ? 900 : 560); if (t === c.crit && !S.reduced) B.U.sw = .01; if (k == null) return;
      B.kick(k ? 1 : .35); W('lit', 1, 9); W('gold', t === c.crit ? 1 : 0); W('fill', k ? .9 : .45, 5); W('heat', k ? .34 : .12, 4); W('sm', k ? .7 : .28, 4);
    },
    heat(k) { ext = k == null ? null : clamp(k, 0, 1); },
    reset() { if (act) return; B.clear(); B.light(false); B.tint(null); B.tex(null); crit = false; ext = null; called = null; mode = 'rest'; },
    free() { if (off) return; off = true; act = null; turn = back = hint = null; fns.clear(); B.free(); }
  };
  B.layer.step = dt => {
    if (off) return; tm += dt; if (act) { act.step(dt); if (off) return; }
    let up = 0;
    if (turn) { turn.t += dt / turn.d; const u = ease(clamp(turn.t, 0, 1)); B.q = slerp(turn.a, turn.b, u); up = low(B.q, R) - FL; if (mode === '') B.p[1] = FL + up; if (u >= 1) { const q = turn; turn = null; q.res(); } }
    if (back) { back.t += dt / back.d; const u = ease(clamp(back.t, 0, 1)), b = back; B.p = [0, 1, 2].map(j => b.a[j] + (b.to[j] - b.a[j]) * u); B.p[1] += Math.sin(Math.PI * u) * 2.2; B.q = slerp(b.qa, b.qb, u); if (u >= 1) { back = null; mode = ''; B.kick(.6); b.res(); } }
    if (mode === 'drop') { vy -= 62 * dt; y += vy * dt; if (y <= 0) { y = 0; if (vy < -5) { B.kick(clamp(-vy / 24, .2, 1)); vy *= -.34; } else { vy = 0; mode = ''; } } B.p[1] = FL + y + up; }
    if (mode === 'held') {
      if (aim && !fed) pull(aim, dt); fed = false;
      const l = Math.hypot(...w); if (l > .01 && !S.reduced) B.q = qn(qm(qa(nrm(w), l * dt), B.q)); w = w.map(q => q * Math.exp(-dt * 2.4)); B.want('heat', .10 + .30 * Math.max(ext || 0, hot), 12); B.want('sm', .22 * Math.max(ext || 0, hot), 10);
    } else if (mode === '') B.want('heat', Math.max(ext || 0, S.reduced ? .12 : .10 + .05 * Math.sin(tm * 1.9)), 4);
    else if (mode === 'roll' && ext != null) B.want('heat', ext, 9);
    near(dt, mode === 'roll' || mode === 'rest');
    if (wn && lift && mode !== 'roll' && mode !== 'rest') B.want('dimN', wn);
    B.tick(dt);
  };
  B.tick(.001);
  return K;
}

/* 静止放在地上的一颗：宠物的那颗。glow：null 平常亮着，true 绿，false 红，'crit' 金，'off' 熄下去；hop 蹦一下；roll(n) 原地滚出一个新数 */
function restDie(S, {n, x, d, scale, off: dark}) {
  const V = S.view, R = RAD * (scale || 1), FL = FLAT(R), B = body(S, R, n), h = V.ground(d, x), set = others(S); let on = true, y = 0, vy = 0, act = null, hot = 0, num = n, gone = 0;
  const f0 = B.U.base, pale = f0[0] + f0[1] + f0[2] > 1.1, dn = pale ? .28 : .3, lo = f0.map(v => v * dn), ink0 = [f0, lo, B.U.edge, B.U.edge.map(v => v * dn), B.U.ink, pale ? lo.map(v => v * .4) : [lo[0] + .1, lo[1] + .1, lo[2] + .105]];
  h[1] = FL; B.p = h.slice(); B.q = pose(B.num, Math.atan2(V.dx - h[0], -V.dz - h[2])); B.light(!dark, true);
  const K = {
    get n() { return num; }, body: B, at: () => B.screen(),
    glow(s) { const w = B.want; if (s === 'off') { B.clear(); w('lit', .3, 4); w('fill', .1, 4); w('sm', .1, 4); w('heat', .06, 4); return; } B.light(true, true); B.tint(s === true ? B.k.ok : s === false ? B.k.no : s === 'crit' ? B.k.crit : null, 620); if (s != null) B.kick(.8); },
    heat(k) { hot = clamp(k || 0, 0, 1); },
    /* 压灭：石头还在，里面和棱上的光、数字的光一起没了。k 0～1 是灭了几成，0 就是原来的样子 */
    dark(k) { k = clamp(k || 0, 0, 1); if (k === gone) return; if (k) { ['lit', 'sm', 'fill', 'heat'].forEach(q => B.want(q, 0, 16)); B.want('dimN', 1, 16); } gone = k; B.U.base = mixc(ink0[0], ink0[1], k); B.U.edge = mixc(ink0[2], ink0[3], k); B.U.ink = mixc(ink0[4], ink0[5], k); },
    /* 挪到地上另一处。世界坐标，d 是 -z */
    place(q) { if (act) return; h[0] = B.p[0] = q.x; h[2] = B.p[2] = -q.d; },
    hop(v) { B.kick(.35); if (S.reduced) return; vy = v || 9; y = Math.max(y, .001); },
    roll(q) {
      const big = +q > 20, k = big ? 20 : Math.max(1, Math.round(+q)), dd = -V.dz - h[2], x0 = h[0] - V.dx, F = field(V, {near: dd - 3.2 * R, far: dd + 1.6 * R}); if (act) act.skip();
      B.light(false); B.tint(null); B.tex(null); B.want('heat', .4, 8); F.walls[0] = [1, 0, x0 - 2.6 * R]; F.walls[1] = [-1, 0, -x0 - 2.6 * R]; F.pen = [x0 - 1.617 * R, x0 + 1.617 * R]; y = vy = 0;
      const a = act = createRoll(S, B, {field: F, still: S.reduced, len: 1.3, beat() {}, launch: (p, r) => ({power: .4, v: [(r() - .5) * 5, 15 * Math.sqrt(R / RAD), (r() - .5) * 4], w: [(r() - .5) * 26, (r() - .5) * 10, (r() - .5) * 26]})});
      return a.land(k).then(() => { if (!on) return q; if (act === a) act = null; num = q; h[0] = B.p[0]; h[2] = B.p[2]; if (big) B.tex(String(q)); B.light(true, S.reduced); return q; });
    },
    free() { if (!on) return; on = false; act = null; set.delete(K); B.free(); }
  };
  B.layer.step = dt => { if (!on) return; if (act) act.step(dt); else if (y > 0 || vy > 0) { vy -= 62 * dt; y += vy * dt; if (y <= 0) { y = 0; B.kick(clamp(-vy / 20, .1, .8)); vy = vy < -5 ? vy * -.34 : 0; } B.p[1] = FL + y; } if (hot) B.kick(hot * .5); B.tick(dt); };
  set.add(K); B.tick(.001);
  return K;
}
module.exports = {makeDie, restDie, hand};
