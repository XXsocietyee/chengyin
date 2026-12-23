/* 跳：它在四块垫子上跳一串，照着跳回去，每一轮多一块。原型 play3d.js hopg，第一档。 */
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
const PAD = [[-.307, .535, .112], [.307, .535, .112], [-.52, .907, .19], [.52, .907, .19]], NOTE = [262, 330, 392, 523], NEED = 4, T = 420;   // x、near、半径占屏宽几成
const jump = (s, i, ms, then) => { s.fly = { from: s.pos, i, t0: s.t, ms }; pose(s, 'poke', 3); later(s, ms, 'land', then); };
const light = (s, i) => { s.lit = { i, at: s.t }; tone(s, NOTE[i], .3, .18); fx(s, 'feel', 12); };
const show = s => { s.st = 'show'; s.k = 0; later(s, 650, 'next', 0); };
const grow = s => { s.seq.push(Math.floor(rand(s) * 4)); show(s); };
module.exports = make({
  id: 'hop', limit: 180000,
  begin(s) { Object.assign(s, { seq: [], k: 0, pos: [0, .87], fly: null, lit: null }); grow(s); },
  on: {
    next(s, i) { if (i >= s.seq.length) return later(s, 180, 'you'); jump(s, s.seq[i], T * .8, { k: 'shown', i }); },
    you(s) { s.st = 'you'; act(s, 'idle'); turn(s); },
    land(s, a) {
      const i = s.fly.i; s.pos = PAD[i].slice(0, 2); s.fly = null; fx(s, 'squash', -3);
      if (a.k === 'shown') { light(s, i); return later(s, T * .5, 'next', a.i + 1); }
      if (a.k === 'bad') { tone(s, 150, .5, .22); fx(s, 'feel', 70); act(s, 'sad'); return later(s, 900, 'end', false); }
      light(s, i); if (a.k !== 'last') return;
      if (s.seq.length >= NEED) { act(s, 'cheer'); later(s, 500, 'end', true); } else later(s, 420, 'grow');
    },
    grow, end(s, win) { finish(s, { win }); }
  },
  tick(s) { if (s.st === 'you' && !s.fly && idle(s)) show(s); },   // 五秒没动，它从头再跳一遍
  input(s, ev) {
    if (ev.type !== 'down' || s.st !== 'you' || s.fly) return false;
    let b = 0, bd = 9; PAD.forEach((p, i) => { const d = Math.hypot((ev.x - p[0]) / (2 * p[2]), (ev.near - p[1]) * 425 / (p[2] * 390) * 1.7); if (d < bd) { bd = d; b = i; } });
    if (bd > 1.35) return false;
    const ok = b === s.seq[s.k]; if (ok) s.k++; const last = ok && s.k >= s.seq.length; if (!ok) s.st = 'end'; else if (last) s.st = 'wait';
    jump(s, b, 170, { k: !ok ? 'bad' : last ? 'last' : 'ok' }); return true;
  },
  view(s) {
    const f = s.fly, u = f ? s.reduced ? 1 : clamp((s.t - f.t0) / f.ms, 0, 1) : 0, to = f && PAD[f.i], p = f ? [0, 1].map(j => f.from[j] + (to[j] - f.from[j]) * u) : s.pos, a = PAD[s.seq[0]];
    return {
      pet: { pos: { x: p[0], near: p[1] }, scale: .66, lift: (.4 + (f ? Math.sin(u * Math.PI) * 3.4 : 0)) / 9.6 },
      items: PAD.map((q, i) => ({ img: 'pad', id: i, x: q[0], near: q[1], r: q[2], scale: 1, rot: 0, lit: s.lit && s.lit.i === i ? Math.exp((s.lit.at - s.t) * .0042) : 0 })).concat({ img: 'thing', x: 0, near: near(39.4), scale: .9, rot: 0 }),
      pips: { n: s.over && s.over.win ? NEED : s.seq.length - 1, of: NEED }, hint: s.st === 'you' && !f && !s.touched ? hint(s, 'tap', { x: a[0], near: a[1] }) : null
    };
  }
});
