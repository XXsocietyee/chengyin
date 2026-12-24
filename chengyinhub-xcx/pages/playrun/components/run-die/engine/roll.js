/* 一把：先滚，点数后到。
   手一松就按真的力气往外飞，这时不知道点数。点数没来，它就在地上接着蹦、接着碰边：每一下磕地都从物理里算，力气不够了，就在磕地那一下补一点，所以不会重复，也看不出是在等。
   点数来了：从它这一刻的样子往后试着算很多把，挑一把停得漂亮的；下一次磕地时接上去。磕地以前每一把都一样，所以接缝看不见。
   编号在接上的那一下换一套等价的（二十面体转一个对称角度外形不变），物理上停在朝人的那一面，写着的就是 n。最后没有任何一下硬扭。 */
const {clamp, ease, FC, NUMF, INR, dot, crs, nrm, qm, qi, qn, qv, qa, ang, frm, pose, facing, rng, READ} = require('./geom');
const {HZ, REC, createSim, run, seek, spot, buffer} = require('./sim');
const {now} = require('./glyph');
const PLAN = {g: 50, e: .74, mu: .28, roll: .25}, STEPS = 2400, MS = 3, FAST = .084;

/* v 是手指速度（像素/毫秒），没有就是点了一下按钮；力气决定抛多高、转多快、滚多久 */
function launch(v, p, R, r, mid) {
  const tap = !v || Math.hypot(v[0], v[1]) < .12, pw = tap ? .34 + r() * .22 : clamp(Math.hypot(v[0], v[1]) / 2.6, .08, 1), sx = tap ? (r() - .5) * 1.1 : v[0], fwd = tap ? pw : clamp(-v[1] / 2.6, 0, 1) * .8 + pw * .2, fw = clamp((mid || 20) + p[2], -4, 7) * .55 + 5 * fwd, vx = clamp(sx * 6.5, -13, 13) - (tap ? p[0] * .5 : 0), up = (p[1] > R * 2 ? 6 : 13) + 9 * pw - Math.max(0, p[1] - R * 3) * .8, k = 1.1 + 1.5 * pw + .8 * (r() - .5);
  return {power: pw, v: [vx, up, -fw], w: [-fw / R * k - (r() - .3) * 8 * pw, (r() - .5) * 9, -vx / R * k - (r() - .5) * 10]};
}
/* 能停的地方：整颗都在画里，离按钮和对手那颗都有余量。四条看不见的边，撞上会弹回来 */
function field(V, o) {
  const k = (V.W / 2 - (o && o.m || 12)) / V.f, L = Math.hypot(1, k), dy = y => 9.6 * V.f / Math.max(20, y - V.hz), near = o && o.near || dy(V.Y(.885)), far = o && o.far || (9.6 - 1.4) * V.f / Math.max(20, V.Y(.57) - V.hz);
  return {cam: {f: V.f, w: V.W, eye: 9.6}, zone: {near, far}, walls: [[1 / L, -k / L, 0], [-1 / L, -k / L, 0], [0, 1, -far - 1.8], [0, -1, near]]};
}

/* B：身子。o: {v, field, avoid, launch?, len?, still, beat(kind, data), random?} */
/* 末世的字：出手后 up 秒从暗刻里烧起来；还剩 hi 弧度时别的面开始暗，剩 lo 就暗好（lo 留给最后那点看不出来的颤）。照网页 die.js 的 BURN */
const BURN = {up: .15, lo: .06, hi: .5};
/* 另外三套滚着不烧：离停住还剩 hi 秒，要停的那一面开始压暗、字先亮（就是停稳后的那盏灯，提前点），剩 lo 秒已经点满。城市肚子里那道亮条也跟着让开这一面。停稳那一刻不再换。照网页 die.js 的 FACE */
const FACE = {hi: .5, lo: .1};
function createRoll(S, B, o) {
  const V = S.view, R = B.R, F = o.field, FL = INR * R, r = rng(Math.floor((o.random || Math.random)() * 1e9)), toL = p => [p[0] - V.dx, p[1], p[2] + V.dz], put = (p, q) => { B.p = [p[0] + V.dx, p[1], p[2] - V.dz]; B.q = q; };
  const p0 = toL(B.p); if (p0[1] < FL) p0[1] = FL;
  const mid = (F.zone.near + R + F.zone.far) / 2, l = o.launch ? o.launch(p0, r) : launch(o.v, p0, R, r, mid);
  const base = {...PLAN, e: PLAN.e + .1 * (l.power - .4), R, walls: F.walls, cam: F.cam, zone: F.zone, pen: F.pen, avoid: o.avoid}, live = createSim({...base, p: p0, v: l.v, w: l.w, q: qn(B.q), seed: Math.floor(r() * 1e9)}), buf = buffer();
  let n = null, tense = 0, S2 = null, s0 = 0, plan = null, t = 0, acc = 0, idx = 0, hi = 0, slow = false, done = false, rush = false, ms = 0, tries = 0, quiet = 0, res;
  const promise = new Promise(q => { res = q; }), log = {power: l.power, waits: 0, tries: 0, seam: 0};
  B.kick(.3 + .4 * l.power);

  const look = () => {
    s0 = live.s;
    S2 = seek({...base, p: live.p, v: live.v, w: live.w, q: live.q, on: live.on.slice(), last: live.last - live.s, seed: Math.floor(r() * 1e9), len: Math.max(1.3, (o.len || 1.7 + 1.3 * l.power + .45 * tense) - ms), minT: Math.max(.5, 1.05 + .45 * l.power - ms), roll: PLAN.roll + tries * .25}, buf);
  };
  /* 还在等：磕地那一下补一点力气，往场子里换一个方向滚 */
  const keep = () => {
    log.waits++;
    const [vx, vy, vz] = live.v, a = r(), half = (V.W / 2) * mid / V.f - R, tx = (r() * 2 - 1) * half * .7, tz = -(F.zone.near + R + (F.zone.far - F.zone.near - R) * r()), dx = tx - live.p[0], dz = tz - live.p[2], L = Math.hypot(dx, dz) || 1, sp = clamp(Math.hypot(vx, vz), 5 + 3 * a, 11), ux = dx / L * sp, uz = dz / L * sp;
    live.v = [vx + (ux - vx) * .6, Math.max(vy, 9 + 4.5 * r() + (n == null ? 0 : 2)), vz + (uz - vz) * .6];
    const g = [live.v[2] / R * 1.7, (r() - .5) * 6, -live.v[0] / R * 1.7]; let w = live.w.map((v, i) => v + (g[i] - v) * .45); const m = Math.hypot(...w) || 1, want = clamp(m, 8.5 + 3 * r(), 16); live.w = w.map(v => v * want / m);
  };
  const fire = B.U.kind === 2 && !o.still, front = o.crown && B.U.kind !== 2; B.U.rf = 0;
  const shine = () => { if (!front || !plan) return; const u = ease(clamp((FACE.hi - plan.left[Math.min(plan.n - 1, Math.floor(clamp(t, 0, plan.t) * HZ / REC))]) / (FACE.hi - FACE.lo), 0, 1)); if (u) { B.face(n); B.lit(u); } };
  const flame = () => {
    if (!fire) return; const up = ease(clamp(ms / BURN.up, 0, 1)), x = plan ? clamp(t * HZ / REC, 0, plan.n - 1) : 0, i = Math.floor(x), a = plan ? plan.rem[i] + (plan.rem[Math.min(plan.n - 1, i + 1)] - plan.rem[i]) * (x - i) : 9, ro = Math.min(up, ease(clamp((a - BURN.lo) / (BURN.hi - BURN.lo), 0, 1)));
    B.burn(up, ro); if (ro < up) B.want('heat', .22 + .28 * ro, 6);
  };
  const lock = b => {
    const hitAt = b.hit[0][0], f = NUMF[b.face], N = b.n, T = b.turn; plan = b;
    /* 歪掉的角度、出去的那一截：从这一次磕地起，趁它转得快的时候一点点摊进去，慢下来之前就摊完 */
    b.c0 = hitAt; b.c1 = Math.min(Math.max(hitAt + .35, Math.min((T - 50) * REC / HZ, b.t - .5)), b.t - .3); if (b.c1 < b.c0 + .15) { b.c0 = Math.min(b.c0, b.t - .2); b.c1 = b.t - .02; }
    const up = [0, 1, 2].map(z => qm(qa(f.n, z * Math.PI * 2 / 3), frm(f))).sort((x, y) => qv(qm(b.q, y), [0, 1, 0])[1] - qv(qm(b.q, x), [0, 1, 0])[1])[0]; b.S = qm(up, qi(frm(NUMF[n])));
    /* 最后那半度也不硬扭：把「差一点点没贴平」摊到最后四分之一秒里 */
    const dn = FC.reduce((a, c) => { const y = qv(b.q, c.n)[1]; return y < a[1] ? [c, y] : a; }, [null, 9])[0], ax = crs(qv(b.q, dn.n), [0, -1, 0]), s = Math.hypot(...ax); b.fix = s < 1e-6 ? null : [nrm(ax), Math.asin(Math.min(1, s))];
    /* 放得快慢：最后一次翻棱的前后放慢，慢到看得清是哪几个数在争 */
    const rate = new Float32Array(N), sm = new Float32Array(N), w = i => ang(b.Q.subarray(i * 4, i * 4 + 4), b.Q.subarray(i * 4 + 4, i * 4 + 8)) * HZ / REC;
    for (let i = 0; i < N; i++) { const d = (i - T) * REC / HZ, win = ease(clamp(d < 0 ? (d + .34) / .2 : (.12 - d) / .1, 0, 1)); rate[i] = win ? 1 - win * (1 - clamp(1.7 / Math.max(.4, w(Math.min(N - 2, i))), .3, .7)) : 1; }
    for (let i = 0; i < N; i++) { let a = 0, c = 0; for (let j = Math.max(0, i - 9); j <= Math.min(N - 1, i + 9); j++) { a += rate[j]; c++; } sm[i] = a / c; }
    /* 从松手算起 2～3.45 秒；点数来得晚，就从接上的那一下算，最多再滚 2.2 秒。整体快一点或慢一点，慢慢换挡，看不出来 */
    const h0 = Math.ceil(hitAt * HZ / REC), G = i => clamp((i - h0) / 30, 0, 1), sum = k => { let q = 0; for (let i = h0; i < N; i++) q += REC / HZ / (sm[i] * (1 + (k - 1) * G(i))); return q; }, all = sum(1), aim = clamp(all, Math.max(.9, 2.04 - ms), Math.max(2.2, 3.42 - ms));
    if (Math.abs(all - aim) > .01) { let lo = .5, hi2 = 1.8; for (let i = 0; i < 14; i++) { const m = (lo + hi2) / 2; if (sum(m) > aim) lo = m; else hi2 = m; } for (let i = h0; i < N; i++) sm[i] *= 1 + (lo - 1) * G(i); }
    b.rate = sm; B.U.rf = n;
    /* 从这一格到停住还要转多少（弧度）：只会越来越小，停住正好是 0。别的面的火照它来，骰子越慢火越小，不会忽明忽暗 */
    if (fire) { const a = b.rem = new Float32Array(N); for (let i = N - 2; i >= 0; i--) a[i] = a[i + 1] + w(i) * REC / HZ; }
    if (front) { const a = b.left = new Float32Array(N); for (let i = N - 2; i >= 0; i--) a[i] = a[i + 1] + REC / HZ / sm[i]; }   // 从这一格到停住还有几秒
    const nm = q => facing(qm(q, b.S), b.eye), A = nm(b.before), M = nm(b.mid); b.near = [...new Set([A[0], M[0], M[1], n])].filter(x => x !== n).slice(0, 2).concat(n); b.slowAt = Math.max(hitAt, (T - 36) * REC / HZ);
    S2 = null; B.kick(.5);
  };
  const showPlan = tt => {
    const x = clamp(tt * HZ / REC, 0, plan.n - 1.001), i = Math.floor(x), k = x - i, P = plan.P, Q = plan.Q, a = [0, 1, 2, 3].map(j => Q[i * 4 + j]), b = [0, 1, 2, 3].map(j => Q[i * 4 + 4 + j]), sg = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
    let q = qn(a.map((v, j) => v + (b[j] * sg - v) * k)); const p = [0, 1, 2].map(j => P[i * 3 + j] + (P[i * 3 + 3 + j] - P[i * 3 + j]) * k), u = ease(clamp((tt - (plan.t - .25)) / .25, 0, 1)), c = ease(clamp((tt - plan.c0) / (plan.c1 - plan.c0), 0, 1));
    if (plan.fix) q = qm(qa(plan.fix[0], plan.fix[1] * u), q); p[1] += (FL - p[1]) * u;
    if (c) { q = qm(qa([0, 1, 0], plan.yaw * c), q); p[0] += plan.shift[0] * c; p[2] += plan.shift[2] * c; }
    put(p, qm(q, plan.S));
  };
  const bounce = (big, c) => { const v = clamp(big / 26, .06, 1); B.kick(.25 + v * .75); o.beat('bounce', {i: hi++, v, wall: c > 0}); };
  /* 最后真正朝着人的是哪一面：从画出来的朝向反算，不是把 n 抄一遍 */
  const read = () => { const p = toL(B.p), az = Math.atan2(-p[0], -p[2]); return facing(B.q, [Math.sin(az) * Math.cos(READ), Math.sin(READ), Math.cos(az) * Math.cos(READ)])[0]; };
  const end = () => {
    if (done) return; done = true;
    if (plan) showPlan(plan.t); else { const p = toL(B.p), to = spot(base, p[0], -p[2], FL); put([to.x, FL, -to.d], pose(n, Math.atan2(-to.x, to.d))); log.cut = 1; }
    B.face(n); if (front) B.lit(1); log.ms = ms; const face = read(); o.beat('settle', {n}); res({n, face});
  };
  return {
    promise, log, get done() { return done; }, get n() { return n; },
    land(k, q) { if (n != null) return promise; n = k; tense = clamp(q && q.tense || 0, 0, 1); if (rush || o.still) end(); return promise; },
    skip() { rush = true; if (n != null) end(); },
    step(dt) {
      if (done || o.still) return; ms += dt;
      if (!plan) {
        if (n != null) { if (!S2) look(); S2.step(STEPS, MS, now); }
        acc += dt * HZ; let left = Math.floor(acc); acc -= left; quiet += dt;
        while (left > 0 && !plan) {
          const a = live.s, hit = run(live, left, true); left -= live.s - a;
          if (!hit) { if (live.over || quiet > .8) { live.over = false; live.calm = 0; quiet = 0; keep(); S2 = null; if (n != null) look(); } else if (live.s === a) break; continue; }
          quiet = 0; const h = live.hit.pop(), b = S2 && S2.best, k = live.s - s0; live.hit.length = 0;
          bounce(h[1], h[2]);
          /* 这一把正好也在这一刻磕到：接上 */
          if (b && b.hit.length && b.hit[0][0] > FAST && Math.abs(b.hit[0][0] * HZ - k + 1) < 1.5 && (b.score < 1.6 || tries > 1)) { log.tries = S2.tried; log.score = b.score; lock(b); t = (k + left + acc) / HZ; idx = 1; break; }
          if (n != null) tries++;
          if (n != null || hi > 2 || live.v[1] < 7) { if (!h[2] || n == null && hi > 2) keep(); }
          if (n != null) look();
        }
        if (!plan) { const f = acc / HZ, w = live.w, m = Math.hypot(...w); put([live.p[0] + live.v[0] * f, Math.max(live.p[1] + live.v[1] * f, .5), live.p[2] + live.v[2] * f], m > 1e-6 ? qn(qm(qa(w.map(v => v / m), m * f), live.q)) : live.q); }
        else showPlan(t);
        flame(); return;
      }
      t += dt * plan.rate[Math.min(plan.n - 1, Math.floor(t * HZ / REC))]; showPlan(t); flame(); shine();
      while (idx < plan.hit.length && plan.hit[idx][0] <= t) { bounce(plan.hit[idx][1], plan.hit[idx][2]); idx++; }
      if (!slow && t >= plan.slowAt) { slow = true; B.want('heat', .12, 5); o.beat('slow', {near: plan.near}); }
      if (n === 20 && o.crown && t > plan.t - .13) { B.face(20); B.want('cr', 1, 30); }   // 停稳那一帧就要读得出，所以早一口气亮
      if (t >= plan.t) end();
    }
  };
}
module.exports = {createRoll, field, launch, PLAN};
