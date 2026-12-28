/* 整张图在地上怎么挪：只管左右、前后。骰子自己的跳在图里，什么时候磕地由放图的人告诉它。
   坐标以镜头站的地方为原点：x 向右，d 离镜头多远。点数没来就一段一段走下去，每一段的方向、快慢都重新抽，不重复。 */
module.exports = function bindPath({clamp}, {spot}) {
  const G = 90, HOP = .44;   // 没有图、站着等时代码自己颠，一下 HOP 秒
  const fold = (v, m) => { let q = (v + m) % (4 * m); if (q < 0) q += 4 * m; return q > 2 * m ? 3 * m - q : q - m; };   // 碰到边折回来

  /* o: {x, d, FL, R, field, avoid, r 随机} */
  function createPath(o) {
    const {FL, R, field: F, r} = o, half = d => Math.max(.5, (F.cam.w / 2 - 12) * d / F.cam.f - R), lo = F.zone.near, hi = F.zone.far, env = {R, cam: F.cam, zone: F.zone, avoid: o.avoid};
    let x = o.x, d = o.d, y = 0, h = null, vx = 0, vd = 0, side = 1, end = null, t = 0;
    const leg = (T, tx, td) => { const m = Math.max(1, Math.abs(x) / half(d)), u0 = x / half(d); h = {u0, u1: (x + tx * T) / half(clamp(d + td * T, lo, hi)), d0: d, d1: d + td * T, m, cell: Math.floor((u0 / m + 1) / 2 + 1e-9)}; vx = tx; vd = td; };
    return {
      get p() { return {x, d, y}; },
      /* 松手飞出去，T 秒后第一次磕地 */
      launch(l, T) { side = 1; leg(T, clamp(l.v[0], -16, 16), clamp(-l.v[2], -16, 16)); },
      /* 磕地了，接着走下一段 */
      next(T) {
        const ux = vx * side, tx = (r() * 2 - 1) * half(d) * .75 - x, td = lo + (hi - lo) * r() - d, L = Math.hypot(tx, td) || 1, sp = 5 + 6 * r(); side = 1; leg(T, ux * .35 + tx / L * sp * .8, vd * .35 + td / L * sp * .8);
      },
      /* 这一段走到几成。碰到边回真 */
      to(k) {
        k = clamp(k, 0, 1); const dd = h.d0 + (h.d1 - h.d0) * k, u = h.u0 + (h.u1 - h.u0) * k; d = dd > hi ? 2 * hi - dd : dd < lo && h.d0 >= lo ? 2 * lo - dd : dd; x = fold(u, h.m) * half(d);
        const c = Math.floor((u / h.m + 1) / 2); if (c === h.cell) return false; h.cell = c; side = -side; return true;
      },
      /* 收尾：T 秒里越来越慢，停在能停的地方 */
      finish(T) { const f = spot(env, x + vx * side * T * .32, d + vd * T * .32, FL); end = {x, d, to: f}; },
      ending(s) { const q = 1 - (1 - s) * (1 - s); x = end.x + (end.to.x - end.x) * q; d = end.d + (end.to.d - end.d) * q; },
      /* 没有图：代码画的那颗先去能停的地方，一下一下轻轻颠。on：还在等，下一下颠到旁边去，不在原地。回这一步有没有磕地 */
      stand(on) { const q = on ? spot(env, x + (r() - .5) * 5, d + (r() - .5) * 5, FL) : spot(env, x, d, FL); end = {x, d, to: q}; t = 0; vx = vd = 0; },
      wait(dt) { t += dt; const s = Math.min(1, t / HOP), k = t % HOP; x = end.x + (end.to.x - end.x) * s; d = end.d + (end.to.d - end.d) * s; y = G * k * (HOP - k) / 2; return Math.floor(t / HOP) > Math.floor((t - dt) / HOP); },
      /* 马上停在能停的地方 */
      stop() { const q = spot(env, x, d, FL); x = q.x; d = q.d; y = 0; }
    };
  }
  return {createPath, fold};
};
