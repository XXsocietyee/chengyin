// 一条连着走：护照出现 → 等「盖章」 → 盖章 → 再翻、落东西 → 等「回到票夹」（能用手翻）→ 合上、票升上来。只管走到哪了，画交给书，不碰 wx。
// 切后台就停在那一刻，回来接着走；减弱动态是短的那几步。每段多长只问书（book.ms）
const { createHand } = require('./hand.js');
const T = require('./times.js');
const { createStock } = require('./stock.js');

const STAMP = '盖章', BACK = '回到票夹';
const STEPS = [['pass', STAMP], ['press', ''], ['tally', BACK], ['home', '']], SHORT = [['pass', ''], ['tally', BACK], ['home', '']], SEEN = [['tally', '']]; // 减弱动态：直接是盖好的；看过的：一直停在那儿，手能翻
const FRAME = 50;    // 卡了一下也最多往前走这么多毫秒
const QUIET = 320;   // 快进以后这么久里的第二下不算，免得连点把页翻走
const TITLE = 260;   // 照片落上去以前这么久，标题先出来

/* book BOOK.md 的那本；clock core/clock.js；at 从哪接着走 {i, t, clock, hold}，不给就从头；seen 看过的，不演，停在盖好章的那一页
   on.frame() 画出第一格了  on.button(字) 出、收按钮  on.title(字 | null)  on.wallet() 票夹那一页的标题和按钮该出来了  on.feel(名字)  on.done() 演完了，停在最后一格
   on.page(i) 摊开的是第几个跨页，没有就不叫  on.time({name, from, to, worst}) 动的一段从第几毫秒到第几毫秒、最长一格 */
function createFilm({ book, clock, stiff, still, on, at, seen }) {
  const steps = seen ? SEEN : still ? SHORT : STEPS, s = { i: 0, t: 0, clock: 0, hold: false, ...(seen ? { t: book.ms.tally, clock: T.from.home, hold: true } : null), ...at };
  const stock = createStock(book, () => hand.touch()), hand = createHand({ Z: book.Z, F: book.F, stiff, still, first: seen, land: () => on.feel('snap'), n: book.sheets || 0, ready: stock.ready });
  let raf = 0, last = 0, tick = 0, off = false, over = false, shown = false, quiet = 0, btn = null, title, mark = null, page = null;

  const name = () => steps[s.i][0], long = () => book.ms[name()], turning = () => s.hold && name() === 'tally';
  // 打点：一段动起来到停下。手翻也算一段
  const note = (now, gap) => { const what = over ? '' : turning() ? (hand.busy ? 'hand' : '') : s.hold ? '' : name(); if (mark && mark.name !== what) { on.time({ ...mark, to: Math.round(now) }); mark = null; } if (what && !mark) mark = { name: what, from: Math.round(now), worst: 0 }; else if (mark) mark.worst = Math.max(mark.worst, Math.round(gap)); };
  const say = (v) => { if (v !== btn) { btn = v; on.button(v); } };
  const head = () => {
    const v = name() === 'home' || (name() === 'pass' && !still && s.t < T.pass.rest[0] - TITLE) ? null : (name() === 'tally' && book.title && book.title(s.hold ? long() : s.t)) || '';
    if (v !== title) { title = v; on.title(v); }
  };
  const feel = (a, b) => ((book.cues || {})[name()] || []).forEach(([ms, what]) => { if (ms > a && ms <= b) on.feel(what); });
  // 往前走 ms：到了要按的地方停住，没有按钮的接着下一段
  function walk(ms) {
    s.clock += ms; if (s.hold) return;
    let left = ms;
    while (left >= 0) {
      const to = Math.min(long(), s.t + left); feel(s.t || -1, to); left -= to - s.t; s.t = to;
      if (s.t < long()) return;
      if (steps[s.i][1]) { s.hold = true; return; }
      if (s.i === steps.length - 1) { over = true; return; }
      s.i += 1; s.t = 0; if (left <= 0) left = 0;
    }
  }
  // 前面那几页只在停着的时候备：等盖章、等着翻。在演、手里拿着纸都不备
  const calm = () => !off && s.hold && !hand.busy && !hand.held, keep = () => { if (!calm()) return; if (turning()) stock.tick(hand.at, hand.side); else stock.tick(book.sheets || 0, -1); };
  function draw() { if (turning()) book.shot({ ...hand.pose(), clock: s.clock }); else book.scene(name(), s.t, s.clock); }
  function frame() {
    raf = 0; if (off) return;
    const now = clock.now(), gap = now - last, ms = Math.min(FRAME, gap); last = now; tick += 1;
    walk(shown ? ms : 0);
    if (turning() ? hand.frame(ms) : !s.hold || still || tick % 3 === 0 || !shown) draw(); // 停着等的时候只有桌面在动，三帧画一次
    if (shown) book.pace(gap); else { shown = true; on.frame(); }
    keep(); note(now, gap);
    const p = turning() ? hand.at : (book.sheets || 0) + (['tally', 'home'].includes(name()) ? 1 : 0); if (p !== page) { page = p; if (on.page) on.page(p); }
    head(); say(s.hold ? steps[s.i][1] : '');
    if (name() === 'home' && s.t >= (still ? long() / 2 : T.home.side[0])) on.wallet();
    if (over) { off = true; on.done(); return; }
    raf = clock.raf(frame);
  }
  const run = () => { if (raf || off) return; last = clock.now(); raf = clock.raf(frame); };
  const next = () => { s.hold = false; s.i += 1; s.t = 0; say(''); };

  return {
    run,
    // 切后台：停在这一刻，手里的放下
    pause() { hand.up(0, 0, true); if (raf) clock.caf(raf); raf = 0; },
    // 按钮。连点只算一下
    press() { if (!s.hold || off) return; if (name() !== 'tally') { next(); return; } hand.leave(() => { if (s.hold) next(); }); },
    // 点画面：还在演就跳到下一个要按的地方，等着按的时候点别处不算
    tap() { if (s.hold || off || !shown) return false; const to = steps.findIndex((q, i) => i >= s.i && (q[1] || i === steps.length - 1)); s.i = to; s.t = Math.max(0, long() - .4); quiet = clock.now() + QUIET; return true; },
    down(x, y, t) { if (turning() && clock.now() > quiet) hand.down(x, y, t); },
    move(x, y, t) { hand.move(x, y, t); },
    up(y, t, cut) { hand.up(y, t, cut); },
    // 现在走到哪了，显卡丢了重备一本从这里接
    get place() { return { ...s }; },
    hand, stock,
    get calm() { return calm(); },
    off() { off = true; stock.off(); if (raf) clock.caf(raf); raf = 0; },
  };
}

module.exports = { createFilm, STAMP, BACK };
