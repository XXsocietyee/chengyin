'use strict';
// 证据表：手和状态。点一行是选它，横着划过去是划掉，再划一下或者点一下就恢复。对错只听外面的回执。
// 规则照旧组件 playkit-qa：划掉的行按「这一局 + 这一站」记住；划掉选着的那行就取消选中；选错过的行不能再选。
const { clamp, mix, smooth } = require('../../q-kit/u.js');
const { breath, demos } = require('../../q-kit/still.js');

const STRIKES = new Map();
const CAP = 40;
const keep = {
  load: (key) => new Set(STRIKES.get(key) || []),
  save(key, set) {
    STRIKES.delete(key);
    if (set.size) STRIKES.set(key, Array.from(set));
    while (STRIKES.size > CAP) STRIKES.delete(STRIKES.keys().next().value);
  },
};
const HOLD = 0.62;    // 至少等这么久才揭晓，和竹简一样
const BAD = 1.15;
const WIN = 1.35;
const SHOW = 1.5;

/** o = {L 排版, memo, reduced, answer(i), settle({ok}), ready(按钮的字), feel(名字), changed()} */
function createModel(o) {
  const { L } = o;
  const still = !!o.reduced;
  const struck = keep.load(o.memo);
  const g = {
    L, ph: 'play', t: 0, now: 0, shown: still ? 1 : 0, sel: -1, y: 0, vy: 0, hot: 0, open: -1, win: 0, wait: 0, lost: false,
    rows: L.rows.map((r) => ({ id: r.id, on: 0, sx: L.x + L.w / 2, cut: struck.has(r.id) ? 1 : 0, c0: 0, struck: struck.has(r.id), bad: false, b: 0, dir: 1 })),
    rules: L.rules.map(() => ({ hot: 0, open: 0 })),
  };
  let held = null;
  let verdict = null;
  let label = '';
  let born = null;
  let demo = null;
  let turn = 0;
  const shows = demos();
  let to = null;        // 自己滚到哪

  const busy = () => g.ph !== 'play';
  const at = (py) => { const v = py - L.body; return v < 0 || v > L.view ? -1 : L.rows.findIndex((r) => v + g.y >= r.y && v + g.y < r.y + r.h); };
  function tell() {
    const s = g.ph !== 'play' || g.sel < 0 ? '' : g.lost ? '重试' : '确认';
    if (s !== label) { label = s; o.ready(s); }
  }
  // 规则每条在哪：折着的只占一行，展开的往下盖
  // 收成一排编号时（L.chip）都在同一行，展开的那条盖在表上
  const rule = (i) => { let y = L.top; if (L.chip) return y; for (let k = 0; k < i; k += 1) y += (L.fold ? 1 : L.rules[k].full.length) * L.rlh + 4; return y; };
  const ruleAt = (py, px) => (L.chip ? (g.open >= 0 && py > L.top + 34 && py < L.top + 44 + L.rules[g.open].full.length * L.rlh ? g.open : L.rules.findIndex((r) => py > L.top - 8 && py <= L.top + 34 && px >= r.x && px < r.x + r.w)) : L.rules.findIndex((r, i) => py >= rule(i) - 2 && py < rule(i) + (L.fold && g.open !== i ? 1 : r.full.length) * L.rlh + 3));

  function save() { keep.save(o.memo, struck); }
  function strike(i, on, dir) {
    const r = g.rows[i];
    if (busy() || !r || r.struck === on) return;
    r.struck = on;
    r.dir = dir || 1;
    if (on) struck.add(r.id); else struck.delete(r.id);
    save();
    if (on && g.sel === i) g.sel = -1;
    o.feel('snap');
    o.changed();
    tell();
  }
  function pick(i, x) {
    const r = g.rows[i];
    if (busy() || !r) return;
    shows.touch();
    if (r.bad) { o.feel('touch'); return; }
    if (r.struck) { r.struck = false; struck.delete(r.id); save(); }
    if (g.sel !== i) { g.sel = i; r.on = 0; r.sx = x == null ? L.x + 30 : x; g.lost = false; }
    o.feel('touch');
    o.changed();
    tell();
  }
  function restoreAll() {
    if (busy() || !g.rows.some((r) => r.struck)) return;
    g.rows.forEach((r) => { r.struck = false; });
    struck.clear();
    save();
    o.feel('snap');
    o.changed();
  }
  function toggle(i) { if (!L.fold || !L.rules[i] || (!L.chip && L.rules[i].full.length < 2)) return; g.open = g.open === i ? -1 : i; o.changed(); }

  function down(id, x, y) {
    if (busy() || held) return false;
    shows.touch();
    demo = null;
    to = null;
    if (g.shown < 1) g.shown = 1;
    const k = ruleAt(y, x);
    held = { id, x, y, i: k >= 0 ? -1 : at(y), rule: k, y0: g.y, k: '', x1: x, ly: y };
    g.vy = 0;
    return held.i >= 0 || held.rule >= 0;
  }
  function move(id, x, y) {
    const h = held;
    if (!h || h.id !== id) return;
    const dx = x - h.x;
    const dy = y - h.y;
    if (!h.k && Math.hypot(dx, dy) > 8) h.k = Math.abs(dx) > Math.abs(dy) && h.i >= 0 ? 'cut' : 'roll';
    h.x1 = x;
    if (h.k === 'roll') { g.vy = mix(g.vy, (h.ly - y) * 60, 0.5); h.ly = y; g.y = Math.max(0, Math.min(L.max, h.y0 - dy)); }
  }
  function up(id, broken) {
    const h = held;
    if (!h || h.id !== id) return;
    held = null;
    if (broken) { g.vy = 0; return; }
    if (h.k === 'cut') { if (Math.abs(h.x1 - h.x) > L.w * 0.26) strike(h.i, !g.rows[h.i].struck, Math.sign(h.x1 - h.x)); return; }
    if (h.k) return;
    g.vy = 0;
    if (h.i >= 0) { if (L.chip) g.open = -1; pick(h.i, h.x); } else if (h.rule >= 0) toggle(h.rule);
  }

  function submit() {
    if (busy() || g.sel < 0) return;
    held = null; demo = null; verdict = null;
    g.ph = 'hold'; g.t = 0; g.lost = false;
    show(g.sel);
    tell();
    o.feel('snap');
    o.answer(g.sel);
  }
  // 那一行滚到看得见
  function show(i) { const r = L.rows[i]; if (r) to = Math.max(0, Math.min(L.max, r.y < g.y ? r.y : r.y + r.h > g.y + L.view ? r.y + r.h - L.view : g.y)); }

  function finish() { g.ph = 'done'; g.win = 1; g.wait = 0; g.rows.forEach((r, i) => { r.on = i === g.sel ? 1 : 0; }); tell(); o.settle({ ok: true }); }
  function judge() {
    const { t } = g;
    if (g.ph === 'hold') {
      if (!verdict || t < (still ? 0.1 : HOLD)) return;
      const v = verdict;
      g.t = 0;
      if (v.kind === 'back') { g.ph = 'play'; g.lost = true; tell(); return; }
      if (v.kind === 'win') { g.ph = 'win'; g.rows.forEach((r) => { r.struck = false; }); g.hot = 0; g.open = -1; o.feel('right'); return; }
      g.ph = 'bad';
      if (g.sel >= 0) g.rows[g.sel].bad = true;
      g.sel = -1;
      g.hot = v.rule || 0;
      if (g.hot && L.fold) g.open = g.hot - 1;      // 违反的那条自己展开
      o.feel('wrong');
      o.changed();
    } else if (g.ph === 'bad' && t > (still ? 0.1 : BAD)) {
      const i = verdict.over && verdict.answer ? g.rows.findIndex((r) => r.id === verdict.answer) : -1;
      if (i >= 0) { g.ph = 'show'; g.t = 0; g.sel = i; g.rows[i].struck = false; g.rows[i].on = 0; g.rows[i].sx = L.x + 30; show(i); return; }
      g.ph = verdict.over ? 'end' : 'play';
      o.settle({ ok: false });
    } else if (g.ph === 'show' && t > SHOW) { g.ph = 'end'; o.settle({ ok: false }); } else if (g.ph === 'win') {
      g.win = still ? 1 : smooth(0.1, 0.85, t);
      if (t > (still ? 0.05 : WIN)) finish();
    }
  }

  /** 秒。返回 true 就还要下一帧 */
  function step(dt, now) {
    g.now = now;
    if (born == null) born = now;
    g.t += dt;
    let on = false;
    if (g.shown < 1) { g.shown = clamp((now - born) / 0.9); on = true; if (g.shown >= 1 && !still && shows.can()) shows.did(); if (g.shown >= 1 && !still) demo = demo || { i: 0, t: -0.5, k: 'cut' }; }
    if (busy() && g.ph !== 'done' && g.ph !== 'end') { judge(); on = true; }
    const go = (v, want, k) => { if (still || Math.abs(want - v) < 0.004) return want; on = true; return v + (want - v) * (1 - Math.exp(-dt * k)); };
    g.wait = g.ph === 'hold' && !still ? breath(g.t) : go(g.wait, 0, 9);   // 等久了选中的那行慢慢明暗
    if (demo) {
      demo.t += dt;
      if (demo.t > 1.05) { turn += 1; demo = null; }
      on = true;
    }
    g.demo = demo && demo.t > 0 ? { i: demo.i, k: demo.k, u: Math.sin(Math.PI * clamp(demo.t / 1.05)) } : null;
    g.rows.forEach((r, i) => {
      const h = held && held.k === 'cut' && held.i === i ? held : null;
      let want = r.struck ? 1 : 0;
      r.c0 = 0;
      if (h) {
        const far = clamp(Math.abs(h.x1 - h.x) / (L.w * 0.8));
        want = r.struck ? 1 - far : far;
        r.dir = Math.sign(h.x1 - h.x) || 1;
      } else if (g.demo && g.demo.i === i && g.demo.k === 'cut' && !r.struck) { want = g.demo.u * 0.5; r.dir = 1; }
      r.cut = go(r.cut, want, h ? 40 : 14);
      r.on = go(r.on, g.sel === i ? 1 : held && held.i === i && !held.k && !r.struck ? 0.3 : g.demo && g.demo.i === i && g.demo.k === 'on' ? g.demo.u * 0.5 : 0, 16);
      r.b = go(r.b, r.bad ? 1 : 0, 6);
    });
    g.rules.forEach((r, i) => { r.hot = go(r.hot, g.hot === i + 1 ? 1 : 0, 6); r.open = go(r.open, g.open === i ? 1 : 0, 14); });
    if (to != null) { g.y = go(g.y, to, 10); if (g.y === to) to = null; } else if (!held && Math.abs(g.vy) > 6) { g.y = Math.max(0, Math.min(L.max, g.y + g.vy * dt)); g.vy *= Math.exp(-dt * 4.5); if (g.y <= 0 || g.y >= L.max) g.vy = 0; on = true; }
    return on || !!held;
  }

  return {
    g, step, down, move, up, submit, restoreAll, toggle, rule, busy,
    choose: (i) => pick(i),
    strike: (i) => strike(i, !(g.rows[i] || {}).struck),
    /** {kind:'win', pick} | {kind:'wrong', rule, over, answer} | {kind:'back'} */
    receive(v) {
      if (g.ph === 'done' || g.ph === 'end' || g.ph === 'win') return;
      if (g.ph !== 'hold') {              // 当成没交上以后才到的，照样演完
        if (v.kind === 'back') return;
        g.ph = 'hold'; g.t = HOLD;
      }
      const i = g.rows.findIndex((r) => r.id === v.pick);
      if (i >= 0 && v.kind !== 'back') g.sel = i;
      verdict = v;
      tell();
    },
    demo() { if (busy() || held || demo || still || !shows.can()) return; const f = g.rows.map((r, i) => i).filter((i) => !g.rows[i].struck && !g.rows[i].bad && i !== g.sel && L.rows[i].y >= g.y && L.rows[i].y + L.rows[i].h <= g.y + L.view + 1); if (f.length) shows.did(); if (f.length) demo = { i: f[turn % f.length], t: 0, k: turn % 2 ? 'on' : 'cut' }; },
    nudge() { if (busy() || held || demo || still) return false; const f = g.rows.map((r, i) => i).filter((i) => !g.rows[i].struck && !g.rows[i].bad && i !== g.sel && L.rows[i].y >= g.y && L.rows[i].y + L.rows[i].h <= g.y + L.view + 1); if (!f.length) return false; demo = { i: f[turn % f.length], t: 0, k: 'on' }; return true; },
    /** {right:id} 已经答对；{wrong:[id], rule, sel:id} 重进、换配色以前的样子 */
    restore({ right, wrong, rule: hot, sel }) {
      const find = (id) => g.rows.findIndex((r) => r.id === id);
      (wrong || []).forEach((id) => { const r = g.rows[find(id)]; if (r) { r.bad = true; r.b = 1; } });
      if (hot) { g.hot = hot; if (L.fold) g.open = hot - 1; if (g.rules[hot - 1]) { g.rules[hot - 1].hot = 1; g.rules[hot - 1].open = L.fold ? 1 : 0; } }
      if (right != null) { g.sel = find(right); g.shown = 1; g.hot = 0; g.open = -1; g.rows.forEach((r) => { r.struck = false; r.cut = 0; r.bad = false; r.b = 0; }); g.rules.forEach((r) => { r.hot = 0; r.open = 0; }); finish(); return; }
      const i = find(sel);
      if ((wrong || []).length || sel) shows.touch();
      if (i >= 0 && !g.rows[i].bad && !g.rows[i].struck) { g.sel = i; g.rows[i].on = 1; tell(); }
    },
    skip() { if (g.ph === 'win') finish(); },
    cancel() { if (held) up(held.id, true); },
  };
}

module.exports = { createModel, keep };
