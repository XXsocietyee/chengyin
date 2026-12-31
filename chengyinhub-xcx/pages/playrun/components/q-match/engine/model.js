'use strict';
// 连线的手和状态，不碰画布和 wx。规则、弹簧、时间搬自原型；原型当场知道对错，这里要问服务器：
//   碰住（t）→ 等（sent）→ 回来了（tv 从这一刻开始演）→ 咬死，或者弹开（off）
//   没交上（hold）：松开一条缝，一碰它就把同一对再交一次。
// 坐标：页面像素，y=0 是第一行的顶。s.x 是这条离茬口多远，0 就是贴上了。
const { clamp, smooth } = require('../../q-kit/u.js');
const { breath, demos } = require('../../q-kit/still.js');
const { D, X0 } = require('./type.js');

const LOOSE = 17;
const TOUCH = { paper: 0.40, survival: 0.14, stardust: 0.44, cyber: 0.30 };     // 碰上到有结果，原型就停这么久
// 阻尼都刚好够：一次到位，不来回摆
const SPRING = { paper: [420, 41], survival: [500, 45], stardust: [380, 39], cyber: [560, 48] };
const SPLIT = { paper: [120, 20], survival: [330, 36], stardust: [46, 9], cyber: [460, 27] };
const GRAB = { paper: [571, 45], survival: [400, 40], stardust: [400, 38], cyber: [940, 58] };
const KICK = { paper: 90, survival: 260, stardust: 110, cyber: 260 };
const GAP = 0.28;     // 一起交的：对了以后从上到下一对隔多久

/** 板子摆在哪：n 行，w 宽，top～bottom 之间。行高和偏上一点的位置照原型。
 * big = { N 左边几行, mid 屏高 55% 那条线 }，开了掷骰的才给：整块占空当的八成上下、中心在 mid；两边条数不一样，各自上下居中。
 * lead 左边第一行上面还有几条（右边的格子从 -lead 数起），rest 没碰以前右边整列错开几格：差单数时两列对不齐，手一碰它才滑过来对上。y 是左边第一行的顶 */
function layout(n, w, top, bottom, big) {
  if (big) {
    const more = n - big.N, lead = Math.floor(more / 2), rest = more % 2 ? -0.5 : 0, all = bottom - top;
    const H = Math.floor(Math.min(250, all / (n - rest), Math.max(56, (all * 0.8) / n)));
    const sw = w - 34, up = Math.max(top, Math.min(bottom - (n - rest) * H, big.mid - (n * H) / 2));   // 右边那一列静着的时候的顶
    return { H, y: Math.round(up + (lead - rest) * H), sw, xs: X0 + sw / 2, half: sw / 2, lead, rest };
  }
  const H = Math.floor(Math.min(126, (bottom - top) / n));
  const sw = w - 34;
  return { H, y: Math.round(top + Math.max(0, (bottom - top - n * H) * 0.36)), sw, xs: X0 + sw / 2, half: sw / 2 };
}

/**
 * o = { mat, N 左边几行, SN 右边几条, H, xs, sw, y 第一行的顶在画布里多低, lead, rest（见 layout）, step, reduced, rand(), kick(),
 *       bite(k, i) 推上去一对   all([[k, i]…]) 不逐项判时全碰住了
 *       settle({ok}) feel(name) busy(on) count(n) moved() }
 */
function createModel(o) {
  const { mat, N, SN, H } = o;
  const rm = !!o.reduced;
  const A = o.lead || 0;               // 格子从 -A 数到 SN - 1 - A，第 k 行正对第 k 格
  const h0 = rm ? 0.02 : TOUCH[mat];
  const rnd = o.rand || Math.random;
  const jit = () => (mat === 'cyber' ? 0 : (rnd() - 0.5) * (mat === 'survival' ? 0.014 : 0.03));
  const g = {
    mat, N, SN, H, rest: o.rest || 0, al: 0, t0: null, T: 0, split: false, ox: 0, lx: 0, lv: 0, fa: 0, fy: 0, fin: 0, rang: false, end: false, dr: new Float32Array(32),
    S: Array.from({ length: SN }, (_, i) => ({ i, slot: i - A, home: i, was: i, fade: 1, x: 0, y: (i - A + (o.rest || 0)) * H, r: 0, vx: 0, vy: 0, vr: 0, up: 0, al: 0, hold: 0, jx: mat === 'cyber' ? 0 : rnd() * 3 - 1.5, rj: jit(), on: null, done: false })),
    R: Array.from({ length: N }, (_, k) => ({ k, s: null, t: 0, tv: 0, ok: false, said: false, off: 0, sent: false, hold: false, cy: H / 2, near: 0 })),
  };
  const { S, R } = g;
  let T = 0;
  let di = 0;
  let hand = null;      // 手里的 {id, s, x0, y0, px, py, gx, gy, mv, go, left}
  let sel = null;       // 点选的那条
  let want = null;      // {s, k}：点了左边，那一行还咬着上一条；它弹开以后再过去
  let nud = null;       // 示范：哪条、到几点
  let later = [];
  let hands = 0;        // 碰过几下
  let early = false;    // 撕开以前就叫了示范
  const big = o.dice === true;
  const shows = demos(big);
  const draft = o.step === 'draft';
  const checking = () => draft && R.some(r => r.sent && !r.ok && !r.off);

  const at = (k) => S.find((s) => s.slot === k);
  const face = (s) => s.slot >= 0 && s.slot < N;      // 正对着左边的一行
  const line = (y) => Math.floor(y / H - g.rest);      // 手点在右边第几格
  const busyRow = (r) => !!(r && r.t && (r.ok || !r.off));
  const fixed = (r) => busyRow(r) && (o.step === true || r.ok || r.sent);      // 不逐项判时，还没交的能再拿开
  const drop = (x, y, a) => { if (mat === 'stardust' && !rm) { g.dr.set([(x + g.ox) * D, (y + (o.y || 0)) * D, T - g.t0, a], (di % 8) * 4); di += 1; } };
  // 错了的那一次跟外壳说一声；一起交的，全说完才说。原型从吃不住那一刻数 0.6 秒，灯牌 0.8
  const tell = (r) => { if (!r.due) return; r.due = false; if (!R.some((q) => q.due)) o.settle({ ok: false }); };
  const free = (r) => { tell(r); if (r.s) r.s.on = null; Object.assign(r, { s: null, t: 0, tv: 0, off: 0, ok: false, said: false, sent: false, hold: false }); };
  const after = (sec, fn) => { later.push({ at: T + sec, fn }); o.kick(); };

  function put(s, k) {
    const q = at(k);
    if (q && q !== s) { if (q.on) free(q.on); q.slot = s.slot; q.rj = jit(); }
    s.slot = k;
    o.moved();
  }
  function bite(r, s) {
    Object.assign(r, { s, t: T || 0.001, tv: 0, off: 0, said: false, ok: false, sent: false, hold: false, cy: H / 2 });
    s.on = r;
    nud = null;
    o.feel('touch');
    if (draft) { o.moved(); o.kick(); return; }
    if (o.step || R.every((q) => q.t && !q.off)) shows.done();
    if (o.step) { r.sent = true; o.bite(r.k, s.i); } else if (R.every((q) => q.t && !q.off)) { R.forEach((q) => { q.sent = true; q.hold = false; }); o.all(R.map((q) => [q.k, q.s.i])); }
    o.kick();
  }
  // 没交上的再交一次：给外面的内容和上一次一样
  function submit(step) {
    if (hand || checking() || R.some(r => !r.t || r.off || r.sent && !r.tv)) return;
    const todo = R.filter(r => !r.sent);
    if (!todo.length) return;
    sel = null;
    shows.done();
    if (step) {
      const r = todo[0];
      r.sent = true;
      o.bite(r.k, r.s.i);
    } else {
      R.forEach(r => { r.sent = true; });
      o.all(R.map(r => [r.k, r.s.i]));
    }
    o.kick();
  }
  function resend() {
    const w = R.filter((r) => r.hold);
    if (!w.length) return false;
    w.forEach((r) => { r.hold = false; });
    if (o.step) w.forEach((r) => o.bite(r.k, r.s.i)); else o.all(R.map((q) => [q.k, q.s.i]));
    o.kick();
    return true;
  }
  function win(r) {
    const { s } = r;
    if (hand && hand.s === s) hand.s = null;
    s.done = true;
    if (s.home !== r.k) { s.was = s.home; s.home = r.k; s.fade = rm ? 1 : 0; }   // 纹理接到这一行去，盖着换
    drop(o.xs, (r.k + 0.5) * H, 1);
    const n = R.filter((q) => q.ok && q.said).length;
    if (big && n < N) shows.touch();   // 还有下一对
    o.feel('snap');
    o.count(n);
    o.moved();
    if (want && want.k === r.k) { if (!sel) sel = want.s; want = null; }   // 那一行原来是对的：手里这条留着，另找地方
    if (n === N) { g.fin = T; g.fy = (r.k + 0.5) * H; }
  }
  function letGo(r) {
    if (r.ok || r.off) return;
    r.off = T;
    const { s } = r;
    if (o.step === 'draft') o.moved();
    if (big && o.step) s.bad = true;   // 弹开以后这一条淡着，看得出刚才错的是哪一对；手再碰就亮回来
    if (hand && hand.s === s) hand.s = null;
    s.vx += KICK[mat];
    drop(o.xs + 6, (r.k + 0.5) * H, 0.9);
    o.feel('touch');
    if (want && want.k === r.k) { const w = want; want = null; fly(w.s, w.k); }
  }

  /* ---------- 服务器 ---------- */
  function judge(r, ok, i) {
    if (!r || !r.t || r.tv) return;
    const wait = ok ? i * GAP : 0;
    r.warn = !draft || i === 0;   // 整份判错时条都弹开，只报一次错
    Object.assign(r, { ok, hold: false, sent: true, tv: Math.max(T, r.t + h0) + (rm ? 0 : wait) });
    r.due = !ok;
    o.kick();
  }
  /** v = { ok, rows 这次说的是哪几行，null 就是全部 } */
  function receive(v) {
    const w = R.filter((r) => r.t && r.sent && !r.tv && !r.off);
    const list = v.rows ? v.rows.map((k) => R[k]).filter((r) => w.includes(r)) : w;
    list.forEach((r, i) => judge(r, v.ok, i));
    return list.length;
  }
  const back = () => { R.forEach((r) => { if (r.t && r.sent && !r.tv) r.hold = true; }); shows.touch(); o.kick(); };
  const rejoin = () => { R.forEach((r) => { r.hold = false; }); o.kick(); };
  /** 一开就摆好：pairs [[行, 条]…] 已经连上的；wait 还在等的；slots 每条在第几格 */
  function restore(d) {
    if ((d.pairs || []).length || (d.wait || []).length) shows.touch();
    if (d.slots) d.slots.forEach((k, i) => { S[i].slot = k - A; });
    if ((d.pairs || []).length || (d.wait || []).length) g.rest = 0;
    (d.pairs || []).forEach(([k, i]) => {
      const s = S[i];
      if (!s || !R[k] || R[k].ok) return;
      put(s, k);
      Object.assign(R[k], { s, t: -99, tv: -99, ok: true, said: true, sent: true });
      Object.assign(s, { on: R[k], done: true, home: k, x: 0 });
    });
    (d.wait || []).forEach(([k, i, sent]) => { if (S[i] && R[k] && !R[k].t && !S[i].done) { put(S[i], k); S[i].on = R[k]; Object.assign(R[k], { s: S[i], t: 0.001, sent, hold: false }); } });
    S.forEach((s) => { s.y = (s.slot + g.rest) * H; });
    if (R.every((r) => r.ok)) { g.fin = -99; g.split = true; }
    o.moved();
    o.kick();
  }
  const kept = () => ({ slots: S.map((s) => s.slot + A), wait: R.filter((r) => r.t && !r.off && !r.ok).map((r) => [r.k, r.s.i, r.sent]) });

  /* ---------- 手 ---------- */
  function down(id, [px, py]) {
    if (checking()) return false;
    if (hand || g.fin || g.end || !g.split) return false;
    const x = px - g.ox;
    const k = Math.floor(py / H);
    const s = at(line(py));
    g.rest = 0;
    S.forEach((q) => { q.bad = false; });
    shows.touch();
    hands += 1;
    hand = { id, s: null, x0: x, y0: py, mv: 0, go: false, left: null, back: [] };
    if (x < o.xs + 4 && !(s && x > o.xs + s.x - 12)) hand.left = k;
    else if (s && !s.done && s.on && s.on.hold) { resend(); hand.again = true; } else if (s && !s.done && !fixed(R[s.slot])) {
      if (s.on) { hand.on = draft && s.on.off ? null : s.on; free(s.on); }
      if (want && want.s === s) { want = null; }
      // 换位后弹簧还在上一行时，连着拖也要从这次按到的格子算位移。
      const py0 = draft && Math.abs(s.y - s.slot * H) > H / 2 ? s.slot * H : s.y;
      Object.assign(hand, { s, px: s.x, py: py0, gx: s.x, gy: py0 });
      nud = null;
      drop(x, py, 0.45);
    }
    if (hand.left != null && R[k] && R[k].hold) { resend(); hand.again = true; }
    if (hand.left != null && !rm) g.lv += 80;     // 按住左边，那张纸跟着动一点
    o.busy(true);
    o.kick();
    return !!hand.s || hand.left != null || !!hand.again;   // 拿不动的（在等的、咬死的、空处）回假：外壳知道这一下没拿住东西
  }
  function move(id, [px, py]) {
    if (!hand || hand.id !== id) return;
    const x = px - g.ox;
    const dx = x - hand.x0;
    const dy = py - hand.y0;
    hand.mv = Math.max(hand.mv, Math.hypot(dx, dy));
    const { s } = hand;
    if (hand.left != null) { if (hand.mv > 6 && g.lx < 2) { g.lv += dx * 0.8; hand.x0 = x; o.kick(); } return; }
    if (!s) return;
    if (!hand.go && hand.mv > 5) { hand.go = true; sel = null; o.feel('touch'); }
    if (!hand.go) return;
    hand.gx = hand.px + dx;
    hand.gy = hand.py + dy;
    if (!s.on) {
      const j = Math.max(-A, Math.min(SN - 1 - A, Math.round(hand.gy / H)));
      if (j !== s.slot && !busyRow(R[j])) { hand.back.push(s.slot); put(s, j); }
    }
    o.kick();
  }
  function up(id, lost, end) {
    if (!hand || (id != null && hand.id !== id)) return;
    // 部分设备只在抬手时带上最后一段位移，不能把拖动当作轻点。
    if (draft && !lost && end && !hand.go) move(id, end);
    const q = hand;
    const { s } = q;
    hand = null;
    o.busy(false);
    if (q.left != null) { if (q.mv < 7 && !lost && !q.again) tapLeft(q.left); } else if (s && !lost) {
      if (!q.go) tap(s.i, true, !!q.on);
      else if (draft) {
        // 用松手的位置，不等弹簧追上手指。已摆的能换，判对的不能动。
        place(s, Math.round(q.gy / H));
      } else if (face(s) && !s.on && s.x < 10 && Math.abs(s.y - s.slot * H) < H * 0.5) bite(R[s.slot], s);
    } else if (s) {                                  // 被打断：怎么换过去的就怎么换回来，原来贴着的贴回去，不算交
      while (q.back.length) put(s, q.back.pop());
      if (q.on && !q.on.t && s.slot === q.on.k) { Object.assign(q.on, { s, t: T }); s.on = q.on; }
      if (draft) o.moved();
    }
    o.kick();
  }
  // 确认制：轻点合上同排，再点拆开。读屏仍可接着指定左侧目标行。
  function tap(i, direct, detached) {
    if (checking()) return;
    const s = S[i];
    if (!s || s.done || g.fin) return;
    S.forEach((q) => { q.bad = false; });
    shows.touch();
    hands += 1;
    if (s.on && s.on.hold) { resend(); return; }
    if (fixed(R[s.slot])) return;
    g.rest = 0;
    const unpin = s.on || detached;
    if (s.on) free(s.on);
    if (draft && face(s) && !unpin) {
      sel = direct ? null : s;
      bite(R[s.slot], s);
      return;
    }
    if (want && want.s === s) want = null;
    sel = draft ? s : sel === s ? null : s;
    o.feel('touch');
    o.moved();
    o.kick();
  }
  function place(s, k) {
    if (!R[k] || fixed(R[k])) { o.moved(); return; }
    sel = null;
    if (s.on) free(s.on);
    if (at(k) !== s) put(s, k);
    bite(R[k], s);
  }
  function tapLeft(k) {
    if (draft) {
      if (checking() || g.fin || !R[k] || fixed(R[k])) return;
      if (sel) place(sel, k);
      else tap(at(k).i, true);
      return;
    }
    if (R[k] && R[k].hold) { resend(); return; }
    const s = sel;
    if (!s || k < 0 || k >= N || g.fin || R[k].ok || (busyRow(R[k]) && !R[k].sent)) return;
    sel = null;
    if (busyRow(R[k])) { want = { s, k }; o.moved(); o.kick(); return; }
    want = null;
    fly(s, k);
  }
  function fly(s, k) {
    if (s.done || s.on || busyRow(R[k]) || g.fin) return;
    if (at(k) !== s) put(s, k);
    after(rm ? 0.02 : 0.34, () => { if (s.slot === k && !s.on && !s.done && !(hand && hand.s === s)) bite(R[k], s); });
  }

  /* ---------- 一行现在什么样 ---------- */
  // R 长合走了多远，near 靠近，bad 吃不住，bl 边往外鼓，wet 潮，ts 字往中间走了多少，fl 灯，mode 铁屑相吸还是相斥
  function look(r) {
    const { s } = r;
    const gap = s ? Math.max(0, s.x) : 0;
    const z = { dim: 0, R: 0, near: 0, bad: 0, bl: 0, wet: 0, ts: 0, fl: 1, cy: r.cy, mode: 0 };
    if (!s) return r.near > 0 ? Object.assign(z, { near: r.near }) : z;
    if (!r.t) {
      z.near = r.near;
      if (mat === 'paper') { z.wet = 34 * z.near; z.bl = Math.min(gap * D * 0.46, 13) * z.near * (0.8 + 0.2 * Math.sin(T * 5)); }
      return z;
    }
    if (draft && !r.sent) return z;
    if (!r.tv || T < r.tv) {
      // 贴着，还不知道对不对：压住不动，等久了只有明暗（dim）；没交、没交上是静的
      const t = T - r.t;
      z.dim = r.sent && !r.hold && !rm ? breath(t) : 0;
      z.near = r.hold ? 0.35 : 1;
      if (mat === 'paper') { z.wet = r.hold ? 16 : 34 + 24 * Math.min(1, t / h0); z.bl = gap * D * 0.5 + (r.hold ? 0 : 2); }
      if (mat === 'cyber') z.fl = r.hold ? 0.35 : 1;
      return z;
    }
    const t = T - r.tv;
    if (r.ok) {
      z.R = rm ? 2000 : t * { paper: 420, survival: 700, stardust: 460, cyber: 1100 }[mat];
      z.mode = 1;
      z.near = mat === 'cyber' ? 0 : Math.max(0, 1 - t / (mat === 'survival' ? 0.55 : 0.3));
      if (mat === 'paper') { z.wet = (58 + 90 * (1 - Math.exp(-t * 2.6))) * (1 - smooth(0.7, 2, t)); z.bl = 2; }
      z.ts = smooth(0.12, { paper: 0.95, survival: 0.5, stardust: 1.3, cyber: 0.42 }[mat], t);
      if (mat === 'cyber' && t < 0.36) z.fl = Math.sin(t * 95) + Math.sin(t * 61) > -0.1 ? 1 : 0.2;
      return z;
    }
    // 吃不住：松手弹开，一次到位
    const q = r.off ? T - r.off : -1;
    z.mode = -1;
    z.near = q < 0 ? 1 : Math.max(0, 1 - q / 0.7);
    z.bad = smooth(0, 0.25, t) * (q < 0 ? 1 : 1 - smooth(0.35, 1.25, q));
    if (mat === 'paper') {
      z.wet = 58 * (q < 0 ? 1 : 1 - smooth(1.1, 2.9, q));
      z.bl = q < 0 ? gap * D * 0.5 + 1 : q < 0.22 ? Math.min(gap * D * 0.5 + 1, 22) * (1 - smooth(0.12, 0.22, q)) : 0;
    }
    if (mat === 'cyber') { z.fl = Math.sin(t * 80) + Math.sin(t * 47) > 0.1 + t * 1.6 ? 1 : 0.06; if (q > 0.3) z.near = 0; }
    return z;
  }

  /* ---------- 一帧 ---------- */
  function step(dt0, now) {
    if (g.t0 === null) g.t0 = now;
    if (g.end) return false;
    let dt = dt0;
    T = now;
    g.T = now - g.t0;
    if (rm) dt = Math.max(dt, 0.016);
    let go = false;
    later.forEach((q) => { if (q.at == null) q.at = T + q.sec; });
    const due = later.filter((q) => T >= q.at);
    later = later.filter((q) => T < q.at);
    due.forEach((q) => q.fn());
    if (later.length) go = true;
    if (g.al < 1) g.al = g.fin === -99 || rm ? 1 : Math.max(g.al, clamp(g.T / 0.4));
    if (g.al < 1) go = true;
    if (!g.split && g.T > (rm ? 0 : 0.6)) { g.split = true; S.forEach((s) => { s.hold = T + (rm ? 0 : s.slot * 0.085); }); }
    if (!g.split) go = true;
    if (early) { go = true; if (g.T > 2.2) { early = false; if (!sel && !R.some((r) => r.t)) api.demo(); } }
    R.forEach((r) => { r.near = 0; if (!r.t) r.s = null; });
    // 拿着的那条正对着哪一行、离多近；贴住一会儿就算碰上
    const fr = hand && hand.s;
    if (fr && face(fr) && !fr.on && !R[fr.slot].t) {
      const r = R[fr.slot];
      const dy = Math.abs(fr.y - fr.slot * H);
      r.s = fr;
      r.cy = H / 2 + (fr.y - fr.slot * H) * 0.4;
      r.near = clamp(1 - fr.x / 24) * clamp(1.3 - dy / (H * 0.5));
      if (!draft && hand.go && fr.x < 2.5 && dy < H * 0.42 && Math.hypot(fr.vx, fr.vy) < 260) { hand.dw = (hand.dw || 0) + dt; if (hand.dw > 0.13) bite(r, fr); } else hand.dw = 0;
    }
    S.forEach((s) => { if (body(s, dt)) go = true; });
    // 左边那张也受力
    g.lv += (-g.lx * 420 - g.lv * 41) * dt;
    g.lx += g.lv * dt;
    if (Math.abs(g.lx) + Math.abs(g.lv) > 0.05) go = true; else { g.lx = 0; g.lv = 0; }
    R.forEach((r) => { if (r.t && row(r)) go = true; });
    if (R.some((r) => r.t && r.sent && !r.tv && !r.hold)) for (let i = 3; i < 32; i += 4) g.dr[i] *= Math.exp(-dt * 10);   // 在等：手带起来的水纹赶紧平
    if (hand && hand.s) go = true;
    if (mat === 'stardust') for (let i = 0; i < 8; i += 1) if (g.dr[i * 4 + 3] > 0 && g.T - g.dr[i * 4 + 2] < 2.6) go = true;
    if (nud) { if (nud.t == null) nud.t = T + nud.sec; if (nud.r) nud.r.near = Math.max(nud.r.near, 0.85); if (T > nud.t) nud = null; g.nud = nud; go = true; } else if (g.nud) g.nud = null;
    if (g.fin) { finale(); return !g.end; }
    return go;
  }
  function row(r) {
    if (!r.tv) {
      if (!r.sent || r.hold || rm) return T - r.t < 0.6;
      return true;
    }
    if (T < r.tv) return true;
    const t = T - r.tv;
    if (!r.said) { r.said = true; if (r.ok) win(r); else if (r.warn) o.feel('wrong'); }
    if (r.ok) return t < 2.6;
    if (!r.off && t > 0.22 && (!(hand && hand.s === r.s) || t > 1.5)) letGo(r);
    if (r.due && t > (mat === 'cyber' ? 0.8 : 0.6)) tell(r);   // 减弱动态也等，照网页
    if (r.off && T - r.off > (mat === 'paper' ? 3 : 1.6)) free(r);
    return true;
  }
  function body(s, dt) {
    const r = s.on;
    const held = !!hand && hand.s === s && !(r && r.ok);
    const lo = g.split && T >= s.hold ? LOOSE + s.jx : 0;
    let go = g.split && T < s.hold;
    let tx = lo;
    let ty = (s.slot + g.rest) * H;
    let tr = lo ? s.rj : 0;
    let q = SPRING[mat];
    if (draft && lo) {
      // 裂口从上往下收窄。错落只跟格子走，不能从条的位置看出配对。
      const spread = 1 - smooth(0, 0.85, s.slot / (SN - 1));
      tx = 1.2 + (lo - 1.2) * spread;
      ty += (s.slot % 2 ? 1 : -1) * Math.min(4, H * 0.04) * (0.3 + 0.7 * spread);
      q = SPLIT[mat];
    }
    if (r && busyRow(r)) {
      tx = r.hold ? 8 : draft && !r.sent ? 1.2 : 0;
      ty = r.k * H;
      tr = 0;
      q = r.hold ? SPRING[mat] : [640, 48];
      if (!r.ok && r.said) {
        if (held) tx = Math.max(0.6, hand.gx * 0.25);
        go = true;
      }
    } else if (held) {
      q = GRAB[mat];
      tx = Math.max(face(s) ? 0 : -60, hand.gx - (hand.mv > 2 || rm ? 0 : 3));     // 一按就往茬口动一点，不等拖开
      ty = hand.gy;
      tr = mat === 'cyber' ? 0 : clamp(Math.abs(s.vy) / 1300) * (s.vy > 0 ? 0.035 : -0.035);
    } else if (nud && nud.s === s) tx = nud.x;
    if (mat === 'stardust' && !rm && !hands && !s.done && !held && lo && !(r && busyRow(r))) { ty += Math.sin(T * 0.9 + s.i * 2) * 1.2; tr += Math.sin(T * 0.7 + s.i) * 0.005; go = true; }
    if (rm && !held) {
      if (Math.abs(tx - s.x) + Math.abs(ty - s.y) > 0.1) go = true;
      Object.assign(s, { x: tx, y: ty, r: tr, vx: 0, vy: 0, vr: 0 });
    } else {
      for (let n = 0, h = dt / 3; n < 3; n += 1) {
        s.vx += ((tx - s.x) * q[0] - s.vx * q[1]) * h;
        s.vy += ((ty - s.y) * q[0] - s.vy * q[1]) * h;
        s.vr += ((tr - s.r) * q[0] - s.vr * q[1]) * h;
        s.x += s.vx * h;
        s.y += s.vy * h;
        s.r += s.vr * h;
        if (s.x < 0 && face(s)) { s.x = 0; s.vx *= mat === 'survival' ? -0.15 : 0; }
      }
    }
    const u = held && !(r && r.t) ? (hand.go ? 1 : 0.6) : s === sel || (want && want.s === s) || (big && nud && nud.s === s) ? 0.6 : 0;     // 一按就拎起来，和点选的一样高
    const wa = g.fin && !s.done ? 0 : s.bad && g.al === 1 ? (draft ? 0.9 : 0.45) : g.al;     // 多出来的，左边全连上以后自己淡掉
    s.up += (u - s.up) * Math.min(1, dt * 14);
    if (!u && s.up < 0.01) s.up = 0;
    s.al = g.al < 1 || (rm && g.fin) ? wa : s.al + (wa - s.al) * Math.min(1, dt * 7);
    if (Math.abs(wa - s.al) < 0.004) s.al = wa;
    if (s.fade < 1) { s.fade = Math.min(1, s.fade + dt / 0.35); go = true; }
    return go || Math.abs(tx - s.x) + Math.abs(ty - s.y) > 0.12 || Math.abs(s.vx) + Math.abs(s.vy) > 0.8 || s.up !== u || s.al !== wa;
  }
  // 全连上：行和行之间的缝也长合，变回完整的一张
  function finale() {
    const f0 = rm ? 0 : mat === 'survival' || mat === 'cyber' ? 0.7 : 1.1;
    const t = g.fin === -99 ? 99 : T - g.fin - f0;
    if (t > 0) {
      g.fa = rm ? 4000 : t * 1150;
      g.ox = 9 * smooth(0, 0.6, t);
      if (!g.rang) { g.rang = true; if (t < 90) { drop(o.xs, g.fy, 1); o.feel('right'); } }
    }
    if (t > (rm ? 0.1 : mat === 'stardust' ? 1.7 : 1.35)) end();
  }
  function end() {
    g.dr.fill(0);
    R.forEach((r) => { r.t = -99; r.tv = -99; r.said = true; });
    S.forEach((s) => { if (s.done) Object.assign(s, { x: 0, y: s.home * H, r: 0, vx: 0, vy: 0, vr: 0, up: 0, al: 1, fade: 1 }); else s.al = 0; });
    Object.assign(g, { al: 1, fa: 4000, ox: 9, lx: 0, lv: 0, end: true });
    const p = mat === 'cyber' ? 8 : 12;
    o.settle({ ok: true, at: { x: X0 + g.ox - p, y: -p, w: o.sw + 2 * p, h: N * H + 2 * p } });
  }

  const api = {
    g, look, submit, step, down, move, up, tap, tapLeft, receive, back, rejoin, resend, restore, kept,
    cancel: () => up(null, true),
    sel: () => sel,
    touched: () => hands,
    // 没人动：最上面那条自己往里探一下，再退回来。没交上时动的是没交上的那条
    demo() {
      if (hand || g.fin || rm || !shows.can()) return;
      if (!g.split) { early = true; return; }          // 外壳一进场就叫，纸还没撕开：和原型一样进场 2.2 秒再动
      shows.did();
      const h = R.find((r) => r.hold);
      const s = h ? h.s : S.filter((q) => !q.done && !q.on).sort((a, b) => a.slot - b.slot)[0];
      if (h) { h.hold = false; later.push({ at: null, sec: 0.5, fn: () => { if (h.t && !h.tv && !h.off) h.hold = true; } }); } else if (s && !want && (!sel || big)) nud = { s: sel || s, t: null, x: 5, sec: big ? 0.7 : 0.38 };   // 画面闲着时钟没走，从醒来那一帧起算
      o.kick();
    },
    nudge() {
      if (hand || g.fin || g.end || !g.split || checking()) return false;
      const r = R.find((q) => !q.t || q.off);
      if (!r) return false;
      const s = at(r.k) || S.filter((q) => !q.done && !q.on).sort((a, b) => a.slot - b.slot)[0];
      if (!s) return false;
      // draft 底部行裂口收窄到约 1.2px；太贴近时向右弹开 14px 再弹回，否则向左靠 12px
      const tx = s.x >= 8 ? Math.max(0, s.x - 12) : s.x + 14;
      nud = { s, r, t: null, x: rm ? s.x : tx, sec: 0.4, rm };
      g.nud = nud;
      o.kick();
      return true;
    },
    /** 直接摆成演完的样子。pairs 是服务器说对的那几对；判对来晚了，手上可能已经换过别的 */
    skip(pairs) {
      if (g.end) return;
      const p = pairs || [];
      R.forEach((r) => { r.due = false; });
      if (p.length === N) {
        p.forEach(([k, i]) => { const r = R[k]; if (r.t && r.s && r.s.i !== i) free(r); });
        p.forEach(([k, i]) => { const { on } = S[i]; if (on && on.k !== k) free(on); });
        restore({ pairs: p });
      }
      if (R.every((r) => r.ok)) {
        R.forEach((r) => { Object.assign(r, { t: -99, tv: -99, said: true }); Object.assign(r.s, { done: true, home: r.k, fade: 1 }); });
        g.fin = -99;
        g.split = true;
      }
      o.kick();
    },
  };
  return api;
}

module.exports = { createModel, layout, LOOSE, TOUCH };
