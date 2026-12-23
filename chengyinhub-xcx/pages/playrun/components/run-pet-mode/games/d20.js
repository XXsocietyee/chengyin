/* 二十面骰：掷到几以上算成。这一站配了 leg.dc 就用它。照原型 play3d.js 的 d20。
   玩着玩的，和主线掷骰无关：prize:false，不发奖励。骰子等 dice 组的到了再换，这里只给点数、转角和高度。 */
const K = require('./_kit.js'), ROLL = 1700, SIZE = 4;
module.exports = Object.assign(K.define('d20', {
  init(s, leg) { const D = K.C.distRow(s.cam, .8); K.place(s, 27, 1.6, .92); K.side(s, D + 1.5); Object.assign(s, { D, dx: s.pet.x * -.28, need: K.clamp(leg.dc || [8, 11, 14][s.lv], 2, 20), face: 20, st: 'wait', t0: 0 }); K.hop(s, 1); },
  on: {
    done(s) { const ok = s.face >= s.need; s.st = 'show'; K.act(s, ok ? 'cheer' : 'sad', 1500); if (ok) K.hop(s, 2); K.tone(s, ok ? 700 : 200, .3, .16); K.buzz(s, s.face === 20 ? 'win' : ok ? 'hit' : 'bad'); s.prop.hop = 1; K.later(s, 1500, 'fin'); },
    fin(s) { K.end(s, s.face >= s.need, { n: s.face, prize: false }); }
  },
  input(s, ev) {   // 按按钮，或者直接点骰子
    if (s.st !== 'wait') return; const p = K.C.px(s.cam, s.D, s.dx, SIZE / 2); if (ev.type !== 'btn' && !(ev.type === 'down' && Math.hypot(ev.x - p.x, ev.y - p.y) < 80)) return;
    s.st = 'roll'; s.t0 = s.t; K.act(s, 'sniff', 1500); K.buzz(s, 'tick'); s.face = 1 + Math.floor(K.rnd(s) * 20); K.later(s, s.reduced ? 200 : ROLL, 'done');
  },
  step() {},
  view(s) {
    const t = (s.t - s.t0) / 1000, roll = s.st === 'roll', drop = s.st === 'wait' && t < 1.7, fall = drop ? .874 : 1, v = drop ? 12.5 : 7.14, k = t - fall, move = (roll || drop) && !s.reduced;
    const up = !move ? 0 : t < fall ? drop ? 13 - 17 * t * t : 17 * t - 17 * t * t : Math.max(0, v * k - 17 * k * k);   // 一开始从上面落下来
    return {
      things: [K.propView(s), Object.assign({ id: 'die', img: 'x:die20', shadow: 1, face: roll ? 1 + Math.floor(t * 11 + s.face * 3) % 20 : s.face, roll: roll ? 1 : 0, ok: s.st === 'show' ? s.face >= s.need ? 1 : 0 : null, rot: move ? +(9 * Math.pow(1 - K.clamp(t / 1.7, 0, 1), 2)).toFixed(3) : 0 }, K.C.put(s.cam, s.D, s.dx, up, SIZE, SIZE))],
      btn: s.st === 'wait' ? { text: '掷 · ' + s.need + ' 以上' } : null, hint: s.st === 'wait' ? K.hint(s, 'btn', []) : null
    };
  }
}), { prize: false });
