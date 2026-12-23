// 假钟：想走多快走多快，和真时间无关
function fakeClock() {
  let now = 1000, id = 1; const q = new Map();
  const put = (ms, fn) => { const i = id++; q.set(i, { at: now + ms, fn }); return i; };
  return {
    now: () => now, raf: fn => put(16, fn), wait: put, caf: i => q.delete(i), size: () => q.size,
    run(ms) {
      const end = now + ms;
      for (;;) {
        let k = 0, m = null;
        q.forEach((v, i) => { if (v.at <= end && (!m || v.at < m.at)) { m = v; k = i; } });
        if (!m) break;
        q.delete(k); now = Math.max(now, m.at); m.fn();
      }
      now = end;
    },
  };
}
module.exports = { fakeClock };
