/* 外面一直拿着同一颗骰子，里面可以半路换成另一种画法。换的时候：位置、幸运、点数、还没回的 Promise 都带过去。
   linkDie(die, {hidden}) → 和 makeDie 一样的一颗，多一个 swap(make)。
   make({luck, hidden, quiet}) 在新场景里造一颗放图的（要有 move、place）；旧场景等 swap 回来再收。 */
function linkDie(first, o) {
  let d = first, un = null, off = false, st = o && o.hidden ? 'hidden' : 'idle', luck = o && o.luck || 0, n = null, how = {}, called = null, res = null, text = null, glow, turned = 0, vis = !(o && o.hidden), aim = null;
  const fns = new Set(), open = new Set();
  /* 换掉以后旧的那边不会再回，替它回 */
  const pass = (p, v) => { const me = d; return new Promise((r, no) => { const end = () => { if (open.delete(end)) r(v); }; open.add(end); Promise.resolve(p).then(q => { if (me === d && open.delete(end)) r(q); }, no); }); };
  const hear = () => { const me = d; if (un) un(); un = d.on((k, x) => { if (off || me !== d) return; if (k === 'settle') st = 'done'; [...fns].forEach(f => f(k, x)); }); };
  const go = () => { const me = d; d.land(n, how).then(r => { if (off || me !== d || !res) return; st = 'done'; const f = res; res = null; f(r); }); };
  const K = {
    get inner() { return d; }, get body() { return d.body; }, get home() { return d.home; }, get pos() { return d.pos; }, get r() { return d.r; }, get state() { return d.state; }, get log() { return d.log; },
    at: () => d.at(), on(f) { fns.add(f); return () => fns.delete(f); }, hint: p => d.hint(p), wait: on => d.wait(on), heat: k => d.heat(k),
    show() { vis = true; if (st === 'hidden') st = 'idle'; d.show(); },
    grab() { if (st === 'roll') return; st = 'held'; text = null; glow = undefined; turned = 0; d.grab(); },
    spin: (x, y) => d.spin(x, y), carry(p, dt) { if (st === 'roll') return; if (st !== 'held') K.grab(); aim = p; d.carry(p, dt); },
    throw(v, q) { if (off || st === 'roll') return; st = 'roll'; n = null; called = null; text = null; glow = undefined; how = {tense: q && q.tense}; d.throw(v, q); },
    land(k, q) {
      if (called) return called; k = Math.round(+k); if (!(k >= 1 && k <= 20)) return d.land(k, q); if (st !== 'roll') K.throw();
      n = k; if (q && q.tense != null) how = q; called = new Promise(r => { res = r; }); go(); return called;
    },
    abort() { if (st === 'roll' && n != null) return called; const p = d.abort(); if (st === 'roll' || st === 'held') st = 'idle'; return pass(p); },
    skip() { how = {...how, skip: st === 'roll'}; d.skip(); },
    luck(k, q) { luck = k; return pass(d.luck(k, q), k); }, turn(k, q) { turned = k; text = null; glow = undefined; if (st === 'done') st = 'idle'; return pass(d.turn(k, q), k); },
    face(s, q) { text = s == null ? null : String(s); return pass(d.face(s, q)); }, glow(k) { glow = k; d.glow(k); }, reset() { if (st === 'roll') return; called = null; glow = undefined; text = null; d.reset(); },
    swap(make) {
      if (off) return; const old = d, p = old.pos, rolled = st === 'roll', done = st === 'done'; d = make({luck, hidden: !vis, quiet: true}); hear();
      if (rolled) { d.move(p); d.throw([0, 0], {tense: how.tense, late: true}); if (how.skip) d.skip(); if (n != null) go(); }
      else if (done) { d.place(n, p); if (text != null) d.face(text, {ms: 0}); if (glow !== undefined) d.glow(glow); }
      else if (st === 'held') { d.move(p); d.grab(); if (aim) d.carry(aim); }
      else if (turned) d.turn(turned, {ms: 0});
      [...open].forEach(f => f()); old.free(); return d;
    },
    free() { if (off) return; off = true; if (un) un(); fns.clear(); open.clear(); res = null; d.free(); }
  };
  hear(); return K;
}
module.exports = {linkDie};
