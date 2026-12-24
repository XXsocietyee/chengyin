/* 地上和天上的明暗：照 ../shaders.js 的 GROUND_FS、SKY_FS、PET_FS，按十二像素一点算成一张很小的图，再放大贴一次。
   位置不变的先算好存着，每帧只算跟着灯走的那几样。灯一动不动就不重算。 */
'use strict';
const { SPREAD, FAR } = require('../shaders.js'), { clamp, sm } = require('../timeline.js');
const STEP = 12, EYE = 9.6, { exp, max, min, hypot, floor, atan2, cos, PI } = Math, fr = v => v - floor(v);
/* 按显卡的单精度算，撒出来的格子才和立体的一样 */
const f1 = Math.fround, k1 = f1(123.34), k2 = f1(456.21), k3 = f1(45.32), H = (x, y) => { x = f1(fr(f1(f1(x) * k1))); y = f1(fr(f1(f1(y) * k2))); const d = f1(f1(x * f1(x + k3)) + f1(y * f1(y + k3))); return fr(f1(f1(x + d) * f1(y + d))); };
const N = (x, y) => { const i = floor(x), j = floor(y); let a = x - i, b = y - j; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b; };
const melt = v => sm(0, 170, v), reach = d => SPREAD / 1000 * Math.pow(max(d, .001) / FAR, .4545), body = (x, y) => 1 - sm(.86, 1.06, min(hypot((x - .5) / .5, (y - .36) / .4), hypot((x - .5) / .34, (y - .7) / .3)));
const gon = (l, a, n, r) => { const s = 2 * PI / n, m = a + r; return l * cos(m - s * floor(m / s) - s / 2); };

/* q：{k, low, sky, lamp, pool, flr, gain, org} 都是这一套颜色定死的 */
function field(q) {
  const { k, low, sky, lamp, flr, gain, org } = q; let n = 0, gw = 0, gh = 0, key = '', near = '', did = '', G = null; const F = [0, 0], O = [0, 0, 0, 0], c = [0, 0, 0], b = [0, 0, 0];
  const NAMES = ['ga', 'al', 'd', 'e', 'eb', 'fall', 'near', 'sh', 'gr', 'pool', 'lane', 'tp', 'g0', 'g1', 'g2', 'g3', 'sd', 'st', 's0', 's1', 's2', 's3', 'sf', 'win'];
  function place(v, A, B, P, psz, die) {
    /* 宠物、它那颗会挪：只重算跟着它们走的那几样，挪够四分之一格才算 */
    const id = [v.dz, v.dx, A[0], A[2], die.x, die.y].map(x => (x || 0).toFixed(1)).join() + v.W + v.H, at = [P[0], P[2], B[0], B[2]].map(x => Math.round(x * 4)).join(), all = id !== key; if (!all && at === near) return; key = id; near = at; did = '';
    gw = Math.ceil(v.W / STEP); gh = Math.ceil(v.H / STEP); if (n !== gw * gh) { n = gw * gh; G = {}; NAMES.forEach(s => { G[s] = new Float32Array(n); }); }
    const cx = v.dx || 0, cz = -(v.dz || 0), nx = cx - P[0], nz = cz - P[2], nl = hypot(nx, nz) || 1, ux = nx / nl, uz = nz / nl, up = (P[0] - A[0]) * ux + (P[2] - A[2]) * uz, bx = B[0] - A[0], bz = B[2] - A[2];
    for (let j = 0, i = 0; j < gh; j++) for (let m = 0; m < gw; m++, i++) {
      const sx = (m + .5) * v.W / gw, sy = (j + .5) * v.H / gh, dn = sy - v.hz; if (all) still(i, sx, sy, dn, v, A, die, cx, cz); if (dn > 1) moving(i, cx + (sx - v.W / 2) * EYE / dn, cz - EYE * v.f / dn);
    }
    function moving(i, x, z) {
      const dx = x - A[0], dz = z - A[2], d = G.d[i]; G.eb[i] = exp(-((x - B[0]) ** 2 + (z - B[2]) ** 2) / 30);
      /* 宠物和它那颗在地上的影子 */
      let o = 0; const kk = dx * ux + dz * uz, s = up / (Math.abs(kk) < .001 ? .001 : kk); if (s > 0 && s < 1) { const qx2 = dx * s + A[0] - P[0], qz2 = dz * s + A[2] - P[2]; o = body((-qx2 * uz + qz2 * ux) / psz[0] + .5, 3 * (1 - s) / psz[1]) * (1 - sm(.96, 1, s)) * exp(-(1 - s) * max(d, 1) * .022); }
      const t = clamp((bx * dx + bz * dz) / max(d * d, .01), 0, 1); if (t > 0 && t < .995 && 3 * (1 - t) < 2.8) o = max(o, 1 - sm(.84, 1.54, hypot(dx * t - bx, dz * t - bz))); G.sh[i] = o * .8 * G.near[i];
      const sk = clamp((bx * dx + bz * dz) / max(bx * bx + bz * bz, .01), 0, 1), ds = hypot(dx - bx * sk, (dz - bz * sk) * .8); G.lane[i] = exp(-ds * ds / 5) * .5 + exp(-d * d / 13) * .5;   // 亮只留在骰子脚边和光走过的那一段
      const lx = dx / 3.3, lz = (dz + 1.6) / 5.4, mx = (x - P[0]) / 9, mz = (z - P[2] + 3) / 11; G.pool[i] = max(exp(-lx * lx - lz * lz), exp(-mx * mx - mz * mz) * .9) * q.pool;
    }
  }
  function still(i, sx, sy, dn, v, A, die, cx, cz) {
      const qx = sx - die.x, qy = die.y - sy, ql = hypot(qx, qy), sd = ql / v.W * 60; let ga = 0;
      G.sd[i] = sd; G.sf[i] = 1 / (1 + sd * sd * .0011); G.win[i] = 1;
      if (k === 1) { const a = atan2(qy, qx), l = ql / v.W * 92; for (let f = 0; f < 4; f++) G['s' + f][i] = gon(l, a, 9 + f * 2, f * 1.7 + .4) * 1.04; }
      if (k === 3) { const x = sx / v.W * 2 - 1, y = 1 - 2 * sy / v.H, w = floor(x * 13), h = H(w, 4); G.st[i] = reach(26 + h * 40) + H(w + 3, 12) * .13; G.win[i] = (1 - sm(0, .95 * h + .15, (y - .28) / 1.3)) * .8; } else G.st[i] = reach(sd);
      if (dn > 1) {
        const D = EYE * v.f / dn, x = cx + (sx - v.W / 2) * D / v.f, z = cz - D, dx = x - A[0], dz = z - A[2], d = hypot(dx, dz), cd = hypot(x - cx, EYE, D); ga = (1 - sm(200, 280, D)) * melt(dn); G.al[i] = (1 - sm(200, 280, cd)) * melt(dn);
        const px = x + org[0], pz = z + org[1], r = floor(pz / 3), odd = fr(r / 2), ce = floor(px / 4.5 + odd); G.d[i] = d; G.e[i] = exp(-d * d / 26); G.near[i] = 1 - sm(26, 72, cd);
        G.fall[i] = 1 / (1 + d * d * (k === 0 ? .011 : k === 2 ? .003 : .0016)); G.gr[i] = k === 2 ? .8 + .45 * N(px * 1.7, pz * 1.7) : k === 3 ? (.7 + .5 * H(ce, r)) * .92 : 1;
        if (k === 1) { const a = atan2(dz, dx); for (let f = 0; f < 4; f++) G['g' + f][i] = gon(d, a, 9 + f * 2, f * 1.7 + .4) * 1.04; }
        G.tp[i] = k === 3 ? reach(hypot((ce + .5 - odd) * 4.5 - org[0] - A[0], (r + .5) * 3 - org[1] - A[2])) + H(ce + 3, r + 3) * .13 : reach(d);
      } else G.al[i] = 0;
      G.ga[i] = ga;
  }
  /* 光走到这儿没有：F[0] 亮了几成，F[1] 边上那一圈 */
  function front(i, d, tp, a, u) {
    F[0] = F[1] = 0; if (u.R <= 0) return; const R = u.R;
    if (k === 1) { let l = 0, e = 0; for (let f = 0; f < 4; f++) { const r = R * (1 - .21 * f), g = a[f][i] - r, w = .3 + r * .03; l += .25 * (1 - sm(-w, w, g)); if (g > 0) e = max(e, exp(-g / max(.35, r * .045)) * (1 - .18 * f)); } F[0] = l; F[1] = -e; return; }
    if (k === 2) { const g = (d - R) / max(1.2, R * .07); F[0] = 1 - sm(-1.2, .2, g); F[1] = g > 3 || g < -3 ? 0 : exp(-g * g - max(u.t - tp, 0) * 2); return; }
    if (k === 3) { const s = u.t - tp; F[0] = s < 0 ? 0 : s < .05 ? 1 : s < .1 ? .12 : s < .15 ? .8 : s < .19 ? .3 : 1; F[1] = s < 0 ? 0 : exp(-s * 7); return; }
    F[0] = 1 - sm(R * .8, R, d);
  }
  /* 往上加光又不把底下的颜色吃掉。照 shaders.js 的 over */
  function over(c, a, b) {
    let n = 0; for (let j = 0; j < 3; j++) { b[j] = clamp(b[j], .004, .92); n = max(n, -c[j] / b[j]); } n = clamp(n, 0, 1 - a); a += n; let A = a;
    for (let j = 0; j < 3; j++) { c[j] += b[j] * n; A = max(A, (c[j] - b[j] * a) / (1 - b[j])); } A = clamp(A, 0, 1); for (let j = 0; j < 3; j++) { O[j] = clamp(c[j] + b[j] * (A - a), 0, 1); A = max(A, O[j]); } O[3] = A;
  }
  const mean = v => (v[0] + v[1] + v[2]) / 3, mSky = mean(sky), mLamp = mean(lamp), mLow = mean(low), L0 = [0, 0, 0];
  /* u 是这一刻的灯，已经乘过收场的那几成；cA、cF 你那颗的光，cB 它那颗的 */
  function paint(pad, u, cA, cF, cB) {
    const id = [u.dim, u.ka, u.kb, u.lit, u.R, u.t, u.solid, cA[2]].map(x => x.toFixed(3)).join(); if (id === did) return false; did = id;
    const D = pad.im.data, gs = [G.g0, G.g1, G.g2, G.g3], ss = [G.s0, G.s1, G.s2, G.s3], { dim, ka, kb, lit, solid } = u, part = k === 0 ? .16 : k === 3 ? .3 : .55, edge = k === 3 ? .5 : .85, fade1 = exp(-u.t * .9), fade2 = exp(-u.t * 2), sweep = exp(-max(u.t, 0) * 13);
    for (let i = 0; i < n; i++) {
      const ga = G.ga[i], w = solid * (1 - ga), fl = flr * ga, pp = G.pool[i] * ga, ks = (1 - fl) * (1 - pp), own = ks * mSky, sh = own / max(.001, own + pp * mLamp + (k === 1 ? fl * (1 - pp) * mLow : 0));
      front(i, G.sd[i], G.st[i], ss, u); let on = F[0] * lit * G.win[i], a = dim * (1 - clamp(on, 0, 1)); if (F[1] < 0) a -= .3 * F[1] * lit; a = clamp(a, 0, .92) * sh;
      let v = on * gain * G.sf[i] * part * sweep, z = 0; if (k === 0 && u.R > 0) { const g = (G.sd[i] - u.R * .62) / max(2.5, u.R * .16), e = g > 3 || g < -3 ? 0 : exp(-g * g); v += e * .14 * lit * fade1; z = e * .1 * lit * fade1 + e * .05 * lit * fade2; }
      for (let j = 0; j < 3; j++) { c[j] = (cA[j] * v + cF[j] * z) * ks + (1 - a) * (w * sky[j] + (1 - w) * solid * ks * (sky[j] - low[j])); L0[j] = low[j]; } over(c, 1 - (1 - a) * (1 - w), L0);
      let r0 = O[0], r1 = O[1], r2 = O[2], r3 = O[3];
      const al = G.al[i]; if (al > .004) {
        front(i, G.d[i], G.tp[i], gs, u); on = F[0] * lit; const s = G.sh[i], a0 = ka * G.e[i], b0 = kb * G.eb[i], L = on * G.near[i] * (1 - s) * (G.lane[i] + (G.fall[i] - G.lane[i]) * .35 * sweep) + a0 * .9, f = max(F[1], 0) * lit * edge * (1 - sm(70, 200, G.d[i])) * (.25 + .75 * G.near[i]);
        let dk = dim * (1 - clamp(on * (1 - s) + a0 + b0, 0, 1)); if (F[1] < 0) dk -= .34 * F[1] * lit; dk = clamp(dk + s * on * .42, 0, .92) * al;
        const back = 1 - dim * (1 - clamp(on, 0, 1)) * (1 - flr * al), lp = G.pool[i], sk = solid * (1 - flr), gg = L * gain * G.gr[i];
        for (let j = 0; j < 3; j++) { { const q = cA[j] * gg + cF[j] * f + cB[j] * b0 * gain * .8; c[j] = q / (1 + .62 * q) * al; } b[j] = ((low[j] + (sky[j] - low[j]) * sk) * (1 - lp) + lamp[j] * lp) * back; } over(c, dk, b); const m = 1 - O[3]; r0 = O[0] + r0 * m; r1 = O[1] + r1 * m; r2 = O[2] + r2 * m; r3 = O[3] + r3 * m;
      }
      const p = i * 4, y = r3 > .003 ? 255 / r3 : 0; D[p] = r0 * y; D[p + 1] = r1 * y; D[p + 2] = r2 * y; D[p + 3] = r3 * 255;
    }
    pad.g.putImageData(pad.im, 0, 0); return true;
  }
  return { place, paint, stale() { did = ''; }, get w() { return gw; }, get h() { return gh; } };
}
/* 宠物身上每一点还剩几成亮。pad 盖住它的整格轮廓（高 1.5 个身子），dir 是光从哪边来 */
function petLit(pad, u, cA, cB, pc, dir, own) {
  const D = pad.im.data, { w, h } = pad, m = [0, 0, 0];
  for (let j = 0, i = 0; j < h; j++) for (let x = 0; x < w; x++, i += 4) {
    const ux = ((x + .5) / w - .5) * 1.5 * .6875, uy = .0748 + (1.4 - (j + .5) / h * 1.5) * .6496 - .5, g = clamp(.55 + (ux * dir[0] + uy * dir[1]) * .9, 0, 1.25) * u.onp, e = clamp(1.1 - hypot(ux - dir[0] * .42, uy + .42) * 1.5, 0, 1) * u.petHers, base = 1 - u.dim * (1 - clamp(g + e, 0, 1));
    for (let c = 0; c < 3; c++) m[c] = base + .5 * (cA[c] * g + cB[c] * e); const k = min(m[0], m[1], m[2]), up = own ? 0 : max(k - 1, 0) * .25, a = clamp(1 - min(k, 1) + up, 0, 1); let top = a; for (let c = 0; c < 3; c++) { m[c] = pc[c] * (m[c] - k) + min(pc[c] * 2, 1) * up; top = max(top, m[c]); }
    const z = top > .003 ? 255 / top : 0; D[i] = m[0] * z; D[i + 1] = m[1] * z; D[i + 2] = m[2] * z; D[i + 3] = top * 255;
  }
  pad.g.putImageData(pad.im, 0, 0);
}
module.exports = { field, petLit, reach, H, N, STEP };
