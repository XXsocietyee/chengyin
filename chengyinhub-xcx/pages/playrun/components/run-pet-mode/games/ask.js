/* 问：跟立着的那样东西聊，宠物坐在旁边听。原型 play3d.js askIt + pet.js askOn。
   只点写好的选项，不打字，不接 AI。句子全从外面传：start({ask:{open, more, items:[{q, say, back:[{t, say}]}]}})。
   先问 can({ask})：没有句子就不显示入口。句子里的名字写 {pet}，由外面换。 */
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
const list = a => a && Array.isArray(a.items) ? a.items.filter(q => q && q.q && q.say) : [];
const can = o => list(o && o.ask).length > 0;
const options = s => s.back ? s.back.map(b => ({ t: b.t, say: b.say })) : s.left.length ? s.left.slice(0, 3).map(i => ({ t: s.ask.items[i].q, i })) : [{ t: '聊完了', end: true }];
const tell = (s, text, back) => { s.log.push({ me: false, t: text }); const ms = clamp(text.length * 120, 1100, 3400); s.st = 'say'; s.talk = s.t + ms; tone(s, 300, .08, .06); fx(s, 'feel', 8); act(s, 'sniff'); later(s, ms, 'said', back || null); };
module.exports = Object.assign(make({
  id: 'ask', limit: 300000,
  begin(s, o) {
    const items = list(o.ask); Object.assign(s, { ask: { open: o.ask && o.ask.open || '', more: o.ask && o.ask.more || '', items }, left: items.map((_, i) => i), log: [], back: null, st: 'open', talk: 0, more: false });
    if (!items.length) finish(s, { win: false, stop: true }); else later(s, 650, 'open');
  },
  on: {
    open(s) { if (s.ask.open) tell(s, s.ask.open); else { s.st = 'you'; turn(s); } },
    said(s, back) {
      act(s, 'idle'); if (back) s.back = back;
      if (!back && !s.left.length && s.ask.more && !s.more) { s.more = true; s.st = 'wait'; return later(s, 500, 'more'); }
      s.st = 'you'; turn(s);
    },
    more(s) { tell(s, s.ask.more); }, answer(s, a) { tell(s, a.say, a.back); }
  },
  input(s, ev) {
    if (ev.type !== 'pick' || s.st !== 'you') return false; const o = options(s)[ev.i]; if (!o) return false;
    if (o.end) { finish(s, { win: true }); return true; }
    const q = o.i == null ? { say: o.say } : s.ask.items[o.i]; s.back = null; if (o.i != null) s.left = s.left.filter(i => i !== o.i);
    s.log.push({ me: true, t: o.t }); s.st = 'think'; fx(s, 'feel', 8); later(s, 450, 'answer', { say: q.say, back: q.back && q.back.length ? q.back.filter(b => b && b.t && b.say) : null }); return true;
  },
  view(s) {
    const on = s.t < s.talk, n = s.ask.items.length, you = s.st === 'you' && !s.over;
    return {
      pet: { pos: { x: -.66, near: near(42.1) }, scale: 1.61 },
      items: [{ img: 'thing', x: .26, near: near(43.4), scale: 1, tall: .27, rot: on && !s.reduced ? Math.sin(s.t / 90) * 2.6 : 0, lift: on && !s.reduced ? Math.abs(Math.sin(s.t / 130)) * .023 : 0, talk: on }],
      log: s.log.slice(-12), dots: s.st === 'think', options: you ? options(s).map(o => o.t) : [], pips: { n: n - s.left.length, of: n }, hint: you ? hint(s, 'pick') : null
    };
  }
}), { can });
