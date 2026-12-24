// 盖完章停住以后，手来翻。每张纸现在翻到几度、弯多少，只有数，不画、不碰 wx。从网页 book-hand.js（85bab4f3）搬来，去掉了揭起来放大。
// 前面 n 个跨页是各站的，接着第 n 个是照片和印，后面 m 个是得到的、数、路线卡，最后一个（END）是清点。第 i 张纸从第 i 个跨页翻到 i + 1；最后那张空的只在翻到头时掀起一点，再往上划就是合上。
// 一张纸 = {m 平均几度, v 度/秒, b 弯多少（弧度，正的是外沿走在前面）, w 往哪边偏, goal 该停在哪, held, peek 自己掀一下走到第几毫秒, soft 掀到一半手碰了，正落回去}
const { LIFT, RAD, clamp, mix, pose, fold } = require('./kit.js');

const TOP = 180 - LIFT - .6, TAPMS = 640, SLOP = 8, EDGE = 22, OUT = 46;   // EDGE：左边这一条留给系统的返回
const PEEK = { up: 760, ms: 1150, b: .24 };   // 纸角掀一下：掀起来又落下用多久、连那道光走完多久、弯多少
const lift = (u) => (u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 2.6) / 2);
const ease = (dt, k) => 1 - Math.exp(-dt * k);

// stiff 硬卡，翻的时候不弯；still 减弱动态，不翻，直接换过去；从照片和章那一页开始；land() 有一张落平了；turn() 有一张掀起来了；out() 停在最后一页还往上划：合上
// n 前面几张各站的；m 盖章和清点中间有几个跨页；ready(i) 第 i 个跨页备好了没有，没备好就记着这一下，备好了再翻
function createHand({ Z, F, stiff, still, land, turn = () => {}, out = () => {}, n = 0, m = 0, ready = () => true }) {
  const { W, H, sw, sh } = Z, P = pose(1, 0, Z), sheet = (i) => { const a = i < n ? TOP : 0; return { i, m: a, v: 0, b: 0, w: 0, goal: a, held: false, s: null, peek: null, soft: false }; };
  let END = n + 1 + m; const L = Array.from({ length: END + 1 }, (_, i) => sheet(i)), book = { a: 0, v: 0, to: 0, held: false };
  let ptr = null, wait = null, dirty = true, tick = 0, owed = 0, side = 1;
  // 页上一点（x 从正中算，离中缝多远，离纸多高）→ 屏幕上多高
  const down = (p) => P.go(p, F.s)[1] + F.open[1] + sh / 2, mid = down([0, 0, 0]);
  const bend = (q) => { if (stiff && q.peek === null && !q.soft) return 0; const k = Math.min(1.15, 2 * Math.min(q.m, TOP - q.m) * RAD); return clamp(q.b, -k, k); };
  const edge = (q, v, x = 0) => { const b = bend(q), k = b / H * (1 + q.w * x / (W / 2)), t = q.m * RAD - b / 2, a = t + k * v; return Math.abs(k) < 1e-6 ? [x, Math.cos(t) * v, Math.sin(t) * v] : [x, (Math.sin(a) - Math.sin(t)) / k, (Math.cos(t) - Math.cos(a)) / k]; };
  const yOf = (q, m, v, x) => { const s = q.m; q.m = m; const y = down(edge(q, v, x)); q.m = s; return y; };
  // 手指在 y：这张纸该翻到几度，捏着的那一点才正好在手指底下。快落平时纸比手指先到头，剩下的一小段慢慢压平
  function solve(q, y, v, x) {
    let lo = 0, hi = 0, best = 1e9;
    for (let i = 0; i <= 36; i += 1) { const m = TOP * i / 36, z = yOf(q, m, v, x); if (z < best) { best = z; hi = m; } }
    if (y <= best) return mix(hi, TOP, clamp((best - y) / (H * .3)) * .9);
    if (y >= yOf(q, 0, v, x)) return 0;
    for (let i = 0; i < 16; i += 1) { const m = (lo + hi) / 2; if (yOf(q, m, v, x) > y) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  const moving = (q) => q.held || q.s || q.peek !== null || q.m !== q.goal, at = () => { let i = 0; while (i < END && L[i].goal > 0) i += 1; return i; }, busy = () => L.some(moving) || !!book.a || !!book.v;
  const can = (d) => { const to = at() + d; return to < 0 || to > END || ready(to); }, pick = (d) => (d > 0 ? L[at()] : L[at() - 1] || null);
  const settled = () => { if (wait && !busy()) { const f = wait; wait = null; f(); } };
  function down1(q) { q.m = q.goal; q.v = q.b = q.w = 0; dirty = true; if (q.i !== END && !q.soft) land(); q.soft = false; settled(); }

  function step(q, dt) {
    const m0 = q.m;
    if (q.peek !== null) { // 只有外面那个角掀起来：中缝那头贴着，一边弯一边不弯
      q.peek += dt * 1000; const u = clamp(q.peek / PEEK.up); q.b = PEEK.b * Math.sin(Math.PI * Math.pow(u, .7)); q.w = 1; q.m = q.b / 2 / RAD; if (q.peek >= PEEK.ms) { q.peek = null; q.m = q.b = q.w = 0; dirty = true; settled(); } return;
    }
    if (q.held) {
      const tb = ptr.lead * 1.05 * Math.sin(Math.PI * clamp(q.m / TOP)) + ptr.lead * .16; q.b += (tb - q.b) * ease(dt, 16); q.w += (ptr.w - q.w) * ease(dt, 12);
      const m = q.i === END ? 24 * (1 - Math.exp(-Math.max(0, ptr.y0 - ptr.y) / 150)) : solve(q, ptr.y + ptr.off, ptr.v, ptr.x); q.v = mix(q.v, (m - m0) / dt, ease(dt, 30)); q.m = m; return;
    }
    if (q.s) { q.s.t += dt * 1000; const u = clamp(q.s.t / q.s.ms); q.m = mix(q.s.a, q.s.z, lift(u)); q.v = (q.m - m0) / dt; q.b = 1.15 * Math.sin(Math.PI * 2 * Math.pow(u, .9)) * q.s.d; if (u >= 1) { q.s = null; down1(q); } return; }
    // 松手：弹簧接着手指的速度往该去的那边收，外沿跟在后面
    const n = Math.max(1, Math.ceil(dt / .004)), h = dt / n;
    for (let i = 0; i < n && q.m !== q.goal; i += 1) { q.v += ((q.goal - q.m) * 105 - q.v * 14.5) * h; const z = q.m + q.v * h; if ((q.goal - z) * (q.goal - q.m) <= 0 || (Math.abs(q.goal - z) < .25 && Math.abs(q.v) < 12)) { down1(q); return; } q.m = z; }
    q.b += (clamp(-q.v * .0019, -1, 1) - q.b) * ease(dt, 11); q.w *= Math.exp(-dt * 7);
  }
  // 走 ms 毫秒。回要不要重画：没动的时候桌面的钟还在走，三帧画一次
  function frame(ms) {
    const dt = clamp(ms / 1000, .001, .034); let mv = false;
    if (owed && !busy() && !ptr && can(owed)) { const d = owed; owed = 0; go(d); }
    L.forEach((q) => { if (moving(q)) { step(q, dt); mv = true; } });
    if (book.a || book.v || book.to) {
      mv = true;
      if (book.held) book.a = book.to;
      else { const k = Math.max(1, Math.ceil(dt / .004)), h = dt / k; for (let i = 0; i < k; i += 1) { book.v += (-book.a * 190 - book.v * 17) * h; book.a += book.v * h; } if (Math.abs(book.a) < .03 && Math.abs(book.v) < .5) { book.a = book.v = book.to = 0; settled(); } }
    }
    tick += 1; const on = mv || dirty || (!still && tick % 3 === 0); dirty = mv; return on;
  }
  // BOOK.md 的 shot(p)
  function pose_() {
    const mv = L.filter((q) => moving(q) && q.m > .02), top = L.filter((q) => !moving(q) && q.m >= TOP - 1e-3).pop(), low = L.find((q) => q.m <= .02 && !mv.includes(q));
    const all = [...(top ? [{ q: top, rest: true }] : []), ...mv.filter((q) => q.m >= 90).map((q) => ({ q })), ...mv.filter((q) => q.m < 90).reverse().map((q) => ({ q }))];
    let cast = [0, 1, 0], shade = [0, 1, 0];
    mv.forEach((q) => { const e = edge(q, H), s = e[1] + .97 * e[2], f = Math.min(1, e[2] / (H * .12)), r = [Math.abs(s), H * .05 + e[2] * .26, .46 * f], u = -(e[1] + .3 * e[2]); if (s > 0 && r[2] > cast[2]) cast = r; if (u > 0 && r[2] > shade[2]) shade = [u, H * .04 + e[2] * .3, .5 * f]; });
    const tip = L.find((q) => q.peek !== null);
    return { a: LIFT + book.a, ...(tip && { glow: clamp((tip.peek - 120) / (PEEK.ms - 120)) }), low: low ? low.i : END + 1, cast, shade, leaves: all.map(({ q, rest }) => { const b = bend(q); return { i: q.i, t: q.m - b / 2 / RAD, k: b / H, tw: q.w, rest: !!rest }; }) };
  }
  function swap(d) { const q = pick(d); if (!q) return; if (q.i === END) { out(); return; } if (!can(d)) { owed = d; return; } side = d; q.goal = q.m = d > 0 ? TOP : 0; dirty = true; turn(); land(); }
  // 往 d 那边翻一页；翻到头只掀起一点
  function go(d) {
    if (still) { swap(d); return; }
    const q = pick(d), z = d > 0 ? TOP : 0;
    if (!q) { book.v = 130; return; }
    if (!can(d)) { owed = d; return; }
    side = d;
    if (q.i === END) { q.v = 105; q.goal = 0; q.m = .4; q.b = .3; return; }
    q.peek = null; q.soft = false; if (!(q.s && q.goal === z)) { q.goal = z; q.s = { t: 0, ms: TAPMS, a: q.m, z, d }; turn(); }
  }
  function grab(q, y, d) {
    q.s = null; q.soft = false; q.held = true; q.v = 0; side = d; Object.assign(ptr, { q, lead: d, y0: y }); let best = null; // 捏的是离手指最近的那一处，太靠中缝就往外挪
    for (let i = 0; i <= 14; i += 1) { const v = H * (.5 + .48 * i / 14), z = Math.abs(yOf(q, q.m, v, ptr.x) - y); if (!best || z < best[0]) best = [z, v]; }
    [, ptr.v] = best; ptr.off = yOf(q, q.m, ptr.v, ptr.x) - y; ptr.w = clamp(ptr.x / (W / 2), -1, 1) * .42; ptr.y = y;
  }

  return {
    get at() { return at(); }, get end() { return END; }, get side() { return side; }, get held() { return !!ptr; }, get owed() { return owed; }, touch() { dirty = true; }, get busy() { return busy(); }, get still() { return !L.some((q) => moving(q) && !q.soft) && !book.a && !book.v; }, frame, pose: pose_, go,
    // 后面多了一个跨页（路线卡到了）：最后那张空的变成真的一张，再添一张空的
    grow() { END += 1; L.push(sheet(END)); dirty = true; },
    // 停在盖章那一页没人碰：下页的角掀一下。底下那一页还没备好、正忙着就不掀
    peek() { if (still || busy() || ptr || wait || !ready(at() + 1)) return false; L[at()].peek = 0; return true; },
    down(x, y, t) {
      if (ptr || wait || x < EDGE) return; owed = 0; L.forEach((q) => { if (q.peek !== null) { q.peek = null; q.soft = true; if (q.m === 0) down1(q); } });
      ptr = { x, y, sx: x, sy: y, t, vy: 0, q: null, drag: 0, lead: 0, w: 0, off: 0, v: H * .9, y0: y }; ptr.x = clamp(x - sw / 2 - F.open[0], -W / 2, W / 2);
      const q = still ? null : L.find((v) => moving(v) && !v.soft); if (q) { ptr.dir0 = q.goal > q.m ? 1 : -1; grab(q, y, ptr.dir0); } // 半空中的那张，手一按就停住
    },
    move(x, y, t) {
      if (!ptr) return;
      ptr.ex = x; const dt = Math.max(1, t - ptr.t); ptr.vy = mix(ptr.vy, (y - ptr.y) / dt * 1000, 1 - Math.exp(-dt / 28)); ptr.t = t; ptr.y = y;
      if (!ptr.drag) {
        const dx = x - ptr.sx, dy = y - ptr.sy; if (Math.hypot(dx, dy) < SLOP) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.6 && !ptr.q) { ptr.drag = -1; return; }
        const d = dy < 0 ? 1 : -1; ptr.drag = 1; if (still) return; if (ptr.q) { ptr.lead = d; return; }
        const q = pick(d); if (!q || !can(d)) { if (q) owed = d; ptr.book = book.held = true; ptr.y0 = y; return; }
        grab(q, y, d); turn(); if ((d > 0 && ptr.sy < mid - 6) || (d < 0 && ptr.sy > mid + 6)) ptr.gain = 1.5;
      } else if (ptr.q && Math.abs(ptr.vy) > 40) ptr.lead = ptr.vy < 0 ? 1 : -1;
      if (ptr.gain && ptr.q) ptr.y = ptr.y0 + (y - ptr.y0) * ptr.gain;
      if (ptr.book) book.to = 15 * (1 - Math.exp(-Math.max(0, y - ptr.y0) / 140));
    },
    // off：来电、切后台，不是真的松手
    up(y, t, off) {
      if (!ptr) return;
      const p = ptr, { q } = p, vy = t - p.t > 70 ? 0 : p.vy; ptr = null;
      if (p.book) { book.held = false; return; }
      if (q) {
        q.held = false; dirty = true; if (q.i === END) { q.goal = 0; if (p.drag && !off && (vy < -380 || p.sy - y > OUT)) out(); return; }
        if (!p.drag) { q.goal = p.dir0 > 0 ? TOP : 0; q.v = p.dir0 * 60; return; } // 只是按了一下：接着走完
        q.v = clamp(-vy / (H * 1.1) / RAD * 1.1, -900, 900); q.goal = (Math.abs(vy) > 380 && !off ? vy < 0 : q.m > TOP / 2) ? TOP : 0; return; // 过半落下，不过半弹回；甩得快，往哪边甩就去哪边
      }
      if (p.drag > 0 && still && Math.abs(y - p.sy) > 40) { swap(y < p.sy ? 1 : -1); return; }
      if (p.drag < 0 && !off && Math.abs(p.ex - p.sx) > 40) { if (p.ex < p.sx && at() === END) out(); else go(p.ex < p.sx ? 1 : -1); return; } // 左右滑也翻：往左是下一页
      if (p.drag || off) return;
      if (y > down(fold(0, H * 1.12, 0, LIFT * RAD)) && y < down([0, H, 0]) + 14) go(y > mid ? 1 : -1);
    },
    // 要走了：手里的放下，半空的落完，就停在这一页叫 f
    leave(f) { if (wait) return; owed = 0; const q = L.find((v) => v.held); if (q) { q.held = false; q.goal = q.m > TOP / 2 && q.i !== END ? TOP : 0; } ptr = null; book.held = false; L.forEach((v) => { if (v.peek !== null) { v.peek = null; v.soft = true; if (v.m === 0) down1(v); } }); if (busy()) wait = f; else f(); },
  };
}

module.exports = { createHand, TOP };
