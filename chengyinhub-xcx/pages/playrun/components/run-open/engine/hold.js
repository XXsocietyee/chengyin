// 能停的钟：切到后台就停在那一刻，回来接着走，动画不会一下子跳完。clock 是 core/clock.js 给的。
function hold(clock) {
  const live = new Map();
  let lost = 0, at = null, n = 0, dead = false;
  const now = () => (at === null ? clock.now() : at) - lost;
  const arm = (id, fn) => { const q = { fn, id: 0 }; live.set(id, q); if (at === null) q.id = clock.raf(() => { live.delete(id); fn(now()); }); };
  return {
    now,
    raf(fn) { if (dead) return 0; n += 1; arm(n, fn); return n; },
    caf(id) { const q = live.get(id); if (!q) return; live.delete(id); if (q.id) clock.caf(q.id); },
    pause() { if (at !== null || dead) return; at = clock.now(); live.forEach(q => { if (q.id) clock.caf(q.id); q.id = 0; }); },
    resume() { if (at === null || dead) return; lost += clock.now() - at; at = null; [...live].forEach(([id, q]) => arm(id, q.fn)); },
    free() { dead = true; live.clear(); clock.free(); },
  };
}
module.exports = { hold };
