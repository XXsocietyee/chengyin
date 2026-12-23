/* 骰子走的路：一跳一跳的抛物线。不管长什么样，只算在哪、转了多少、什么时候磕地。
   坐标以镜头站的地方为原点：x 向右，y 向上，d 离镜头多远。点数没来就一直跳下去，每一跳的高低、方向、转速都重新抽，不重复。 */
const {clamp} = require('../../run-die/engine/geom'), {spot} = require('../../run-die/engine/sim');
const G = 50, STOP = .12;
const fold = (v, m) => { let q = (v + m) % (4 * m); if (q < 0) q += 4 * m; return q > 2 * m ? 3 * m - q : q - m; };   // 碰到边折回来

/* o: {x, y, d, FL, R, field, avoid, r 随机} */
function createPath(o) {
  const {FL, R, field: F, r} = o, half = d => Math.max(.5, (F.cam.w / 2 - 12) * d / F.cam.f - R), lo = F.zone.near + R, hi = F.zone.far, env = {R, cam: F.cam, zone: F.zone, avoid: o.avoid};
  let x = o.x, y = Math.max(FL, o.y), d = o.d, h = null, vx = 0, vd = 0, vy = 0, a = 0, va = 0, end = null, still = false;
  const hop = (up, tx, td) => {
    const T = (up + Math.sqrt(up * up + 2 * G * Math.max(0, y - FL))) / G, m = Math.max(1, Math.abs(x) / half(d));
    h = {t: 0, T, y0: y, up, u0: x / half(d), u1: (x + tx * T) / half(clamp(d + td * T, lo, hi)), d0: d, d1: d + td * T, m}; h.cell = Math.min(0, Math.floor((h.u0 / m + 1) / 2)); vx = tx; vd = td;
  };
  const pos = t => { const k = clamp(t / h.T, 0, 1), dd = h.d0 + (h.d1 - h.d0) * k; d = dd > hi ? 2 * hi - dd : dd < lo && h.d0 >= lo ? 2 * lo - dd : dd; const u = h.u0 + (h.u1 - h.u0) * k; x = fold(u, h.m) * half(d); y = Math.max(FL, h.y0 + h.up * t - G * t * t / 2); return Math.floor((u / h.m + 1) / 2); };
  const next = () => {
    if (still) { hop(8, 0, 0); va = 0; return; }
    vy = vy * .66 > 10 ? vy * .66 : 7.5 + 5 * r();
    const tx = (r() * 2 - 1) * half(d) * .75 - x, td = lo + (hi - lo) * r() - d, L = Math.hypot(tx, td) || 1, sp = 5 + 6 * r();
    hop(vy, vx * .35 + tx / L * sp * .8, vd * .35 + td / L * sp * .8); va = -vx / R * (.3 + .5 * r()) + (r() - .5) * 2.4;
  };
  const K = {
    get p() { return {x, y, d}; }, get angle() { return a; }, get over() { return !!end && end.t >= end.T; },
    get left() { return h ? h.T - h.t : 0; },
    /* 松手飞出去 */
    launch(l) { vy = l.v[1]; hop(vy, l.v[0], -l.v[2]); va = clamp(l.w[2] * .35, -7, 7); },
    /* 没有图、只能站着等：先跳到能停的地方，再原地轻轻颠 */
    stand() { still = true; const q = spot(env, x, d, FL), T = .44; y = Math.max(FL, y); const up = (G * T * T / 2 - (y - FL)) / T; hop(up, 0, 0); h.u1 = q.x / half(q.d); h.d1 = q.d; h.u0 = x / half(d); va = 0; },
    go() { still = false; },
    /* 收尾：正好 T 秒后停稳。先把这一跳跳完，再越跳越低 */
    finish(T) {
      const left = Math.min(h.T - h.t, T * .6), rem = T - left, a1 = Math.round((a + va * T * .3) / (2 * Math.PI)) * 2 * Math.PI;
      end = {t: 0, T, left, rem, a0: a, va, a1, hops: rem > .42 ? [.5, .29, .13] : [.6, .28], i: -1}; end.k = (h.T - h.t) / left;
    },
    /* 马上停在能停的地方 */
    stop() { const q = spot(env, x, d, FL); x = q.x; d = q.d; y = FL; a = 0; h = null; end = {t: 1, T: 1}; },
    /* 走 dt 秒，回这段时间里磕到的：[{v 多重, wall}] */
    step(dt) {
      const hit = [];
      if (end) {
        const e = end, was = e.t; e.t = Math.min(e.T, e.t + dt);
        if (was < e.left) { h.t += (Math.min(e.t, e.left) - was) * e.k; pos(h.t); }
        if (e.t >= e.left) {
          if (!e.from) { const f = spot(env, x + vx * e.rem * .32, d + vd * e.rem * .32, FL); e.from = {x, d}; e.to = f; }
          const s = (e.t - e.left) / e.rem, q = 1 - (1 - s) * (1 - s); x = e.from.x + (e.to.x - e.from.x) * q; d = e.from.d + (e.to.d - e.from.d) * q;
          let at = 0, i = 0; while (i < e.hops.length && s >= at + e.hops[i]) at += e.hops[i++];
          while (e.i < i) { e.i++; hit.push({v: [.55, .3, .16, .1][e.i] || .1, wall: false}); }
          const T = (e.hops[i] || 0) * e.rem, t = (s - at) * e.rem; y = T ? FL + G * t * (T - t) / 2 : FL;
        }
        /* 平面里转的角度也收回到正的 */
        const k = Math.min(1, e.t / (e.T * (1 - STOP))), D = e.T * (1 - STOP); a = (1 + 2 * k) * (1 - k) * (1 - k) * e.a0 + k * (1 - k) * (1 - k) * D * e.va + k * k * (3 - 2 * k) * e.a1;
        if (e.t >= e.T) { x = e.to.x; d = e.to.d; y = FL; a = 0; }
        return hit;
      }
      while (dt > 1e-9) {
        const q = Math.min(dt, h.T - h.t); dt -= q; h.t += q; a += va * q; const c = pos(h.t);
        if (c !== h.cell) { h.cell = c; hit.push({v: clamp(Math.abs(vx) / 16, .1, .8), wall: true}); vx = -vx; va = -va; }
        if (h.t >= h.T - 1e-9) { const v = clamp((G * h.T - h.up) / 30, .08, 1); y = FL; hit.push({v: still ? v * .3 : v, wall: false}); next(); }
      }
      return hit;
    }
  };
  return K;
}
module.exports = {createPath, fold};
