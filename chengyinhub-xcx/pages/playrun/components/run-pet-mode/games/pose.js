/* 拍：它没个正形，等它看镜头那一下按快门。拍到三张算赢，最多按七次。原型 play3d.js pose，第一档。 */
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
const MESS = ['sniff', 'sad', 'walkb', 'walks', 'sleep', 'talk', 'walkq'];
const loop = s => {
  const k = MESS[Math.floor(rand(s) * MESS.length)]; s.st = 'mess'; if (/^walk/.test(k)) pose(s, k, 1); else act(s, k);
  fx(s, 'lean', (rand(s) - .5) * 1.4); later(s, 620 + rand(s) * 520, 'turn');
};
module.exports = make({
  id: 'pose', limit: 180000,
  begin(s) { Object.assign(s, { good: 0, shots: 0, pics: [] }); loop(s); },
  on: {
    loop, turn(s) { if (rand(s) < .5) return loop(s); s.st = 'yes'; pose(s, 'cheer', 5); fx(s, 'hop', 0); tone(s, 1040, .09, .09); later(s, 950, 'loop'); },
    after(s) { if (s.good >= 3) return finish(s, { win: true, keep: true }); if (s.shots >= 7) return finish(s, { win: false }); if (s.pics.length > 3) s.pics.shift(); loop(s); }
  },
  input(s, ev) {
    if (ev.type !== 'btn' || s.st === 'shot') return false;
    const ok = s.st === 'yes', p = s.pet; s.st = 'shot'; s.q = []; s.shots++; if (ok) s.good++;
    s.pics.push(Object.assign({ id: s.shots, ok, at: s.t, rot: (rand(s) - .5) * .3 }, p.pose ? { pose: p.pose, frame: p.frame } : { act: p.act, ms: s.t - p.at }));
    fx(s, 'flash'); tone(s, 1500, .04, .2); tone(s, 300, .08, .16); fx(s, 'feel', 25); say(s, ok ? 'shot' : 'oops'); later(s, 1100, 'after'); return true;
  },
  view(s) {
    const yes = s.st === 'yes';
    return {
      pet: { pos: { x: 0, near: near(15.5) }, scale: .88 }, finder: !s.over,
      items: [{ img: 'thing', x: side(3.4, 30), near: near(30), scale: 1, rot: 0 }].concat(s.pics.map((p, i) => {
        const e = s.reduced || s.over ? 1 : 1 - Math.pow(1 - clamp((s.t - p.at) / 520, 0, 1), 3);
        return { img: 'shot', id: p.id, shot: p, ok: p.ok, keep: !!(s.over && s.over.keep), x: side((-2.35 + i * 2.35) * e, 11.5), near: near(11.5), lift: (6 + 2.3 * e) / 9.6, scale: .72, rot: p.rot * e };
      })),
      pips: { n: s.good, of: 3 }, btn: { text: '拍', hold: false, on: yes, wait: s.st === 'shot' }, hint: yes ? hint(s, 'btn') : null
    };
  }
});
