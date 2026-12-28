// 一条连着走：护照出现 → 等「盖章」 → 盖章 → 停在盖章那一页，玩家自己翻，等「回到票夹」 → 就在停着的那一页合上、票升上来。只管走到哪了，画交给书，不碰 wx。
// 切后台就停在那一刻，回来接着走；减弱动态是短的那几步。每段多长只问书（book.ms）
const { createHand } = require('./hand.js');
const T = require('./times.js');
const { createStock } = require('./stock.js');
const { STEPS: COAT } = require('./calm.js');   // 停稳后分几格做衣服

const STAMP = '盖章', BACK = '回到票夹';
const STEPS = [['pass', STAMP], ['press', ''], ['tally', BACK], ['home', '']], SHORT = [['pass', ''], ['tally', BACK], ['home', '']], SEEN = [['tally', ''], ['home', '']]; // 减弱动态：直接是盖好的；看过的：停在那儿，手能翻，也能合上
const FRAME = 50;    // 卡了一下也最多往前走这么多毫秒
const QUIET = 320;   // 快进以后这么久里的第二下不算，免得连点把页翻走
const REST = 48, AWAY = 6000, DOZE = 30000;   // 停着没人碰过了这么久，桌面隔这么久才画一格：一直满速，手机放着也发烫；半分钟没人碰就停住，手一碰接着动
const NUDGE = 600, AGAIN = 4000; // 停在盖章那一页：过这么久纸角掀一下，再隔这么久掀一次；手一碰就不再掀
const DROP = T.tally.items; // 清点那一页的东西从第几毫秒落到第几毫秒，头一回翻到才落
const TITLE = 260;   // 照片落上去以前这么久，标题先出来

/* book BOOK.md 的那本；clock core/clock.js；at 从哪接着走 {i, t, clock, hold}，不给就从头；seen 看过的，不演，停在盖好章的那一页
   open 走到一半的书：合好就完，不去票夹
   tail() 盖章和清点中间有几个跨页，grow() 多了一个（只在 open 的时候叫）
   on.frame() 画出第一格了  on.button(字) 出、收按钮  on.title(字 | null)  on.wallet() 票夹那一页的标题和按钮该出来了  on.feel(名字)  on.sound(名字, 多响) 四声  on.done() 演完了，停在最后一格
   gate() 能回票夹了没有，不给就一直能；on.wait(真假) 停在封面上等着、放行了
   on.down() 手里那样贴回去了  on.page(i, 停稳了没有) 摊开的是第几个跨页，没有就不叫  on.hush() 停下来等人、手里没有纸  on.shut() 开始合上  on.time({name, from, to, worst}) 动的一段从第几毫秒到第几毫秒、最长一格 */
function createFilm({ book, clock, stiff, still, on, at, seen, gate, park, tail = () => 0, open = false }) {
  const sound = (what, k) => { if (on.sound) on.sound(what, k); };
  const steps = seen ? SEEN : still ? SHORT : STEPS, s = { i: 0, t: 0, clock: 0, hold: false, ...(seen ? { clock: T.from.home, hold: true } : null), ...at };
  const stock = createStock(book, () => { hand.touch(); fresh = true; }, tail, open), hand = createHand({ Z: book.Z, F: book.F, stiff, still, land: () => on.feel('snap'), turn: () => sound('turn', 1), out: () => press(), n: book.sheets || 0, m: tail(), ready: stock.ready });
  let raf = 0, last = 0, tick = 0, idle = false, fresh = false, off = false, over = false, shown = false, quiet = 0, held = false, btn = null, title, mark = null, page = '', touched = false, past = false, spent = false, idle0 = 0, fall = still ? Infinity : 0, up = null; const STAMPED = book.sheets || 0; // fall：清点的东西落到第几毫秒了，0 是还没翻到过

  // 手翻那一段没有自己的长短，停住就是
  const name = () => steps[s.i][0], long = () => (name() === 'tally' ? 0 : open && name() === 'home' ? (still ? book.ms.home / 2 : T.home.wait) : book.ms[name()]), rest = () => ({ at: hand.at, items: fall }), turning = () => s.hold && name() === 'tally';
  // 打点：一段动起来到停下。手翻也算一段
  const note = (now, gap) => { const what = over ? '' : turning() ? (hand.busy ? 'hand' : '') : s.hold ? '' : name(); if (mark && mark.name !== what) { on.time({ ...mark, to: Math.round(now) }); mark = null; } if (what && !mark) mark = { name: what, from: Math.round(now), worst: 0 }; else if (mark) mark.worst = Math.max(mark.worst, Math.round(gap)); };
  const say = (v) => { if (v !== btn) { btn = v; on.button(v); } };
  const head = () => {
    const v = name() === 'home' || (name() === 'pass' && !still && s.t < T.pass.rest[0] - TITLE) ? null : (name() === 'tally' && hand.at === hand.end && book.title && book.title(fall)) || '';
    if (v !== title) { title = v; on.title(v); }
  };
  const feel = (a, b) => ((book.cues || {})[name()] || []).forEach(([ms, what]) => { if (ms > a && ms <= b) on.feel(what); });
  // 四声：落桌、每一张掀起来、章碰到纸、封面合到底。减弱动态没有过程，一出来就是盖好的那一声
  const HIT = (((book.cues || {}).press || []).find(([, what]) => what === 'slam') || [T.press.hit])[0], N = Math.min(T.pass.flip.length, book.sheets || 0);
  const NOISE = still ? { pass: [[0, 'stamp', 1]], home: [[0, 'shut', 1]] } : { pass: [[T.pass.land, 'land', 1], [T.pass.cover[0], 'turn', .8], ...T.pass.flip.slice(T.pass.flip.length - N).map(([ms]) => [ms, 'turn', .45])], press: [[HIT, 'stamp', 1]], home: [[T.home.shut, 'shut', 1]] };
  const noise = (a, b) => (NOISE[name()] || []).forEach(([ms, what, k]) => { if (ms > a && ms <= b) sound(what, k); });
  const stop = () => (still ? 0 : T.home.wait), shut = () => name() === 'home' && s.t <= stop() && !!gate && !gate();
  const wait = (v) => { if (v !== held) { held = v; if (on.wait) on.wait(v); } };
  // 往前走 ms：到了要按的地方停住，没有按钮的接着下一段
  function walk(ms) {
    s.clock += ms; if (s.hold) return;
    let left = ms;
    while (left >= 0) {
      const far = shut(), to = Math.min(far ? stop() : long(), s.t + left); feel(s.t || -1, to); noise(s.t || -1, to); left -= to - s.t; s.t = to;
      if (far && s.t >= stop()) { wait(true); return; }
      wait(false);
      if (s.t < long()) return;
      if (steps[s.i][1]) { s.hold = true; return; }
      if (s.i === steps.length - 1) { over = true; return; }
      s.i += 1; s.t = 0; if (left <= 0) left = 0;
    }
  }
  // 前面那几页只在停着的时候备：等盖章、等着翻。在演、手里拿着纸都不备
  const calm = () => !off && !up && s.hold && !hand.busy && !hand.held, keep = () => { if (!calm()) return; if (turning()) stock.tick(hand.at, hand.side); else stock.tick(STAMPED, 1, 2); if (on.hush) on.hush(); };
  function draw() { if (turning()) book.shot({ ...hand.pose(), clock: s.clock, items: fall }); else if (name() === 'home') book.scene('home', s.t, s.clock, rest()); else book.scene(name(), s.t, s.clock); }
  const falling = () => fall > 0 && fall < Infinity;
  // 停着的时候：头一回停在清点那一页，东西才落；停在盖章那一页没人碰，纸角掀一下
  function look(ms) {
    if (!spent) { spent = true; if (book.spent) book.spent(); }
    if (hand.at > STAMPED) past = true;
    if (fall ? falling() : hand.at === hand.end && !hand.busy) { fall = Math.max(fall, DROP[0]) + ms; if (fall > book.ms.tally) { fall = Infinity; hand.touch(); fresh = true; } }
    if (touched || still || hand.at !== STAMPED || hand.busy) { if (!hand.busy) idle0 = 0; return; }
    idle0 += ms; if (idle0 >= NUDGE && hand.peek()) idle0 = NUDGE - AGAIN;
  }
  // 停着等人：书没动，交给 calm.js，每格画；手一碰、一往下走，当格照原样画
  const resting = () => !!book.calm && !still && shown && s.hold && !(turning() && (hand.busy || falling()));
  // 合好后等分包时，桌面低频更新。每帧仍可立即放行，减弱动态只画停住的那一格。
  let lastHeld = null, lastRest = 0, calmed = 0;
  // 没人看着的时候用定时器歇，不能每格都向画布要：光是要，整页就跟着每格重铺一遍（12-28 真机，放着占近三个核）
  let nap = 0; const later = clock.later || setTimeout, unlater = clock.unlater || clearTimeout;
  const wake = () => { const was = nap; if (nap) unlater(nap); nap = 0; if (was || calmed >= DOZE) { calmed = 0; if (!raf && !off) { last = clock.now(); raf = clock.raf(frame); } } };
  function frame() {
    raf = 0; if (off) return;
    const now = clock.now(), gap = now - last, ms = Math.min(FRAME, gap); last = now; tick += 1;
    if (up) { const { h, then } = up; if (!h.frame(gap)) { up = null; hand.touch(); idle = !!book.calm; fresh = true; if (then) then(); if (on.down) on.down(); } raf = clock.raf(frame); return; } // 手里拿着一样：书停着，归 hold.js 画
    walk(shown ? ms : 0);
    if (held && lastHeld !== null && (still || now - lastHeld < 80)) {
      if (!park || !park()) raf = clock.raf(frame);
      return;
    }
    lastHeld = held ? now : null;
    if (turning()) look(ms);
    const go = turning() ? hand.frame(ms) || falling() : !s.hold || still || tick % 3 === 0 || !shown; // 停着等的时候只有桌面在动
    if (resting()) { if (fresh) { book.calm(null); idle = fresh = false; calmed = 0; } if (!idle) calmed = 0; if (calmed < AWAY || now - lastRest >= REST - 20) { book.calm(draw, s.clock); calmed += now - lastRest > REST * 4 ? 0 : now - lastRest; lastRest = now; } idle = true; } else if (go || !shown) { if (idle) book.calm(null); idle = false; draw(); }   // fresh：有一页刚换上，重新抄
    if (shown) book.pace(gap); else { shown = true; on.frame(); }
    keep(); note(now, gap);
    const p = ['tally', 'home'].includes(name()) ? hand.at : STAMPED, set = turning() && !hand.busy && !hand.held; if (`${p}${set}` !== page) { page = `${p}${set}`; if (on.page) on.page(p, set); }
    head(); say(s.hold ? steps[s.i][1] : '');
    if (!open && name() === 'home' && s.t >= (still ? long() / 2 : T.home.side[0])) on.wallet();
    if (over) { off = true; on.done(); return; }
    // 减弱动态或等待手动重试时由 road 更新唤醒，不在静止的封面上空转。
    if (!held || !park || !park()) {
      if (!idle || calmed < AWAY) raf = clock.raf(frame);
      else if (calmed < DOZE) nap = later(() => { nap = 0; if (!raf && !off) raf = clock.raf(frame); }, REST - 16);
    }
  }
  const run = () => { if (raf || nap || off) return; last = clock.now(); raf = clock.raf(frame); };
  const next = () => { s.hold = false; s.i += 1; s.t = 0; say(''); if (name() === 'home' && on.shut) on.shut(); };
  // 按钮，或者停在最后一页还往上划。连点只算一下。看过的那本由外面的返回来叫
  function press() { if (!s.hold || off) return; wake(); if (up) { up.then = press; up.h.close(); return; } if (name() !== 'tally') { next(); return; } touched = true; hand.leave(() => { if (s.hold) next(); }); }

  return {
    run,
    // 切后台：停在这一刻，手里的放下
    // 拿起一样来看：h 是 hold.js 的。停稳了才行。book() 把那一样揭走以后的书画一格
    get idle() { return !off && !up && turning() && hand.still && !falling(); },
    hold(make, id) { wake(); if (book.calm) book.calm(null); up = { h: make(() => book.shot({ ...hand.pose(), clock: s.clock, items: fall, hide: id })), then: null }; }, get holding() { return up && up.h; },
    pause() { hand.up(0, 0, true); if (nap) unlater(nap); nap = 0; if (raf) clock.caf(raf); raf = 0; },
    press,
    // 路线卡到了还能不能插进书里：盖章那一页还没翻过去、手里没拿着纸
    get open() { return !off && name() !== 'home' && hand.at <= STAMPED && !hand.busy && !hand.held && !past; },
    grow() { hand.grow(); fresh = true; wake(); },
    // 点画面：还在演就跳到下一个要按的地方，等着按的时候点别处不算
    tap() { if (s.hold || held || off || !shown) return false; const to = steps.findIndex((q, i) => i >= s.i && (q[1] || i === steps.length - 1)); s.i = to; s.t = 0; s.t = shut() ? stop() : Math.max(0, long() - .4); quiet = clock.now() + QUIET; return true; },
    down(x, y, t) { wake(); if (!up && turning() && clock.now() > quiet) { touched = true; hand.down(x, y, t); } },
    move(x, y, t) { hand.move(x, y, t); },
    up(y, t, cut) { hand.up(y, t, cut); },
    // 现在走到哪了，显卡丢了重备一本从这里接
    get place() { return { ...s }; },
    hand, stock,
    get calm() { return calm(); },
    off() { off = true; if (nap) unlater(nap); nap = 0; if (up) up.h.end(); up = null; stock.off(); if (raf) clock.caf(raf); raf = 0; },
  };
}

// 结局停着的时候先把每一段各画一格：着色器头一回真用上，显卡才现编，留到点下去就是卡住不动的那一下。最后画在屏上的是第一格，点了马上能露。
// rest() 让一帧，回 false 就是等不得了、不画了。回画完了没有。seen：看过的，只画停着的那几格
const WARM = [['pass', 0], ['pass', 900], ['pass', 1900], ['pass', 2900], ['pass', 4500], ['press', 300], ['press', 620], ['tally', 800], ['tally', 2400], ['home', 220], ['home', 700], ['home', 1240], ['home', 1900]];
async function warm(book, rest, seen) {
  for (const [name, t] of seen ? WARM.filter(([n]) => n === 'tally') : WARM) { if (!await rest()) return false; book.scene(name, t); }
  const end = () => book.scene('pass', book.ms.pass); if (book.calm) for (let i = 0; i < COAT + 3; i += 1) { if (!await rest()) { book.calm(null); return false; } book.calm(end, i * 16); } if (book.calm) book.calm(null);
  if (!await rest()) return false; book.scene('pass', 0); return true;
}

module.exports = { warm, createFilm, STAMP, BACK };
