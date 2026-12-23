/* 比大小：你掷一下它掷一下，先赢两把算赢，不会打平。照原型 play3d.js 的 dice。
   玩着玩的，和主线掷骰无关：prize:false，不发奖励。骰子等 dice 组的到了再换，这里只给点数、转角和高度。 */
const K = require('./_kit.js'), ROLL = 1700, SIZE = 3;
const six = s => 1 + Math.floor(K.rnd(s) * 6);
const roll = (s, n, then) => { s.die = { n, t0: s.t, on: 1 }; K.buzz(s, 'tick'); K.later(s, s.reduced ? 200 : ROLL, then); };
const walk = (s, to, max, dt) => { if (s.reduced) { s.pet.d = to[0]; s.pet.x = to[1]; return true; } return K.go(s, to[1], to[0], dt, max); };
function you(s) { s.st = 'you'; s.a = s.b = 0; s.idle = 0; }
module.exports = Object.assign(K.define('dice', {
  init(s) { const D = K.C.distRow(s.cam, .72); Object.assign(s, { D, home: [D + 2, -(s.cam.wide(D + 2) / 2 - 2.4)], me: 0, him: 0, die: { n: 1, t0: 0, on: 0 }, way: '' }); s.pet.d = s.home[0]; s.pet.x = s.home[1]; you(s); },
  on: {
    mine(s) { s.die.on = 0; s.a = s.die.n; K.tone(s, 440, .15, .14); K.later(s, 500, 'go'); }, go(s) { s.st = 'him'; s.way = 'to'; },
    his(s) { s.die.on = 0; s.b = s.die.n; s.st = 'show'; const w = s.a > s.b; if (w) s.me++; else s.him++; s.way = ''; s.pet.flip = false; s.pet.d = s.home[0]; s.pet.x = s.home[1]; s.pet.v = 0; K.act(s, w ? 'sad' : 'cheer', 1300); K.say(s, w ? 'lose' : 'win'); K.tone(s, w ? 700 : 200, .3, .16); K.later(s, 1500, 'more'); },
    more(s) { if (s.me > 1 || s.him > 1) K.end(s, s.me > 1, { word: s.me + ' : ' + s.him, prize: false }); else you(s); }
  },
  input(s, ev) { if (ev.type === 'btn' && s.st === 'you') { s.st = 'roll'; roll(s, six(s), 'mine'); } },
  step(s, dt) {
    if (s.way === 'to' && walk(s, [s.D - 2.2, 0], 22, dt)) { K.stand(s); K.hop(s, 1); let m = six(s); if (m === s.a) m = m % 6 + 1; roll(s, m, 'his'); s.way = 'back'; }
    else if (s.way === 'back' && walk(s, s.home, 16, dt)) { s.way = ''; s.pet.flip = false; K.stand(s); }
  },
  view(s) {
    const d = s.die, t = (s.t - d.t0) / 1000, k = t - 1, up = !d.on || s.reduced ? 0 : t < 1 ? 17 * t - 17 * t * t : Math.max(0, 7.14 * k - 17 * k * k);
    const word = (id, n, x, on) => Object.assign({ id, img: '', text: String(n), shadow: 1, on: on ? 1 : 0 }, K.C.put(s.cam, s.D + 14, x, 0, 4.8, 9.3));
    return {
      things: [].concat(s.a ? word('me', s.a, -8, s.a > s.b && s.b) : [], s.b ? word('him', s.b, 8, s.b > s.a) : [], Object.assign({ id: 'die', img: 'x:die6', shadow: 1, face: d.on ? 1 + Math.floor(t * 11 + d.n * 2) % 6 : d.n, roll: d.on, rot: d.on && !s.reduced ? +(9 * Math.pow(1 - K.clamp(t / 1.7, 0, 1), 2)).toFixed(3) : 0 }, K.C.put(s.cam, s.D, 0, up, SIZE, SIZE))),
      prog: { n: s.me, of: 2, him: s.him }, btn: s.st === 'you' ? { text: '掷' } : null, hint: s.st === 'you' ? K.hint(s, 'btn', []) : null
    };
  }
}), { prize: false });
