// 手和状态，不碰画布。坐标是组件里的 px，时间是秒。
// 不认答案：捋到快碰着第一道缝时才把顺序交出去，回执没到就在缝前面慢下来等。
// 松手就停在原处，接着捋才往下走；手已经捋到过底的，结果到了自己走完；捋到底，或者看见裂缝又去挪条，才算错一次。
const { clamp } = require('../q-kit/u.js');
const { sit: land, demos } = require('../q-kit/still.js');
const { MAT, LX } = require('./layout.js');

const NONE = () => {};
const NUDGE = [3, 9.5, 1e9]; // 停在半路：第一次、第二次示范在松手以后几秒
const CHASE = 900; // 缝前放行以后追手，一秒最多走这么多像素：一帧不到 16，看着是滑过去，不是跳
const FX = { sweep: NONE, wipe: NONE, dust: NONE, ring: NONE, seam: NONE, win: NONE, ready: () => true };

/**
 * o = { ids, lay, reduced, order, solved, on(name, detail), fx }
 * on：answer step settle feel busy live。fx 是画面那边要跟着动的。
 */
function createModel(o) {
  const { lay, reduced } = o;
  const { n, h, H, top, W, cx, mat, bare } = lay;
  const q = MAT[mat];
  const on = o.on || NONE;
  const fx = Object.assign({}, FX, o.fx);
  const order = o.order && o.order.length === n && o.ids.every((id) => o.order.indexOf(id) >= 0) ? o.order : o.ids;
  const START = top - 10;
  const base = top + (bare ? -2 : 30); // 工具平时待在哪
  const g = {
    n, modern: o.modern, ph: o.solved ? 'done' : 'in', t: null, T: 0, front: START, clr: 0, over: false, auto: 0, hold: null, sel: null, p: [0, 0],
    fault: {}, past: {}, note: 0, sag: 0, run: 0, hit: 0, demo: null, moved: false, sent: null, res: null, phase: 'play', go: 0, wt: 0, idle: 0, asked: 0,
    s: o.ids.map((id, i) => ({ i, id, slot: order.indexOf(id), y: top + order.indexOf(id) * h, vy: 0, x: 0, r: 0, ox: 0, oy: 0, lift: 0, tilt: 0, bt: 0, bb: 0, dead: 0, a: 1 })),
  };
  const rest = () => base + (g.moved && !bare ? Math.max(0, Math.min(12, h - 52)) : 0); // 排过一次，工具就往下坐一点：可以捋了
  const sit = () => Math.max(rest(), g.note ? Math.min(g.note + 4 + lay.tall, g.end) : 0); // 上面有提示：坐到它下面，别压着字
  const tool = { x: LX + cx, tx: LX + cx, y: base, vy: 0 };
  g.tool = tool;
  g.end = top + H + 8;
  const at = (k) => g.s.find((s) => s.slot === k);
  const ids = () => g.s.slice().sort((a, b) => a.slot - b.slot).map((s) => s.id);
  // 还没判的时候，最多捋到第一道缝前面
  const gate = () => (g.res && fx.ready() ? Infinity : top + h - 5);
  const edge = () => Math.max(rest() + 6, top + h * 0.8 - 4); // 捋到这里就交，走到缝上时多半已经有回执了
  const begun = () => g.front > top + 2 && !g.clr;            // 捋出痕迹了，工具停在哪算哪
  const free = () => (g.ph === 'play' || g.ph === 'show') && !g.sent && g.phase !== 'judging' && g.phase !== 'right';
  const broken = () => Object.keys(g.fault).length > 0;
  let settle = null; // { at, seq }
  const steps = o.dice === true;   // 开了掷骰：每一步停手都示范。没排过演挪条，排过了演拿工具往下捋
  const shows = demos(steps);
  let quiet = 0;                   // 交了、手松了，停在半路多久

  if (g.ph === 'in') {
    if (reduced) g.ph = 'play';
    else {
      g.s.forEach((s) => {
        const k = s.slot;
        s.y += mat === 'stardust' ? 26 + k * 14 : mat === 'survival' ? -30 - (n - k) * 12 : 40 + k * 18;
        s.a = 0;
      });
    }
  }

  function move(s, k) {
    const a = s.slot;
    if (a === k) return;
    g.s.forEach((v) => {
      if (v === s) return;
      if (a < k && v.slot > a && v.slot <= k) v.slot -= 1;
      if (a > k && v.slot < a && v.slot >= k) v.slot += 1;
    });
    s.slot = k;
    g.moved = true;
    if (mat !== 'stardust') on('feel', 'touch');
    if (mat === 'survival') {
      fx.dust(LX + W * 0.5, s.y + h / 2, 7, W * 0.8);
    } else if (mat === 'stardust') fx.ring(LX + W / 2, top + (k + 0.5) * h, 0.5);
    on('live', { slot: k, i: s.i });
  }

  // 动了任何一条，痕迹就散
  function wipe() {
    g.auto = 0;
    if (g.front > START + 1 && !g.clr) {
      g.clr = 1;
      if (mat === 'survival') fx.dust(LX + cx, top + Math.min(H, g.front - top) * 0.5, 26, lay.cw, g.front - top);
      if (mat === 'stardust') fx.ring(LX + cx, g.front, 1);
    }
    g.over = false;
    g.idle = 0;
    g.fault = {};
    g.res = null;
  }
  function reset() {
    g.clr = 0;
    g.front = START;
    g.dby = null;
    g.s.forEach((s) => { s.bt = 0; s.bb = 0; s.dead = 0; });
    fx.wipe();
  }
  function calm() {
    g.demo = null;
    if (g.ph === 'show') {
      g.ph = 'play';
      if (g.front > START + 1) g.clr = 1;
    }
  }
  function send() {
    shows.done();
    g.sent = { order: ids() };
    g.res = null;
    on('answer', { order: g.sent.order.slice() });
  }

  // 交过、裂缝也看见了，又去挪条：这一次算错，马上可以重排
  function quit() {
    if (!g.sent || g.over || !broken()) return;
    const { seq } = g.res;
    g.sent = null;
    wipe();
    on('feel', 'wrong');
    on('settle', { seq, ok: false });
  }

  function down(p) {
    if (g.hold) return false;
    if (g.modern) {
      // 先记下按到的条。确认是上下拖才拿起、清掉上次的裂缝。
      const s = free() && !g.auto && g.s.find((v) => p[1] >= v.y + v.oy && p[1] < v.y + v.oy + h);
      g.want = s && { s, p };
      return false;
    }
    const onT = !g.modern && Math.abs(p[0] - tool.x) < lay.cw * 0.5 + 10 && p[1] > tool.y - (bare ? 46 : 70) && p[1] < tool.y + (bare ? 14 : 24);
    if (!onT && g.ph === 'play') quit();
    // 交了以后松过手，还能接着捋；没看见裂缝以前条不能动
    const going = g.sent && g.ph === 'play';
    if (!free() && !going) return false;
    calm();
    shows.touch();
    g.p = p;
    if (onT) {
      if (g.over) {
        wipe();
        on('busy', true); // 又去拿工具了，外壳让宠物抬头
        on('busy', false);
        return true;
      }
      g.sel = null;
      g.auto = 0;
      g.hold = { t: 1, d: tool.y - p[1] };
      if (!begun() && tool.y > rest() + 1) { // 让着提示坐低了：先回到平时的位置，手真往下走了才算捋
        g.hold.low = p[1];
        g.lag = 0.3;
      }
    } else {
      const s = going ? null : g.s.find((v) => p[1] >= v.y && p[1] < v.y + h);
      if (!s) return false;
      lift(s, p, p);
    }
    on('feel', 'touch');
    on('busy', true);
    return true;
  }
  function lift(s, start, p) {
    wipe();
    g.hold = { s, d: s.y - start[1], fx: p[0], from: s.slot, moved: g.moved };
    if (mat === 'stardust') fx.ring(p[0], p[1], 0.6);
  }
  function drag(p) {
    const want = g.want;
    if (want) {
      const dx = Math.abs(p[0] - want.p[0]), dy = Math.abs(p[1] - want.p[1]);
      if (Math.max(dx, dy) < 9) return false;
      g.want = null;
      if (dx > dy || !free() || g.auto) return false;
      calm();
      shows.touch();
      lift(want.s, want.p, p);
      on('feel', 'touch');
      on('busy', true);
    }
    if (g.hold) g.p = p;
    return !!want;
  }
  const slotAt = (y) => Math.max(0, Math.min(n - 1, Math.round((y - top) / h)));
  function up(cancelled) {
    g.want = null;
    const w = g.hold;
    if (!w) return;
    if (g.modern && !cancelled && w.s) move(w.s, slotAt(g.p[1] + w.d));
    g.hold = null;
    if (!w.t || !g.sent) on('busy', false); // 交了还没捋完：外壳接着等手
    if (w.t && g.sent && (w.far || broken())) g.auto = 1; // 手早就捋到底了，或者已经裂开了：剩下的自己捋完
    if (!w.t && w.s.slot !== w.from) g.sel = null;
  }

  // 被打断：条回原来那一格；工具还没捋到交的地方就收回去，痕迹散掉；已经交了的停在原处，接着捋才往下走
  function cancel() {
    g.want = null;
    const w = g.hold;
    if (!w) return;
    if (w.t) w.far = false;
    else {
      move(w.s, w.from);
      g.moved = w.moved;
    }
    up(true);
    if (w.t && !g.sent && !g.over) wipe();
  }

  // 不拖也能做：点一条拿起，再点一个位置放下。读屏用的也是它
  function tap(k) {
    if (!g.hold) quit();
    if (!free() || g.hold) return;
    calm();
    shows.touch();
    wipe();
    const s = at(k);
    if (g.sel == null) g.sel = s;
    else {
      const was = g.sel;
      g.sel = null;
      if (was !== s) move(was, k);
    }
    on('feel', 'touch');
    on('live', { pick: g.sel ? g.sel.i : null, slot: k });
  }
  function run() {
    if (g.modern && (g.hold || g.auto || g.sent || settle)) return;
    shows.touch();
    if (g.sent && g.ph === 'play' && !g.over) g.auto = 1; // 停在半路：接着捋完
    if (!free()) return;
    calm();
    if (g.over || broken()) wipe();
    g.sel = null;
    tool.y = g.modern ? top - 34 : Math.min(tool.y, Math.max(rest(), Math.min(sit(), edge())));
    tool.vy = 0;
    g.auto = 1;
  }

  // 回执。fail：没交上，作答留着
  function receipt(r) {
    if (!g.sent) return;
    g.res = { ok: !!r.ok, wrong: r.wrong && r.wrong.length ? r.wrong.map(String) : null, seq: r.seq };
    g.lag = 0; g.chase = false; // 回执来得快就一直贴着手，和网页同一刻到底；被拦在缝前等过的，放行那一帧再慢慢跟（tick）
  }
  function fail() {
    if (!g.sent) return;
    g.sent = null;
    if (g.hold) up();
    on('busy', false);
    shows.touch();
    wipe();
  }

  function seams(a, b, T) {
    for (let k = 1; k < n; k += 1) {
      const w = at(k);
      const y = top + k * h + w.oy;
      if (a < y && b >= y) {
        on('step', { n: k, total: n });
        g.past[k] = T;
      }
    }
  }
  // 错在哪几条缝；服务器没说断在哪，就是每一条
  function bad() {
    const all = Array.from({ length: n - 1 }, (_, i) => i + 1);
    const hit = all.filter((k) => g.res.wrong && g.res.wrong.indexOf(at(k).id) >= 0);
    return hit.length ? hit : all;
  }
  function crack(T) {
    g.past = {};
    bad().forEach((k) => {
      g.fault[k] = T;
      fx.seam(k, top + k * h + at(k).oy);
    });
    on('feel', 'seam'); // 裂开只震一下；「错」等捋到底，照网页
  }
  function finish(T) {
    g.over = true;
    g.auto = 0;
    g.hold = null;
    on('busy', false);
    g.auto = 0;
    const { res } = g;
    on('step', { n, total: n });
    g.sent = null;
    if (res.ok) {
      g.ph = 'win';
      g.wt = T;
      g.winAt = T + (reduced ? 0.05 : q.wait);
      g.seq = res.seq;
      fx.win();
      return;
    }
    on('feel', 'wrong');
    settle = { at: T + (reduced ? 0 : q.wait), seq: res.seq };
  }

  function tick(dt, T) {
    g.T = T;
    if (g.t == null) g.t = T;
    if (g.ph === 'done') return false;
    let busy = false;
    const t = T - g.t;
    const w = g.hold;
    g.end = top + H + 8 + (g.sent && !g.over ? g.run : g.sag); // 缝是一起裂的，全张开时最后一条低下去好几像素；捋到底的那条线照网页，只算走过的缝
    if (g.ph === 'in') {
      busy = true;
      g.s.forEach((s) => { s.a = clamp((t - s.slot * 0.07) / 0.3); });
      if (t > Math.max(0.75, n * 0.07 + 0.32)) {
        g.ph = g.modern ? 'play' : 'show';
        g.t = T;
        shows.did();
      }
    } else if (g.ph === 'show') { // 工具自己往下蹭一下，痕迹跟着出来又散掉
      busy = true;
      const u = clamp((T - g.t) / 0.95);
      tool.y = rest() + Math.sin(u * Math.PI) * Math.min(26, bare ? h * 0.4 : h - 38);
      if (u >= 1) {
        g.ph = 'play';
        tool.y = rest();
        g.clr = 1;
      }
    }
    if (g.ph === 'play') {
      const lim = gate();
      if (g.sent && !g.over && g.res && !g.res.ok && !broken()) { // 结果一到，错的缝同一刻一起裂；手早松了的，工具从停着的地方接着往下捋
        crack(T);
        if (!w) g.auto = 1;
      }
      if (w && w.t) {
        w.d *= Math.exp(-dt * 6);
        const lo = g.front > top ? Math.max(g.sent ? base : rest(), g.front) : rest();
        let ty = Math.max(lo, Math.min(g.end, g.p[1] + w.d));
        if (w.low != null && g.p[1] - w.low < 8) ty = Math.min(ty, edge());
        else w.low = null;
        w.far = ty > g.end - h * 0.35;
        if (!g.sent && !g.over && ty > edge()) send();
        if (g.held && ty <= lim) g.chase = true; // 缝前放行了（结果到了，或者错位的字备好了）：匀着追上手，不一帧跳过去
        g.held = ty > lim;
        if (g.held) ty = lim + 5 * (1 - Math.exp(-(ty - lim) / 60)); // 等：手再往下拽，工具只沉一点点
        if (g.held) g.chase = false;
        if (g.chase) {
          const far = CHASE * dt;
          g.lag = 0;
          if (Math.abs(ty - tool.y) <= far) {
            g.chase = false;
            tool.y = ty;
          } else tool.y += Math.sign(ty - tool.y) * far;
        } else if (g.lag > 0) {
          g.lag -= dt;
          tool.y += (ty - tool.y) * (1 - Math.exp(-dt * 14));
        } else tool.y = ty;
        tool.tx = LX + cx + Math.max(-14, Math.min(14, g.p[0] - LX - cx)) * 0.7;
        busy = true;
      } else if (!g.over && tool.y > g.end - h * 0.35 && begun() && g.res) { // 差一点到底就松手，算捋到底
        tool.y = g.end;
        busy = true;
      } else if (g.auto) {
        if (!g.sent && !g.over && (g.modern || tool.y >= rest() - 1)) send();
        const v = Math.min(g.modern ? 290 : 330, Math.max(0, lim - tool.y) * 14);
        tool.y = Math.min(g.end, Math.abs(lim - tool.y) < 0.3 ? lim : tool.y + dt * v);   // 到缝前面一次停死
        tool.tx = LX + cx;
        busy = true;
      } else if (g.sent && !g.over && g.res) {
        busy = true;
      } else if (g.over) {
        if (broken()) {
          g.idle += dt;
          busy = true;
          if (g.idle > 6) wipe();
        }
        const out = bare ? sit() : Math.min(g.end + 74, lay.foot); // 掉到右下角，等着被拿起来；右下角也是字就回上面去
        tool.y += (out - tool.y) * (reduced ? 1 : 1 - Math.exp(-dt * 7));
        if (Math.abs(out - tool.y) > 0.4) busy = true;
      } else if (g.clr && tool.y > g.end - h * 0.35 && g.front > top) { // 痕迹还在散：工具贴在最后一条底边，散完才弹回去
        tool.y = g.end;
        tool.vy = 0;
        busy = true;
      } else if (!begun()) {
        if (reduced) {
          tool.y = sit();
          tool.vy = 0;
        } else {
          const m = { x: tool.y, v: tool.vy };
          land(m, sit(), dt, 0.2, 420);
          tool.y = m.x;
          tool.vy = m.v;
        }
        tool.tx = LX + cx;
        if (Math.abs(tool.vy) > 1 || Math.abs(sit() - tool.y) > 0.3) busy = true;
      }
      tool.x += (tool.tx - tool.x) * (1 - Math.exp(-dt * 14));
    }
    if (g.clr) {
      g.clr -= dt / (mat === 'cyber' ? 0.1 : mat === 'survival' ? 0.22 : 0.32);
      busy = true;
      if (g.clr <= 0) reset();
    }
    // 前沿跟着工具往下走
    const act = !g.clr && !g.over && g.front < tool.y - 0.5 && ((w && w.t) || g.auto || (g.ph === 'play' && g.front > top) || (g.ph === 'show' && T - g.t < 0.5));
    g.act = !!act;
    if (act) {
      let nf = Math.min(tool.y, g.front + q.vmax * dt);
      if (g.ph === 'play' && !g.res) nf = Math.min(nf, g.front + Math.max(0, gate() - g.front) * (1 - Math.exp(-dt * 24)));
      if (tool.y >= g.end - 1 && nf > g.end - 1) nf = g.end + 2;
      if (g.ph === 'play' && g.sent) seams(g.front, nf, T);
      fx.sweep(g.front, nf, tool.x, T, dt);
      g.front = nf;
      busy = true;
      if (nf > g.end && g.ph === 'play' && g.sent) finish(T);
    }
    // 等结果：工具在缝前面停住，等久了只有明暗，不走也不露对错
    g.waiting = !!g.sent && !g.res;
    if (!g.waiting) g.asked = 0;
    else {
      if (!g.asked) g.asked = T;
      busy = true;
    }

    if (w && w.s) {
      const py = Math.max(top - 14, Math.min(top + H - h + 14, g.p[1] + w.d));
      const k = slotAt(py);
      if (k !== w.s.slot) move(w.s, k);
      w.s.ty = py;
      busy = true;
    }
    // 交出去了、手松在半路：结果到了也要接着捋才往下走。停 3 秒工具自己往下探一截再回来，隔 5 秒再来，最多两次
    if (steps && g.sent && !w && !g.auto && !g.over && !g.waiting && !reduced) {
      quiet += dt;
      busy = true;
      if (!g.demo && quiet >= NUDGE[g.nudged || 0]) { g.nudged = (g.nudged || 0) + 1; g.demo = { t: null, tool: true }; }
    } else { quiet = 0; g.nudged = 0; }
    // 示范：一条自己提起来往旁边让半格，再放回去；或者工具自己往下探一截
    g.dip = 0;
    let du = 0;
    let ds = null;
    if (g.demo) {
      if (g.demo.t == null) g.demo.t = T; // 画面闲着的时候钟没走，从现在这一帧起算
      const u = (T - g.demo.t) / 1.5;
      busy = true;
      if (u >= 1) g.demo = null;
      else if (g.demo.tool) g.dip = Math.sin(clamp(u) * Math.PI) * Math.max(0, Math.min(h * 0.6, g.end - tool.y));
      else {
        du = reduced ? 1 : Math.sin(clamp(u) * Math.PI);
        ds = at(g.demo.slot);
      }
    }
    g.s.forEach((s) => {
      const me = w && w.s === s;
      const up2 = me || g.sel === s || ds === s;
      let ty = me ? s.ty : top + s.slot * h;
      if (ds === s) ty += du * h * 0.46;
      if (ds && s.slot === ds.slot + 1) ty -= du * h * 0.2;
      const k = q.k * (me ? 2.4 : 1);
      const c = q.c * (me ? 1.6 : 1);
      if (reduced) {
        s.y = ty;
        s.vy = 0;
      } else {
        const d = dt / 4;
        for (let i = 0; i < 4; i += 1) {
          s.vy += ((ty - s.y) * k - s.vy * c) * d;
          s.y += s.vy * d;
        }
      }
      const lt = up2 ? 1 : 0;
      s.lift += (lt - s.lift) * (reduced ? 1 : 1 - Math.exp(-dt * 13));
      s.x += ((me ? Math.max(-22, Math.min(22, (g.p[0] - w.fx) * 0.35)) : 0) - s.x) * (1 - Math.exp(-dt * 12));
      s.r += (Math.max(-0.045, Math.min(0.045, s.vy * q.rot * (me ? 1 : 0.5))) + (me && mat === 'paper' ? 0.008 : 0) - s.r) * (1 - Math.exp(-dt * 10));
      if (Math.abs(s.vy) > 0.8 || Math.abs(ty - s.y) > 0.15 || Math.abs(s.lift - lt) > 0.01 || Math.abs(s.x) > 0.1) busy = true;
      else if (!me) {
        s.y = ty;
        s.vy = 0;
        s.lift = lt;
      }
    });
    // 缝开
    let oy = 0;
    let run = 0;
    let dead = 0;
    const cuts = g.res && g.res.wrong ? g.res.wrong.length : n - 1; // 底下放不下就把每道缝开小一点
    const gap = Math.min(q.gap, lay.slack / Math.max(1, cuts));
    g.s.slice().sort((a, b) => a.slot - b.slot).forEach((s, k) => {
      const f = k && g.fault[k];
      const next = g.fault[k + 1];
      const wide = (from) => (from ? (reduced ? 1 : clamp((T - from) / (mat === 'survival' ? 0.1 : mat === 'cyber' ? 0.08 : 0.9))) : 0);
      const low = (u) => gap * u * (mat === 'survival' ? 1 : u * (2 - u));
      const a = wide(f);
      if (f) {
        oy += low(a);
        run += low(wide(g.past[k]));
        dead = 1;
        if (T - f < 2.5) busy = true;
      }
      const tx = mat === 'survival' && (f || dead) ? (k % 2 ? 2 : -6) * a : 0;
      s.oy += (oy - s.oy) * (reduced ? 1 : mat === 'survival' ? 0.6 : 1 - Math.exp(-dt * 9));
      s.ox += (tx - s.ox) * 0.5;
      s.tilt = f && mat === 'cyber' ? 0.012 * a : 0;
      s.bb = next ? (reduced ? 1 : clamp((T - next) / 0.7)) : 0;
      s.bt = f ? (reduced ? 1 : clamp((T - f) / 0.7)) : 0;
      s.dead = dead;
      if (Math.abs(s.oy - oy) > 0.1) busy = true;
    });
    g.sag = oy;
    g.run = run;
    g.hit = g.hit < 0.002 ? 0 : g.hit * Math.exp(-dt * 24);
    if (g.hit > 0.02) busy = true;
    if (settle) {
      busy = true;
      if (T >= settle.at) {
        const { seq } = settle;
        settle = null;
        on('settle', { seq, ok: false });
      }
    }
    if (g.ph === 'win') {
      busy = true;
      if (!g.go && T >= g.winAt && fx.ready()) {
        g.go = T;
        on('feel', 'right');
        if (mat === 'stardust') fx.ring(LX + cx, top + H / 2, 1.6);
      }
    }
    return busy;
  }

  return {
    g, at, tick, down, drag, up, cancel, tap, run, receipt, fail, order: ids,
    free,
    phase(v) { g.phase = v; },
    // 没有大词时工具闲着也会叠在字上：叠得越多越淡，字先看得清
    faint: () => (bare && g.ph === 'play' && !g.hold && !g.auto && !g.sent ? 1 - 0.75 * clamp((tool.y - rest() - 4) / 16) : 1),
    seat: () => sit() - (sit() > rest() ? 0 : rest() - base), // 读屏按钮跟着它
    note(y) { g.note = Number(y) || 0; },
    demo() {
      if (reduced || !shows.can() || !free() || g.hold || g.demo || g.over || g.ph !== 'play' || g.clr || (!steps && (g.sel || begun()))) return false;
      shows.did();
      g.demo = steps && (g.moved || begun()) ? { t: null, tool: true } : { t: null, slot: g.sel ? g.sel.slot : n > 2 ? 1 : 0 };
      return true;
    },
    nudge() {
      if (reduced || !free() || g.hold || g.demo || g.over || g.ph !== 'play' || g.clr || g.moved) return false;
      g.demo = { t: null, slot: g.sel ? g.sel.slot : n > 2 ? 1 : 0 };
      return true;
    },
    // 收尾演完了，画面那边调
    done() {
      g.ph = 'done';
      on('feel', 'cheer');
      on('settle', { seq: g.seq, ok: true });
    },
    // 直接到演完的样子。返回 true 说明是答对的，要画面接着合上。
    // trace：答错也把痕迹补到底，错位的字才看得全
    skip(trace) {
      g.demo = null;
      if (g.ph === 'in' || g.ph === 'show') {
        g.ph = 'play';
        g.s.forEach((s) => { s.a = 1; s.y = top + s.slot * h; s.vy = 0; });
        tool.y = rest();
        reset();
      }
      if (g.sent && g.res) {
        if (g.res.ok) finish(g.T);
        else {
          bad().forEach((k) => { g.fault[k] = g.T - 9; });
          finish(g.T);
          if (trace) {
            fx.wipe();
            g.clr = 0;
            g.front = g.end + 2;
            fx.sweep(START, g.front, LX + cx, Math.max(0, g.T - 9), 0);
          }
        }
      }
      if (settle) settle.at = g.T;
      return g.ph === 'win';
    },
  };
}

module.exports = { createModel };
