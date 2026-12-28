/* 所有定时都从这里走：页面隐藏就停住、回来接着数，离开时一次清干净。纯逻辑，时间和定时函数可以换掉（测试用）。
   const k = createClock();  k.after(ms, fn)  k.every(ms, fn) → 取消函数   k.wait(ms) → Promise（清掉时得到 false）
   k.pause()  k.resume()  k.clear()  k.size  k.now() 只算没停的时间 */
function createClock(o) {
  const now = (o && o.now) || Date.now, set = (o && o.set) || ((f, ms) => setTimeout(f, ms)), un = (o && o.clear) || (t => clearTimeout(t));
  const all = new Set(); let held = 0, base = 0;
  const time = () => (held || now()) - base;
  const arm = j => { const id = j.id = set(() => { if (held || j.id !== id || !all.has(j)) return; j.id = null; if (j.every) { j.at = time() + j.every; arm(j); } else all.delete(j); j.fn(); }, Math.max(0, j.at - time())); };
  const add = j => { all.add(j); if (!held) arm(j); return () => { if (j.id != null) un(j.id); j.id = null; all.delete(j); }; };
  return {
    now: time,
    after: (ms, fn) => add({ at: time() + ms, fn, id: null }),
    every: (ms, fn) => add({ at: time() + ms, every: ms, fn, id: null }),
    wait: ms => new Promise(go => { add({ at: time() + ms, fn: () => go(true), off: () => go(false), id: null }); }),
    pause() { if (held) return; held = now(); all.forEach(j => { if (j.id != null) un(j.id); j.id = null; }); },
    resume() { if (!held) return; base += now() - held; held = 0; all.forEach(arm); },
    clear() { const l = Array.from(all); all.clear(); l.forEach(j => { if (j.id != null) un(j.id); if (j.off) j.off(); }); },
    get size() { return all.size; }, get paused() { return !!held; }
  };
}
module.exports = { createClock };
