// 时钟。动画一律走它，不直接用 Date.now / setTimeout，检查时才能快进。
// clock = { now(), raf(fn) -> id, caf(id), wait(ms) -> Promise<到点 true，中途 free 是 false>, free() }
const DREW = new WeakSet(); // 画过一帧、没抛错的画布
const drew = (canvas) => !!canvas && DREW.has(canvas);
function build(now, raf, caf, canvas) {
  let dead = false;
  const live = new Set();
  const waiting = new Set();
  const clock = {
    now,
    raf(fn) {
      if (dead) return 0;
      const id = raf((t) => {
        if (!live.delete(id)) return; // 同一帧里刚取消的也不跑
        fn(t);
        if (canvas) DREW.add(canvas);
      });
      live.add(id);
      return id;
    },
    caf(id) {
      live.delete(id);
      caf(id);
    },
    wait(ms) {
      if (dead) return Promise.resolve(false);
      const end = now() + ms;
      return new Promise((resolve) => {
        waiting.add(resolve);
        const step = () => {
          if (now() < end) {
            clock.raf(step);
            return;
          }
          waiting.delete(resolve);
          resolve(true);
        };
        step();
      });
    },
    // 组件离开时调用：还没跑的帧全部作废
    free() {
      dead = true;
      live.forEach((id) => caf(id));
      live.clear();
      waiting.forEach((resolve) => resolve(false));
      waiting.clear();
    },
  };
  return clock;
}

// 真机：用画布自己的 requestAnimationFrame；没有画布时退回 16ms 定时器。later 用单个 setTimeout 等到点，不占帧
function canvasClock(canvas, timer) {
  if (canvas) DREW.delete(canvas); // 常驻节点不能拿上一题的帧报到
  const t0 = Date.now();
  const has = !timer && canvas && typeof canvas.requestAnimationFrame === 'function';
  const clk = build(
    () => Date.now() - t0,
    has ? (fn) => canvas.requestAnimationFrame(fn) : (fn) => setTimeout(fn, 16),
    has ? (id) => canvas.cancelAnimationFrame(id) : (id) => clearTimeout(id),
    canvas,
  );
  const laterIds = new Set();
  const baseFree = clk.free;
  clk.later = (ms, fn) => {
    const id = setTimeout(() => { laterIds.delete(id); fn(); }, Math.max(0, ms));
    laterIds.add(id);
    return () => { laterIds.delete(id); clearTimeout(id); };
  };
  clk.free = () => {
    laterIds.forEach((id) => clearTimeout(id));
    laterIds.clear();
    baseFree();
  };
  return clk;
}

// 检查和截图：adv(ms) 才往前走，一格 frame 毫秒
function fakeClock(frame = 16) {
  let t = 0;
  let seq = 0;
  let queue = [];
  const clock = build(
    () => t,
    (fn) => {
      seq += 1;
      queue.push({ id: seq, fn });
      return seq;
    },
    (id) => {
      queue = queue.filter((q) => q.id !== id);
    },
  );
  clock.adv = (ms) => {
    const end = t + ms;
    while (t < end) {
      t = Math.min(end, t + frame);
      const run = queue;
      queue = [];
      run.forEach((q) => q.fn(t));
    }
  };
  return clock;
}

module.exports = { canvasClock, fakeClock, drew };
