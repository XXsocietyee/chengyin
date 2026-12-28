// 一段一段走：每一层只在一段开头写一次样式，中间交给 transition，不逐帧写。
// 一段 = { a, b, ms, f, o }：从 a 走到 b，用 ms 毫秒；f 位移和缩放走的曲线（不给是匀速，样式里的曲线要和它一样）；o = [等多久, 变多久] 透明度自己的时间
// 姿势 = { x, y, r（度）, q（绕横轴，度）, s, o }，没写的不动
const clock = require('./clock.js');
const ARM = 34;   // 跳回起点以后隔这么久再走，两次样式才不会并成一次

const KEYS = ['x', 'y', 'r', 'q', 's', 'o'];
const REST = { x: 0, y: 0, r: 0, q: 0, s: 1, o: 1 };
const val = (p, k) => (p[k] === undefined ? REST[k] : p[k]);
const clamp = (v) => Math.min(1, Math.max(0, v));
const same = (a, b) => KEYS.every((k) => Math.abs(val(a, k) - val(b, k)) < 0.001);

/** 这一段走了 ms 毫秒时的姿势 */
function pose(g, ms) {
  const u = clamp(ms / g.ms), p = g.f ? g.f(u) : u, [d, n] = g.o || [0, g.ms], q = clamp((ms - d) / n), out = {};
  KEYS.forEach((k) => { const a = val(g.a, k), b = val(g.b, k); out[k] = a + (b - a) * (k === 'o' ? q : p); });
  return out;
}
/** 写进 style 的一句；每次项数和先后都一样，两头才接得上 */
function css(p, ms = 0, o = [0, ms]) {
  const n = (k) => +val(p, k).toFixed(3);
  return `transform:translate(${n('x')}px,${n('y')}px) rotate(${n('r')}deg) rotateX(${n('q')}deg) scale(${n('s')});opacity:${n('o')};transition-duration:${Math.round(ms)}ms,${Math.round(o[1])}ms;transition-delay:0ms,${Math.round(o[0])}ms`;
}

/** tracks = { 名字: 下一段(走了几秒) → 段 }；write({ 名字: 样式 }) */
function createEngine(write) {
  let list = [], timer = null, run = false;
  const ms = () => clock.now() * 1000;
  const rest = (t, now) => { const past = now - t.t0, g = t.g, o = g.o || [0, g.ms], left = Math.max(0, o[0] - past); return css(g.b, Math.max(0, g.ms - past), [left, Math.max(0, o[0] + o[1] - past - left)]); };
  function tick() {
    timer = null;
    if (!run) return;
    const now = ms(), out = {};
    list.forEach((t) => {
      if (t.arm) { if (now >= t.arm) { t.arm = 0; out[t.k] = rest(t, now); } return; }
      if (now < t.t0 + t.g.ms - 1) return;
      const was = t.g.b; t.g = t.next(now / 1000); t.t0 = now;
      if (same(was, t.g.a)) out[t.k] = rest(t, now); else { t.arm = now + ARM; out[t.k] = css(t.g.a); }
    });
    if (Object.keys(out).length) write(out);
    plan();
  }
  function plan() {
    clearTimeout(timer); timer = null;
    if (!run || !list.length) return;
    const now = ms(), due = Math.min(...list.map((t) => t.arm || t.t0 + t.g.ms));
    timer = setTimeout(tick, Math.max(8, due - now));
  }
  // brief 的（流星）停下就收掉，不定在半空
  const still = () => { const now = ms(), out = {}; list.forEach((t) => { t.arm = 0; const p = pose(t.g, now - t.t0); if (t.g.brief) p.o = 0; out[t.k] = css(p); }); if (list.length) write(out); };
  return {
    /** 换一批；先摆在起点，go 了才走 */
    set(tracks) { const now = ms(); list = Object.keys(tracks).map((k) => ({ k, next: tracks[k], g: tracks[k](now / 1000), t0: now, arm: 0 })); still(); if (run) { list.forEach((t) => { t.arm = now + ARM; }); plan(); } },
    go() { if (run) return; run = true; const now = ms(); list.forEach((t) => { t.arm = now + ARM; }); plan(); },
    /** 停在现在这一帧 */
    hold() { if (!run) return; run = false; clearTimeout(timer); timer = null; still(); },
    free() { run = false; clearTimeout(timer); timer = null; list = []; },
  };
}

module.exports = { createEngine, pose, css };
