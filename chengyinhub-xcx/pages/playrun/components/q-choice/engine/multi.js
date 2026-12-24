'use strict';
// 竹简多选。材质、排字、画法都用单选那一套，换的只有手：一根竹简往右抽，抽出一半就停住，再点一下推回去。
// 交了以后：对，没抽的压扁、抽出来的归位撑大；错，抽出来的一起被撞回去，墨晃开又收拢，不说是哪几根。
const { layout } = require('./type.js');
const { EDGE, FLAT, WIN_SEC, HOLD_SEC } = require('./model.js');

const OUT = 30;         // 抽出来多远
const INSET = 10;       // 整卷比单选窄一点，抽出来才有地方去
const LEFT = 48;        // 字从哪里起
const SHOW_SEC = 1.7;   // 次数用完、服务器给了答案：摆出来看多久

const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** o 同 createModel，另有 answer([第几句]) 和 ready(按钮的字，空 = 收起)；changed() 哪几句抽着变了 */
function createMulti(o) {
  const mat = o.mat === 'cyber' ? 'cyber' : 'paper';
  const still = !!o.reduced;
  const avail = o.bottom - o.top - EDGE * 2;
  const plan = layout(o.options.map((q) => q.label), avail, o.W, o.measure, false);
  // 矮屏加长字：下面还有按钮，放不下就把每根的上下空收紧，不伸到按钮底下
  if (plan.sum > avail) {
    const text = plan.rows.reduce((s, q) => s + q.h, 0);
    const pad = Math.max(3, (avail - text) / plan.rows.length);
    plan.rows.forEach((q) => { q.need = q.h + pad; });
    plan.sum = text + pad * plan.rows.length;
  }
  const n = o.options.length;
  const grow = Math.max(0, Math.min(avail - plan.sum, plan.sum * 0.42));
  const g = {
    mat, n, plan, FLAT, EDGE, inset: INSET, left: LEFT, out: OUT,
    mid: plan.rows.every((q) => q.lines.length < 3 && q.w < 220 && q.lines[0].big),
    shown: still ? 1 : 0, glow: 0, dust: 0, spill: 0, stretch: 1, press: 0, one: null, jaw: [0, 0], state: '', over: false,
  };
  let y = o.top + EDGE + (avail - plan.sum - grow) * 0.55;
  g.rows = plan.rows.map((q, i) => {
    const H = q.need + grow * q.need / plan.sum;
    const r = { i, id: o.options[i].id, lines: q.lines, w: q.w, h: q.h, H, y0: y, cy: y + H / 2, fail: 0, win: 0, k: 1, s: 0, y, on: false, pull: 0, v: 0 };
    y += H;
    return r;
  });
  const center = (g.rows[0].y0 + y) / 2;
  let open = still ? 1 : 0;      // 摊开了多少
  let held = null;
  let t0 = null;
  let tj = 0;
  let now = 0;
  let verdict = null;
  let demo = null;               // {i, at}
  let turn = 0;
  let label = '';
  let lost = false;              // 上一次没交上

  const height = (q) => (FLAT + (q.H - FLAT) * (1 - q.s)) * q.k;
  const picks = () => g.rows.filter((q) => q.on).map((q) => q.i);
  const busy = () => g.over || !!g.state;

  function place() {
    if (!g.state && !g.over) g.rows.forEach((q) => { q.s = 1 - open; });
    const sum = g.rows.reduce((a, q) => a + height(q), 0);
    let c = center - sum / 2;
    g.y0 = c - EDGE;
    g.rows.forEach((q) => { q.y = c; c += height(q); });
    g.y1 = c + EDGE;
    const on = g.rows.filter((q) => q.on);
    const a = on[0] || g.rows[0];
    const b = on[on.length - 1] || g.rows[n - 1];
    g.jaw = [a.y, b.y + height(b)];
  }
  function tell() {
    const s = busy() || !picks().length ? '' : lost ? '重试' : '提交';
    if (s !== label) { label = s; o.ready(s); }
  }
  function set(q, on) {
    if (q.on === on) return;
    q.on = on;
    g.dust = 0.5;
    o.feel('snap');
    o.changed();
    tell();
  }
  function wake() { demo = null; if (open < 1) { open = 1; g.shown = 1; } place(); }

  function down(id, x, py) {
    if (busy() || held) return false;
    wake();
    const q = g.rows.find((r) => py >= r.y && py < r.y + height(r));
    if (!q) return false;
    held = { id, q, x, y: py, from: q.on ? 1 : 0, drag: false, off: false };
    o.feel('touch');
    return true;
  }
  function move(id, x, py) {
    if (!held || held.id !== id) return;
    const d = x - held.x;
    if (!held.drag) {
      if (Math.abs(py - held.y) > 14 && Math.abs(py - held.y) > Math.abs(d)) held.off = true;
      if (Math.abs(d) < 6 || held.off) return;
      held.drag = true;
    }
    held.to = Math.max(-0.12, Math.min(1.3, held.from + d / (OUT * 1.6)));
  }
  function up(id, broken) {
    if (!held || held.id !== id) return;
    const h = held;
    held = null;
    if (busy() || broken) return;
    if (h.drag) set(h.q, h.to > 0.5);
    else if (!h.off) set(h.q, !h.q.on);
  }
  /** 读屏、没有画布时：点一下抽出来，再点一下推回去 */
  function choose(i) { if (busy() || !g.rows[i]) return; wake(); set(g.rows[i], !g.rows[i].on); }

  const fresh = () => { if (o.now) now = Math.max(now, o.now()); };   // 停着时不走帧，钟是旧的
  function submit() {
    if (busy() || !picks().length) return;
    fresh();
    held = null;
    demo = null;
    g.state = 'hold';
    tj = now;
    verdict = null;
    lost = false;
    g.dust = 1;
    tell();
    o.feel('snap');
    o.answer(picks());
  }

  function judge() {
    const t = now - tj;
    const on = g.rows.filter((q) => q.on);
    if (g.state === 'hold') {
      // 在等：抽出来的几根绷着轻轻颤，对和错一个样
      on.forEach((q) => { q.shake = still ? 0 : Math.sin(t * 90 + q.i) * 0.03 * smooth(0.15, 0.6, t); });
      if (!verdict || t < (still ? 0.15 : HOLD_SEC)) return;
      tj = now;
      g.rows.forEach((q) => { q.shake = 0; });
      if (verdict.kind === 'back') { g.state = ''; lost = true; tell(); return; }
      if (verdict.kind === 'win') { g.state = 'win'; o.feel('right'); return; }
      g.state = 'crush';
      g.hit = on;
      g.dust = 1.6;
      on.forEach((q) => { q.on = false; q.v = -9; });
      o.feel('wrong');
    } else if (g.state === 'crush') {
      const T = still ? 0.02 : 1.1;
      g.hit.forEach((q) => { q.fail = t >= T ? 0 : 0.46 * Math.sin(Math.PI * cl(t / T)); });
      if (t < T) return;
      g.hit = null;
      o.changed();
      const key = verdict.over ? g.rows.filter((q) => verdict.answers.indexOf(q.id) >= 0) : [];
      if (key.length) { key.forEach((q) => { q.on = true; }); g.state = 'show'; tj = now; o.changed(); return; }
      g.state = verdict.over ? 'end' : '';
      g.over = !!verdict.over;
      o.settle({ ok: false });
    } else if (g.state === 'show') {
      on.forEach((q) => { q.win = still ? 1 : smooth(0.2, 0.9, t); });
      g.glow = on[0].win;
      if (t > SHOW_SEC) { g.state = 'end'; g.over = true; o.settle({ ok: false }); }
    } else if (g.state === 'win') {
      const T = still ? 0.02 : WIN_SEC[mat];
      const e = still ? 1 : 1 - Math.exp(-t * 6.5) * Math.cos(t * 13);
      g.rows.forEach((q) => { if (q.on) { q.k = mix(1, 1.1, e); q.win = smooth(0, 0.8, t / T); } else q.s = smooth(0, 0.3, t); });
      g.glow = cl(t / T);
      if (!still && t > T + 0.25) g.set = true;   // 不再变样了，先去存成品图，见 model.js 的 SNAP_SEC
      if (t > T + 0.45) finish();
    }
  }
  function finish() {
    g.rows.forEach((q) => { q.shake = 0; q.pull = 0; q.v = 0; q.fail = 0; if (q.on) { q.k = 1.1; q.win = 1; q.s = 0; } else q.s = 1; });
    g.glow = 1; g.shown = 1; open = 1; g.dust = 0; g.state = 'done'; g.over = true;
    place();
    tell();
    o.settle({ ok: true });
  }

  function step(dt, at) {
    now = at;
    if (t0 === null) t0 = at;
    const t = at - t0;
    if (!g.set) g.time = t;
    if (g.over) { g.live = false; return mat === 'cyber' && !still; }
    let on = false;
    if (g.shown < 1) { g.shown = cl(t / 0.8); on = true; }
    if (open < 1) { const u = cl((t - 0.25) / 0.7); open = 1 - (1 - u) ** 3; if (u >= 1) demo = demo || { i: 0, at: at + 0.5 }; on = true; }
    if (g.state) { judge(); on = true; }
    g.rows.forEach((q) => {
      let to = q.on && g.state !== 'win' && g.state !== 'done' ? 1 : 0;
      if (held && held.q === q) to = held.drag ? held.to : to ? 0.92 : 0.1;
      if (demo && g.rows[demo.i] === q) {
        const u = (at - demo.at) / 0.9;
        if (u >= 1) { demo = null; turn += 1; } else if (u > 0) to = Math.sin(Math.PI * u) * 0.62;
        on = true;
      }
      if (still) { q.pull = to; return; }
      const steps = Math.max(1, Math.ceil(dt / 0.008));
      const h = dt / steps;
      for (let i = 0; i < steps; i += 1) { q.v += ((to - q.pull) * (mat === 'cyber' ? 420 : 210) - q.v * (mat === 'cyber' ? 30 : 19)) * h; q.pull += q.v * h; }
      if (Math.abs(to - q.pull) < 0.002 && Math.abs(q.v) < 0.02) { q.pull = to; q.v = 0; } else on = true;
    });
    g.dust *= Math.exp(-dt * 3.4);
    if (g.dust > 0.01) on = true; else g.dust = 0;
    if (!g.over) place();
    g.live = on || !!held;
    return g.live || (mat === 'cyber' && !still);
  }

  place();
  return {
    g, height, step, down, move, up, choose, submit, busy, picks,
    /** {kind:'win', picks} | {kind:'wrong', over, answers} | {kind:'back'} */
    receive(v) {
      if (g.over) return;
      if (g.state === 'hold') { verdict = v; return; }
      // 当成没交上以后才到的：照样演完，外壳在等
      if (v.kind === 'back') return;
      if (v.kind === 'win') { g.rows.forEach((q) => { q.on = v.picks && v.picks.length ? v.picks.indexOf(q.id) >= 0 : q.on; }); }
      g.state = 'hold'; tj = now - HOLD_SEC; verdict = v; held = null; demo = null;
      tell();
    },
    demo() { if (busy() || held || still || demo) return; fresh(); const L = g.rows.filter((q) => !q.on); if (L.length) demo = { i: L[turn % L.length].i, at: Math.max(now, (t0 || 0) + 1) }; },
    /** {right:[id]} 已经答对；{on:[第几句]} 换配色、转屏以前抽着的 */
    restore({ right, on }) {
      if (right) { g.rows.forEach((q) => { q.on = right.indexOf(q.id) >= 0; }); finish(); return; }
      (on || []).forEach((i) => { if (g.rows[i]) { g.rows[i].on = true; g.rows[i].pull = 1; } });
      if (on && on.length) { open = 1; g.shown = 1; place(); tell(); }
    },
    cancel() { if (held) up(held.id, true); },
  };
}

module.exports = { createMulti, OUT };
