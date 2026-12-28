// 题里的一帧一帧。底层是 playrun/core/clock.js（毫秒），这里按原型换成秒，并把一帧里要跑的都收在一起。
const { canvasClock, fakeClock } = require('../../core/clock.js');

const STEP = 0.0165; // 原型 JN.adv 一格多长

// Clock({ clock })          用现成的底座时钟，截图时给 env.clock
// Clock({ canvas })         真机，用这块画布自己的帧
// Clock({ raf, now })       自己给，now 回毫秒
// Clock()                   假时钟，只有 adv 才走
function Clock(opts) {
  const o = opts || {};
  let base = o.clock;
  let own = false;
  if (!base && o.canvas) base = canvasClock(o.canvas);
  if (!base && o.raf && o.now) base = o;
  if (!base) {
    base = fakeClock(STEP * 1000);
    own = true;
  }

  let loop = [];
  let timers = [];
  let queued = false;
  let waitCancel = null;
  let dead = false;
  let last = 0;
  const now = () => base.now() / 1000;

  function dropWait() {
    if (waitCancel) { waitCancel(); waitCancel = null; }
  }

  function ask() {
    if (dead) return;
    if (loop.length) {
      dropWait();
      if (queued) return;
      queued = true;
      base.raf(tick);
      return;
    }
    if (!timers.length) { dropWait(); return; }
    if (queued) return;
    if (typeof base.later === 'function') {
      dropWait();
      const earliest = Math.min(...timers.map((t) => t.at));
      const ms = Math.max(0, (earliest - now()) * 1000);
      waitCancel = base.later(ms, () => { waitCancel = null; tick(); });
      return;
    }
    queued = true;
    base.raf(tick);
  }

  function tick() {
    queued = false;
    if (dead) return;
    const T = now();
    const dt = Math.min(0.05, Math.max(0.001, T - last));
    last = T;
    const due = timers.filter((t) => T >= t.at - 1e-6);
    if (due.length) {
      timers = timers.filter((t) => !due.includes(t));
      due.sort((a, b) => a.at - b.at).forEach((t) => !dead && !t.off && t.fn());
    }
    loop.slice().forEach((fn) => {
      if (dead || !loop.includes(fn)) return;
      if (!fn(dt, T)) loop = loop.filter((f) => f !== fn);
    });
    if (loop.length || timers.length) ask();
  }

  function wake() {
    if (!queued) last = now();
    ask();
  }

  return {
    reduced: !!o.reduced,
    now,
    // fn(dt 秒, 现在 秒)，返回 true 就继续。同一个 fn 重复 kick 只算一个
    kick(fn) {
      if (dead) return;
      if (fn && !loop.includes(fn)) loop.push(fn);
      wake();
    },
    // sec 秒后做一次。返回的函数用来取消
    after(sec, fn) {
      const t = { at: now() + sec, fn, off: false };
      if (!dead) {
        timers.push(t);
        wake();
      }
      return () => {
        t.off = true;
        timers = timers.filter((q) => q !== t);
      };
    },
    // 离开时调用：还没跑的全部作废，之后 kick 也不再动
    stop() {
      dead = true;
      dropWait();
      loop = [];
      timers = [];
      if (base !== o.clock && base.free) base.free();
    },
    // 只有假时钟能用：往前走 sec 秒，每次结果一样
    adv(sec) {
      if (!base.adv) throw new Error('真时钟不能快进');
      if (!own) return base.adv(sec * 1000);
      for (let i = Math.round(sec / STEP); i > 0; i -= 1) base.adv(STEP * 1000);
      return undefined;
    },
  };
}

module.exports = { Clock, STEP };
