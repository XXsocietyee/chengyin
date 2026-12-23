/* 数秒：心里数到五按停，比它准就赢。照原型 play3d.js 的 countg。过了四倍的时间还不按，就替他停。 */
const K = require('./_kit.js'), GOAL = [5, 8, 10];
function halt(s) { s.me = (s.t - s.t0) / 1000; s.st = 'show'; s.win = Math.abs(s.me - s.goal) <= Math.abs(s.his - s.goal) ? 1 : 0; K.act(s, s.win ? 'sad' : 'cheer', 1600); K.later(s, 1500, 'fin'); }
module.exports = K.define('watch', {
  init(s) { const g = GOAL[s.lv]; Object.assign(s, { goal: g, his: g + (K.rnd(s) < .5 ? -1 : 1) * (.25 + K.rnd(s) * [1.4, 1, .7][s.lv]), told: 0, t0: 0, me: 0, win: 0, st: 'wait' }); s.pet.d = K.C.distRow(s.cam, .95); s.pet.x = 0; },
  on: { fin(s) { K.end(s, s.win, { me: s.me.toFixed(2), him: s.his.toFixed(2) }); } },
  input(s, ev) { if (ev.type !== 'btn') return; if (s.st === 'wait') { s.st = 'run'; s.t0 = s.t; K.act(s, 'sleep'); K.tone(s, 523, .15, .14); } else if (s.st === 'run') halt(s); },
  step(s) {
    if (s.st !== 'run') return; const t = (s.t - s.t0) / 1000;
    if (!s.told && t > s.his) { s.told = 1; K.act(s, 'poke', 600); K.hop(s, 2); K.say(s, 'stop'); K.tone(s, 300, .15, .14); }
    if (t >= s.goal * 4) halt(s);
  },
  view(s) {
    const word = (id, text, x, u, o) => Object.assign({ id, img: '', text, shadow: 1, down: 0 }, o, K.C.put(s.cam, s.pet.d + 16, x, 0, u * .46 * text.length, u * 1.16)), end = s.st === 'show';
    return {
      things: end ? [word('me', s.me.toFixed(2), -5.2, 5, { on: s.win }), word('him', s.his.toFixed(2), 5.2, 5, { on: 1 - s.win })] : [word('goal', String(s.goal), 0, 9, { down: s.st === 'run' ? s.t - s.t0 : 0 })],
      btn: end ? null : { text: s.st === 'run' ? '停' : '开始' }, hint: s.st === 'wait' ? K.hint(s, 'btn', []) : null
    };
  }
});
