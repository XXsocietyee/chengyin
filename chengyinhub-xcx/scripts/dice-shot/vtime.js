// 假的时间：Date、定时器、逐帧、CSS 动画和过渡都由 adv(ms) 往前推，图片没到齐就等着，所以每次截图一样。
// 在网页里跑。takeOver=true 时把整页的时间都换掉（给原型网页用）。
window.makeVTime = function makeVTime(takeOver) {
  'use strict';
  const real = { setTimeout: window.setTimeout.bind(window), raf: window.requestAnimationFrame.bind(window), Date: window.Date };
  const T0 = 1798000000000;
  let t = 0;
  let seq = 0;
  let timers = new Map();
  let frames = new Map();
  let pending = 0;
  let hooks = [];
  const fail = (e) => real.setTimeout(() => { throw e; }, 0);
  const guard = (fn, args) => { try { fn(...args); } catch (e) { fail(e); } };
  const macro = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  const paint = () => new Promise((r) => real.raf(() => real.raf(r)));
  const add = (every) => (fn, ms, ...args) => {
    if (typeof fn !== 'function') throw new Error('定时器要给函数');
    seq += 1;
    const d = Math.max(1, Number(ms) || 0);
    timers.set(seq, { at: t + d, every: every ? d : 0, fn, args });
    return seq;
  };
  class VDate extends real.Date {
    constructor(...a) { if (a.length) super(...a); else super(T0 + Math.floor(t)); }
    static now() { return T0 + Math.floor(t); }
  }
  const vt = {
    Date: VDate,
    now: () => t,
    setTimeout: add(false),
    setInterval: add(true),
    clear: (id) => { timers.delete(id); },
    raf: (fn) => { seq += 1; frames.set(seq, fn); return seq; },
    caf: (id) => { frames.delete(id); },
    hold() { pending += 1; let done = false; return () => { if (!done) { done = true; pending -= 1; } }; },
    onFrame: (fn) => { hooks.push(fn); return () => { hooks = hooks.filter((h) => h !== fn); }; },
    reset() { timers = new Map(); frames = new Map(); hooks = []; t = 0; },
    macro,
    paint,
    async settle() {
      for (let i = 0; i < 4; i += 1) { await macro(); await vt.arrive(); }
      hooks.forEach((h) => h(t));
      await macro();
      anims();
    },
    async arrive() {
      const from = real.Date.now();
      while (pending > 0) {
        if (real.Date.now() - from > 8000) { pending = 0; throw new Error('有图片 8 秒还没到'); }
        await new Promise((r) => real.setTimeout(r, 3));
      }
    },
    async adv(ms, frame = 16) {
      const end = t + ms;
      while (t < end) {
        const next = Math.min(end, t + frame);
        for (let n = 0; ; n += 1) {
          if (n > 5000) throw new Error('定时器停不下来');
          let id = 0;
          let hit = null;
          timers.forEach((x, k) => { if (x.at <= next && (!hit || x.at < hit.at)) { hit = x; id = k; } });
          if (!hit) break;
          t = Math.max(t, hit.at);
          if (hit.every) hit.at += hit.every; else timers.delete(id);
          guard(hit.fn, hit.args);
          await null;
        }
        t = next;
        const run = frames;
        frames = new Map();
        run.forEach((fn) => guard(fn, [t]));
        await macro();
        await vt.arrive();
        hooks.forEach((h) => h(t));
        await macro();
        if (anims()) await paint();
      }
    },
  };
  const seen = new WeakMap();
  // 把页面上的动画钉在假时间上；有动画走完时返回 true，好让 transitionend 发出来
  function anims() {
    let ended = false;
    document.getAnimations().forEach((a) => {
      let s = seen.get(a);
      if (!s) {
        if (a.playState !== 'running') return;
        a.pause();
        s = { from: t, last: t };
        seen.set(a, s);
        a.currentTime = 0;
        return;
      }
      if (s.done) return;
      if (a.animationName && a.effect && a.effect.target) {
        const st = getComputedStyle(a.effect.target, a.effect.pseudoElement || null).animationPlayState;
        if (/^paused(, paused)*$/.test(st)) { s.from += t - s.last; s.last = t; return; }
      }
      s.last = t;
      const stop = Number(a.effect.getComputedTiming().endTime);
      if (t - s.from >= stop) { s.done = true; a.finish(); ended = true; } else a.currentTime = t - s.from;
    });
    return ended;
  }
  if (takeOver) {
    window.Date = VDate;
    window.setTimeout = (fn, ...a) => vt.setTimeout(typeof fn === 'function' ? fn : new Function(fn), ...a);
    window.setInterval = vt.setInterval;
    window.clearTimeout = window.clearInterval = vt.clear;
    window.requestAnimationFrame = vt.raf;
    window.cancelAnimationFrame = vt.caf;
    performance.now = () => t;
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    const Real = window.Image;
    window.Image = function Image(...a) { // 只等脚本里 new 出来的图；页面上的 <img> 截图前再等
      const im = new Real(...a);
      let done = null;
      const end = () => { if (done) done(); done = null; };
      im.addEventListener('load', end); im.addEventListener('error', end);
      Object.defineProperty(im, 'src', { get: () => src.get.call(im), set(v) { end(); done = vt.hold(); src.set.call(im, v); } });
      return im;
    };
    window.Image.prototype = Real.prototype;
  }
  return vt;
};
