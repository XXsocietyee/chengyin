/* 二十面骰：掷到几以上算成。原型 play3d.js d20，第一档是 8，这一站配了 dc 就用它的。
   玩着玩的，和主线掷骰无关，prize:false 就是不发奖励。 */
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
const D = 16.74, X0 = 1.16, ROLL = 1700;
module.exports = Object.assign(make({
  id: 'd20', limit: 180000,
  begin(s) { Object.assign(s, { st: 'wait', need: s.leg.dc || 8, face: 20, drop: true, t0: 0 }); fx(s, 'hop', 1); },
  on: {
    done(s) { const ok = s.face >= s.need; s.st = 'end'; act(s, ok ? 'cheer' : 'sad', 1500); if (ok) fx(s, 'hop', 2); tone(s, ok ? 700 : 200, .3, .16); fx(s, 'feel', s.face === 20 ? [40, 40, 40, 40, 90] : ok ? 30 : 60); fx(s, 'shock'); later(s, 1500, 'end'); },
    end(s) { finish(s, { win: s.face >= s.need, n: s.face, prize: false }); }
  },
  input(s, ev) {   // 按按钮，或者直接点骰子
    const die = ev.type === 'down' && Math.hypot((ev.x - side(X0, D)) * 195, (ev.near - near(D)) * 425 + 50) < 80;
    if (s.st !== 'wait' || ev.type !== 'btn' && !die) return false;
    s.st = 'roll'; s.drop = false; s.t0 = s.t; act(s, 'sniff', 1500); fx(s, 'feel', 12); s.face = 1 + Math.floor(rand(s) * 20); later(s, s.reduced ? 200 : ROLL, 'done'); return true;
  },
  view(s) {
    const t = (s.t - s.t0) / 1000, on = s.st === 'roll' || s.drop && t < 1.7, fall = s.drop ? .874 : 1, k = t - fall, v = s.drop ? 12.5 : 7.14;
    const up = !on || s.reduced ? 0 : t < fall ? s.drop ? 13 - 17 * t * t : 17 * t - 17 * t * t : Math.max(0, v * k - 17 * k * k), rolling = s.st === 'roll';
    return {
      pet: { pos: { x: -1 + 3.5 * 1.546 / (D + 1.5), near: near(D + 1.5) }, scale: .61 },
      items: [{ img: 'thing', x: side(1.6, 27), near: near(27), scale: .92, rot: 0 }, { img: 'die20', x: side(X0, D), near: near(D), scale: 1, rot: on && !s.reduced ? Math.round(520 * Math.pow(1 - clamp(t / 1.7, 0, 1), 2)) : 0, lift: up / 9.6, n: rolling ? 1 + Math.floor(t * 11 + s.face * 3) % 20 : s.face, rolling: on, on: s.st === 'end' && s.face >= s.need }],
      btn: s.st === 'wait' ? { text: '掷 · ' + s.need + ' 以上', hold: false } : null, hint: s.st === 'wait' ? hint(s, 'btn') : null
    };
  }
}), { prize: false });
