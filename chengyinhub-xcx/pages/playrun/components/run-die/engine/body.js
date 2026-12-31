/* 一颗骰子的身子：网格、地上的影子和光、几盏灯各自往目标走。照搬原型 die.js 的 body()，矩阵和贴图换成自己的。 */
const {PULL} = require('./view'), G = require('./geom'), {VS, fs, GV} = require('./shader-packed'), {GF, cast} = require('./shadow'), {atlas, single} = require('./glyph');
const {clamp, ease, VX, FC, INR, NUMF, dot, crs, nrm, qv, qi} = G;
const RAD = 2.05, FLAT = R => INR * R;
const col = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/* 面往里收一圈，中间补上棱和角：棱上的法线从这一面过渡到那一面，光走过去才像真的倒了角 */
let GEO = null;
function geo() {
  if (GEO) return GEO;
  const B = .09, P = [], N = [], F = [], E = [], X3 = [0, 1, 2], at = (v, f) => X3.map(q => f.n[q] * INR + (v[q] - f.n[q] * INR) * (1 - B)), put = (p, n, f, e) => { P.push(...p); N.push(...n); F.push(f); E.push(e); }, mid = (a, b) => X3.map(q => (a[q] + b[q]) / 2), sub = (a, b) => X3.map(w => a[w] - b[w]);
  const ridge = (v, n, m) => { const up = dot(v, n) * .22 + dot(m, n) * .78 - dot(m, n); return X3.map(w => m[w] + n[w] * up); };
  FC.forEach(f => f.v.forEach(i => put(at(VX[i], f), f.n, f.num, 0)));
  for (let i = 0; i < 20; i++) for (let j = i + 1; j < 20; j++) {
    const a = FC[i], b = FC[j], s = a.v.filter(q => b.v.includes(q)); if (s.length !== 2) continue;
    const n = nrm(mid(a.n, b.n)), A = s.map(q => at(VX[q], a)), C = s.map(q => at(VX[q], b)), M = s.map((q, z) => ridge(VX[q], n, mid(A[z], C[z])));
    const tri = (p, q, r) => (dot(crs(sub(q[0], p[0]), sub(r[0], p[0])), n) < 0 ? [p, r, q] : [p, q, r]).forEach(z => put(z[0], z[1], 0, z[2]));
    [[A, a.n], [C, b.n]].forEach(([K, kn]) => { tri([K[0], kn, 0], [K[1], kn, 0], [M[1], n, 1]); tri([K[0], kn, 0], [M[1], n, 1], [M[0], n, 1]); });
  }
  VX.forEach((v, i) => {
    const near = FC.filter(f => f.v.includes(i)), n = nrm(v), c = X3.map(w => v[w] * .965);
    near.forEach((a, x) => near.forEach((b, y) => {
      if (y <= x || a.v.filter(q => b.v.includes(q)).length !== 2) return;
      const en = nrm(mid(a.n, b.n)), A = at(v, a), C = at(v, b), M = ridge(v, en, mid(A, C));
      [[A, a.n], [C, b.n]].forEach(([K, kn]) => { const q = [[K, kn, 0], [M, en, 1], [c, n, .9]]; (dot(crs(sub(M, K), sub(c, K)), n) < 0 ? [q[0], q[2], q[1]] : q).forEach(z => put(z[0], z[1], 0, z[2])); });
    }));
  });
  const uv = [], T = [];   // top：这一面的字朝哪边是上
  F.forEach((k, i) => { const f = NUMF[k]; T.push(...(f ? f.up : [0, 0, 0])); if (!f) return uv.push(9, 9); const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; uv.push(dot(p, crs(f.up, f.n)), dot(p, f.up)); });
  return GEO = {position: [P, 3], normal: [N, 3], uv: [uv, 2], top: [T, 3], num: [F, 1], seam: [E, 1]};
}

/* 画小了要往下挪多少才还贴着地：离地两个单位以上就不挪 */
const sink = (R, k, y) => FLAT(R) * (1 - k) * (1 - ease(clamp((y - FLAT(R)) / 2, 0, 1)));

/* q、p、比例 → 模型矩阵 */
function model(m, p, q, s) {
  const [x, y, z, w] = q;
  m[0] = (1 - 2 * (y * y + z * z)) * s; m[1] = 2 * (x * y + w * z) * s; m[2] = 2 * (x * z - w * y) * s; m[3] = 0;
  m[4] = 2 * (x * y - w * z) * s; m[5] = (1 - 2 * (x * x + z * z)) * s; m[6] = 2 * (y * z + w * x) * s; m[7] = 0;
  m[8] = 2 * (x * z + w * y) * s; m[9] = 2 * (y * z - w * x) * s; m[10] = (1 - 2 * (x * x + y * y)) * s; m[11] = 0;
  m[12] = p[0]; m[13] = p[1]; m[14] = p[2]; m[15] = 1;
  return m;
}

function body(S, R, n) {
  const k = S.skin, V = S.view, g = k.ground, big = +n > 20 || !NUMF[+n], fnum = big ? 20 : +n, AT = atlas(S, k.kind, fnum);
  const LC = k.luck.map(col), ik = col(k.ink), warm = clamp((ik[0] - ik[2]) * 1.6, 0, 1) * .85, CV = [0, .22, .42, .62, .82, 1.1], gm = col(k.gold), glow0 = col(k.glow);
  const M = new Float32Array(16), VP = new Float32Array(16), GM = new Float32Array(16);
  /* 骰子和地面各自的一套数 */
  const U = {map: AT.tex, oa: null, ob: null, face: fnum, mx: 0, hasO: 0, t: Math.random() * 40, kind: k.kind, dk: k.dk, heat: 0, lit: 0, rn: 0, ro: 0, rf: 0, sm: 0, fill: 0, front: -.4, dimN: .85, own: 0, gold: 0, lp: [0, 0, 0], eye: [0, 0, 9], fn: NUMF[fnum].n, base: col(k.base), ink: ik, edge: col(k.edge), glow: glow0, res: glow0, key: nrm([-.5, .72, .5]), lk: 0, cv: 0, au: 0, gild: 1, burn: 0, ash: 0, lw: 0, cool: 0, cr: 0, sw: 0, op: 1, low: R, lc: LC[0], gm, aaq: .01, modelMatrix: M, vp: VP, cameraPosition: V.eye()};
  const GU = {k: 0, y: 0, op: 1, so: g.so, lt: g.lt, c: glow0, s: col(g.sh), modelMatrix: GM, vp: VP};
  const mesh = S.share('die', () => S.mesh({attrs: geo()})), quad = S.share('ground', () => S.mesh({attrs: {position: [[-6, 0, -6, -6, 0, 6, 6, 0, 6, -6, 0, -6, 6, 0, 6, 6, 0, -6], 3]}}));
  /* 灯：每一盏有目标值和快慢。want 改目标，它自己走过去 */
  const L = {heat: [0, 6], lit: [0, 9], rn: [0, 9], ro: [0, 9], sm: [0, 9], fill: [0, 4], dimN: [.85, 5], gold: [0, 5], gild: [1, 5], ash: [0, 16], lw: [0, 9], cr: [0, 30]}, seq = [];
  let kick = 0, frn = null, morph = null, txt = null, cur = fnum, lg = null, off = false;
  const lset = v => { const i = Math.floor(v), u = v - i; U.lk = v; U.cv = CV[i] + ((CV[i + 1] || CV[i]) - CV[i]) * u; U.au = ease(clamp((v - 4.25) / .75, 0, 1)); U.cool = clamp(v, 0, 1) * warm; U.lc = mixc(LC[clamp(i - 1, 0, 4)], LC[clamp(i, 0, 4)], i ? u : 0); };
  /* 那盏灯：吊在肚子里的一个重东西，骰子一停一转它才跟上来。lh 是它想待的地方：没停稳在肚子里晃，停稳了靠住朝人的那一面 */
  const lo = [0, 0, 0], lv = [0, 0, 0]; let lp = null, lq = null, pv = [0, 0, 0];
  const swing = dt => {
    const p = B.p, q = B.q; if (!lp) { lp = p.slice(); lq = q.slice(); } let tv = p.map((v, i) => (v - lp[i]) / Math.max(.004, dt)); const jump = Math.hypot(...tv) > 160; if (jump) tv = [0, 0, 0];
    const turn = 2 * Math.acos(Math.min(1, Math.abs(lq[0] * q[0] + lq[1] * q[1] + lq[2] * q[2] + lq[3] * q[3]))) / Math.max(.004, dt), on = L.lit[0]; if (!jump) tv.forEach((v, i) => { lv[i] -= (v - pv[i]) * (i === 1 ? .075 : .09); }); pv = tv; lp = p.slice(); lq = q.slice();
    const e = Math.min(.42, turn * .028), a = U.t * 7.3, h = on ? qv(q, NUMF[cur].n).map(v => v * .34) : [Math.cos(a) * e, -.10 - e * .3, Math.sin(a * 1.31) * e], K = on ? 130 : 95, C = on ? 13 : 6.5, N = Math.max(1, Math.ceil(dt / .008)), s = dt / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < 3; i++) { lv[i] += ((h[i] - lo[i]) * K - lv[i] * C) * s; lo[i] += lv[i] * s; }
    const l = Math.hypot(...lo); if (l > .66) for (let i = 0; i < 3; i++) { lo[i] *= .66 / l; lv[i] *= .6; } U.lp = qv(qi(q), lo);
  };
  const drop = () => { [U.oa, U.ob].forEach(q => q && q.free()); U.oa = U.ob = null; };

  const B = {
    R, k, U, p: [0, FLAT(R), 0], q: [0, 0, 0, 1], visible: true,
    /* 只管画：near 是用几成手里那套镜头（view.js 的 level），small() 是手里那套画多大。贴着地时底下不动，拎起来就回到手指那儿；滚和碰都不知道 */
    near: 0, small: () => 1,
    get size() { return 1 - (1 - B.small()) * B.near; }, get mid() { return [B.p[0], B.p[1] - sink(R, B.size, B.p[1]), B.p[2]]; },
    get num() { return cur; },
    want(a, v, r) { L[a][0] = v; if (r) L[a][1] = r; },
    at(ms, f) { seq.push([ms / 1000, f]); }, clear() { seq.length = 0; },
    /* 滚着的字：要停的那一面、别的面各烧到几分 */
    burn(a, b) { L.rn[0] = U.rn = a; L.ro[0] = U.ro = b; },
    /* 朝人那面的灯：直接点到几分 */
    lit(a) { L.lit[0] = U.lit = a; },
    face(n2) { cur = n2; U.face = n2; U.fn = NUMF[n2].n; },
    tex(a) { drop(); if (a == null) { U.hasO = 0; txt = null; return; } txt = String(a); U.oa = single(S, txt, k.kind); U.ob = single(S, txt, k.kind); U.mx = 0; U.hasO = 1; },
    kick(v) { kick = Math.min(1, Math.max(kick, v)); },
    get luck() { return lg ? lg.to : U.lk; },
    /* 幸运变成 n 颗；burn 是一次烧光。变完才算数 */
    setLuck(n2, o) {
      n2 = clamp(Math.round(+n2 || 0), 0, 5); o = o || {};
      if (lg) { const p = lg; lg = null; U.burn = 0; lset(p.to); p.res(); }
      const a = U.lk; if (a === n2) return Promise.resolve(n2);
      if (o.ms === 0 || S.reduced) { lset(n2); return Promise.resolve(n2); }
      return new Promise(res => { lg = {a, to: n2, t: 0, burn: o.burn && n2 < a, d: Math.max(.08, (o.ms || (o.burn ? 700 : 260 + 130 * Math.abs(n2 - a))) / 1000), res: () => res(n2)}; if (lg.burn) kick = 1; });
    },
    /* 数字换一个：旧的边沿先烧化，再长成新的 */
    morph(a, ms) {
      a = String(a);
      return new Promise(res => {
        const from = txt == null ? String(cur) : txt; if (a === from) return res();
        drop(); U.oa = single(S, from, k.kind); U.ob = single(S, a, k.kind); U.hasO = 1; U.mx = 0; txt = a;
        if (morph) morph.res(); morph = null;
        if (S.reduced) { U.mx = 1; return res(); }
        morph = {t: 0, d: Math.max(.05, (ms || 240) / 1000), res}; kick = Math.max(kick, .7);
      });
    },
    /* 换成输赢的颜色：从数字往外漫 */
    tint(c, ms) {
      if (!c) { U.glow = U.res = glow0; U.front = -.4; frn = null; return; }
      if (U.front > 1.9) U.glow = U.res;
      U.res = col(c); U.front = -.1; frn = 2.6 / ((ms || 620) / 1000);
      if (S.reduced) { U.front = 2.5; frn = null; }
    },
    light(on, quick) {
      const w = B.want; B.clear(); w('ash', 0, 16); w('ro', 0, 30); if (on && !quick) B.at(120, () => w('rn', 0, 12)); else w('rn', 0, 30);
      if (!on) { w('cr', 0, 9); w('lw', 0, 7); w('gild', 1, 5); w('sm', 0, 7); w('lit', 0, 7); w('fill', 0, 6); w('dimN', .85, 5); w('heat', 0, 4); return; }
      if (quick) { w('sm', .55, 30); w('lit', 1, 30); w('fill', .7, 30); w('dimN', .8, 30); w('heat', .3, 30); return; }
      w('heat', .22, 5); w('sm', 1, 8); w('dimN', .85, 5); B.at(50, () => w('lit', 1, 11)); B.at(430, () => w('fill', .8, 5)); B.at(620, () => { w('sm', .55, 3); w('heat', .34, 3); });
    },
    tick(dt) {
      if (AT.left) AT.work(3);
      U.t += dt; if (U.sw) U.sw = Math.min(1, U.sw + dt * 1.9);
      for (let i = 0; i < seq.length; i++) if ((seq[i][0] -= dt) <= 0) { const f = seq[i][1]; seq.splice(i--, 1); f(); }
      kick *= Math.exp(-dt * 5.5);
      for (const a in L) { const q = L[a]; U[a] += (q[0] + (a === 'heat' ? kick * .55 : a === 'sm' ? kick * .35 : a === 'fill' ? kick * .5 : 0) - U[a]) * (S.reduced ? 1 : 1 - Math.exp(-dt * q[1])); }
      if (lg) { lg.t += dt / lg.d; const u = clamp(lg.t, 0, 1); if (lg.burn) U.burn = u; else lset(lg.a + (lg.to - lg.a) * u); if (u >= 1) { const q = lg; lg = null; U.burn = 0; lset(q.to); q.res(); } }
      if (morph) { morph.t += dt / morph.d; U.mx = ease(clamp(morph.t, 0, 1)); if (morph.t >= 1) { const q = morph; morph = null; q.res(); } }
      if (frn) { U.front += dt * frn; if (U.front > 2.5) frn = null; }
      swing(dt);
    },
    screen() { const [x, y, z] = B.mid, c = V.proj(x, y, z), e = V.eye(); return {x: c.x, y: c.y, r: R * B.size * V.f / Math.hypot(x - e[0], y - e[1], z - e[2])}; },
    free() { if (off) return; off = true; B.clear(); drop(); S.remove(skinL); S.remove(floorL); }
  };
  const ready = () => { V.matrix(VP, {p: B.mid, u: B.near}); };
  const skinL = {z: 0, step: null, free: () => B.free(), draw(gl) {
    if (!B.visible) return; ready(); const p = B.mid, r = R * B.size, e = V.eye().map((v, i) => p[i] + (v - p[i]) * (1 + (PULL - 1) * B.near));
    model(M, p, B.q, r); U.cameraPosition = e; U.eye = qv(qi(B.q), [e[0] - p[0], e[1] - p[1], e[2] - p[2]]).map(v => v / r); U.aaq = 1.4 / Math.max(8, B.screen().r * S.dpr);
    U.low = r; S.state(U.op < 1 ? 'mix' : 'none', true, true); gl.enable(gl.CULL_FACE); mesh.draw(S.program(VS, fs(S.deriv)).use().set(U)); gl.disable(gl.CULL_FACE);   // 实心：不混、只画正面；返回时淡掉那一下才混
  }};
  const floorL = {z: -2, draw(gl) {
    if (!B.visible) return; ready(); const r = R * B.size; model(GM, [B.p[0], .06, B.p[2]], [0, 0, 0, 1], r);
    GU.y = Math.max(0, B.p[1] - FLAT(R)) / r; Object.assign(GU, cast(GU.y, S.look)); GU.k = clamp(U.heat * .12 + U.lit * .32 + U.sm * .2 + U.fill * .25, 0, 1.3);
    GU.op = U.op; GU.c = mixc(mixc(U.glow, gm, U.au * U.gild * (1 - U.burn) * .8), U.res, clamp(U.front - .5, 0, 1));
    S.state('pre', true, false); quad.draw(S.program(GV, GF).use().set(GU));
  }};
  if (!('lift' in B)) Object.defineProperty(B, 'lift', {get: () => Math.max(0, B.p[1] - FLAT(R)) / (2 * R)});   // 离地几颗高
  B.layer = skinL; S.add(floorL); S.add(skinL);
  if (big) B.tex(String(n));
  return B;
}
module.exports = {body, RAD, FLAT, mixc, sink};
