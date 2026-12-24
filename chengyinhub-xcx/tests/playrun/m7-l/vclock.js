/* 假时钟：开了以后 performance.now、Date.now、requestAnimationFrame、setTimeout 和所有 CSS 动画只按 V.step 走，两边才量得到同一毫秒 */
(() => {
  const real = { now: performance.now.bind(performance), date: Date.now, raf: requestAnimationFrame.bind(window), caf: cancelAnimationFrame.bind(window), st: setTimeout.bind(window), ct: clearTimeout.bind(window), si: setInterval.bind(window), ci: clearInterval.bind(window) };
  let on = false, t = 0, base = 0, dbase = 0, n = 1e6, q = new Map(), fr = new Map(), an = new Map();
  performance.now = () => (on ? base + t : real.now());
  Date.now = () => (on ? Math.floor(dbase + t) : real.date());
  window.requestAnimationFrame = (f) => { if (!on) return real.raf((x) => (on ? fr.set(++n, f) : f(x))); fr.set(++n, f); return n; };
  window.cancelAnimationFrame = (i) => { fr.delete(i); real.caf(i); };
  window.setTimeout = (f, ms, ...a) => { if (!on) return real.st(f, ms, ...a); q.set(++n, { at: t + Math.max(1, +ms || 0), f: () => f(...a) }); return n; };
  window.clearTimeout = (i) => { q.delete(i); real.ct(i); };
  window.setInterval = (f, ms, ...a) => { if (!on) return real.si(f, ms, ...a); const i = ++n, go = () => { q.set(i, { at: t + Math.max(1, ms), f: () => { go(); f(...a); } }); }; go(); return i; };
  window.clearInterval = (i) => { q.delete(i); real.ci(i); };
  const anims = () => { const live = document.getAnimations(); live.forEach((a) => { if (!an.has(a)) { an.set(a, t - (a.playState === 'finished' ? 1e6 : +a.currentTime || 0)); a.pause(); } }); an.forEach((s, a) => { const e = a.effect && a.effect.getComputedTiming().endTime; try { if (t - s >= e) { an.delete(a); a.finish(); } else a.currentTime = t - s; } catch (_) { an.delete(a); } }); };
  const tasks = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  window.V = {
    start() { base = real.now(); dbase = real.date(); t = 0; on = true; anims(); },
    get t() { return t; },
    async to(ms, d = 20) {
      while (t < ms - 1e-6) {
        t = Math.min(ms, t + d);
        for (let k = 0; k < 40; k++) { const due = [...q].filter((e) => e[1].at <= t + 1e-6).sort((a, b) => a[1].at - b[1].at); if (!due.length) break; due.forEach(([i, e]) => { if (q.get(i) === e) { q.delete(i); e.f(); } }); await tasks(); }
        const f = [...fr]; fr.clear(); f.forEach((e) => { try { e[1](base + t); } catch (x) { console.error(x); } });
        anims(); await tasks(); if (window.V.io) await new Promise((r) => real.raf(() => real.st(r, 0))); anims();
      }
    },
  };
})();
