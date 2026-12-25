'use strict';
// 手和状态。手感、节奏、数值照搬原型 kinds/choice/kind.js；对错只听外面给的回执。
// 往下推，上面的一句句压扁；往上推，下面的压扁；往回拉就展开。压到只剩一句再松手，重量落在它身上。
const { layout, roomy } = require('./type.js');
const { land, breath, demos } = require('../../q-kit/still.js');

const FLAT = 11;        // 压扁以后剩多高
const EDGE = 16;        // 两头的废层多高
const MOST = 6;
const SPRING = { paper: [110, 20], cyber: [620, 47] };
const FALL = [676, 52];   // 松手压到底：一次到位，不回弹
const WIN_SEC = { paper: 1.35, cyber: 1.0 };
const WIN_MORE = 0.45;  // 亮透以后再停这么久才收
const HOLD_SEC = 0.62;  // 顶着重量至少这么久才揭晓
const LATE = 0.05;      // 外壳装上题比原型晚三帧，从这一秒接着数，摊开那一下和原型同一刻
const SNAP_SEC = 0.2;   // 收场前这么早就不再变样了，先去存成品图：存图要两三帧，等演完再存就比原型晚
const AGAIN_SEC = 3;
const TIP = { first: 2, again: 4, sec: 1.2, most: 2, back: 0.25, deep: 0.55 };   // 还没选成：手停多久示范、隔多久再来、一次多长、最多几次、手碰上来多久亮回、往里压几句

const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * o = { options:[{id,label}], judge, mat, W, top, bottom, measure, reduced, quick, dice, free(),
 *       answer(i), settle({ok,i}), feel(name), mark(i, text) }
 */
function createModel(o) {
  const mat = SPRING[o.mat] ? o.mat : 'paper';
  const still = !!o.reduced;
  const quick = !!o.quick;       // 没有画布的普通列表：没有东西要演，回执一到就算完
  const opts = o.options.slice(0, MOST);
  const avail = o.bottom - o.top - EDGE * 2;
  const base = layout(opts.map((q) => q.label), avail, o.W, o.measure, o.judge !== false);
  const plan = (o.dice === true && !quick && roomy(opts.map((q) => q.label), avail, o.W, o.measure, base)) || base;
  const n = opts.length;
  const grow = plan.grow != null ? plan.grow : Math.max(0, Math.min(avail - plan.sum, plan.sum * 0.42));
  const g = {
    mat, n, plan, FLAT, EDGE,
    mid: plan.rows.every((q) => q.lines.length < 3 && q.w < 220 && q.lines[0].big),   // 都是短词：居中
    a: { t: 0, x: still ? 0 : n * 0.5, v: 0, n: 0 },    // 上面压掉几句：t 要去的，x 现在的
    b: { t: 0, x: still ? 0 : n * 0.5, v: 0, n: 0 },    // 下面压掉几句
    intro: !still, shown: still ? 1 : 0, breath: 0, glow: 0, dust: 0, spill: 0, stretch: 1, press: 0,
    state: '', sel: null, over: false,
  };
  let y = o.top + EDGE + (avail - plan.sum - grow) * 0.55;
  g.rows = plan.rows.map((q, i) => {
    const H = q.need + grow * q.need / plan.sum;
    const r = { i, id: opts[i].id, lines: q.lines, w: q.w, h: q.h, H, y0: y, cy: y + H / 2, fail: 0, win: 0, k: 1, s: 0, y: 0 };
    y += H;
    return r;
  });
  const fingers = {};
  let t0 = null;
  let tj = 0;
  let nudge = null;
  let tapped = { i: -1, at: -9 };
  let verdict = null;
  let now = 0;
  let wantDemo = false;
  const shows = demos();
  // 压给他看：开着掷骰的才有。点一下没选成不算会了，手停了重新数；交过就不再出
  const H = { able: !!o.dice && !quick, n: 0, end: -99, idle: 0, on: null, back: -1, from: 0, lit: 0 };

  const height = (q) => (FLAT + (q.H - FLAT) * (1 - q.s)) * q.k;
  const busy = () => g.over || !!g.state;
  const handsOn = () => Object.keys(fingers).length > 0;

  // 每一句压扁多少、现在在哪。没压的留在原处，压扁的往它身上靠
  function place() {
    let a = g.a.x;
    let b = g.b.x;
    if (g.intro) b = 0;
    else {
      a = Math.max(0, Math.min(n - 1, a));
      b = Math.max(0, Math.min(n - 1, b));
      const extra = a + b - (n - 1);
      if (extra > 0) { a = Math.max(0, a - extra / 2); b = Math.max(0, b - extra / 2); }
    }
    g.rows.forEach((q, i) => { q.s = g.intro ? cl(a / (n * 0.5)) : Math.max(cl(a - i), cl(b - (n - 1 - i))); });
    const at = g.intro ? Math.floor(n / 2) : Math.min(n - 1, Math.ceil(a - 1e-4));
    const m = g.rows[at];
    let top = m.y0;
    if (g.intro) {
      const last = g.rows[n - 1];
      const sum = (list) => list.reduce((s, q) => s + height(q), 0);
      top = (g.rows[0].y0 + last.y0 + last.H) / 2 - sum(g.rows) / 2 + sum(g.rows.slice(0, at));
    } else if (m.k !== 1) top += (m.H - height(m)) / 2;
    let c = top;
    for (let i = at - 1; i >= 0; i -= 1) { c -= height(g.rows[i]); g.rows[i].y = c; }
    c = top;
    for (let i = at; i < n; i += 1) { g.rows[i].y = c; c += height(g.rows[i]); }
    const open = g.rows.filter((q) => q.s < 0.5);
    g.one = open.length === 1 ? open[0] : null;
    g.y0 = g.rows[0].y - EDGE;
    g.y1 = c + EDGE;
    const up = g.rows[Math.min(n - 1, Math.floor(a + 0.5))];
    const low = g.rows[Math.max(0, n - 1 - Math.floor(b + 0.5))];
    g.jaw = [up.y, low.y + height(low)];
    g.press = g.intro ? 0 : cl((a + b) / (n - 1));
  }

  // 手走了多远 → 压掉几句。每一句先顶一下再让开
  const full = (j, i) => g.rows[j === g.a ? i : n - 1 - i].H - FLAT;
  function toCount(j, dist) {
    let d = dist;
    let v = 0;
    for (let i = 0; i < n - 1; i += 1) {
      const h = full(j, i);
      if (d < h) { const u = Math.max(0, d / h); return v + u * 0.45 + u * u * (3 - 2 * u) * 0.55; }
      v += 1;
      d -= h;
    }
    return v;
  }
  function toDist(j, v) { let d = 0; for (let i = 0; i < Math.floor(v); i += 1) d += full(j, i); return d; }

  const tidy = () => (o.now ? Math.max(now, o.now()) : now);   // 停着时不走帧，钟是旧的
  /** 收：压下去的那截交给弹簧弹回来，暗下去的慢慢亮回 */
  function hide() { if (H.on && H.back < 0) { H.back = tidy(); H.from = H.lit; } }
  function dim(v) { H.lit = v; g.rows.forEach((q) => { q.dim = H.on && q !== H.on.keep ? v : 0; }); }
  const waiting = () => H.able && !g.intro && !busy() && !handsOn() && !H.on && H.n < TIP.most;
  const due = () => (waiting() ? Math.max(H.idle + TIP.first, H.end + TIP.again) : 0);
  // 留下的是刚点过的那句，没点过就取中间；从上面往下压，留的是最上面那句才从下面往上
  function tip(at) {
    if (!H.on) {
      if (!waiting()) return false;
      if (o.free && !o.free()) { H.idle = at; return false; }
      if (at < due() - 1e-6) return false;
      const lo = Math.round(g.a.t);
      const hi = n - 1 - Math.round(g.b.t);
      if (hi <= lo) return false;
      const i = tapped.i >= lo && tapped.i <= hi ? tapped.i : Math.floor((lo + hi + 1) / 2);
      H.n += 1; H.back = -1;
      H.on = { keep: g.rows[i], j: i > lo ? g.a : g.b, at };
    }
    const u = at - H.on.at;
    const b = H.back < 0 ? 0 : (at - H.back) / TIP.back;
    if (u >= TIP.sec || b >= 1) {
      dim(0);
      if (H.back < 0) { H.on.j.x = H.on.j.t; H.end = at; }   // 手碰上来收的，从松手重新数
      H.on = null;
      return true;
    }
    if (H.back >= 0) { dim(H.from * (1 - smooth(0, 1, b))); return true; }
    const w = smooth(0, 0.5, u) * (1 - smooth(0.72, TIP.sec, u));
    dim(w);
    if (!still) { H.on.j.x = H.on.j.t + TIP.deep * w; H.on.j.v = 0; }
    return true;
  }

  function wake() {
    if (g.intro) { g.intro = false; g.shown = 1; g.a.x = 0; g.b.x = 0; g.a.v = 0; g.b.v = 0; }
    nudge = null;
    wantDemo = false;
    shows.touch();
    H.n = 0; H.end = -99;
    hide();
    g.a.n = 0;
    g.b.n = 0;
    place();
  }
  function down(id, x, py) {
    if (busy() || Object.keys(fingers).length > 1) return false;
    wake();
    fingers[id] = { y: py, j: null, far: 0, on: g.rows.find((r) => py < r.y + height(r)) || g.rows[n - 1] };
    return true;
  }
  function move(id, x, py) {
    const f = fingers[id];
    if (!f || busy()) return;
    let dy = py - f.y;
    f.far = Math.max(f.far, Math.abs(dy));
    if (!f.j) {
      if (Math.abs(dy) < 5) return;
      f.j = f.y < g.jaw[0] ? g.a : f.y > g.jaw[1] ? g.b : dy > 0 ? g.a : g.b;
      if (Object.keys(fingers).some((k) => fingers[k] !== f && fingers[k].j === f.j)) f.j = f.j === g.a ? g.b : g.a;
      f.from = toDist(f.j, f.j.t);
      f.y = py - Math.sign(dy) * 2;
      dy = Math.sign(dy) * 2;
    }
    const other = f.j === g.a ? g.b : g.a;
    f.j.t = Math.min(n - 1 - Math.round(other.t), toCount(f.j, Math.max(0, f.from + (f.j === g.a ? dy : -dy))));
    const c = Math.floor(f.j.t + 0.5);
    if (c !== (f.j.c || 0)) { f.j.c = c; g.dust = 1; o.feel(o.mat === 'survival' ? 'snap' : 'touch', true); }
  }
  function up(id, broken) {
    const f = fingers[id];
    if (!f) return;
    delete fingers[id];
    H.idle = tidy();
    if (busy()) return;
    if (f.j) {
      f.j.t = broken ? 0 : Math.round(f.j.t);
      f.j.c = f.j.t;
    } else if (f.far < 6 && !broken) tap(f.y);
    if (!handsOn()) settle();
  }
  function tap(py) {
    const q = g.rows.find((r) => py < r.y + height(r)) || g.rows[n - 1];
    if (o.dice === false && tapped.i === q.i && now - tapped.at < AGAIN_SEC && q.fail < 1) { choose(q.i); return; }   // 没开掷骰的主题照原样：3 秒内再点同一句就选它
    tapped = { i: q.i, at: now };
    if (!still) nudge = { a: q.i > 0 ? 1 : 0, b: q.i < n - 1 ? 1 : 0, at: now - 0.034, k: 1 };   // 按着时已经往里靠了一点，从那儿接着来
    o.feel('touch');
  }
  const release = () => { g.a.t = 0; g.b.t = 0; g.a.c = 0; g.b.c = 0; if (quick) { g.a.x = 0; g.b.x = 0; } };
  // 手全放开了：只剩一句就交；剩下那句已经坏过，就弹开
  function settle() {
    if (g.a.t + g.b.t < n - 1) return;
    const q = g.rows[g.a.t];
    if (q.fail >= 1) { release(); return; }
    H.able = false;
    g.sel = q;
    g.state = 'fall';
    tj = now;
    verdict = null;
    o.answer(q.i);
  }
  // 读屏：直接压到只剩这一句。手指点几下都只顶一下
  function choose(i) {
    if (busy() || !g.rows[i] || g.rows[i].fail >= 1) return;
    if (o.now) now = Math.max(now, o.now());   // 停着时不走帧，钟是旧的：不对一次，压下去那一下会直接跳到底
    wake();
    g.a.t = i; g.a.c = i;
    g.b.t = n - 1 - i; g.b.c = g.b.t;
    settle();
  }

  function spring(j, dt) {
    const to = j.t + j.n;
    if (still) { j.x = to; j.v = 0; return false; }
    const [k, c] = g.state === 'fall' ? FALL : SPRING[mat];
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / steps;
    for (let i = 0; i < steps; i += 1) { j.v += ((to - j.x) * k - j.v * c) * h; j.x += j.v * h; }
    if (Math.abs(to - j.x) < 0.002 && Math.abs(j.v) < 0.02) { j.x = to; j.v = 0; return false; }
    return true;
  }

  // 重量落下来，僵一下，撑住或者塌掉。回执没到就一直僵着，姿势不变
  function judge() {
    const q = g.sel;
    const t = now - tj;
    if (g.state === 'fall') {
      if (Math.abs(g.a.x - g.a.t) + Math.abs(g.b.x - g.b.t) < 0.03 || t > 1.1) {
        [g.a, g.b].forEach((j) => { j.x = j.t; j.v = 0; });
        g.state = 'hold'; tj = now; g.dust = 1; o.feel('snap');
      }
    } else if (g.state === 'hold') {
      q.k = 1 - 0.13 * cl(t / 0.09) ** 2;      // 按住不动，等久了只有明暗
      g.breath = still ? 0 : breath(t);
      if (!verdict || t < (quick ? 0 : still ? 0.15 : HOLD_SEC)) return;
      tj = now;
      g.breath = 0;
      if (verdict.kind === 'back') { q.k = 1; g.state = ''; g.sel = null; release(); return; }
      if (verdict.kind === 'win') {
        g.state = 'win';
        g.stretch1 = Math.max(1, Math.min(1.3, (o.W - (g.mid ? 90 : 88)) / q.w));
        g.k1 = Math.max(1.1, Math.min(1.3, (q.h * g.stretch1 + 46) / q.H));
        o.feel('right');
      } else { g.state = 'crush'; g.dust = 1.6; o.feel('wrong'); }
    } else if (g.state === 'crush') {
      const c = still ? 1 : cl(t / 0.17);
      g.spill = cl(t / 0.12);
      q.k = mix(0.87, FLAT / q.H * 0.8, c * c * c);
      q.fail = Math.max(0.001, cl(t / 0.55) * 0.5);
      if (quick || t > (still ? 0.1 : 0.62)) { g.state = 'open'; tj = now; release(); }
    } else if (g.state === 'open') {
      const u = still ? 1 : cl(t / 0.5);
      g.spill = 1 - smooth(0, 0.5, t);
      q.k = mix(FLAT / q.H * 0.8, 1, 1 - (1 - u) ** 3);
      q.fail = quick ? 1 : 0.5 + 0.5 * cl(t / (still ? 0.01 : 1));
      if (q.fail >= 0.86 && !q.said) { q.said = true; o.mark(q.i, verdict.text); }
      if (q.fail >= 1 && g.a.x + g.b.x < 0.05) {
        q.fail = 1; q.k = 1; g.spill = 0; g.sel = null; g.state = '';
        o.settle({ ok: false, i: q.i });
      }
    } else if (g.state === 'win') {
      const T = still ? 0.02 : WIN_SEC[mat];
      const over = still ? 1 : land(t);
      q.k = mix(0.87, g.k1, over);
      g.stretch = mix(1, g.stretch1, over);
      g.glow = cl(t / T);
      q.win = smooth(0, 0.8, t / T);
      if (!still && t > T + WIN_MORE - SNAP_SEC) g.set = true;
      if (quick || t > T + WIN_MORE) finish(q);
    }
  }
  function finish(q) {
    q.k = g.k1; g.stretch = g.stretch1; q.win = 1; g.glow = 1; g.state = 'done'; g.over = true;
    H.able = false; dim(0); H.on = null;
    place();
    o.settle({ ok: true, i: q.i });
  }

  /** 每一帧，秒。返回 true 就还要下一帧 */
  function step(dt, at) {
    now = at;
    if (t0 === null) { t0 = at - (still ? 0 : LATE); H.idle = at; }
    const t = at - t0;
    if (!g.set) g.time = t;   // 已经去存图了：材质的钟停住，换上图的时候不跳
    if (g.over) return mat === 'cyber' && !still;
    let on = false;
    if (g.shown < 1) { g.shown = cl(t / 0.8); on = true; }
    if (g.intro && t < 0.25) { place(); return true; }
    if (!g.intro && wantDemo && !nudge && !busy() && !handsOn()) { wantDemo = false; shows.did(); nudge = { a: 1, b: 1, at, k: 0.8 }; }
    if (nudge) {
      const u = (at - nudge.at) / 0.55;
      const w = u >= 1 || u < 0 ? 0 : Math.sin(Math.PI * u) * 0.26 * nudge.k;
      g.a.n = nudge.a * w;
      g.b.n = nudge.b * w;
      on = true;
      if (u >= 1) nudge = null;
    } else {
      // 一按上去，上下就往这一句靠一点；拖开了就跟手走
      const k = still ? undefined : Object.keys(fingers).find((id) => !fingers[id].j);
      const i = k === undefined ? -1 : fingers[k].on.i;
      g.a.n = i > 0 ? 0.05 : 0;
      g.b.n = i >= 0 && i < n - 1 ? 0.05 : 0;
    }
    if (spring(g.a, dt)) on = true;
    if (spring(g.b, dt)) on = true;
    if (tip(at)) on = true;
    if (g.intro) {
      if (Math.abs(g.a.x) < 0.02 && Math.abs(g.a.v) < 0.3) { g.intro = false; [g.a, g.b].forEach((j) => { j.x = 0; j.v = 0; }); H.idle = at; if (!H.able) nudge = { a: 1, b: 1, at: at + 0.55, k: 0.8 }; shows.did(); wantDemo = false; }   // 摊开了歇半秒，自己先顶一下；开着掷骰的等 tip
      on = true;
    }
    g.dust *= Math.exp(-dt * 3.4);
    if (g.dust > 0.01) on = true; else g.dust = 0;
    if (g.state) { let was; do { was = g.state; judge(); } while (quick && g.state && !g.over && g.state !== was); on = true; }
    place();
    return on || handsOn() || (mat === 'cyber' && !still);
  }

  place();
  return {
    g, height, step, down, move, up, choose,
    busy,
    /** 下一次示范在什么时刻，没有是 0。停了帧的靠它叫醒 */
    due,
    /** 交了以后的回音：{kind:'win'} | {kind:'wrong', text} | {kind:'back'} 没交上，展开重来 */
    receive(v) { if (g.state === 'fall' || g.state === 'hold') verdict = v; },
    /** 示范：两头各顶一下。减弱动态时由外面给不动的样子 */
    demo() { if (!H.able && !busy() && !still && shows.can()) wantDemo = true; },
    /** 重进：以前错过的、已经答对的，直接摆好。back：离开过又回来的，怎么选还要再示范 */
    restore({ wrong, right, back }) {
      const at = (id) => g.rows.find((q) => q.id === id);
      const bad = wrong && at(wrong);
      if (bad) { bad.fail = 1; bad.said = true; shows.touch(); if (!back) H.able = false; }
      const q = right && at(right);
      if (!q) return;
      g.intro = false; g.shown = 1;
      g.a.t = q.i; g.a.x = q.i; g.b.t = n - 1 - q.i; g.b.x = g.b.t;
      g.sel = q;
      g.stretch1 = Math.max(1, Math.min(1.3, (o.W - (g.mid ? 90 : 88)) / q.w));
      g.k1 = Math.max(1.1, Math.min(1.3, (q.h * g.stretch1 + 46) / q.H));
      finish(q);
    },
    /** 来电、切出去：手没了，放回去 */
    cancel() { Object.keys(fingers).forEach((id) => up(id, true)); },
  };
}

module.exports = { createModel, MOST, EDGE, FLAT, WIN_SEC, HOLD_SEC };
