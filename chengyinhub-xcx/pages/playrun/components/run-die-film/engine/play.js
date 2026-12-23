/* 单独一颗能玩的样子：拎、甩、等点数、停；渲染可以半路换。不碰 wx，不发请求，不造点数。run-duel 不用它。
   o: {run, data, say(type, detail)} */
const {linkDie} = require('./link'), {read, ask} = require('../../run-die/engine/fields'), {createNudge} = require('../../../core/nudge.js');
const LATE = 8;

function createPlay(o) {
  const at = o.data && o.data.at || 'start', say = o.say; let S = null, K = null, make = null, ver = -1, lk = 0, seen = '', kept = null, st = 'wait', held = null, wait = 0, nudge = null, off = false;
  const first = read(o.run, at); if (first) { ver = first.version; lk = first.luck; }
  const calm = () => { if (nudge) nudge.free(); nudge = null; };
  const feel = name => say('feel', {name}), land = d => { seen = d.key; kept = null; st = 'land'; K.land(d.n).then(r => { if (off) return; st = 'done'; say('done', r); }); };
  const cast = v => { if (st !== 'wait' || !K) return; held = null; st = 'roll'; wait = 0; calm(); K.throw(v); if (kept) return land(kept); say('act', ask(at)); };
  const beat = {z: 9, step(dt) {
    if (st === 'roll' && (wait += dt) > LATE) { st = 'back'; K.abort().then(() => { if (off) return; st = 'wait'; say('act', {type: 'refresh', payload: {}}); }); }
    if (st === 'wait' && !held && !nudge && K.state === 'idle') { nudge = createNudge({clock: S.clock, reduced: S.reduced, length: 950, play: p => K.hint(p), still: on => K.wait(on)}); nudge.start(); }
  }};
  return {
    get st() { return st; }, get die() { return K; }, get scene() { return S; }, cast,
    /* 场景好了（第一次，或者换了渲染）：mk(场景, 选项) 造骰子 */
    stage(scene, mk) {
      const old = S; calm(); S = scene; make = mk; S.add(beat);
      if (K) { old.remove(beat); K.swap(q => make(S, q)); old.free(); }
      else { K = linkDie(make(S, {luck: lk}), {luck: lk}); K.on((k, d) => { if (k === 'bounce') feel('bounce'); else if (k === 'settle') feel(d.n === 20 ? 'crit' : 'slam'); }); if (first && first.die) { seen = first.die.key; st = 'done'; K.throw(); K.skip(); K.land(first.die.n); } }
      S.start();
    },
    take(run) { const q = read(run, at); if (!q || q.version < ver || !K) return; ver = q.version; if (q.luck !== lk) K.luck(lk = q.luck, {burn: !q.luck}); const d = q.die; if (!d || d.key === seen) return; if (st === 'roll') land(d); else if (st === 'done' && d.again) { K.reset(); st = 'roll'; K.throw(); land(d); } else kept = d; },
    down(p, t) { if (!K) return; if (st === 'roll' || st === 'land') return K.skip(); if (st !== 'wait') return; const c = K.at(); if (Math.hypot(p.x - c.x, p.y - c.y) > 96) return; held = {p, h: [[p.x, p.y, t]], mv: 0, tk: 40}; calm(); K.grab(); K.carry(p); feel('grab'); },
    move(p, t) { if (!held) return; const dx = p.x - held.p.x, dy = p.y - held.p.y; K.spin(dx, dy); K.carry(p); held.mv += Math.hypot(dx, dy); if (held.mv > held.tk) { held.tk = held.mv + 46; feel('shake'); } held.p = p; held.h.push([p.x, p.y, t]); if (held.h.length > 6) held.h.shift(); },
    up(cancel) { if (!held) return; const a = held.h[0], b = held.h[held.h.length - 1], dt = Math.max(16, b[2] - a[2]); cast(cancel ? [0, 0] : [(b[0] - a[0]) / dt, (b[1] - a[1]) / dt]); },
    free() { if (off) return; off = true; calm(); if (K) K.free(); if (S) S.free(); }
  };
}
module.exports = {createPlay};
