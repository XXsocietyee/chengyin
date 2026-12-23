// 一条时间线：过一会儿做、一段时间里慢慢做、点一下赶到下一个落点（什么都不跳过，只是快）。
// 钟从外面传：{now(), raf(fn), caf(id), wait(ms, fn)}（wait 可以没有）。检查里用假钟，可以快进。
function createLine(clock, reduced) {
  const waits = new Set(), moves = new Set();
  let raf = 0, rush = 0, dead = false, last = 0, onFrame = null;

  let nap = 0, busy = 0;
  // 只剩「等」的时候不用一格一格转：钟给了 wait 就一觉睡到最近的那一件
  const next = () => {
    if (dead || raf || (!waits.size && !moves.size)) return;
    if (!moves.size && clock.wait) { nap = 1; raf = clock.wait(Math.max(0, Math.min(...[...waits].map(w => w.at)) - clock.now()), frame); } else { nap = 0; raf = clock.raf(frame); }
  };
  const need = () => {
    if (busy) return;
    if (raf && nap) { clock.caf(raf); raf = 0; }
    if (!raf) { last = clock.now(); next(); }
  };
  function frame() {
    raf = 0;
    if (dead) return;
    busy = 1;
    const n = clock.now(), dt = Math.max(0, n - last);
    last = n;
    [...moves].forEach(m => {
      if (!moves.has(m)) return;
      m.t += dt * (rush && !m.idle ? 5 : 1);
      const u = Math.min(1, m.t / m.ms);
      m.f(u);
      if (u >= 1 && moves.delete(m) && m.done) m.done();
    });
    [...waits].sort((a, b) => a.at - b.at).forEach(w => { if (!dead && w.at <= n && waits.delete(w)) w.fn(); });
    busy = 0;
    if (onFrame) onFrame();
    next();
  }
  const api = {
    get rush() { return rush; },
    get busy() { return waits.size + moves.size; },
    frame(fn) { onFrame = fn; },
    /** idle：等玩家的那种等，减弱动态和快进都不缩短它 */
    later(ms, fn, idle) {
      const w = { at: clock.now() + (idle ? ms : reduced() ? Math.min(ms, 120) : rush ? Math.min(ms, 40) : ms), fn, idle };
      waits.add(w); need();
      return () => waits.delete(w);
    },
    tween(ms, f, done, idle) {
      if (reduced()) { f(1); if (done) done(); return () => {}; }
      const m = { t: 0, ms, f, done, idle };
      f(0); moves.add(m); need();
      return () => moves.delete(m);
    },
    hurry() {
      if (rush) return;
      rush = 1;
      const n = clock.now();
      [...waits].filter(w => !w.idle).sort((a, b) => a.at - b.at).forEach((w, i) => { w.at = Math.min(w.at, n + 16 + i * 22); });
      need();
    },
    calm() { rush = 0; },
    clear() { waits.clear(); moves.clear(); rush = 0; },
    free() { dead = true; waits.clear(); moves.clear(); if (raf) clock.caf(raf); raf = 0; },
  };
  return api;
}

module.exports = { createLine };
