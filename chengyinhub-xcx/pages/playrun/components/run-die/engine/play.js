/* 单独一颗骰子能用的样子：拎、甩、等点数、停。不碰 wx，不发请求，不造点数。run-duel 不用它，直接用 die.js。
   say(type, detail)：act / feel / done，照组件事件的样子。 */
const {createScene} = require('./scene'), {makeDie, restDie} = require('./die'), {read, ask} = require('./fields');
const LATE = 8, IDLE = 5;

function createPlay(o) {
  const {data = {}, say} = o, at = data.at || 'start', S = createScene(o), V = S.view; let seen = '', ver = -1, kept = null, st = 'wait', held = null, wait = 0, idle = IDLE - .7, off = false, lk = 0;
  const first = read(o.run, at); if (first) { ver = first.version; lk = first.luck; }
  const K = makeDie(S, {luck: lk, hidden: false}), F = V.dist(V.Y(.4)), rival = data.rival !== false ? restDie(S, {n: first && first.need || 11, d: F - 5, x: V.W * (F - 5) / V.f * .25, scale: 1.34}) : null;
  const feel = name => say('feel', {name});
  K.on((k, d) => { if (k === 'bounce') { feel('bounce'); if (!d.i && rival) rival.hop(4); } else if (k === 'settle') feel(d.n === 20 ? 'crit' : 'slam'); });
  const land = d => { seen = d.key; kept = null; st = 'land'; K.land(d.n).then(({n, face}) => { if (off) return; st = 'done'; say('done', {n, face}); }); };
  const cast = v => { if (st !== 'wait') return; held = null; st = 'roll'; wait = 0; K.throw(v); if (kept) return land(kept); const a = ask(at); say('act', a); };
  /* 回执：迟到的丢掉，演过的不再演；手里没在滚就先收着，下次一扔直接演它 */
  const take = run => { const q = read(run, at); if (!q || q.version < ver) return; ver = q.version; if (q.luck !== lk) K.luck(lk = q.luck, {burn: !q.luck}); const d = q.die; if (!d || d.key === seen) return; if (st === 'roll') land(d); else if (st === 'done' && d.again) { K.reset(); st = 'roll'; K.throw(); land(d); } else kept = d; };
  /* 进来时这一掷早就有了：直接摆好，不再演 */
  if (first && first.die) { seen = first.die.key; st = 'done'; K.throw(); K.skip(); K.land(first.die.n); }
  S.add({z: 9, step(dt) {
    if (st === 'roll' && (wait += dt) > LATE) { st = 'back'; K.abort().then(() => { if (off) return; st = 'wait'; idle = IDLE - .4; say('act', {type: 'refresh', payload: {}}); }); }
    if (st === 'wait' && !held && (idle += dt) > IDLE && K.hint()) idle = 0;
  }});
  return {
    scene: S, die: K, rival, take, cast, get st() { return st; },
    down(p, t) { if (st === 'roll' || st === 'land') return K.skip(); if (st !== 'wait') return; const c = K.at(); if (Math.hypot(p.x - c.x, p.y - c.y) > 96) return; held = {p, h: [[p.x, p.y, t]], mv: 0, tk: 40}; K.grab(); K.carry(p); feel('grab'); },
    move(p, t) { if (!held) return; const dx = p.x - held.p.x, dy = p.y - held.p.y; K.spin(dx, dy); K.carry(p); held.mv += Math.hypot(dx, dy); if (held.mv > held.tk) { held.tk = held.mv + 46; feel('shake'); } held.p = p; held.h.push([p.x, p.y, t]); if (held.h.length > 6) held.h.shift(); },
    up(cancel) { if (!held) return; const a = held.h[0], b = held.h[held.h.length - 1], dt = Math.max(16, b[2] - a[2]); cast(cancel ? [0, 0] : [(b[0] - a[0]) / dt, (b[1] - a[1]) / dt]); },
    free() { if (off) return; off = true; S.free(); }
  };
}
module.exports = {createPlay};
