/* 二十面骰：掷到几以上算成。这一站配了 leg.dc 就用它。照原型 play3d.js 的 d20。
   骰子由组件去滚（view.die），停稳了喂一个 {type:'land'} 进来才往下走；一直没有就过 WAIT 自己走，不会卡住。 */
const K = require('./_kit.js'), WAIT = 6000, R = 2.35;
module.exports = K.define('d20', {
  pu: 3.5,
  init(s, leg) { const D = K.C.distRow(s.cam, .8); K.place(s, 27, 1.6, .92); K.side(s, D + 1.5); Object.assign(s, { D, dx: s.pet.x * -.28, need: K.clamp(leg.dc || [8, 11, 14][s.lv], 2, 20), die: { n: 20, k: 0, t0: 0, on: 0 }, st: 'wait' }); K.hop(s, 1); },
  on: {
    done(s) { const n = s.die.n, ok = n >= s.need; s.die.on = 0; s.st = 'show'; K.act(s, ok ? 'cheer' : 'sad', 1500); if (ok) K.hop(s, 2); K.tone(s, ok ? 700 : 200, .3, .16); K.buzz(s, n === 20 ? 'crit' : ok ? 'hit' : 'stomp'); K.shock(s); K.later(s, 1500, 'fin'); },
    fin(s) { K.end(s, s.die.n >= s.need, { n: s.die.n }); }
  },
  input(s, ev) {   // 按按钮，或者直接点骰子
    if (ev.type === 'land' && s.die.on) { s.die.on = 0; s.tm = s.tm.filter(q => q.name !== 'done'); K.later(s, 0, 'done'); return; }
    if (s.st !== 'wait') return; const p = K.C.px(s.cam, s.D, s.dx, R * .8); if (ev.type !== 'btn' && !(ev.type === 'down' && Math.hypot(ev.x - p.x, ev.y - p.y) < 80)) return;
    s.st = 'roll'; K.act(s, 'sniff', 1500); K.buzz(s, 'tick'); s.die = { n: 1 + Math.floor(K.rnd(s) * 20), k: s.die.k + 1, t0: s.t, on: 1 }; K.later(s, WAIT, 'done');
  },
  step() {},
  view(s) {
    const d = s.die, show = s.st === 'show' || s.over;
    return {
      things: [K.propView(s), K.dieView(s, d, s.D, s.dx, R, s.st === 'wait')], die: { k: d.k, n: d.n, on: d.on, d: s.D, x: s.dx, r: R, drop: 1, glow: show ? d.n === 20 ? 'crit' : d.n >= s.need : null },
      btn: s.st === 'wait' ? { text: '掷 · ' + s.need + ' 以上' } : null, hint: s.st === 'wait' ? K.hint(s, 'btn', []) : null
    };
  }
});
