/* 走过去。纯逻辑，照原型 play3d 的 go()：先加速，快到了减速；朝向 170 毫秒内不来回换。
   const m = createMover({ view, at:{x,near}, clock });  view 用 space.view() 的结果，窗口变了调 setView
   m.to({x, near}, {run}) → Promise：到了 true，被新的 to / stop / place 打断 false
   宠物模式的地和原型是同一把尺，用 {land}：max 最快多快，tol 差多少就算到；{land, home} 回家，越远跑得越快，本来就在家门口就不动
   const g = m.step();  每次画之前调；g = { x, near, moving, act, flip }，moving 时把 act、flip 交给 actor
   走是在真的地面上走，所以远处看着慢、近处看着快。地面单位：一个身高 = 5。 */
const { heading } = require('./space.js');
const PU = 5, WALK = 22, RUN = 32, TURN = 170, NEAR0 = .04;

function createMover(o) {
  const clock = o.clock || Date.now; let v = o.view, reduced = !!o.reduced;
  let p = { x: 0, near: 1, ...o.at }, job = null, vel = 0, lt = 0, look = { act: 'walkf', flip: false }, vt = -1e9;
  const k = n => Math.max(NEAR0, n);
  const F = () => 603 * Math.max(.72, v.h / 844);   // 镜头，和 run-ground/lens.js 一样
  const world = q => { const z = F() * PU / (v.tall * k(q.near)); return { x: q.x * v.w / 2 * z / F(), z }; };
  const ground = q => ({ x: q.x * F() / q.z / (v.w / 2), near: F() * PU / (v.tall * q.z) });
  const unit = () => PU * (v.foot - v.hor) / (9.6 * v.tall);   // 原型的一格合这里多少
  const face = (dx, dz, now) => { if (now - vt <= TURN) return; const n = heading(dx, -dz); if (n.act !== look.act || n.flip !== look.flip) { look = n; vt = now; } };
  function finish(ok) { const j = job; job = null; vel = 0; if (j) j.done(ok); }
  function to(q, x) {
    const v0 = vel, was = !!job; finish(false); if (was) vel = v0;
    const goal = { x: q.x == null ? p.x : q.x, near: q.near == null ? p.near : q.near };
    return new Promise(done => {
      if (reduced && !(x && x.land)) { p = goal; vel = 0; return done(true); }
      const a = world(p), b = world(goal), d = Math.hypot(b.x - a.x, b.z - a.z);
      const l = x && x.land ? x : null; if (l && l.home && d <= (was ? .4 : 1.6) * unit()) { vel = 0; return done(true); }
      job = { goal, b, done, l, max: Math.max(x && x.run ? RUN : WALK, d * .7) }; if (!was) lt = clock();
      if (d < .02) { p = goal; finish(true); } else face(b.x - a.x, b.z - a.z, clock());
    });
  }
  function tick(h, now) {
    const a = world(p), dx = job.b.x - a.x, dz = job.b.z - a.z, d = Math.hypot(dx, dz);
    const l = job.l, u = l ? unit() : 1, max = !l ? job.max : l.home ? Math.max(20 * u, d * 2.6) : (l.max || 24) * u; if (l && l.home && d <= .4 * u) return finish(true);
    vel += (Math.min(max, d * 3.4 + u) - vel) * (1 - Math.exp(-h * 7));
    const st = vel * h; if (d - st < .02) { p = job.goal; return finish(true); }
    p = ground({ x: a.x + dx / d * st, z: a.z + dz / d * st });
    if (l && d < (l.tol || 0) * u) return finish(true); face(dx, dz, now);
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
    /* 镜头在往前走的时候由 scene 带着走：挪到 q，这一趟不断；v 是接手时的快慢（地面单位） */
    carry(q, v, at) { p = { ...p, ...q }; lt = at; vel = (v || 0) * unit(); },
    get goal() { return job && job.goal; },
    setView(n) { v = n; if (job) job.b = world(job.goal); },
    setReduced(on) { reduced = !!on; if (reduced && job && !job.l) { p = job.goal; finish(true); } },
    get moving() { return !!job; }
  };
}
module.exports = { createMover };
