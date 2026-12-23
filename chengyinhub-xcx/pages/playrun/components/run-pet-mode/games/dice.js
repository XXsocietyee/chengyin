/* 比大小：你掷一下它掷一下，先赢两把算赢，不会打平。照原型 play3d.js 的 dice；骰子是 dice 组那颗二十面的，所以从 1 比到 20。
   骰子由组件去滚（view.die），停稳了喂一个 {type:'land'} 进来才往下走；一直没有就过 WAIT 自己走，不会卡住。 */
const K = require('./_kit.js'), WAIT = 6000, R = 2.05, SIDES = 20;
const face = s => 1 + Math.floor(K.rnd(s) * SIDES);
const roll = (s, n, then) => { s.die = { n, k: s.die.k + 1, t0: s.t, on: 1 }; K.buzz(s, 'tick'); K.later(s, WAIT, then); };
const walk = (s, to, max, dt) => { if (s.reduced) { s.pet.d = to[0]; s.pet.x = to[1]; return true; } return K.go(s, to[1], to[0], dt, max); };
function you(s) { s.st = 'you'; s.a = s.b = 0; s.idle = 0; }
module.exports = K.define('dice', {
  pu: 4.2,
  init(s) { const D = K.C.distRow(s.cam, .72); Object.assign(s, { D, home: [D + 2, -(s.cam.wide(D + 2) / 2 - 2.4)], me: 0, him: 0, die: { n: SIDES, k: 0, t0: 0, on: 0 }, way: '' }); s.pet.d = s.home[0]; s.pet.x = s.home[1]; you(s); },
  on: {
    mine(s) { s.die.on = 0; s.a = s.die.n; K.tone(s, 440, .15, .14); K.later(s, 500, 'go'); }, go(s) { s.st = 'him'; s.way = 'to'; },
    his(s) { s.die.on = 0; s.b = s.die.n; s.st = 'show'; const w = s.a > s.b; if (w) s.me++; else s.him++; s.way = ''; s.pet.flip = false; s.pet.d = s.home[0]; s.pet.x = s.home[1]; s.pet.v = 0; K.act(s, w ? 'sad' : 'cheer', 1300); K.say(s, w ? 'lose' : 'win'); K.tone(s, w ? 700 : 200, .3, .16); K.later(s, 1500, 'more'); },
    more(s) { if (s.me > 1 || s.him > 1) K.end(s, s.me > 1, { word: s.me + ' : ' + s.him }); else you(s); }
  },
  input(s, ev) {
    if (ev.type === 'btn' && s.st === 'you') { s.st = 'roll'; roll(s, face(s), 'mine'); }
    else if (ev.type === 'land' && s.die.on) { const then = s.st === 'roll' ? 'mine' : 'his'; s.die.on = 0; s.tm = s.tm.filter(q => q.name !== then); K.later(s, 0, then); }
  },
  step(s, dt) {
    /* 站到骰子左边再掷：骰子在另一块画布上，永远压在宠物前面 */
    if (s.way === 'to' && walk(s, [s.D - .5, -(R + s.cam.pu * .34)], 22, dt)) { K.stand(s); K.hop(s, 1); let m = face(s); if (m === s.a) m = m % SIDES + 1; roll(s, m, 'his'); s.way = 'back'; }
    else if (s.way === 'back' && walk(s, s.home, 16, dt)) { s.way = ''; s.pet.flip = false; K.stand(s); }
  },
  view(s) {
    const d = s.die, word = (id, n, x, on) => Object.assign({ id, img: '', text: String(n), shadow: 1, on: on ? 1 : 0 }, K.C.put(s.cam, s.D + 14, x, 0, 4.8, 9.3));
    return {
      things: [].concat(s.a ? word('me', s.a, -8, s.a > s.b && s.b) : [], s.b ? word('him', s.b, 8, s.b > s.a) : [], K.dieView(s, d, s.D, 0, R)), die: { k: d.k, n: d.n, on: d.on, d: s.D, x: 0, r: R },
      prog: { n: s.me, of: 2, him: s.him }, btn: s.st === 'you' ? { text: '掷' } : null, hint: s.st === 'you' ? K.hint(s, 'btn', []) : null
    };
  }
});
