/* 单独一颗骰子能用的样子：拎、甩、等点数、停。不碰 wx，不发请求，不造点数。run-duel 不用它，直接用 die.js。
   say(type, detail)：act / feel / done，照组件事件的样子。
   换外观、显卡丢了要整个重建：把旧的 memo() 传给新的 was，正在等的接着等，没报过 done 的补报一次。 */
const {createScene} = require('./scene'), {makeDie, restDie} = require('./die'), {read, ask} = require('./fields'), {createNudge} = require('../../../core/nudge.js');
const LATE = 8;

function createPlay(o) {
  const {data = {}, say, was} = o, at = data.at || 'start', S = createScene(o), V = S.view; let seen = '', told = was ? was.told : '', ver = -1, kept = null, st = 'wait', held = null, wait = 0, off = false, lk = 0;
  const first = read(o.run, at); if (first) { ver = first.version; lk = first.luck; }
  const K = makeDie(S, {luck: lk, hidden: false}), F = V.dist(V.Y(.4)), rival = data.rival !== false ? restDie(S, {n: first && first.need || 11, d: F - 5, x: V.W * (F - 5) / V.f * .25, scale: 1.34}) : null;
  const nudge = createNudge({clock: S.clock, reduced: S.reduced, length: 950, play: p => K.hint(p), still: K.wait}), feel = name => say('feel', {name});
  K.on((k, d) => { if (k === 'bounce') { feel('bounce'); if (!d.i && rival) rival.hop(4); } else if (k === 'settle' && !quiet) feel(d.n === 20 ? 'crit' : 'slam'); }); let quiet = false, shown = false;   // shown：示范开始数了没有，等骰子站稳才开始
  const land = d => { seen = d.key; kept = null; st = 'land'; K.land(d.n).then(({n, face}) => { if (off) return; st = 'done'; quiet = false; if (told === d.key) return; told = d.key; say('done', {n, face}); }); };
  const cast = v => { if (st !== 'wait') return; held = null; st = 'roll'; wait = 0; nudge.done(); K.throw(v); if (kept) return land(kept); const a = ask(at); say('act', a); };
  /* 回执：迟到的丢掉，演过的不再演；手里没在滚就先收着，下次一扔直接演它 */
  const take = run => { const q = read(run, at); if (!q || q.version < ver) return; ver = q.version; if (q.luck !== lk) K.luck(lk = q.luck, {burn: !q.luck}); const d = q.die; if (!d || d.key === seen) return; if (st === 'roll') land(d); else if (st === 'done' && d.again) { K.reset(); st = 'roll'; K.throw(); land(d); } else kept = d; };
  /* 进来时这一掷早就有了：直接摆好，不再演，也不报。重建时有了、却还没报过：手里在滚的摆好补报；还没扔的收着，等他扔 */
  const busy = was && /^(roll|land|done)$/.test(was.st), back = first && first.die;
  if (back && was && !busy && told !== back.key) kept = back;
  else if (back) { if (!was) told = back.key; quiet = true; K.throw(); K.skip(); land(back); if (told === back.key) st = 'done'; }
  else if (busy && was.st !== 'done') { st = 'roll'; wait = was.wait; K.throw(); }
  if (was && was.st === 'back') say('act', {type: 'refresh', payload: {}});
  S.add({z: 9, step(dt) { if (st === 'wait' && !shown && !held && K.state === 'idle') { shown = true; nudge.start(); } if (st === 'roll' && (wait += dt) > LATE) { st = 'back'; K.abort().then(() => { if (off) return; st = 'wait'; shown = false; say('act', {type: 'refresh', payload: {}}); }); } }});
  return {
    scene: S, die: K, rival, take, cast, get st() { return st; }, memo: () => ({st, wait, told}),
    down(p, t) { if (st === 'roll' || st === 'land') return K.skip(); if (st !== 'wait') return; const c = K.at(); if (Math.hypot(p.x - c.x, p.y - c.y) > 96) return; held = {p, h: [[p.x, p.y, t]], mv: 0, tk: 40}; nudge.pause(); K.grab(); K.carry(p); feel('grab'); },
    move(p, t) { if (!held) return; const dx = p.x - held.p.x, dy = p.y - held.p.y; K.spin(dx, dy); K.carry(p); held.mv += Math.hypot(dx, dy); if (held.mv > held.tk) { held.tk = held.mv + 46; feel('shake'); } held.p = p; held.h.push([p.x, p.y, t]); if (held.h.length > 6) held.h.shift(); },
    up() { if (!held) return; const a = held.h[0], b = held.h[held.h.length - 1], dt = Math.max(16, b[2] - a[2]); cast([(b[0] - a[0]) / dt, (b[1] - a[1]) / dt]); },
    /* 没松手就被打断（来电、切后台）：放回手里，什么都不发 */
    drop() { if (!held) return; held = null; K.abort(); nudge.resume(); },
    start() { nudge.resume(); S.start(); }, stop() { nudge.pause(); S.stop(); },
    free() { if (off) return; off = true; nudge.free(); S.free(); }
  };
}
module.exports = {createPlay};
