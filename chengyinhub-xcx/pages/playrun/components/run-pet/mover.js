/* 走过去。纯逻辑，照原型 play3d 的 go()：先加速，快到了减速；朝向 170 毫秒内不来回换。
   const m = createMover({ view, at:{x,near}, clock });  view 用 space.view() 的结果，窗口变了调 setView
   m.to({x, near}, {run}) → Promise：到了 true，被新的 to / stop / place 打断 false
   const g = m.step();  每次画之前调；g = { x, near, moving, act, flip }，moving 时把 act、flip 交给 actor
   走是在真的地面上走，所以远处看着慢、近处看着快。地面单位：一个身高 = 5。 */
const { heading } = require('./space.js');
const F = 603, PU = 5, WALK = 22, RUN = 32, TURN = 170, NEAR0 = .04;

function createMover(o) {
  const clock = o.clock || Date.now; let v = o.view, reduced = !!o.reduced;
  let p = { x: 0, near: 1, ...o.at }, job = null, vel = 0, lt = 0, look = { act: 'walkf', flip: false }, vt = -1e9;
  const k = n => Math.max(NEAR0, n);
  const world = q => { const z = F * PU / (v.tall * k(q.near)); return { x: q.x * v.w / 2 * z / F, z }; };
  const ground = q => ({ x: q.x * F / q.z / (v.w / 2), near: F * PU / (v.tall * q.z) });
  function finish(ok) { const j = job; job = null; vel = 0; if (j) j.done(ok); }
  function to(q, x) {
    const v0 = vel, was = !!job; finish(false); if (was) vel = v0;
    const goal = { x: q.x == null ? p.x : q.x, near: q.near == null ? p.near : q.near };
    return new Promise(done => {
      if (reduced) { p = goal; vel = 0; return done(true); }
      const a = world(p), b = world(goal), d = Math.hypot(b.x - a.x, b.z - a.z);
      job = { goal, b, done, max: Math.max(x && x.run ? RUN : WALK, d * .7) }; if (!was) lt = clock();
      if (d < .02) { p = goal; finish(true); }
    });
  }
  function tick(h, now) {
    const a = world(p), dx = job.b.x - a.x, dz = job.b.z - a.z, d = Math.hypot(dx, dz);
    vel += (Math.min(job.max, d * 3.4 + 1) - vel) * (1 - Math.exp(-h * 7));
    const st = vel * h; if (d - st < .02) { p = job.goal; return finish(true); }
    p = ground({ x: a.x + dx / d * st, z: a.z + dz / d * st });
    if (now - vt > TURN) { const n = heading(dx, -dz); if (n.act !== look.act || n.flip !== look.flip) { look = n; vt = now; } }
  }
  return {
    to,
    step(at) {
      const now = at == null ? clock() : at; let dt = Math.min(.25, Math.max(0, (now - lt) / 1000)); lt = now;
      const n = Math.max(1, Math.ceil(dt / .016)); dt /= n;
      for (let i = 0; i < n && job && dt > 0; i++) tick(dt, now);
      return { x: p.x, near: p.near, moving: !!job, act: look.act, flip: look.flip };
    },
    at: () => ({ x: p.x, near: p.near }),
    place(q) { finish(false); p = { ...p, ...q }; },
    stop() { finish(false); },
    setView(n) { v = n; if (job) job.b = world(job.goal); },
    setReduced(on) { reduced = !!on; if (reduced && job) { p = job.goal; finish(true); } },
    get moving() { return !!job; }
  };
}
module.exports = { createMover };
