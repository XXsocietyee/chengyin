// 一条时间线：过一会儿做、一段时间里慢慢做、点一下赶到下一个落点（什么都不跳过，只是快）。
// 钟从外面传：{now(), raf(fn), caf(id)}。检查里用假钟，可以快进。
function createLine(clock, reduced) {
  const waits = new Set(), moves = new Set();
  let raf = 0, rush = 0, dead = false, at = null, onFrame = null;

  let busy = 0;
  const next = () => { if (!dead && !raf && (waits.size || moves.size)) raf = clock.raf(frame); };
  const need = () => { if (!busy && !raf) next(); };
  const now = () => (at === null ? clock.now() : at);      // 正在做一件到点的事：接着排的从它该做的那一刻算，不从这一格算，不然每接一次就晚一格
  function frame() {
    raf = 0;
    if (dead) return;
    busy = 1;
    const n = clock.now();
    for (let i = 0; i < 500 && !dead; i++) {
      let w = null;
      waits.forEach(q => { if (q.at <= n && (!w || q.at < w.at)) w = q; });
      if (!w) break;
      waits.delete(w); at = Math.max(w.at, n - 50);
      try { w.fn(); } finally { at = null; }
    }
    [...moves].forEach(m => {
      if (!moves.has(m)) return;
      m.t += Math.max(0, n - m.at) * (rush && !m.idle ? 5 : 1); m.at = n;
      const u = Math.min(1, m.t / m.ms);
      m.f(u);
      if (u >= 1 && moves.delete(m) && m.done) m.done();
    });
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
      const w = { at: now() + (idle ? ms : reduced() ? Math.min(ms, 120) : rush ? Math.min(ms, 40) : ms), fn, idle };
      waits.add(w); need();
      return () => waits.delete(w);
    },
    tween(ms, f, done, idle) {
      if (reduced()) { f(1); if (done) done(); return () => {}; }
      const m = { t: 0, at: now(), ms, f, done, idle };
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
