/* 排队和时间。一次只演一件，同一个 id 只演一次；拆掉以后不留定时器。
   clock = {now(), raf(fn), caf(id)}：core/clock.js 的，外面套了一层能停的（切后台）
   out = {row(排 | null), icon({n, pop}), last(真假), bye(), hit(), drop(), feel(name), done(id), open(box, cb), close()}
   open 把画布准备好以后叫 cb({ctx, px})，拿不到就 cb(null)：那就直接到结果，数还是对的。画布从头到尾只有一块。 */
const { plan, BYE, GAP, TYPES } = require('./plan.js');
const PATIENCE = 400;   // 画布这么久还没好就不等了

function makePlayer({ clock, out, view, skin, reduced }) {
  const o = { view, skin, reduced: !!reduced, show: false, over: false, duel: false }, seen = {}; let wait = [], cur = null, raf = 0, timer = 0, gap = 0, dead = false, open = false, row = null;
  /* 过 ms 毫秒做一件事，回一个取消；时钟有 later 就用单个定时器，假时钟退回 raf */
  const after = (fn, ms) => {
    if (typeof clock.later === 'function') return clock.later(ms, fn);
    const due = clock.now() + ms; let id = 0; const loop = () => { if (clock.now() >= due) fn(); else id = clock.raf(loop); }; id = clock.raf(loop); return () => clock.caf(id);
  };
  const stopRow = () => { if (timer) timer(); timer = 0; };
  const later = (fn, ms) => { stopRow(); timer = after(() => { timer = 0; fn(); }, ms); };
  const leave = ms => later(() => { out.bye(); later(() => { row = null; out.row(null); }, BYE); }, ms);
  const shut = () => { if (open) { open = false; out.close(); } };
  const still = j => !dead && cur === j;
  const calm = () => { if (row && row.last && !dead) { row.last = false; out.last(false); leave(200); } };

  const DO = {
    row(m) { stopRow(); row = { k: m.row.k, last: false }; out.row(m.row); },
    drop() { if (!o.reduced && out.drop) out.drop(); },
    icon(m) { out.icon(m); }, hit() { if (!o.reduced) out.hit(); }, feel(m) { out.feel(m.name); }
  };
  /* 把到点的事做掉。中途被拆、被收起就停 */
  function marks(j) { const M = j.p.marks; while (still(j) && j.i < M.length && M[j.i].at <= j.el) { const m = M[j.i++]; DO[m.do](m); } }
  function finish(j) {
    j.el = Infinity; marks(j); if (!still(j)) return;
    cur = null; const p = j.p;
    if (p.k) { if (p.last && !o.over) { stopRow(); row.last = true; out.last(true); out.feel('last'); } else leave(p.hold); }
    if (dead) return;
    if (!(wait.length && o.show && !o.reduced)) shut();
    if (o.reduced && wait.length && !gap) gap = after(() => { gap = 0; kick(); }, GAP);
    out.done(j.ev.id); kick();
  }
  function tick() {
    raf = 0; const j = cur; if (!j || dead) return;
    const n = clock.now(), d = Math.max(0, n - j.t); j.t = n;
    if (j.cv === undefined && j.el + d >= j.p.wait) { j.el = Math.max(j.el, j.p.wait); j.late += d; if (j.late > PATIENCE) j.cv = null; } else j.el += d;
    if (j.cv === null) j.el = j.p.ms;
    marks(j); if (!still(j)) return;
    if (j.el >= j.p.ms) return finish(j);
    if (j.cv) { const { ctx, px } = j.cv, b = j.p.box; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, Math.ceil(b.w * px), Math.ceil(b.h * px)); ctx.setTransform(px, 0, 0, px, -b.x * px, -b.y * px); j.p.paint(ctx, j.el, px); }
    raf = clock.raf(tick);
  }
  function kick() {
    if (dead || cur || gap || !o.show) return;
    const ev = wait.shift(); if (!ev) return shut();
    if (ev.type === 'nova' && o.duel) { out.done(ev.id); return kick(); }   // 掷骰画面里那二十道光归 run-win，不画第二遍
    const p = plan(ev, o), j = cur = { ev, p, el: 0, t: clock.now(), i: 0, late: 0, cv: p.box ? undefined : null };
    if (!p.ms) return finish(j);
    if (p.box) { open = true; out.open(p.box, cv => { if (cur === j && j.cv === undefined) j.cv = cv || null; }); } else { j.cv = false; shut(); }
    marks(j); if (still(j)) raf = clock.raf(tick);
  }
  return {
    push(ev) {
      if (dead || !ev || ev.id == null) return false;
      const id = '#' + ev.id; if (seen[id]) return false; seen[id] = 1;
      if (TYPES.indexOf(ev.type) < 0) { out.done(ev.id); return false; }   // 不认识的也回一声，别让外面一直等
      wait.push(Object.assign({}, ev)); kick(); return true;
    },
    set(v) {
      if (dead) return; const was = o.show; Object.assign(o, v); if (o.reduced && cur) cur.el = cur.p.ms, cur.cv = cur.cv || null;
      if (was && !o.show) {   // 收起：正在演的和排着的都算演完，外面不会白等
        const all = (cur ? [cur.ev] : []).concat(wait); cur = null; wait = []; if (raf) clock.caf(raf); raf = 0; if (gap) gap(); gap = 0; stopRow(); row = null; out.row(null); shut(); all.forEach(e => { if (!dead) out.done(e.id); });
      } else { if (o.over) calm(); kick(); }
    },
    /* 这道题做完了：只剩一颗的那颗不再跳 */
    over: calm,
    free() { if (dead) return; dead = true; if (raf) clock.caf(raf); if (gap) gap(); stopRow(); raf = gap = 0; cur = null; wait = []; shut(); },
    get busy() { return !!cur || wait.length > 0; }
  };
}
module.exports = { makePlayer };
