/* 能换下家的钟。显卡丢了要换一块新画布，动画帧是挂在画布上的：换的时候把还没跑的帧搬过去，时间接着走，谁都不会停在半路。
   first、next 都是 core/clock.js 的样子。 */
'use strict';
function relay(first) {
  let c = first, off = 0, n = 0, dead = false; const live = new Map();
  const put = (k, f) => { live.set(k, [f, c.raf(() => { live.delete(k); f(); })]); };
  return {
    now: () => c.now() + off,
    raf(f) { if (dead) return 0; const k = ++n; put(k, f); return k; },
    caf(k) { const q = live.get(k); if (q) { c.caf(q[1]); live.delete(k); } },
    use(next) { const old = c, t = c.now() + off, all = [...live]; all.forEach(([, q]) => old.caf(q[1])); c = next; off = t - c.now(); all.forEach(([k, q]) => put(k, q[0])); old.free(); },
    free() { dead = true; live.clear(); c.free(); }, get size() { return live.size; }
  };
}
module.exports = { relay };
