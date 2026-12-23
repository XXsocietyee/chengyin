/* 对：把它拖远拖近，刚好填进那个影子，一共三个。原型 play3d.js fit，第一档。
   原型没有输：这里到了时长上限还没填完算输。 */
const space = require('../../run-pet/space.js');
/* ---- 小内核：八个文件里一字不差，extra-demo.js 会核对。只许写这几个文件，所以先各带一份；games/ 能放公用文件时合成一个 ----
   start({leg, seed, reduced, ask}) → state。input(state, ev)、step(state, ms) 都返回新的 state，不改旧的；state 只有数据，能存能重放。
   ev：{type:'down'|'move'|'up', x, near}（位置用 space.js 的 toGround 换好）、{type:'btn'}、{type:'hold', on}、{type:'pick', i}、{type:'quit'}。
   view(state) → {pet, items, pips:{n, of, him}, bar, btn:{text, hold, on, wait}, hint:{k, x, near, still}, say:{key, id}, fx:[{id, k, v}], end}
     lift：离地多高，1 = 抬到地平线那么高，屏幕上就是 脚的y - lift × (脚的y - 地平线y)。scale：身子在 near 之外再乘多少，照原型。
     fx、say 带 id，画过的 id 不再演；pet.at 变了就是同一个动作重来一次。
     end：{win} 玩完；{win:false, late:true} 到了时长上限；{win:false, stop:true} 中途退出。 */
const near = d => 13.63 / d, side = (x, d) => 3.09 * x / d;   // 原型里的距离 → 组件里的 near、x
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = s => { s.rng = s.rng + 0x6D2B79F5 | 0; let t = Math.imul(s.rng ^ s.rng >>> 15, 1 | s.rng); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const later = (s, ms, name, arg) => { s.q.push({ at: s.t + ms, id: s.n++, name, arg }); };
const fx = (s, k, v) => { s.fx.push({ id: s.n++, k, v }); if (s.fx.length > 12) s.fx.shift(); };
const tone = (s, f, d, v) => fx(s, 'tone', [f, d, v]);
const say = (s, key) => { s.say = { key, id: s.n++ }; };
const act = (s, name, ms) => { s.pet = { act: name, at: s.t }; if (ms) { s.pet.ms = ms; s.pet.until = s.t + ms; } };
const pose = (s, name, frame) => { s.pet = { pose: name, frame, at: s.t }; };
const turn = s => { s.ready = s.t; };   // 轮到玩家了，从这一刻数五秒
const idle = s => s.t - Math.max(s.touch, s.ready) >= 5000;
const hint = (s, k, p) => !s.touched || idle(s) ? Object.assign({ k, still: s.reduced }, p) : null;
const finish = (s, r) => {
  s.over = r; s.q = []; if (r.stop) { s.fx = []; s.say = null; return; }
  if (r.win) { act(s, 'cheer', 3600); fx(s, 'hop', 3); [523, 659, 784].forEach(f => tone(s, f, .25, .15)); fx(s, 'feel', [20, 40, 60]); } else { act(s, 'sad', 2600); tone(s, 220, .3, .15); fx(s, 'feel', 40); }
};
const make = g => ({
  id: g.id, limit: g.limit,
  start(o) {
    o = o || {}; const s = { id: g.id, t: 0, n: 1, rng: o.seed | 0, leg: o.leg || {}, reduced: !!o.reduced, q: [], fx: [], say: null, pet: { act: 'idle', at: 0 }, touch: 0, ready: 0, touched: false, over: null };
    g.begin(s, o); return s;
  },
  input(s0, ev) {
    if (s0.over || !ev) return s0; const s = JSON.parse(JSON.stringify(s0));
    if (ev.type === 'quit') finish(s, { win: false, stop: true }); else if (g.input(s, ev)) { s.touch = s.t; s.touched = true; }
    return s;
  },
  step(s0, ms) {
    if (s0.over || !(ms > 0)) return s0; const s = JSON.parse(JSON.stringify(s0)), end = Math.min(s.t + ms, g.limit);
    while (!s.over && s.t < end) {
      const q = s.q.reduce((a, b) => !a || b.at < a.at || b.at === a.at && b.id < a.id ? b : a, null), to = Math.min(end, s.t + 16, q ? Math.max(q.at, s.t) : end), dt = (to - s.t) / 1000;
      s.t = to; if (s.pet.until && s.t >= s.pet.until) act(s, 'idle'); if (g.tick) g.tick(s, dt);
      if (q && !s.over && q.at <= s.t && s.q.includes(q)) { s.q.splice(s.q.indexOf(q), 1); g.on[q.name](s, q.arg); }
    }
    if (!s.over && s.t >= g.limit) finish(s, { win: false, late: true }); return s;
  },
  view(s) {
    const v = Object.assign({ pet: {}, items: [], pips: null, bar: null, btn: null, hint: null }, g.view(s)), p = s.pet, o = s.over;
    v.pet = Object.assign({ pos: { x: 0, near: 1 }, flip: false, scale: 1, lift: 0 }, p.pose ? { pose: p.pose, frame: p.frame } : { act: p.act, ms: p.ms || 0 }, { at: p.at }, v.pet);
    if (o) { v.pet = Object.assign(v.pet, { pos: { x: 0, near: 1 }, flip: false, scale: .72, lift: 0 }); v.btn = v.hint = v.bar = null; v.items = [{ img: 'thing', x: 0, near: near(30), scale: 1, rot: 0 }].concat(v.items.filter(q => q.keep)); }
    return Object.assign(v, { say: s.say, fx: s.fx, end: o });
  }
});
/* ---- 小内核到此 ---- */
const SPOT = [[27, .55], [14.5, -.5], [36, -.35]].map(([d, k]) => [d, k * Math.max(0, 390 * d / 603 / 2 - 2.6)]), TOL = 1.5;   // 离多远、偏多少
const next = s => { s.st = 'go'; s.inn = 0; turn(s); };
module.exports = make({
  id: 'fit', limit: 90000,
  begin(s) { Object.assign(s, { i: 0, d: 17, x: 0, to: null, v: 0, inn: 0, flip: false, vt: -999 }); next(s); },
  on: { next(s) { if (s.i >= SPOT.length) finish(s, { win: true }); else next(s); } },
  tick(s, dt) {
    if (s.st !== 'go') return;
    if (s.to) {
      const dx = s.to[1] - s.x, dd = s.to[0] - s.d, l = Math.hypot(dx, dd);
      if (s.reduced) { s.d = s.to[0]; s.x = s.to[1]; } else if (l > .35) {
        s.v += (Math.min(40, l * 3.4 + 1) - s.v) * (1 - Math.exp(-dt * 7)); const go = Math.min(l, s.v * dt); s.x += dx / l * go; s.d += dd / l * go;
        const h = space.heading(dx, -dd); if ((h.act !== s.pet.act || h.flip !== s.flip) && s.t - s.vt > 170) { act(s, h.act); s.flip = h.flip; s.vt = s.t; }
      } else { s.v = 0; if (s.pet.act !== 'idle') { act(s, 'idle'); s.flip = false; } }
    }
    const g = SPOT[s.i]; if (Math.hypot((s.d - g[0]) / (g[0] / 15), (s.x - g[1]) * 1.1) >= TOL) { s.inn = 0; return; }
    s.inn += dt; if (s.inn <= .35) return;
    s.st = 'ok'; s.i++; s.to = null; s.v = 0; s.flip = false; act(s, 'cheer', 900); fx(s, 'hop', 2); tone(s, 392 * Math.pow(2, [0, 7, 7, 2][s.i] / 12), .3, .16); fx(s, 'feel', 30); fx(s, 'shock'); later(s, 900, 'next');
  },
  input(s, ev) {   // 手指按在身子上，脚在手指下面一点
    if (ev.type !== 'down' && ev.type !== 'move' || s.st !== 'go') return false;
    const d = clamp(near(Math.max(.01, ev.near + .108)), 12, 46); s.to = [d, clamp(ev.x * d / 3.09, -12, 12)]; return true;
  },
  view(s) {
    const n = Math.min(s.st === 'ok' ? s.i - 1 : s.i, SPOT.length - 1), g = SPOT[n], at = { x: side(s.x, s.d), near: near(s.d) }, to = { x: side(g[1], g[0]), near: near(g[0]) };
    return {
      pet: { pos: at, flip: s.flip, scale: .81 },
      items: [{ img: 'thing', x: side(2.5, 44), near: near(44), scale: 1, rot: 0 }, { img: 'shadow', id: n, x: to.x, near: to.near, scale: .81, rot: 0, alpha: s.st === 'ok' || s.inn > 0 ? .85 : s.reduced ? .42 : .42 + Math.sin(s.t / 260) * .1 }],
      pips: { n: s.i, of: SPOT.length }, hint: s.st === 'go' ? hint(s, 'side', { x: at.x, near: at.near, to }) : null
    };
  }
});
