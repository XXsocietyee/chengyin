/* 比大小：你掷一下它掷一下，先赢两把算赢，不会打平。原型 play3d.js dice。
   玩着玩的，和主线掷骰无关，prize:false 就是不发奖励。 */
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
const D = 18.9, HOME = [D + 2, -4.4], BY = [D - 2.2, 0], ROLL = 1700, WALK = 700;
const six = s => 1 + Math.floor(rand(s) * 6);
const roll = (s, n, then) => { s.die = { n, t0: s.t, ms: s.reduced ? 200 : ROLL }; fx(s, 'feel', 12); later(s, s.die.ms, then); };
const walk = (s, to, then) => { const h = space.heading(to[1] - s.at[1], s.at[0] - to[0]); s.walk = { from: s.at, to, t0: s.t }; s.flip = h.flip; act(s, h.act); later(s, WALK, 'arrive', then); };
const you = s => { s.st = 'you'; s.a = s.b = 0; turn(s); };
module.exports = Object.assign(make({
  id: 'dice', limit: 180000,
  begin(s) { Object.assign(s, { me: 0, him: 0, a: 0, b: 0, at: HOME, walk: null, flip: false, die: { n: 1, t0: -9999, ms: 1 } }); you(s); },
  on: {
    you(s) { if (s.me > 1 || s.him > 1) finish(s, { win: s.me > 1, word: s.me + ' : ' + s.him, prize: false }); else you(s); },
    mine(s) { s.a = s.die.n; tone(s, 440, .15, .14); later(s, 500, 'go'); }, go(s) { s.st = 'him'; walk(s, BY, true); },
    arrive(s, there) {
      s.at = s.walk.to; s.walk = null; s.flip = false; if (!there) { if (!s.b) act(s, 'idle'); return; }
      fx(s, 'hop', 1); let m = six(s); if (m === s.a) m = m % 6 + 1; roll(s, m, 'his'); walk(s, HOME, false);
    },
    his(s) { s.st = 'show'; s.b = s.die.n; const w = s.a > s.b; if (w) s.me++; else s.him++; act(s, w ? 'sad' : 'cheer', 1300); say(s, w ? 'lose' : 'win'); tone(s, w ? 700 : 200, .3, .16); later(s, 1500, 'you'); }
  },
  input(s, ev) { if (ev.type !== 'btn' || s.st !== 'you') return false; s.st = 'roll'; roll(s, six(s), 'mine'); return true; },
  view(s) {
    const w = s.walk, u = w ? s.reduced ? 1 : clamp((s.t - w.t0) / WALK, 0, 1) : 0, p = w ? [0, 1].map(i => w.from[i] + (w.to[i] - w.from[i]) * u * u * (3 - 2 * u)) : s.at, d = s.die, t = (s.t - d.t0) / 1000, on = s.t - d.t0 < d.ms, k = t - 1;
    const up = !on || s.reduced ? 0 : t < 1 ? 17 * t - 17 * t * t : Math.max(0, 7.14 * k - 17 * k * k), word = (id, n, x, win) => ({ img: 'word', id, text: String(n), x: side(x, D + 14), near: near(D + 14), scale: 8, rot: 0, down: 0, on: win });
    return {
      pet: { pos: { x: side(p[1], p[0]), near: near(p[0]) }, flip: s.flip, scale: .74 },
      items: [{ img: 'die6', x: 0, near: near(D), scale: 1, rot: on && !s.reduced ? Math.round(520 * Math.pow(1 - clamp(t / 1.7, 0, 1), 2)) : 0, lift: up / 9.6, n: on ? 1 + Math.floor(t * 11 + d.n * 2) % 6 : d.n, rolling: on }]
        .concat(s.a ? word('me', s.a, -8, !!s.b && s.a > s.b) : [], s.b ? word('him', s.b, 8, s.b > s.a) : []),
      pips: { n: s.me, of: 2, him: s.him }, btn: s.st === 'you' ? { text: '掷', hold: false } : null, hint: s.st === 'you' ? hint(s, 'btn') : null
    };
  }
}), { prize: false });
